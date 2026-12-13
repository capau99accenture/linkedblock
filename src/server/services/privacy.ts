import { z } from "zod";
import { prisma, type Tx } from "@/server/db";
import { requireRole, type Actor } from "@/server/auth/actor";
import { conflict, invalid, notFound, parseInput } from "@/server/errors";
import { audit, notify, rateLimit } from "@/server/support";
import { toJson } from "@/server/json";

export const ERASURE_EXPLANATION =
  "Se suprimen los datos personales fuera de la cadena: perfil, experiencias, evidencias, credenciales, " +
  "enlaces compartidos, notificaciones y el contenido de las candidaturas. También se eliminan los vínculos " +
  "privados (nonce y ruta Merkle) que relacionaban tus credenciales con los lotes anclados. Las raíces de lote " +
  "ya registradas en el libro mayor (simulado en esta demo) no se pueden borrar; no contienen datos personales y, " +
  "sin esos vínculos, no permiten relacionarlas contigo. Esto NO es un borrado de datos en una blockchain.";

const settingsSchema = z.object({
  visibility: z.enum(["PRIVATE", "RECRUITERS"]),
  openToWorkPublic: z.boolean(),
});

export async function updatePrivacySettings(actor: Actor | null, input: unknown) {
  const a = requireRole(actor, "CANDIDATE");
  const d = parseInput(settingsSchema, input);
  await prisma.profile.update({ where: { userId: a.userId }, data: d });
  await audit(prisma, { actorId: a.userId, action: "privacy.settings", targetType: "Profile", targetId: a.userId, metadata: d });
}

const requestSchema = z.object({
  type: z.enum(["ACCESS", "RECTIFICATION", "ERASURE", "PORTABILITY", "RESTRICTION", "OBJECTION"]),
  details: z.string().trim().max(2000).optional().default(""),
});

export async function createPrivacyRequest(actor: Actor | null, input: unknown) {
  const a = requireRole(actor, "CANDIDATE", "ORG_MEMBER");
  const d = parseInput(requestSchema, input);
  rateLimit(`privacy:${a.userId}`, 5, 60 * 60_000);
  const open = await prisma.privacyRequest.findFirst({ where: { userId: a.userId, type: d.type, status: { in: ["RECEIVED", "IN_PROGRESS"] } } });
  if (open) throw conflict("Ya tienes una solicitud de este tipo en curso.");
  const req = await prisma.$transaction(async (tx) => {
    const r = await tx.privacyRequest.create({ data: { userId: a.userId, type: d.type, details: d.details } });
    const admins = await tx.user.findMany({ where: { role: "PLATFORM_ADMIN", status: "ACTIVE" } });
    for (const ad of admins) await notify(tx, ad.id, "Nueva solicitud de privacidad", `Tipo: ${d.type}`, "/admin");
    await audit(tx, { actorId: a.userId, action: "privacy.request", targetType: "PrivacyRequest", targetId: r.id, metadata: { type: d.type } });
    return r;
  });
  return req;
}

export async function listMyPrivacyRequests(actor: Actor | null) {
  const a = requireRole(actor, "CANDIDATE", "ORG_MEMBER");
  return prisma.privacyRequest.findMany({ where: { userId: a.userId }, orderBy: { createdAt: "desc" } });
}

/** Data portability / access export. Excludes private storage paths and other people's internal notes. */
export async function exportMyData(actor: Actor | null) {
  const a = requireRole(actor, "CANDIDATE");
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: a.userId },
    include: {
      profile: true,
      claims: {
        include: {
          evidence: { select: { id: true, type: true, label: true, synthetic: true, retentionUntil: true, createdAt: true, deletedAt: true } },
          requests: { select: { id: true, method: true, requestedFields: true, approvedFields: true, status: true, reason: true, createdAt: true, decidedAt: true } },
        },
      },
      credentials: { include: { proof: { include: { anchor: { select: { batchId: true, root: true, txHash: true, blockNumber: true, status: true, network: true, simulated: true } } } } } },
      applications: { include: { events: true, messages: true } },
      shareGrants: { select: { id: true, label: true, credentialIds: true, expiresAt: true, revokedAt: true, accessCount: true, createdAt: true } },
      privacyRequests: true,
      notifications: true,
    },
  });
  await audit(prisma, { actorId: a.userId, action: "privacy.export", targetType: "User", targetId: a.userId });
  return {
    exportedAt: new Date().toISOString(),
    notice:
      "Exportación DEMO (datos ficticios). Incluye tus credenciales firmadas y sus pruebas privadas de inclusión. " +
      "Las notas internas de las empresas no se incluyen; puedes solicitarlas mediante una solicitud de acceso.",
    account: { id: user.id, email: user.email, name: user.name, identityStatus: user.identityStatus, createdAt: user.createdAt },
    profile: user.profile,
    claims: user.claims,
    credentials: user.credentials.map((c) => ({
      id: c.id,
      version: c.version,
      status: c.status,
      method: c.method,
      issuer: c.issuerLabel,
      issuedAt: c.issuedAt,
      expiresAt: c.expiresAt,
      verifiedFields: c.verifiedFields,
      signedPayload: JSON.parse(c.signedPayload),
      signature: c.signature,
      keyId: c.keyId,
      inclusionProof: c.proof ? { nonce: c.proof.nonce, commitment: c.proof.commitment, leafIndex: c.proof.leafIndex, merklePath: c.proof.merklePath, anchor: c.proof.anchor } : null,
    })),
    applications: user.applications,
    shareGrants: user.shareGrants,
    privacyRequests: user.privacyRequests,
    notifications: user.notifications,
  };
}

// ───────────────────────────── Admin processing ─────────────────────────────

export async function listPrivacyRequestsForAdmin(actor: Actor | null) {
  requireRole(actor, "PLATFORM_ADMIN");
  return prisma.privacyRequest.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: { user: { select: { name: true, email: true, status: true } } },
  });
}

const processSchema = z.object({
  action: z.enum(["START", "COMPLETE", "REJECT"]),
  response: z.string().trim().max(2000).optional().default(""),
});

/** Off-chain erasure. Anchored batch roots remain; private links that could relate them to the person are deleted. */
export async function executeErasure(tx: Tx, userId: string) {
  const claims = await tx.claim.findMany({ where: { subjectId: userId }, select: { id: true } });
  const claimIds = claims.map((c) => c.id);
  const creds = await tx.credential.findMany({ where: { subjectId: userId }, select: { id: true } });
  const credIds = creds.map((c) => c.id);

  await tx.credentialProof.deleteMany({ where: { credentialId: { in: credIds } } });
  await tx.dispute.deleteMany({ where: { credentialId: { in: credIds } } });
  // Break supersession links before deleting the lineage.
  await tx.credential.updateMany({ where: { id: { in: credIds } }, data: { supersedesId: null } });
  await tx.credential.deleteMany({ where: { id: { in: credIds } } });
  await tx.evidence.deleteMany({ where: { claimId: { in: claimIds } } });
  await tx.verificationRequest.deleteMany({ where: { claimId: { in: claimIds } } });
  await tx.claim.deleteMany({ where: { id: { in: claimIds } } });

  const apps = await tx.application.findMany({ where: { candidateId: userId }, select: { id: true, status: true } });
  for (const app of apps) {
    await tx.applicationNote.deleteMany({ where: { applicationId: app.id } });
    await tx.applicationMessage.deleteMany({ where: { applicationId: app.id } });
    await tx.application.update({
      where: { id: app.id },
      data: {
        sharedSnapshot: toJson({ redacted: true, reason: "Supresión solicitada por la persona interesada" }),
        status: ["HIRED", "REJECTED", "WITHDRAWN"].includes(app.status) ? app.status : "WITHDRAWN",
        activeKey: null,
        redactedAt: new Date(),
      },
    });
  }
  await tx.shareGrant.deleteMany({ where: { ownerId: userId } });
  await tx.notification.deleteMany({ where: { userId } });
  await tx.profile.deleteMany({ where: { userId } });
  await tx.user.update({
    where: { id: userId },
    data: { name: "Persona usuaria suprimida", email: `suprimido-${userId}@erased.invalid`, status: "ERASED", identityStatus: "UNVERIFIED" },
  });
  return { credentials: credIds.length, claims: claimIds.length, applications: apps.length };
}

export async function processPrivacyRequest(actor: Actor | null, requestId: string, input: unknown) {
  const a = requireRole(actor, "PLATFORM_ADMIN");
  const d = parseInput(processSchema, input);
  const req = await prisma.privacyRequest.findUnique({ where: { id: requestId }, include: { user: true } });
  if (!req) throw notFound();
  if (req.status === "COMPLETED" || req.status === "REJECTED") throw conflict("La solicitud ya está cerrada.");
  if (d.action === "REJECT" && !d.response) throw invalid("Explica el motivo (y la vía de reclamación).");

  return prisma.$transaction(async (tx) => {
    if (d.action === "START") {
      await tx.privacyRequest.update({ where: { id: requestId }, data: { status: "IN_PROGRESS" } });
      return { status: "IN_PROGRESS" as const };
    }
    if (d.action === "REJECT") {
      await tx.privacyRequest.update({ where: { id: requestId }, data: { status: "REJECTED", response: d.response, completedAt: new Date() } });
      await notify(tx, req.userId, "Solicitud de privacidad respondida", d.response, "/app/settings/privacy");
      return { status: "REJECTED" as const };
    }
    let response = d.response;
    if (req.type === "ERASURE") {
      if (req.user.role !== "CANDIDATE") throw conflict("En la demo, la supresión automática solo está disponible para cuentas de candidato.");
      const counts = await executeErasure(tx, req.userId);
      response = `${ERASURE_EXPLANATION} (Suprimidos: ${counts.claims} experiencias, ${counts.credentials} credenciales, ${counts.applications} candidaturas redactadas.)`;
    } else {
      if (!response) response = "Solicitud atendida. Para acceso y portabilidad puedes descargar tus datos en Privacidad → Exportar.";
      await notify(tx, req.userId, "Solicitud de privacidad completada", response, "/app/settings/privacy");
    }
    await tx.privacyRequest.update({ where: { id: requestId }, data: { status: "COMPLETED", response, completedAt: new Date() } });
    await audit(tx, { actorId: a.userId, action: `privacy.${req.type.toLowerCase()}.completed`, targetType: "PrivacyRequest", targetId: requestId });
    return { status: "COMPLETED" as const };
  });
}

/** Applies demo retention defaults: evidence 30 days after review, unsuccessful applications 180 days. */
export async function runRetentionPurge(actor: Actor | null, now = new Date()) {
  const a = requireRole(actor, "PLATFORM_ADMIN");
  const ev = await prisma.evidence.updateMany({
    where: { deletedAt: null, retentionUntil: { lt: now } },
    data: { deletedAt: now, privateObjectRef: "deleted" },
  });
  const expiredApps = await prisma.application.findMany({ where: { redactedAt: null, retentionUntil: { lt: now } }, select: { id: true } });
  for (const app of expiredApps) {
    await prisma.$transaction([
      prisma.applicationNote.deleteMany({ where: { applicationId: app.id } }),
      prisma.applicationMessage.deleteMany({ where: { applicationId: app.id } }),
      prisma.application.update({ where: { id: app.id }, data: { sharedSnapshot: toJson({ redacted: true, reason: "Plazo de conservación vencido" }), redactedAt: now } }),
    ]);
  }
  await audit(prisma, { actorId: a.userId, action: "retention.purge", targetType: "System", metadata: { evidence: ev.count, applications: expiredApps.length } });
  return { evidence: ev.count, applications: expiredApps.length };
}
