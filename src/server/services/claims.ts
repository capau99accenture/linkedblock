import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/server/db";
import { requireRole, type Actor } from "@/server/auth/actor";
import { conflict, invalid, notFound, parseInput } from "@/server/errors";
import { addDays, audit, enqueueEmail, notify, rateLimit } from "@/server/support";
import { sha256Hex } from "@/server/crypto/hash";
import { toJson, jsonArray } from "@/server/json";
import {
  EMPLOYMENT_FIELDS,
  EVIDENCE_SUPPORTED_FIELDS,
  type EmploymentField,
} from "@/lib/domain";
import { EVIDENCE_TYPE_LABEL } from "@/lib/labels";
import { isoDay } from "@/lib/format";
import { ensureSystemUser, issueCredentialTx, PLATFORM_ISSUER_LABEL, refreshClaimStatus } from "./credentials";
import { processAnchorQueueSafely } from "./ledger";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const FICTIONAL_EMAIL = /^[^\s@]+@([a-z0-9-]+\.)+(example|test|invalid|localhost)$/i;
export const FICTIONAL_EMAIL_HELP = "En la demo solo se admiten direcciones ficticias (.example, .test).";

function toUtcDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

// ───────────────────────────── Claims ─────────────────────────────

const claimSchema = z
  .object({
    employerLabel: z.string().trim().min(2, "Indica la empresa.").max(120),
    orgId: z.string().uuid().optional().or(z.literal("")),
    role: z.string().trim().min(2, "Indica el cargo.").max(120),
    startDate: z.string().regex(DAY, "Fecha de inicio inválida."),
    endDate: z.string().regex(DAY, "Fecha de fin inválida.").optional().or(z.literal("")),
    description: z.string().trim().max(1000).optional().default(""),
  })
  .refine((d) => !d.endDate || d.endDate >= d.startDate, {
    message: "La fecha de fin no puede ser anterior a la de inicio.",
    path: ["endDate"],
  })
  .refine((d) => d.startDate <= new Date().toISOString().slice(0, 10), {
    message: "La fecha de inicio no puede estar en el futuro.",
    path: ["startDate"],
  });

export async function createClaim(actor: Actor | null, input: unknown) {
  const a = requireRole(actor, "CANDIDATE");
  const data = parseInput(claimSchema, input);
  let orgId: string | null = null;
  let employerLabel = data.employerLabel;
  let employerDomain: string | null = null;
  if (data.orgId) {
    const org = await prisma.organization.findUnique({ where: { id: data.orgId } });
    if (!org || org.kybStatus !== "APPROVED") throw invalid("La empresa seleccionada no está verificada en la plataforma.");
    orgId = org.id;
    employerLabel = org.legalName;
    employerDomain = org.domain;
  }
  const claim = await prisma.claim.create({
    data: {
      subjectId: a.userId,
      orgId,
      employerLabel,
      employerDomain,
      role: data.role,
      startDate: toUtcDate(data.startDate),
      endDate: data.endDate ? toUtcDate(data.endDate) : null,
      description: data.description ?? "",
      status: "DECLARED",
    },
  });
  await audit(prisma, { actorId: a.userId, action: "claim.create", targetType: "Claim", targetId: claim.id });
  return claim;
}

export async function listMyClaims(actor: Actor | null) {
  const a = requireRole(actor, "CANDIDATE");
  return prisma.claim.findMany({
    where: { subjectId: a.userId },
    orderBy: [{ startDate: "desc" }],
    include: {
      credentials: {
        orderBy: { version: "desc" },
        include: { proof: { include: { anchor: { select: { status: true, batchId: true } } } } },
      },
      requests: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
}

export async function getMyClaim(actor: Actor | null, claimId: string) {
  const a = requireRole(actor, "CANDIDATE");
  const claim = await prisma.claim.findUnique({
    where: { id: claimId },
    include: {
      org: { select: { id: true, legalName: true, kybStatus: true } },
      credentials: {
        orderBy: { version: "desc" },
        include: {
          disputes: { orderBy: { createdAt: "desc" } },
          proof: { include: { anchor: true } },
        },
      },
      requests: {
        orderBy: { createdAt: "desc" },
        include: { targetOrg: { select: { legalName: true } } },
      },
      // Evidence metadata only — never the private object reference.
      evidence: {
        select: { id: true, type: true, label: true, supportsFields: true, retentionUntil: true, deletedAt: true, createdAt: true, synthetic: true },
      },
    },
  });
  if (!claim || claim.subjectId !== a.userId) throw notFound();
  return claim;
}

// ───────────────────────────── Verification requests ─────────────────────────────

const fieldsSchema = z
  .array(z.enum(EMPLOYMENT_FIELDS))
  .min(1, "Selecciona al menos un campo a acreditar.")
  .refine((f) => f.includes("employer"), { message: "El empleador debe formar parte del alcance." });

const requestSchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("HR_ATTESTATION"),
    fields: fieldsSchema,
    inviteEmail: z.string().trim().toLowerCase().regex(FICTIONAL_EMAIL, FICTIONAL_EMAIL_HELP).optional().or(z.literal("")),
  }),
  z.object({
    method: z.literal("CORPORATE_EMAIL"),
    corporateEmail: z.string().trim().toLowerCase().regex(FICTIONAL_EMAIL, FICTIONAL_EMAIL_HELP),
  }),
  z.object({
    method: z.literal("DOCUMENT_REVIEW"),
    fields: fieldsSchema,
    evidenceType: z.enum(["EMPLOYMENT_CERTIFICATE", "EMPLOYMENT_CONTRACT", "WORK_HISTORY_REPORT"]),
  }),
]);

async function pickReviewer(): Promise<string | null> {
  const reviewers = await prisma.user.findMany({
    where: { role: "REVIEWER", status: "ACTIVE", isDemo: true },
    select: { id: true, _count: { select: { assignedReviews: { where: { status: "PENDING" } } } } },
  });
  reviewers.sort((x, y) => x._count.assignedReviews - y._count.assignedReviews);
  return reviewers[0]?.id ?? null;
}

function hashOtp(requestId: string, code: string): string {
  return sha256Hex("proofcareer:otp:v1:", requestId, ":", code);
}

export async function requestVerification(actor: Actor | null, claimId: string, input: unknown) {
  const a = requireRole(actor, "CANDIDATE");
  const data = parseInput(requestSchema, input);
  const claim = await prisma.claim.findUnique({ where: { id: claimId }, include: { org: true } });
  if (!claim || claim.subjectId !== a.userId) throw notFound();

  const open = await prisma.verificationRequest.findFirst({
    where: { claimId, status: { in: ["PENDING", "AWAITING_EMPLOYER", "NEEDS_INFO"] } },
  });
  if (open) throw conflict("Ya hay una solicitud de verificación abierta para esta experiencia.", { requestId: open.id });

  const requestId = randomUUID();

  if (data.method === "HR_ATTESTATION") {
    let targetOrgId: string | null = null;
    let inviteEmail: string | null = null;
    if (claim.org) {
      if (claim.org.kybStatus !== "APPROVED") {
        throw conflict("Esta empresa no puede emitir credenciales ahora mismo. Usa un método alternativo (documentación).");
      }
      targetOrgId = claim.org.id;
    } else {
      if (!data.inviteEmail) throw invalid("Indica el correo de RR. HH. al que enviaremos la invitación (simulada).");
      inviteEmail = data.inviteEmail;
      const domain = inviteEmail.split("@")[1]!;
      const match = await prisma.organization.findFirst({ where: { domain, kybStatus: "APPROVED" } });
      if (match) targetOrgId = match.id;
    }
    await prisma.$transaction(async (tx) => {
      await tx.verificationRequest.create({
        data: {
          id: requestId,
          claimId,
          subjectId: a.userId,
          method: "HR_ATTESTATION",
          requestedFields: toJson(data.fields),
          status: targetOrgId ? "PENDING" : "AWAITING_EMPLOYER",
          targetOrgId,
          inviteEmail,
        },
      });
      if (targetOrgId) {
        const issuers = await tx.membership.findMany({
          where: { orgId: targetOrgId, status: "ACTIVE", OR: [{ role: { in: ["EMPLOYER_ADMIN", "HR_ISSUER"] } }, { canIssue: true }] },
        });
        for (const m of issuers) {
          await notify(tx, m.userId, "Nueva solicitud de verificación", `Un candidato solicita acreditar una experiencia como ${claim.role}.`, `/company/credentials/${requestId}`);
        }
      } else if (inviteEmail) {
        await enqueueEmail(tx, {
          to: inviteEmail,
          subject: `[DEMO] Invitación para acreditar una experiencia laboral en ProofCareer`,
          body:
            `Hola,\n\nUn/a antiguo/a empleado/a te invita a acreditar su experiencia como «${claim.role}» en ${claim.employerLabel} ` +
            `(${isoDay(claim.startDate)} – ${isoDay(claim.endDate) ?? "actualidad"}).\n\n` +
            `Para hacerlo, registra tu empresa en ProofCareer y completa la verificación de empresa (KYB). ` +
            `Solo personas de RR. HH. autorizadas podrán acreditar el cargo y las fechas.\n\n` +
            `Este mensaje es una simulación: no se ha enviado ningún correo real.`,
          idempotencyKey: `invite:${requestId}`,
        });
      }
      await refreshClaimStatus(tx, claimId);
      await audit(tx, { actorId: a.userId, action: "verification.request", targetType: "VerificationRequest", targetId: requestId, orgId: targetOrgId, metadata: { method: "HR_ATTESTATION", fields: data.fields } });
    });
    return prisma.verificationRequest.findUniqueOrThrow({ where: { id: requestId } });
  }

  if (data.method === "CORPORATE_EMAIL") {
    rateLimit(`otp-send:${a.userId}`, 5, 10 * 60_000);
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    await prisma.$transaction(async (tx) => {
      await tx.verificationRequest.create({
        data: {
          id: requestId,
          claimId,
          subjectId: a.userId,
          method: "CORPORATE_EMAIL",
          requestedFields: toJson(["emailDomain"]),
          status: "PENDING",
          corporateEmail: data.corporateEmail,
          otpHash: hashOtp(requestId, code),
          otpExpiresAt: new Date(Date.now() + 15 * 60_000),
        },
      });
      // Simulated delivery: the code appears only in the DEMO inbox (/demo), never in logs.
      await enqueueEmail(tx, {
        to: data.corporateEmail,
        subject: "[DEMO] Tu código de verificación de ProofCareer",
        body:
          `Tu código es: ${code}\n\nCaduca en 15 minutos. Este código solo demuestra que controlas esta dirección de correo ` +
          `en este momento; no acredita tu cargo ni tus fechas.\n\nCorreo simulado: no se ha enviado nada real.`,
      });
      await refreshClaimStatus(tx, claimId);
      await audit(tx, { actorId: a.userId, action: "verification.request", targetType: "VerificationRequest", targetId: requestId, metadata: { method: "CORPORATE_EMAIL" } });
    });
    return prisma.verificationRequest.findUniqueOrThrow({ where: { id: requestId } });
  }

  // DOCUMENT_REVIEW — synthetic sample document only.
  const supported = EVIDENCE_SUPPORTED_FIELDS[data.evidenceType];
  const unsupported = data.fields.filter((f) => !supported.includes(f));
  if (unsupported.length) {
    throw invalid(`El documento elegido no puede acreditar: ${unsupported.join(", ")}.`, { unsupported });
  }
  const reviewerId = await pickReviewer();
  await prisma.$transaction(async (tx) => {
    await tx.verificationRequest.create({
      data: {
        id: requestId,
        claimId,
        subjectId: a.userId,
        method: "DOCUMENT_REVIEW",
        requestedFields: toJson(data.fields),
        status: "PENDING",
        reviewerId,
      },
    });
    await tx.evidence.create({
      data: {
        claimId,
        requestId,
        type: data.evidenceType,
        label: `${EVIDENCE_TYPE_LABEL[data.evidenceType]} — documento de muestra sintético`,
        supportsFields: toJson(supported),
        privateObjectRef: `mock-object-store://evidence/${randomUUID()}`,
        synthetic: true,
      },
    });
    if (reviewerId) {
      await notify(tx, reviewerId, "Nueva revisión documental asignada", "Tienes una nueva evidencia sintética pendiente de revisar.", `/admin/reviews`);
    }
    await refreshClaimStatus(tx, claimId);
    await audit(tx, { actorId: a.userId, action: "verification.request", targetType: "VerificationRequest", targetId: requestId, metadata: { method: "DOCUMENT_REVIEW", fields: data.fields } });
  });
  return prisma.verificationRequest.findUniqueOrThrow({ where: { id: requestId } });
}

const otpSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, "El código tiene 6 dígitos.") });
const MAX_OTP_ATTEMPTS = 5;

/** Corporate e-mail OTP. Success proves control of an address now — never role or dates. */
export async function confirmEmailOtp(actor: Actor | null, requestId: string, input: unknown) {
  const a = requireRole(actor, "CANDIDATE");
  const { code } = parseInput(otpSchema, input);
  rateLimit(`otp-verify:${a.userId}`, 10, 10 * 60_000);
  const req = await prisma.verificationRequest.findUnique({ where: { id: requestId }, include: { claim: true } });
  if (!req || req.subjectId !== a.userId) throw notFound();
  if (req.method !== "CORPORATE_EMAIL" || req.status !== "PENDING" || !req.otpHash) {
    throw conflict("Esta solicitud no admite un código de verificación.");
  }
  if (!req.otpExpiresAt || req.otpExpiresAt < new Date()) {
    await prisma.verificationRequest.update({ where: { id: requestId }, data: { status: "REJECTED", reason: "Código caducado", otpHash: null } });
    await refreshClaimStatus(prisma, req.claimId);
    throw conflict("El código ha caducado. Solicita uno nuevo.");
  }
  const expected = Buffer.from(req.otpHash, "hex");
  const given = Buffer.from(hashOtp(requestId, code), "hex");
  if (!timingSafeEqual(expected, given)) {
    const attempts = req.otpAttempts + 1;
    await prisma.verificationRequest.update({
      where: { id: requestId },
      data: attempts >= MAX_OTP_ATTEMPTS ? { otpAttempts: attempts, status: "REJECTED", reason: "Demasiados intentos", otpHash: null } : { otpAttempts: attempts },
    });
    if (attempts >= MAX_OTP_ATTEMPTS) await refreshClaimStatus(prisma, req.claimId);
    throw invalid(attempts >= MAX_OTP_ATTEMPTS ? "Demasiados intentos. Solicita un nuevo código." : "Código incorrecto.");
  }

  const system = await ensureSystemUser();
  const domain = req.corporateEmail!.split("@")[1]!;
  const credential = await prisma.$transaction(async (tx) => {
    const cred = await issueCredentialTx(tx, {
      claim: req.claim,
      requestId,
      method: "CORPORATE_EMAIL",
      issuer: { userId: system.id, orgId: null, label: PLATFORM_ISSUER_LABEL, attestationRole: "EMAIL_OTP" },
      // Scope: only control of an address at this domain, at this moment.
      fields: { emailDomain: domain },
    });
    await tx.verificationRequest.update({
      where: { id: requestId },
      data: { status: "APPROVED", approvedFields: toJson(["emailDomain"]), otpHash: null, decidedAt: new Date(), decidedById: system.id },
    });
    await refreshClaimStatus(tx, req.claimId);
    await audit(tx, { actorId: a.userId, action: "verification.email.confirmed", targetType: "VerificationRequest", targetId: requestId });
    return cred;
  });
  await processAnchorQueueSafely();
  return credential;
}

export async function cancelRequest(actor: Actor | null, requestId: string) {
  const a = requireRole(actor, "CANDIDATE");
  const req = await prisma.verificationRequest.findUnique({ where: { id: requestId } });
  if (!req || req.subjectId !== a.userId) throw notFound();
  if (!["PENDING", "AWAITING_EMPLOYER", "NEEDS_INFO"].includes(req.status)) throw conflict("La solicitud ya está cerrada.");
  await prisma.$transaction(async (tx) => {
    await tx.verificationRequest.update({ where: { id: requestId }, data: { status: "CANCELLED", otpHash: null } });
    await tx.evidence.updateMany({ where: { requestId, retentionUntil: null }, data: { retentionUntil: addDays(new Date(), 30) } });
    await refreshClaimStatus(tx, req.claimId);
    await audit(tx, { actorId: a.userId, action: "verification.cancel", targetType: "VerificationRequest", targetId: requestId });
  });
}

const resubmitSchema = z.object({
  evidenceType: z.enum(["EMPLOYMENT_CERTIFICATE", "EMPLOYMENT_CONTRACT", "WORK_HISTORY_REPORT"]).optional().or(z.literal("")),
});

/** Answer a "needs more information" request (adds another synthetic document when relevant). */
export async function resubmitRequest(actor: Actor | null, requestId: string, input: unknown) {
  const a = requireRole(actor, "CANDIDATE");
  const data = parseInput(resubmitSchema, input);
  const req = await prisma.verificationRequest.findUnique({ where: { id: requestId } });
  if (!req || req.subjectId !== a.userId) throw notFound();
  if (req.status !== "NEEDS_INFO") throw conflict("La solicitud no está esperando información.");
  await prisma.$transaction(async (tx) => {
    if (req.method === "DOCUMENT_REVIEW" && data.evidenceType) {
      await tx.evidence.create({
        data: {
          claimId: req.claimId,
          requestId,
          type: data.evidenceType,
          label: `${EVIDENCE_TYPE_LABEL[data.evidenceType]} — documento de muestra sintético (adicional)`,
          supportsFields: toJson(EVIDENCE_SUPPORTED_FIELDS[data.evidenceType]),
          privateObjectRef: `mock-object-store://evidence/${randomUUID()}`,
        },
      });
    }
    await tx.verificationRequest.update({ where: { id: requestId }, data: { status: "PENDING", reason: null } });
    await refreshClaimStatus(tx, req.claimId);
    await audit(tx, { actorId: a.userId, action: "verification.resubmit", targetType: "VerificationRequest", targetId: requestId });
  });
}

export function requestedFieldsOf(value: unknown): EmploymentField[] {
  return jsonArray<EmploymentField>(value).filter((f) => (EMPLOYMENT_FIELDS as readonly string[]).includes(f));
}
