import { z } from "zod";
import { prisma } from "@/server/db";
import { requireRole, type Actor } from "@/server/auth/actor";
import { conflict, invalid, notFound, parseInput } from "@/server/errors";
import { addDays, audit, rateLimit } from "@/server/support";
import { randomToken, sha256Hex } from "@/server/crypto/hash";
import { jsonArray, toJson } from "@/server/json";
import { RETENTION } from "@/lib/domain";
import { verifyCredential, type CredentialVerification } from "./credentials";

export function hashShareToken(token: string): string {
  return sha256Hex("proofcareer:share-token:v1:", token);
}

const createSchema = z.object({
  label: z.string().trim().min(2, "Pon un nombre al enlace (p. ej. «Proceso NovaTech»).").max(80),
  credentialIds: z.array(z.string().uuid()).min(1, "Selecciona al menos una credencial."),
  expiresInDays: z.coerce.number().int().min(1).max(RETENTION.shareLinkMaxDays),
});

/**
 * Consent-controlled, expiring share link. The raw token is returned once and only its hash
 * is stored; the link exposes only the selected credentials, never searchable personal IDs.
 */
export async function createShareGrant(actor: Actor | null, input: unknown) {
  const a = requireRole(actor, "CANDIDATE");
  const d = parseInput(createSchema, input);
  rateLimit(`share:${a.userId}`, 20, 60 * 60_000);
  const owned = await prisma.credential.findMany({
    where: { id: { in: d.credentialIds }, subjectId: a.userId, status: "ACTIVE", hidden: false },
    select: { id: true },
  });
  if (owned.length !== new Set(d.credentialIds).size) throw invalid("Solo puedes compartir tus credenciales vigentes y visibles.");
  const token = randomToken(32);
  const grant = await prisma.shareGrant.create({
    data: {
      ownerId: a.userId,
      tokenHash: hashShareToken(token),
      label: d.label,
      credentialIds: toJson(owned.map((o) => o.id)),
      expiresAt: addDays(new Date(), d.expiresInDays),
    },
  });
  await audit(prisma, { actorId: a.userId, action: "share.create", targetType: "ShareGrant", targetId: grant.id, metadata: { credentials: owned.length, days: d.expiresInDays } });
  return { grant, token, path: `/verify/${token}` };
}

export async function revokeShareGrant(actor: Actor | null, grantId: string) {
  const a = requireRole(actor, "CANDIDATE");
  const grant = await prisma.shareGrant.findUnique({ where: { id: grantId } });
  if (!grant || grant.ownerId !== a.userId) throw notFound();
  if (grant.revokedAt) throw conflict("El enlace ya estaba revocado.");
  await prisma.shareGrant.update({ where: { id: grantId }, data: { revokedAt: new Date() } });
  await audit(prisma, { actorId: a.userId, action: "share.revoke", targetType: "ShareGrant", targetId: grantId });
}

export async function listMyShareGrants(actor: Actor | null) {
  const a = requireRole(actor, "CANDIDATE");
  return prisma.shareGrant.findMany({ where: { ownerId: a.userId }, orderBy: { createdAt: "desc" } });
}

export type SharedView =
  | { state: "not_found" }
  | { state: "revoked" }
  | { state: "expired"; expiredAt: Date }
  | {
      state: "ok";
      label: string;
      expiresAt: Date;
      holder: { displayName: string; identityVerified: boolean };
      credentials: {
        id: string;
        method: string;
        issuerLabel: string;
        issuedAt: Date;
        expiresAt: Date | null;
        version: number;
        verifiedFields: Record<string, string | null>;
        verification: CredentialVerification;
      }[];
    };

async function latestVersionId(id: string): Promise<string> {
  let current = id;
  for (let i = 0; i < 20; i++) {
    const next = await prisma.credential.findUnique({ where: { supersedesId: current }, select: { id: true } });
    if (!next) return current;
    current = next.id;
  }
  return current;
}

export async function resolveShareToken(token: string, now = new Date()): Promise<SharedView> {
  if (!token || token.length < 20 || token.length > 100) return { state: "not_found" };
  const grant = await prisma.shareGrant.findUnique({
    where: { tokenHash: hashShareToken(token) },
    include: { owner: { include: { profile: true } } },
  });
  if (!grant || grant.owner.status !== "ACTIVE") return { state: "not_found" };
  if (grant.revokedAt) return { state: "revoked" };
  if (grant.expiresAt <= now) return { state: "expired", expiredAt: grant.expiresAt };

  // A corrected credential is shown in its current version only (the superseded original is not).
  const ids = await Promise.all(jsonArray<string>(grant.credentialIds).map((id) => latestVersionId(id)));
  const creds = await prisma.credential.findMany({
    where: { id: { in: [...new Set(ids)] }, subjectId: grant.ownerId, hidden: false },
    orderBy: { issuedAt: "desc" },
  });
  await prisma.shareGrant.update({ where: { id: grant.id }, data: { accessCount: { increment: 1 }, lastAccessAt: now } });
  const credentials = [];
  for (const c of creds) {
    credentials.push({
      id: c.id,
      method: c.method,
      issuerLabel: c.issuerLabel,
      issuedAt: c.issuedAt,
      expiresAt: c.expiresAt,
      version: c.version,
      verifiedFields: c.verifiedFields as Record<string, string | null>,
      verification: await verifyCredential(c.id, prisma, now),
    });
  }
  return {
    state: "ok",
    label: grant.label,
    expiresAt: grant.expiresAt,
    holder: {
      displayName: grant.owner.profile?.displayName ?? grant.owner.name,
      identityVerified: grant.owner.identityStatus === "VERIFIED_SIMULATED",
    },
    credentials,
  };
}
