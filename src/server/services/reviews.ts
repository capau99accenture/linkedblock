import { z } from "zod";
import { prisma } from "@/server/db";
import { assertActor, canIssueCredentials, primaryMembership, requireOrgAccess, requireRole, type Actor } from "@/server/auth/actor";
import { conflict, forbidden, invalid, notFound, parseInput } from "@/server/errors";
import { addDays, audit, notify } from "@/server/support";
import { jsonArray, toJson } from "@/server/json";
import { EMPLOYMENT_FIELDS, METHOD_ALLOWED_FIELDS, RETENTION, type EmploymentField } from "@/lib/domain";
import { isoDay } from "@/lib/format";
import { issueCredentialTx, refreshClaimStatus, type VerifiedFields } from "./credentials";
import { processAnchorQueueSafely } from "./ledger";

const decisionSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("APPROVE"), fields: z.array(z.enum(EMPLOYMENT_FIELDS)).min(1, "Selecciona los campos que acreditas.") }),
  z.object({ decision: z.literal("NEEDS_INFO"), reason: z.string().trim().min(5, "Explica qué información falta.").max(1000) }),
  z.object({ decision: z.literal("REJECT"), reason: z.string().trim().min(5, "Indica el motivo del rechazo.").max(1000) }),
]);

export function fieldsFromClaim(
  claim: { employerLabel: string; role: string; startDate: Date; endDate: Date | null },
  fields: EmploymentField[],
): VerifiedFields {
  const out: VerifiedFields = {};
  for (const f of fields) {
    if (f === "employer") out.employer = claim.employerLabel;
    if (f === "role") out.role = claim.role;
    if (f === "startDate") out.startDate = isoDay(claim.startDate);
    if (f === "endDate") out.endDate = isoDay(claim.endDate); // null = "actualidad" at issuance date
  }
  return out;
}

/**
 * HR issuers decide HR_ATTESTATION requests addressed to their (approved) organization;
 * assigned platform reviewers decide DOCUMENT_REVIEW requests, limited to evidenced fields.
 */
export async function decideRequest(actor: Actor | null, requestId: string, input: unknown) {
  assertActor(actor);
  const data = parseInput(decisionSchema, input);
  const req = await prisma.verificationRequest.findUnique({
    where: { id: requestId },
    include: { claim: true, evidence: { where: { deletedAt: null } }, targetOrg: true },
  });
  if (!req) throw notFound();

  let issuerOrgId: string | null = null;
  let issuerLabel: string;
  let attestationRole: string;
  let allowed: EmploymentField[];

  if (req.method === "HR_ATTESTATION") {
    if (!req.targetOrgId) throw notFound();
    const m = requireOrgAccess(actor, req.targetOrgId);
    if (!canIssueCredentials(m)) throw forbidden("Tu rol no está autorizado para emitir credenciales.");
    if (m.org.kybStatus !== "APPROVED") throw forbidden("Solo empresas verificadas y no suspendidas pueden emitir credenciales.");
    issuerOrgId = m.orgId;
    issuerLabel = m.org.legalName;
    attestationRole = m.role === "EMPLOYER_ADMIN" ? "EMPLOYER_ADMIN" : "HR_ISSUER";
    allowed = [...(METHOD_ALLOWED_FIELDS.HR_ATTESTATION as EmploymentField[])];
  } else if (req.method === "DOCUMENT_REVIEW") {
    // Only the assigned reviewer — not other reviewers, not platform admins.
    if (actor.role !== "REVIEWER" || req.reviewerId !== actor.userId) {
      throw forbidden("Solo el revisor asignado puede decidir sobre esta evidencia.");
    }
    issuerLabel = "ProofCareer · Revisión documental (DEMO)";
    attestationRole = "PLATFORM_REVIEWER";
    const evidenced = new Set(req.evidence.flatMap((e) => jsonArray<EmploymentField>(e.supportsFields)));
    allowed = EMPLOYMENT_FIELDS.filter((f) => evidenced.has(f));
  } else {
    throw conflict("Las verificaciones por correo se completan con el código, no con revisión manual.");
  }

  if (req.status !== "PENDING") throw conflict("Esta solicitud ya no está pendiente de decisión.");

  const requested = jsonArray<EmploymentField>(req.requestedFields);
  const now = new Date();

  if (data.decision === "APPROVE") {
    const outOfScope = data.fields.filter((f) => !requested.includes(f) || !allowed.includes(f));
    if (outOfScope.length) {
      throw invalid(`No puedes acreditar campos fuera del alcance solicitado o evidenciado: ${outOfScope.join(", ")}.`, { outOfScope });
    }
    if (!data.fields.includes("employer")) throw invalid("El empleador debe formar parte del alcance acreditado.");
    const fields = EMPLOYMENT_FIELDS.filter((f) => data.fields.includes(f));
    const credential = await prisma.$transaction(async (tx) => {
      const claimed = await tx.verificationRequest.updateMany({
        where: { id: requestId, status: "PENDING" },
        data: {
          status: "APPROVED",
          approvedFields: toJson(fields),
          decidedById: actor.userId,
          decidedAt: now,
          reason: fields.length < requested.length ? "Aprobación parcial: solo se acreditan los campos indicados." : null,
        },
      });
      if (claimed.count !== 1) throw conflict("La solicitud ha sido decidida por otra persona.");
      const cred = await issueCredentialTx(tx, {
        claim: req.claim,
        requestId,
        method: req.method,
        issuer: { userId: actor.userId, orgId: issuerOrgId, label: issuerLabel, attestationRole },
        fields: fieldsFromClaim(req.claim, fields),
      });
      await tx.evidence.updateMany({ where: { requestId }, data: { retentionUntil: addDays(now, RETENTION.evidenceDaysAfterReview) } });
      await refreshClaimStatus(tx, req.claimId);
      await notify(tx, req.subjectId, "Experiencia acreditada", `Tu experiencia como ${req.claim.role} en ${req.claim.employerLabel} tiene una nueva credencial firmada.`, `/app/credentials/${req.claimId}`);
      await audit(tx, { actorId: actor.userId, action: "verification.approve", targetType: "VerificationRequest", targetId: requestId, orgId: issuerOrgId, metadata: { fields, credentialId: cred.id } });
      return cred;
    });
    await processAnchorQueueSafely();
    return { status: "APPROVED" as const, credentialId: credential.id };
  }

  await prisma.$transaction(async (tx) => {
    const updated = await tx.verificationRequest.updateMany({
      where: { id: requestId, status: "PENDING" },
      data: {
        status: data.decision === "NEEDS_INFO" ? "NEEDS_INFO" : "REJECTED",
        reason: data.reason,
        decidedById: actor.userId,
        decidedAt: now,
      },
    });
    if (updated.count !== 1) throw conflict("La solicitud ha sido decidida por otra persona.");
    if (data.decision === "REJECT") {
      await tx.evidence.updateMany({ where: { requestId }, data: { retentionUntil: addDays(now, RETENTION.evidenceDaysAfterReview) } });
    }
    await refreshClaimStatus(tx, req.claimId);
    await notify(
      tx,
      req.subjectId,
      data.decision === "NEEDS_INFO" ? "Se necesita más información" : "Solicitud de verificación no aprobada",
      `${data.reason} — Puedes aportar otra evidencia o usar un método alternativo. Que no esté acreditada no significa que sea falsa.`,
      `/app/credentials/${req.claimId}`,
    );
    await audit(tx, { actorId: actor.userId, action: `verification.${data.decision.toLowerCase()}`, targetType: "VerificationRequest", targetId: requestId, orgId: issuerOrgId });
  });
  return { status: data.decision };
}

// ───────────────────────────── Queues ─────────────────────────────

/** Requests addressed to the actor's organization (issuers only). */
export async function listOrgVerificationQueue(actor: Actor | null) {
  const m = primaryMembership(actor);
  if (!canIssueCredentials(m)) throw forbidden("Solo emisores autorizados ven las solicitudes de verificación.");
  const [pending, decided, issued, disputes] = await Promise.all([
    prisma.verificationRequest.findMany({
      where: { targetOrgId: m.orgId, status: { in: ["PENDING", "NEEDS_INFO"] } },
      orderBy: { createdAt: "asc" },
      include: { claim: { select: { role: true, startDate: true, endDate: true, employerLabel: true, subject: { select: { name: true } } } } },
    }),
    prisma.verificationRequest.findMany({
      where: { targetOrgId: m.orgId, status: { in: ["APPROVED", "REJECTED"] } },
      orderBy: { decidedAt: "desc" },
      take: 20,
      include: { claim: { select: { role: true, subject: { select: { name: true } } } } },
    }),
    prisma.credential.findMany({
      where: { issuerOrgId: m.orgId },
      orderBy: { issuedAt: "desc" },
      include: { subject: { select: { name: true } }, proof: { include: { anchor: { select: { status: true } } } } },
    }),
    prisma.dispute.findMany({
      where: { credential: { issuerOrgId: m.orgId }, status: "OPEN" },
      include: { credential: { select: { id: true, requestId: true, version: true } }, openedBy: { select: { name: true } } },
    }),
  ]);
  return { membership: m, pending, decided, issued, disputes };
}

/** Request detail for its decider: the target org's issuers or the assigned reviewer. */
export async function getRequestForDecision(actor: Actor | null, requestId: string) {
  assertActor(actor);
  const req = await prisma.verificationRequest.findUnique({
    where: { id: requestId },
    include: {
      claim: { include: { subject: { select: { name: true, identityStatus: true } } } },
      targetOrg: { select: { id: true, legalName: true, kybStatus: true } },
      reviewer: { select: { name: true } },
      credentials: {
        orderBy: { version: "desc" },
        include: { disputes: { orderBy: { createdAt: "desc" } }, proof: { include: { anchor: true } } },
      },
      evidence: {
        where: { deletedAt: null },
        select: { id: true, type: true, label: true, supportsFields: true, synthetic: true, retentionUntil: true, createdAt: true },
      },
    },
  });
  if (!req) throw notFound();
  if (req.method === "HR_ATTESTATION") {
    if (!req.targetOrgId) throw notFound();
    const m = requireOrgAccess(actor, req.targetOrgId);
    if (!canIssueCredentials(m)) throw forbidden("Solo emisores autorizados ven las solicitudes de verificación.");
    // HR never sees documentary evidence (there is none for this method).
    return { ...req, evidence: [], viewer: "ISSUER" as const, membership: m };
  }
  if (req.method === "DOCUMENT_REVIEW" && actor.role === "REVIEWER" && req.reviewerId === actor.userId) {
    return { ...req, viewer: "REVIEWER" as const, membership: null };
  }
  throw notFound();
}

/** Reviewers see only their assigned items; admins see queue metadata (no evidence) to assign. */
export async function listReviewQueue(actor: Actor | null) {
  const a = requireRole(actor, "REVIEWER", "PLATFORM_ADMIN");
  const where =
    a.role === "REVIEWER"
      ? { method: "DOCUMENT_REVIEW" as const, reviewerId: a.userId }
      : { method: "DOCUMENT_REVIEW" as const };
  const [requests, reviewers] = await Promise.all([
    prisma.verificationRequest.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      include: {
        claim: { select: { role: true, employerLabel: true, subject: { select: { name: true } } } },
        reviewer: { select: { id: true, name: true } },
        _count: { select: { evidence: true } },
      },
    }),
    a.role === "PLATFORM_ADMIN"
      ? prisma.user.findMany({ where: { role: "REVIEWER", status: "ACTIVE", isDemo: true }, select: { id: true, name: true } })
      : Promise.resolve([]),
  ]);
  return { viewer: a.role, requests, reviewers };
}

const assignSchema = z.object({ reviewerId: z.string().uuid() });

export async function assignReviewer(actor: Actor | null, requestId: string, input: unknown) {
  const a = requireRole(actor, "PLATFORM_ADMIN");
  const { reviewerId } = parseInput(assignSchema, input);
  const [req, reviewer] = await Promise.all([
    prisma.verificationRequest.findUnique({ where: { id: requestId } }),
    prisma.user.findUnique({ where: { id: reviewerId } }),
  ]);
  if (!req || req.method !== "DOCUMENT_REVIEW") throw notFound();
  if (!reviewer || reviewer.role !== "REVIEWER" || reviewer.status !== "ACTIVE") throw invalid("Revisor no válido.");
  if (req.status !== "PENDING") throw conflict("Solo se reasignan solicitudes pendientes.");
  await prisma.verificationRequest.update({ where: { id: requestId }, data: { reviewerId } });
  await notify(prisma, reviewerId, "Revisión asignada", "Se te ha asignado una revisión documental.", "/admin/reviews");
  await audit(prisma, { actorId: a.userId, action: "review.assign", targetType: "VerificationRequest", targetId: requestId, metadata: { reviewerId } });
}
