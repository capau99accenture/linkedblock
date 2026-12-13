import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma, type Db, type Tx } from "@/server/db";
import { canonicalize } from "@/server/crypto/canonical";
import { signCanonical, verifyCanonical } from "@/server/crypto/signing";
import { computeCommitment, newNonce } from "@/server/crypto/commitment";
import { verifyMerkleProof, type MerkleStep } from "@/server/crypto/merkle";
import { getLedger } from "@/server/ledger";
import { assertActor, canIssueCredentials, requireOrgAccess, type Actor } from "@/server/auth/actor";
import { conflict, forbidden, invalid, notFound, parseInput } from "@/server/errors";
import { addDays, audit, notify } from "@/server/support";
import { jsonArray, toJson } from "@/server/json";
import { ANCHOR_JOB, processAnchorQueueSafely } from "./ledger";
import { RETENTION, type VerifiableField } from "@/lib/domain";
import { isoDay } from "@/lib/format";
import type { CredentialStatus, VerificationMethod } from "@/generated/prisma/enums";
import type { Credential } from "@/generated/prisma/client";

export const SYSTEM_USER_EMAIL = "sistema@proofcareer.invalid";
export const PLATFORM_ISSUER_LABEL = "ProofCareer · Verificación de plataforma (DEMO)";

export type VerifiedFields = Partial<Record<VerifiableField, string | null>>;

export interface IssueInput {
  claim: { id: string; subjectId: string };
  requestId?: string | null;
  method: VerificationMethod;
  issuer: { userId: string; orgId: string | null; label: string; attestationRole: string };
  fields: VerifiedFields;
  version?: number;
  supersedesId?: string | null;
  issuedAt?: Date;
  expiresAt?: Date | null;
}

export function buildCredentialPayload(id: string, input: IssueInput, issuedAt: Date, expiresAt: Date | null) {
  const isEmail = input.method === "CORPORATE_EMAIL";
  return {
    "@context": ["https://www.w3.org/ns/credentials/v2", "https://proofcareer.example/contexts/employment/v1"],
    id: `urn:uuid:${id}`,
    type: ["VerifiableCredential", isEmail ? "EmailDomainControlCredential" : "EmploymentCredential"],
    issuer: {
      id: input.issuer.orgId ? `urn:proofcareer:org:${input.issuer.orgId}` : "urn:proofcareer:platform",
      name: input.issuer.label,
    },
    validFrom: issuedAt.toISOString(),
    validUntil: expiresAt ? expiresAt.toISOString() : undefined,
    credentialSubject: {
      id: `urn:proofcareer:subject:${input.claim.subjectId}`,
      [isEmail ? "emailDomainControl" : "employment"]: input.fields,
    },
    evidence: [
      {
        type: input.method,
        verifiedFields: Object.keys(input.fields).sort(),
        attestationRole: input.issuer.attestationRole,
      },
    ],
    credentialStatus: { id: `urn:proofcareer:status:${id}`, type: "ProofCareerStatusDemo" },
    proofCareer: {
      version: input.version ?? 1,
      supersedes: input.supersedesId ? `urn:uuid:${input.supersedesId}` : null,
      demo: true,
    },
  };
}

/**
 * Issues a signed, scoped credential inside a transaction and enqueues its integrity
 * commitment for ledger anchoring (transactional outbox). Callers do the authorization.
 */
export async function issueCredentialTx(tx: Tx, input: IssueInput): Promise<Credential> {
  const id = randomUUID();
  const issuedAt = input.issuedAt ?? new Date();
  const expiresAt =
    input.expiresAt === undefined ? addDays(issuedAt, RETENTION.credentialValidityDays) : input.expiresAt;
  const payload = buildCredentialPayload(id, input, issuedAt, expiresAt);
  const canonical = canonicalize(payload);
  const { signature, keyId } = signCanonical(canonical);

  const credential = await tx.credential.create({
    data: {
      id,
      claimId: input.claim.id,
      subjectId: input.claim.subjectId,
      requestId: input.requestId ?? null,
      issuerOrgId: input.issuer.orgId,
      issuerUserId: input.issuer.userId,
      issuerLabel: input.issuer.label,
      method: input.method,
      version: input.version ?? 1,
      supersedesId: input.supersedesId ?? null,
      verifiedFields: toJson(input.fields),
      signedPayload: canonical,
      signature,
      keyId,
      issuedAt,
      expiresAt,
    },
  });

  const nonce = newNonce();
  await tx.credentialProof.create({
    data: { credentialId: id, nonce, commitment: computeCommitment(nonce, canonical, signature) },
  });
  await tx.outbox.create({
    data: { type: ANCHOR_JOB, payload: toJson({ credentialId: id }), idempotencyKey: `anchor:${id}` },
  });
  return credential;
}

/** Recomputes the claim status from its credentials and open requests. */
export async function refreshClaimStatus(db: Db, claimId: string): Promise<void> {
  const [activeEmployment, openRequest] = await Promise.all([
    db.credential.count({ where: { claimId, status: "ACTIVE", method: { not: "CORPORATE_EMAIL" } } }),
    db.verificationRequest.findFirst({
      where: { claimId, status: { in: ["PENDING", "AWAITING_EMPLOYER", "NEEDS_INFO"] } },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const status = activeEmployment
    ? "VERIFIED"
    : openRequest?.status === "NEEDS_INFO"
      ? "NEEDS_INFO"
      : openRequest
        ? "PENDING"
        : "DECLARED";
  await db.claim.update({ where: { id: claimId }, data: { status } });
}

export async function ensureSystemUser(db: Db = prisma) {
  return db.user.upsert({
    where: { email: SYSTEM_USER_EMAIL },
    create: { email: SYSTEM_USER_EMAIL, name: "Servicio de verificación (sistema)", role: "REVIEWER", isDemo: false },
    update: {},
  });
}

// ───────────────────────────── Verification ─────────────────────────────

export type CheckStatus = "pass" | "fail" | "pending" | "warn";
export interface VerificationCheck {
  key: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface AnchorInfo {
  batchId: string;
  root: string;
  status: string;
  txHash: string | null;
  blockNumber: number | null;
  network: string;
  simulated: boolean;
  confirmedAt: Date | null;
  attempts: number;
  lastError: string | null;
}

export interface CredentialVerification {
  credentialId: string;
  validNow: boolean;
  integrityAnchored: boolean;
  checks: VerificationCheck[];
  anchor: AnchorInfo | null;
}

function sameFields(a: unknown, b: unknown): boolean {
  return canonicalize(a ?? {}) === canonicalize(b ?? {});
}

/**
 * Independent checks: signature, payload consistency, issuer status, credential status,
 * expiry and Merkle inclusion in an anchored batch. Authorization is the caller's job.
 */
export async function verifyCredential(
  credentialId: string,
  db: Db = prisma,
  now: Date = new Date(),
): Promise<CredentialVerification> {
  const cred = await db.credential.findUnique({
    where: { id: credentialId },
    include: { proof: { include: { anchor: true } }, issuerOrg: true },
  });
  if (!cred) throw notFound();
  const checks: VerificationCheck[] = [];

  // 1. Signature over the canonical payload.
  const sigOk = verifyCanonical(cred.signedPayload, cred.signature, cred.keyId);
  checks.push({
    key: "signature",
    label: "Firma digital",
    status: sigOk ? "pass" : "fail",
    detail: sigOk
      ? `Firma Ed25519 válida (clave ${cred.keyId}, clave de demostración).`
      : "La firma no corresponde al contenido: la credencial ha sido alterada o la clave no es de confianza.",
  });

  // 2. The data we display must be exactly the signed data.
  let payload: Record<string, unknown> | null = null;
  try {
    payload = JSON.parse(cred.signedPayload) as Record<string, unknown>;
  } catch {
    payload = null;
  }
  const subject = (payload?.credentialSubject ?? {}) as Record<string, unknown>;
  const signedFields = subject.employment ?? subject.emailDomainControl;
  const consistent = Boolean(payload) && sameFields(signedFields, cred.verifiedFields);
  checks.push({
    key: "consistency",
    label: "Coherencia de los datos",
    status: consistent ? "pass" : "fail",
    detail: consistent
      ? "Los campos mostrados coinciden con los campos firmados."
      : "Los campos mostrados no coinciden con el contenido firmado.",
  });

  // 3. Issuer.
  if (cred.issuerOrgId) {
    const kyb = cred.issuerOrg?.kybStatus;
    checks.push({
      key: "issuer",
      label: "Emisor",
      status: kyb === "APPROVED" ? "pass" : kyb === "SUSPENDED" ? "warn" : "fail",
      detail:
        kyb === "APPROVED"
          ? `${cred.issuerLabel}: empresa verificada (KYB simulado). La autorización del firmante se comprobó al emitir.`
          : kyb === "SUSPENDED"
            ? `${cred.issuerLabel} está suspendida actualmente. La credencial se emitió cuando estaba autorizada.`
            : `${cred.issuerLabel} no figura como emisor verificado.`,
    });
  } else {
    checks.push({
      key: "issuer",
      label: "Emisor",
      status: "pass",
      detail: `${cred.issuerLabel}. Emisión de plataforma con método y alcance declarados.`,
    });
  }

  // 4. Status (revocation / supersession — off-chain status registry).
  const statusOk = cred.status === "ACTIVE";
  checks.push({
    key: "status",
    label: "Estado",
    status: statusOk ? "pass" : "fail",
    detail:
      cred.status === "ACTIVE"
        ? "Vigente: no revocada ni sustituida."
        : cred.status === "SUPERSEDED"
          ? "Sustituida por una versión corregida. Solo la versión vigente es válida."
          : "Revocada por el emisor.",
  });

  // 5. Expiry.
  const expired = cred.expiresAt ? cred.expiresAt.getTime() <= now.getTime() : false;
  checks.push({
    key: "expiry",
    label: "Caducidad",
    status: expired ? "fail" : "pass",
    detail: cred.expiresAt
      ? expired
        ? `Caducó el ${isoDay(cred.expiresAt)}. Puede solicitarse una revalidación.`
        : `Válida hasta el ${isoDay(cred.expiresAt)}.`
      : "Sin fecha de caducidad.",
  });

  // 6. Integrity proof (commitment + Merkle inclusion + anchored root).
  let integrityAnchored = false;
  let anchorInfo: AnchorInfo | null = null;
  const proof = cred.proof;
  if (!proof) {
    checks.push({
      key: "anchor",
      label: "Prueba de integridad",
      status: "warn",
      detail: "No hay prueba de integridad asociada (vínculo suprimido o no generado).",
    });
  } else {
    const recomputed = computeCommitment(proof.nonce, cred.signedPayload, cred.signature);
    const anchor = proof.anchor;
    if (anchor) {
      anchorInfo = {
        batchId: anchor.batchId,
        root: anchor.root,
        status: anchor.status,
        txHash: anchor.txHash,
        blockNumber: anchor.blockNumber,
        network: anchor.network,
        simulated: anchor.simulated,
        confirmedAt: anchor.confirmedAt,
        attempts: anchor.attempts,
        lastError: anchor.lastError,
      };
    }
    if (recomputed !== proof.commitment) {
      checks.push({
        key: "anchor",
        label: "Prueba de integridad",
        status: "fail",
        detail: "El contenido actual no coincide con el compromiso criptográfico registrado.",
      });
    } else if (!anchor || anchor.status !== "CONFIRMED") {
      checks.push({
        key: "anchor",
        label: "Prueba de integridad",
        status: "pending",
        detail: !anchor
          ? "Compromiso en cola para el próximo lote de anclaje."
          : anchor.status === "FAILED"
            ? "El anclaje del lote falló y está pendiente de reintento. La firma sigue siendo verificable."
            : "Lote enviado; esperando confirmación.",
      });
    } else {
      const path = jsonArray<MerkleStep>(proof.merklePath);
      const inclusion = verifyMerkleProof(proof.commitment, path, anchor.root);
      const onLedger = inclusion && (await getLedger(db).verifyProof(anchor.root, { commitment: proof.commitment, path }));
      integrityAnchored = Boolean(onLedger);
      checks.push({
        key: "anchor",
        label: "Prueba de integridad",
        status: integrityAnchored ? "pass" : "fail",
        detail: integrityAnchored
          ? `Incluida en el lote ${anchor.batchId} anclado en ${anchor.network}. Prueba que el contenido no ha cambiado, no que sea verdad.`
          : "La ruta Merkle no conduce a una raíz anclada.",
      });
    }
  }

  const validNow =
    sigOk && consistent && statusOk && !expired && checks.find((c) => c.key === "issuer")?.status !== "fail";
  return { credentialId: cred.id, validNow, integrityAnchored, checks, anchor: anchorInfo };
}

// ───────────────────────────── Access helpers ─────────────────────────────

type CredentialWithOrg = Credential & { issuerOrg: { id: string } | null };

async function loadCredential(id: string) {
  const cred = await prisma.credential.findUnique({ where: { id }, include: { issuerOrg: { select: { id: true } }, claim: true } });
  if (!cred) throw notFound();
  return cred;
}

/**
 * Who may manage a credential: the issuing org's authorized issuers, or platform staff for
 * platform-issued credentials. Platform admins may also revoke any credential (fraud, key
 * compromise) and resolve disputes as an appeal instance — but never re-attest employer data.
 */
function assertCanManage(actor: Actor, cred: CredentialWithOrg, mode: "correct" | "revoke" | "resolve" = "correct") {
  if (actor.role === "PLATFORM_ADMIN") {
    if (mode !== "correct") return;
    throw forbidden("La administración de la plataforma no reatestigua datos: puede revocar o resolver disputas.");
  }
  if (cred.issuerOrgId) {
    const m = requireOrgAccess(actor, cred.issuerOrgId);
    if (!canIssueCredentials(m)) throw forbidden("Solo emisores autorizados de la empresa pueden gestionar esta credencial.");
    if (m.org.kybStatus !== "APPROVED") throw forbidden("La organización no está verificada o está suspendida.");
    return;
  }
  if (actor.role === "REVIEWER" && cred.issuerUserId === actor.userId) return;
  throw notFound();
}

export function canViewCredential(actor: Actor, cred: CredentialWithOrg): boolean {
  if (cred.subjectId === actor.userId) return true;
  if (actor.role === "PLATFORM_ADMIN") return true;
  if (cred.issuerOrgId && actor.memberships.some((m) => m.orgId === cred.issuerOrgId && canIssueCredentials(m))) return true;
  if (actor.role === "REVIEWER" && cred.issuerUserId === actor.userId) return true;
  return false;
}

// ───────────────────────────── Candidate actions ─────────────────────────────

const disputeSchema = z.object({
  reason: z.string().trim().min(10, "Describe el motivo (mínimo 10 caracteres).").max(1000),
  requestedRole: z.string().trim().max(120).optional().or(z.literal("")),
  requestedStartDate: z.string().optional().or(z.literal("")),
  requestedEndDate: z.string().optional().or(z.literal("")),
});

export async function disputeCredential(actor: Actor | null, credentialId: string, input: unknown) {
  assertActor(actor);
  const data = parseInput(disputeSchema, input);
  const cred = await loadCredential(credentialId);
  if (cred.subjectId !== actor.userId) throw notFound();
  if (cred.status !== "ACTIVE") throw conflict("Solo se pueden disputar credenciales vigentes.");
  const open = await prisma.dispute.findFirst({ where: { credentialId, status: "OPEN" } });
  if (open) throw conflict("Ya existe una disputa abierta para esta credencial.", { disputeId: open.id });

  const requestedChange: Record<string, string> = {};
  if (data.requestedRole) requestedChange.role = data.requestedRole;
  if (data.requestedStartDate) requestedChange.startDate = data.requestedStartDate;
  if (data.requestedEndDate) requestedChange.endDate = data.requestedEndDate;

  const dispute = await prisma.$transaction(async (tx) => {
    const d = await tx.dispute.create({
      data: {
        credentialId,
        openedById: actor.userId,
        reason: data.reason,
        requestedChange: Object.keys(requestedChange).length ? toJson(requestedChange) : undefined,
      },
    });
    if (cred.issuerOrgId) {
      const issuers = await tx.membership.findMany({
        where: { orgId: cred.issuerOrgId, status: "ACTIVE", OR: [{ role: { in: ["EMPLOYER_ADMIN", "HR_ISSUER"] } }, { canIssue: true }] },
      });
      for (const m of issuers) {
        await notify(tx, m.userId, "Nueva disputa sobre una credencial", "Un candidato solicita revisar una credencial emitida por tu empresa.", `/company/credentials/${cred.requestId ?? ""}`);
      }
    }
    await audit(tx, { actorId: actor.userId, action: "credential.dispute.open", targetType: "Credential", targetId: credentialId, orgId: cred.issuerOrgId });
    return d;
  });
  return dispute;
}

export async function setCredentialHidden(actor: Actor | null, credentialId: string, hidden: boolean) {
  assertActor(actor);
  const cred = await loadCredential(credentialId);
  if (cred.subjectId !== actor.userId) throw notFound();
  await prisma.credential.update({ where: { id: credentialId }, data: { hidden } });
  await audit(prisma, { actorId: actor.userId, action: hidden ? "credential.hide" : "credential.unhide", targetType: "Credential", targetId: credentialId });
}

// ───────────────────────────── Issuer actions ─────────────────────────────

const revokeSchema = z.object({
  reason: z.string().trim().min(5, "Indica un motivo privado (mínimo 5 caracteres).").max(500),
});

export async function revokeCredential(actor: Actor | null, credentialId: string, input: unknown) {
  assertActor(actor);
  const { reason } = parseInput(revokeSchema, input);
  const cred = await loadCredential(credentialId);
  assertCanManage(actor, cred, "revoke");
  if (cred.status !== "ACTIVE") throw conflict("La credencial ya no está vigente.");
  await prisma.$transaction(async (tx) => {
    await tx.credential.update({
      where: { id: credentialId },
      data: { status: "REVOKED", revokedAt: new Date(), revocationReason: reason },
    });
    await refreshClaimStatus(tx, cred.claimId);
    await notify(tx, cred.subjectId, "Una credencial ha sido revocada", `El emisor ha revocado la credencial de ${cred.claim.employerLabel}. Puedes abrir una disputa o usar otro método de acreditación.`, `/app/credentials/${cred.claimId}`);
    await audit(tx, { actorId: actor.userId, action: "credential.revoke", targetType: "Credential", targetId: credentialId, orgId: cred.issuerOrgId });
  });
}

const correctSchema = z.object({
  reason: z.string().trim().min(5, "Indica el motivo de la corrección (privado).").max(500),
  role: z.string().trim().min(2).max(120).optional().or(z.literal("")),
  startDate: z.string().optional().or(z.literal("")),
  endDate: z.string().optional().or(z.literal("")),
  endIsCurrent: z.boolean().optional(),
  /** Informational: every open dispute on the corrected version is resolved by the correction. */
  disputeId: z.string().uuid().optional().or(z.literal("")),
});

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Correction never overwrites the signed original: it issues a new version that supersedes it,
 * and the old one is marked SUPERSEDED with a private reason.
 */
export async function correctCredential(actor: Actor | null, credentialId: string, input: unknown) {
  assertActor(actor);
  const data = parseInput(correctSchema, input);
  const old = await loadCredential(credentialId);
  assertCanManage(actor, old);
  if (old.status !== "ACTIVE") throw conflict("Solo se puede corregir la versión vigente.");
  if (old.method === "CORPORATE_EMAIL") throw conflict("Las comprobaciones de correo no se corrigen: solicita una nueva.");

  const oldFields = (old.verifiedFields ?? {}) as VerifiedFields;
  const next: VerifiedFields = { ...oldFields };
  const changes: string[] = [];
  const apply = (field: "role" | "startDate" | "endDate", value: string | null | undefined) => {
    if (value === undefined) return;
    if (!(field in oldFields)) {
      throw invalid(`El campo «${field}» no forma parte del alcance de esta credencial; no se puede ampliar el alcance con una corrección.`);
    }
    if (oldFields[field] !== value) {
      next[field] = value;
      changes.push(field);
    }
  };
  if (data.role) apply("role", data.role);
  if (data.startDate) {
    if (!DAY.test(data.startDate)) throw invalid("Fecha de inicio inválida.");
    apply("startDate", data.startDate);
  }
  if (data.endIsCurrent) apply("endDate", null);
  else if (data.endDate) {
    if (!DAY.test(data.endDate)) throw invalid("Fecha de fin inválida.");
    apply("endDate", data.endDate);
  }
  if (changes.length === 0) throw invalid("No hay cambios respecto a la versión vigente.");
  if (next.startDate && next.endDate && next.startDate > next.endDate) throw invalid("La fecha de fin no puede ser anterior a la de inicio.");

  let attestationRole = "PLATFORM_REVIEWER";
  if (old.issuerOrgId) {
    const m = actor.memberships.find((x) => x.orgId === old.issuerOrgId)!;
    attestationRole = m.role === "EMPLOYER_ADMIN" ? "EMPLOYER_ADMIN" : "HR_ISSUER";
  }

  const created = await prisma.$transaction(async (tx) => {
    // Mark the old version first (supersedesId is unique, so a concurrent second correction fails).
    const updated = await tx.credential.updateMany({
      where: { id: old.id, status: "ACTIVE" },
      data: { status: "SUPERSEDED", revokedAt: new Date(), revocationReason: `Corrección: ${data.reason}` },
    });
    if (updated.count !== 1) throw conflict("La credencial ha cambiado mientras se corregía. Recarga e inténtalo de nuevo.");
    const fresh = await issueCredentialTx(tx, {
      claim: { id: old.claimId, subjectId: old.subjectId },
      requestId: old.requestId,
      method: old.method,
      issuer: { userId: actor.userId, orgId: old.issuerOrgId, label: old.issuerLabel, attestationRole },
      fields: next,
      version: old.version + 1,
      supersedesId: old.id,
    });
    // Keep the candidate's claim aligned with the corrected verified data.
    await tx.claim.update({
      where: { id: old.claimId },
      data: {
        ...(changes.includes("role") ? { role: next.role ?? old.claim.role } : {}),
        ...(changes.includes("startDate") && next.startDate ? { startDate: new Date(`${next.startDate}T00:00:00Z`) } : {}),
        ...(changes.includes("endDate") ? { endDate: next.endDate ? new Date(`${next.endDate}T00:00:00Z`) : null } : {}),
      },
    });
    await tx.dispute.updateMany({
      where: { credentialId: old.id, status: "OPEN" },
      data: { status: "RESOLVED_CORRECTED", resolution: "Corregida mediante una nueva versión.", resolvedById: actor.userId, resolvedAt: new Date() },
    });
    await refreshClaimStatus(tx, old.claimId);
    await notify(tx, old.subjectId, "Credencial corregida", `Se ha emitido la versión ${old.version + 1} de tu credencial de ${old.claim.employerLabel}. La anterior queda sustituida y ya no se muestra como válida.`, `/app/credentials/${old.claimId}`);
    await audit(tx, { actorId: actor.userId, action: "credential.correct", targetType: "Credential", targetId: fresh.id, orgId: old.issuerOrgId, metadata: { supersedes: old.id, changedFields: changes } });
    return fresh;
  });
  await processAnchorQueueSafely();
  return created;
}

const resolveSchema = z.object({
  decision: z.enum(["UPHOLD", "REJECT"]),
  resolution: z.string().trim().min(5, "Explica la resolución.").max(1000),
});

export async function resolveDispute(actor: Actor | null, disputeId: string, input: unknown) {
  assertActor(actor);
  const data = parseInput(resolveSchema, input);
  const dispute = await prisma.dispute.findUnique({ where: { id: disputeId }, include: { credential: { include: { issuerOrg: { select: { id: true } } } } } });
  if (!dispute) throw notFound();
  assertCanManage(actor, dispute.credential, "resolve");
  if (dispute.status !== "OPEN") throw conflict("La disputa ya está resuelta.");
  await prisma.$transaction(async (tx) => {
    await tx.dispute.update({
      where: { id: disputeId },
      data: {
        status: data.decision === "UPHOLD" ? "RESOLVED_UPHELD" : "REJECTED",
        resolution: data.resolution,
        resolvedById: actor.userId,
        resolvedAt: new Date(),
      },
    });
    await notify(tx, dispute.openedById, "Disputa resuelta", `Resolución: ${data.resolution}. Si no estás de acuerdo, puedes recurrir ante la plataforma o usar otro método de acreditación.`, `/app/credentials/${dispute.credential.claimId}`);
    await audit(tx, { actorId: actor.userId, action: "credential.dispute.resolve", targetType: "Dispute", targetId: disputeId, metadata: { decision: data.decision } });
  });
}

// ───────────────────────────── Reads ─────────────────────────────

export async function getCredentialProof(actor: Actor | null, credentialId: string) {
  assertActor(actor);
  const cred = await prisma.credential.findUnique({
    where: { id: credentialId },
    include: { issuerOrg: { select: { id: true } }, proof: { include: { anchor: true } } },
  });
  if (!cred || !canViewCredential(actor, cred)) throw notFound();
  const verification = await verifyCredential(credentialId);
  const isOwner = cred.subjectId === actor.userId;
  return {
    credentialId: cred.id,
    version: cred.version,
    status: cred.status as CredentialStatus,
    keyId: cred.keyId,
    signature: cred.signature,
    signedPayload: JSON.parse(cred.signedPayload) as unknown,
    commitment: cred.proof?.commitment ?? null,
    // The nonce is private: only the credential subject receives it.
    nonce: isOwner ? (cred.proof?.nonce ?? null) : null,
    leafIndex: cred.proof?.leafIndex ?? null,
    merklePath: cred.proof?.merklePath ?? null,
    verification,
  };
}

export async function listDisputesForAdmin(actor: Actor | null) {
  assertActor(actor);
  if (actor.role !== "PLATFORM_ADMIN") throw forbidden();
  return prisma.dispute.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: {
      openedBy: { select: { name: true } },
      credential: { select: { id: true, claimId: true, issuerLabel: true, issuerOrgId: true, version: true, method: true, verifiedFields: true, status: true, requestId: true } },
    },
  });
}
