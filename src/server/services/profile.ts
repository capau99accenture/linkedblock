import { z } from "zod";
import { prisma } from "@/server/db";
import { requireRole, type Actor } from "@/server/auth/actor";
import { notFound, parseInput } from "@/server/errors";
import { audit } from "@/server/support";
import { jsonArray, jsonObject, toJson } from "@/server/json";
import { CEFR_LEVELS, type CefrLevel, type DeclaredLanguage, type ProfilePreferences } from "@/lib/domain";
import { declaredYears, verifiedYears, type MatchContext } from "./matching";

export function readPreferences(value: unknown): ProfilePreferences {
  return jsonObject<ProfilePreferences>(value, {});
}

export function readLanguages(value: unknown): DeclaredLanguage[] {
  return jsonArray<DeclaredLanguage>(value);
}

export function readSkills(value: unknown): string[] {
  return jsonArray<string>(value);
}

/** Active, unexpired, employment credentials (not hidden) used for matching and sharing. */
export async function currentCredentials(userId: string, now = new Date()) {
  return prisma.credential.findMany({
    where: {
      subjectId: userId,
      status: "ACTIVE",
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    include: { claim: { select: { id: true, employerLabel: true, role: true } } },
    orderBy: { issuedAt: "desc" },
  });
}

export async function getMyProfile(actor: Actor | null) {
  const a = requireRole(actor, "CANDIDATE");
  const [user, claims, creds] = await Promise.all([
    prisma.user.findUnique({ where: { id: a.userId }, include: { profile: true } }),
    prisma.claim.findMany({
      where: { subjectId: a.userId },
      orderBy: { startDate: "desc" },
      include: {
        credentials: { where: { status: "ACTIVE" }, orderBy: { version: "desc" } },
        requests: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    }),
    currentCredentials(a.userId),
  ]);
  if (!user || !user.profile) throw notFound();
  const employment = creds.filter((c) => c.method !== "CORPORATE_EMAIL" && !c.hidden);
  const accreditedClaims = new Set(employment.map((c) => c.claimId));
  return {
    user,
    profile: user.profile,
    claims,
    stats: {
      declaredYears: declaredYears(claims),
      verifiedYears: verifiedYears(employment.map((c) => ({ verifiedFields: c.verifiedFields as Record<string, string | null>, issuedAt: c.issuedAt }))),
      accredited: claims.filter((c) => accreditedClaims.has(c.id)).length,
      totalClaims: claims.length,
      credentials: creds.length,
    },
  };
}

export async function buildMatchContext(userId: string): Promise<MatchContext> {
  const [profile, claims, creds] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    prisma.claim.findMany({ where: { subjectId: userId }, select: { startDate: true, endDate: true } }),
    currentCredentials(userId),
  ]);
  const employment = creds.filter((c) => c.method !== "CORPORATE_EMAIL");
  return {
    verifiedYears: verifiedYears(employment.map((c) => ({ verifiedFields: c.verifiedFields as Record<string, string | null>, issuedAt: c.issuedAt }))),
    declaredYears: declaredYears(claims),
    skills: readSkills(profile?.skills),
    languages: readLanguages(profile?.languages),
    preferences: readPreferences(profile?.preferences),
  };
}

const profileSchema = z.object({
  displayName: z.string().trim().min(2, "Indica tu nombre profesional.").max(80),
  headline: z.string().trim().max(120).optional().default(""),
  bio: z.string().trim().max(1500).optional().default(""),
  location: z.string().trim().max(80).optional().default(""),
  skills: z.string().max(500).optional().default(""),
  languages: z.string().max(300).optional().default(""),
  salaryExpectation: z.coerce.number().min(0).max(1_000_000).optional().or(z.literal("")),
  availabilityDays: z.coerce.number().int().min(0).max(365).optional().or(z.literal("")),
  workModes: z.array(z.enum(["REMOTE", "HYBRID", "ONSITE"])).optional().default([]),
});

/** Parses "Inglés:B2, Español:Nativo" into declared languages. */
export function parseLanguages(text: string): DeclaredLanguage[] {
  return text
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const [name, level] = p.split(":").map((x) => x.trim());
      const lvl = (CEFR_LEVELS as readonly string[]).includes(level ?? "") ? (level as CefrLevel) : "B1";
      return { name: name!, level: lvl };
    })
    .slice(0, 8);
}

export async function updateProfile(actor: Actor | null, input: unknown) {
  const a = requireRole(actor, "CANDIDATE");
  const d = parseInput(profileSchema, input);
  const preferences: ProfilePreferences = {
    salaryExpectation: typeof d.salaryExpectation === "number" ? Math.round(d.salaryExpectation * 100) : null,
    currency: "EUR",
    availabilityDays: typeof d.availabilityDays === "number" ? d.availabilityDays : null,
    workModes: d.workModes,
  };
  await prisma.profile.update({
    where: { userId: a.userId },
    data: {
      displayName: d.displayName,
      headline: d.headline,
      bio: d.bio,
      location: d.location,
      skills: toJson(
        d.skills
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 20),
      ),
      languages: toJson(parseLanguages(d.languages)),
      preferences: toJson(preferences),
    },
  });
  await audit(prisma, { actorId: a.userId, action: "profile.update", targetType: "Profile", targetId: a.userId });
}

/** Simulated identity check — clearly a DEMO; no documents are collected. */
export async function simulateIdentityCheck(actor: Actor | null) {
  const a = requireRole(actor, "CANDIDATE");
  await prisma.user.update({ where: { id: a.userId }, data: { identityStatus: "VERIFIED_SIMULATED", identityCheckedAt: new Date() } });
  await audit(prisma, { actorId: a.userId, action: "identity.simulated", targetType: "User", targetId: a.userId });
}

/** Mock CV import: pretends to parse a sample CV and creates *declared* (unverified) experiences. */
export async function importSampleCv(actor: Actor | null) {
  const a = requireRole(actor, "CANDIDATE");
  const existing = await prisma.claim.count({ where: { subjectId: a.userId } });
  const sample = [
    { employerLabel: "Consultora Ejemplo S.L.", role: "Desarrollador/a Full Stack", startDate: "2021-04-01", endDate: null },
    { employerLabel: "Agencia Demo Digital", role: "Desarrollador/a Frontend", startDate: "2019-02-01", endDate: "2021-03-31" },
  ];
  if (existing === 0) {
    await prisma.claim.createMany({
      data: sample.map((s) => ({
        subjectId: a.userId,
        employerLabel: s.employerLabel,
        role: s.role,
        startDate: new Date(`${s.startDate}T00:00:00Z`),
        endDate: s.endDate ? new Date(`${s.endDate}T00:00:00Z`) : null,
        description: "Importado de un CV de muestra (simulado).",
      })),
    });
  }
  const profile = await prisma.profile.findUniqueOrThrow({ where: { userId: a.userId } });
  const skills = new Set([...readSkills(profile.skills), "TypeScript", "React", "Node.js", "SQL"]);
  await prisma.profile.update({
    where: { userId: a.userId },
    data: {
      skills: toJson([...skills]),
      headline: profile.headline || "Desarrollador/a Full Stack",
      languages: readLanguages(profile.languages).length ? profile.languages! : toJson([{ name: "Español", level: "Nativo" }, { name: "Inglés", level: "B2" }]),
    },
  });
  await audit(prisma, { actorId: a.userId, action: "profile.cv_import.mock", targetType: "Profile", targetId: a.userId });
  return { created: existing === 0 ? sample.length : 0 };
}

export async function listNotifications(actor: Actor | null, take = 10) {
  if (!actor) return [];
  return prisma.notification.findMany({ where: { userId: actor.userId }, orderBy: { createdAt: "desc" }, take });
}

export async function markNotificationsRead(actor: Actor | null) {
  if (!actor) return;
  await prisma.notification.updateMany({ where: { userId: actor.userId, readAt: null }, data: { readAt: new Date() } });
}
