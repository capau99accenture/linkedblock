import { z } from "zod";
import { prisma } from "@/server/db";
import { assertActor, requireOrgAccess, requireRole, type Actor } from "@/server/auth/actor";
import { conflict, invalid, notFound, parseInput } from "@/server/errors";
import { addDays, audit, notify, rateLimit } from "@/server/support";
import { jsonObject, toJson } from "@/server/json";
import { canonicalize } from "@/server/crypto/canonical";
import { sha256Hex } from "@/server/crypto/hash";
import {
  FINAL_APPLICATION_STATUSES,
  RECRUITER_STAGES,
  RETENTION,
  type ApplicationSnapshot,
  type RequirementMatch,
  type SnapshotCredential,
} from "@/lib/domain";
import { APPLICATION_STATUS_LABEL, METHOD_SHORT_LABEL } from "@/lib/labels";
import { formatMoney, formatPeriod } from "@/lib/format";
import { getPublicJob, jobQuestions, jobRequirements } from "./jobs";
import { matchRequirements } from "./matching";
import { buildMatchContext, currentCredentials, readLanguages, readPreferences, readSkills } from "./profile";
import { Prisma } from "@/generated/prisma/client";
import type { ApplicationStatus } from "@/generated/prisma/enums";

const ATS_ROLES = ["EMPLOYER_ADMIN", "RECRUITER"] as const;

// ───────────────────────────── Instant Apply ─────────────────────────────

/** Everything the candidate needs to review before confirming — nothing is shared yet. */
export async function prepareInstantApply(actor: Actor | null, jobId: string) {
  const a = requireRole(actor, "CANDIDATE");
  const job = await getPublicJob(jobId);
  const [profile, claims, creds, ctx, existing] = await Promise.all([
    prisma.profile.findUniqueOrThrow({ where: { userId: a.userId } }),
    prisma.claim.findMany({ where: { subjectId: a.userId }, orderBy: { startDate: "desc" } }),
    currentCredentials(a.userId),
    buildMatchContext(a.userId),
    prisma.application.findFirst({ where: { jobId, candidateId: a.userId, activeKey: { not: null } } }),
  ]);
  const shareable = creds.filter((c) => !c.hidden);
  const accredited = new Set(shareable.filter((c) => c.method !== "CORPORATE_EMAIL").map((c) => c.claimId));
  return {
    job,
    requirements: jobRequirements(job),
    questions: jobQuestions(job),
    matches: matchRequirements(jobRequirements(job), ctx),
    profile: {
      displayName: profile.displayName,
      headline: profile.headline,
      location: profile.location,
      skills: readSkills(profile.skills),
      languages: readLanguages(profile.languages),
      identityVerified: a.identityVerified,
    },
    preferences: readPreferences(profile.preferences),
    credentials: shareable,
    declaredClaims: claims.filter((c) => !accredited.has(c.id)),
    existingApplicationId: existing?.id ?? null,
  };
}

const applySchema = z.object({
  idempotencyKey: z.string().uuid("Clave de idempotencia inválida."),
  credentialIds: z.array(z.string().uuid()).max(20).default([]),
  declaredClaimIds: z.array(z.string().uuid()).max(20).default([]),
  shareSalary: z.boolean().default(false),
  salaryExpectation: z.coerce.number().min(0).max(1_000_000).optional(),
  shareAvailability: z.boolean().default(false),
  availabilityDays: z.coerce.number().int().min(0).max(365).optional(),
  answers: z.array(z.object({ questionId: z.string(), answer: z.string().trim().max(1000) })).max(5).default([]),
  confirm: z.literal(true, { message: "Debes confirmar explícitamente el envío." }),
});

function receiptFor(id: string, snapshot: ApplicationSnapshot): string {
  return sha256Hex("proofcareer:application-receipt:v1:", id, ":", canonicalize(snapshot));
}

function buildCv(s: Omit<ApplicationSnapshot, "generatedCv">): string {
  const lines = [`${s.candidate.displayName} — ${s.candidate.headline}`, s.candidate.location, ""];
  if (s.credentials.length) {
    lines.push("Experiencia acreditada:");
    for (const c of s.credentials.filter((x) => x.method !== "CORPORATE_EMAIL")) {
      const f = c.verifiedFields;
      lines.push(`• ${f.role ?? c.claimLabel.role} — ${f.employer ?? c.claimLabel.employer} (${formatPeriod(f.startDate ?? null, f.endDate ?? null)}) · ${METHOD_SHORT_LABEL[c.method]}`);
    }
  }
  if (s.declaredExperience.length) {
    lines.push("", "Experiencia declarada (sin acreditar):");
    for (const d of s.declaredExperience) lines.push(`• ${d.role} — ${d.employer} (${formatPeriod(d.startDate, d.endDate)})`);
  }
  if (s.skills.length) lines.push("", `Habilidades: ${s.skills.join(", ")}`);
  if (s.languages.length) lines.push(`Idiomas (declarados): ${s.languages.map((l) => `${l.name} ${l.level}`).join(", ")}`);
  return lines.join("\n");
}

/**
 * Creates an application with an off-chain snapshot of exactly the selected data.
 * Idempotent per key; at most one active application per (job, candidate).
 */
export async function submitApplication(actor: Actor | null, jobId: string, input: unknown) {
  const a = requireRole(actor, "CANDIDATE");
  const d = parseInput(applySchema, input);

  // Replay of the same submission → same receipt.
  const replay = await prisma.application.findUnique({ where: { idempotencyKey: d.idempotencyKey } });
  if (replay) {
    if (replay.candidateId !== a.userId || replay.jobId !== jobId) throw conflict("Clave de idempotencia ya utilizada.");
    return { application: replay, replayed: true };
  }
  rateLimit(`apply:${a.userId}`, 10, 60_000);

  const job = await getPublicJob(jobId);
  const activeKey = `${jobId}:${a.userId}`;
  const active = await prisma.application.findUnique({ where: { activeKey } });
  if (active) throw conflict("Ya tienes una candidatura activa para esta oferta.", { applicationId: active.id });

  const prep = await prepareInstantApply(a, jobId);
  const credsById = new Map(prep.credentials.map((c) => [c.id, c]));
  const selectedCreds = d.credentialIds.map((id) => credsById.get(id));
  if (selectedCreds.some((c) => !c)) throw invalid("Alguna credencial seleccionada no es tuya, no está vigente o está oculta.");
  const claimsById = new Map(prep.declaredClaims.map((c) => [c.id, c]));
  const selectedClaims = d.declaredClaimIds.map((id) => claimsById.get(id));
  if (selectedClaims.some((c) => !c)) throw invalid("Alguna experiencia declarada seleccionada no es válida.");

  const answers = prep.questions.map((q) => {
    const answer = d.answers.find((x) => x.questionId === q.id)?.answer ?? "";
    if (!answer) throw invalid(`Responde a la pregunta: «${q.label}».`, { fieldErrors: { [`answers.${q.id}`]: "Respuesta obligatoria." } });
    return { questionId: q.id, question: q.label, answer };
  });
  if (d.shareSalary && d.salaryExpectation === undefined) throw invalid("Indica tus expectativas salariales o desmarca la opción.");
  if (d.shareAvailability && d.availabilityDays === undefined) throw invalid("Indica tu disponibilidad o desmarca la opción.");

  const credentials: SnapshotCredential[] = selectedCreds.map((c) => ({
    credentialId: c!.id,
    version: c!.version,
    method: c!.method,
    issuerLabel: c!.issuerLabel,
    issuedAt: c!.issuedAt.toISOString(),
    expiresAt: c!.expiresAt?.toISOString() ?? null,
    verifiedFields: c!.verifiedFields as Record<string, string | null>,
    claimLabel: { employer: c!.claim.employerLabel, role: c!.claim.role },
  }));

  const base: Omit<ApplicationSnapshot, "generatedCv"> = {
    schemaVersion: 1,
    sharedAt: new Date().toISOString(),
    job: { id: job.id, title: job.title, organization: job.org.legalName },
    candidate: {
      displayName: prep.profile.displayName,
      headline: prep.profile.headline,
      location: prep.profile.location,
      identityVerified: prep.profile.identityVerified,
    },
    skills: prep.profile.skills,
    languages: prep.profile.languages,
    credentials,
    declaredExperience: selectedClaims.map((c) => ({
      claimId: c!.id,
      employer: c!.employerLabel,
      role: c!.role,
      startDate: c!.startDate.toISOString().slice(0, 10),
      endDate: c!.endDate ? c!.endDate.toISOString().slice(0, 10) : null,
    })),
    salaryExpectation: d.shareSalary ? { amount: Math.round(d.salaryExpectation! * 100), currency: "EUR" } : null,
    availabilityDays: d.shareAvailability ? d.availabilityDays! : null,
    answers,
    requirementMatches: prep.matches,
  };
  const snapshot: ApplicationSnapshot = { ...base, generatedCv: buildCv(base) };

  try {
    const application = await prisma.$transaction(async (tx) => {
      const app = await tx.application.create({
        data: {
          jobId,
          candidateId: a.userId,
          orgId: job.orgId,
          sharedSnapshot: toJson(snapshot),
          status: "SUBMITTED",
          idempotencyKey: d.idempotencyKey,
          activeKey,
          receiptHash: "pending",
        },
      });
      const withReceipt = await tx.application.update({ where: { id: app.id }, data: { receiptHash: receiptFor(app.id, snapshot) } });
      await tx.applicationEvent.create({ data: { applicationId: app.id, actorId: a.userId, status: "SUBMITTED" } });
      const team = await tx.membership.findMany({ where: { orgId: job.orgId, status: "ACTIVE", role: { in: [...ATS_ROLES] } } });
      for (const m of team) await notify(tx, m.userId, "Nueva candidatura", `Nueva candidatura para «${job.title}».`, `/company/jobs/${job.id}/applicants`);
      await audit(tx, { actorId: a.userId, action: "application.submit", targetType: "Application", targetId: app.id, orgId: job.orgId, metadata: { sharedCredentials: credentials.length } });
      return withReceipt;
    });
    return { application, replayed: false };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const again = await prisma.application.findUnique({ where: { idempotencyKey: d.idempotencyKey } });
      if (again && again.candidateId === a.userId) return { application: again, replayed: true };
      const dup = await prisma.application.findUnique({ where: { activeKey } });
      throw conflict("Ya tienes una candidatura activa para esta oferta.", { applicationId: dup?.id });
    }
    throw e;
  }
}

export async function withdrawApplication(actor: Actor | null, applicationId: string) {
  const a = requireRole(actor, "CANDIDATE");
  const app = await prisma.application.findUnique({ where: { id: applicationId }, include: { job: true } });
  if (!app || app.candidateId !== a.userId) throw notFound();
  if (FINAL_APPLICATION_STATUSES.includes(app.status)) throw conflict("Esta candidatura ya está cerrada.");
  await prisma.$transaction(async (tx) => {
    await tx.application.update({
      where: { id: applicationId },
      data: {
        status: "WITHDRAWN",
        activeKey: null,
        withdrawnAt: new Date(),
        retentionUntil: addDays(new Date(), RETENTION.unsuccessfulApplicationDays),
      },
    });
    await tx.applicationEvent.create({ data: { applicationId, actorId: a.userId, status: "WITHDRAWN" } });
    await audit(tx, { actorId: a.userId, action: "application.withdraw", targetType: "Application", targetId: applicationId, orgId: app.orgId });
  });
}

// ───────────────────────────── ATS ─────────────────────────────

const stageSchema = z.object({ status: z.enum(RECRUITER_STAGES as unknown as [ApplicationStatus, ...ApplicationStatus[]]) });

async function loadOrgApplication(actor: Actor | null, applicationId: string) {
  assertActor(actor);
  const app = await prisma.application.findUnique({ where: { id: applicationId }, include: { job: true } });
  if (!app) throw notFound();
  requireOrgAccess(actor, app.orgId, ATS_ROLES);
  return app;
}

/** Human decision only — the platform never moves candidates automatically. */
export async function changeStage(actor: Actor | null, applicationId: string, input: unknown) {
  const { status } = parseInput(stageSchema, input);
  const app = await loadOrgApplication(actor, applicationId);
  if (app.status === "WITHDRAWN") throw conflict("La persona candidata retiró esta candidatura.");
  if (app.redactedAt) throw conflict("Esta candidatura fue suprimida.");
  if (app.status === status) return app;
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.application.update({
      where: { id: applicationId },
      data: {
        status,
        retentionUntil: status === "REJECTED" ? addDays(new Date(), RETENTION.unsuccessfulApplicationDays) : null,
      },
    });
    await tx.applicationEvent.create({ data: { applicationId, actorId: actor!.userId, status } });
    await notify(tx, app.candidateId, "Tu candidatura ha cambiado de estado", `«${app.job.title}»: ${APPLICATION_STATUS_LABEL[status]}.`, `/app/applications/${applicationId}`);
    await audit(tx, { actorId: actor!.userId, action: "application.stage", targetType: "Application", targetId: applicationId, orgId: app.orgId, metadata: { from: app.status, to: status } });
    return u;
  });
  return updated;
}

const textSchema = z.object({ body: z.string().trim().min(1, "Escribe un mensaje.").max(2000) });

export async function addInternalNote(actor: Actor | null, applicationId: string, input: unknown) {
  const { body } = parseInput(textSchema, input);
  await loadOrgApplication(actor, applicationId);
  return prisma.applicationNote.create({ data: { applicationId, authorId: actor!.userId, body } });
}

export async function sendApplicationMessage(actor: Actor | null, applicationId: string, input: unknown) {
  assertActor(actor);
  const { body } = parseInput(textSchema, input);
  rateLimit(`msg:${actor.userId}`, 20, 60_000);
  const app = await prisma.application.findUnique({ where: { id: applicationId }, include: { job: true } });
  if (!app) throw notFound();
  let fromOrg = false;
  if (app.candidateId === actor.userId) fromOrg = false;
  else {
    requireOrgAccess(actor, app.orgId, ATS_ROLES);
    fromOrg = true;
  }
  if (app.redactedAt) throw conflict("Esta candidatura fue suprimida.");
  const msg = await prisma.applicationMessage.create({ data: { applicationId, authorId: actor.userId, fromOrg, body } });
  if (fromOrg) await notify(prisma, app.candidateId, "Nuevo mensaje de la empresa", `«${app.job.title}»`, `/app/applications/${applicationId}`);
  return msg;
}

export async function listMyApplications(actor: Actor | null) {
  const a = requireRole(actor, "CANDIDATE");
  return prisma.application.findMany({
    where: { candidateId: a.userId },
    orderBy: { submittedAt: "desc" },
    include: { job: { select: { id: true, title: true, org: { select: { legalName: true } } } } },
  });
}

export async function getMyApplication(actor: Actor | null, applicationId: string) {
  const a = requireRole(actor, "CANDIDATE");
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    include: {
      job: { select: { id: true, title: true, location: true, workMode: true, org: { select: { legalName: true } } } },
      events: { orderBy: { createdAt: "asc" } },
      // Candidate-visible messages only — internal notes are never included.
      messages: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!app || app.candidateId !== a.userId) throw notFound();
  return { ...app, snapshot: app.sharedSnapshot as unknown as ApplicationSnapshot };
}

const applicantFilterSchema = z.object({
  stage: z.enum(["SUBMITTED", "RECEIVED", "REVIEWING", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN", "HIRED"]).optional().or(z.literal("")),
  requirement: z.string().max(64).optional().or(z.literal("")),
});

/** Applicants of a job the actor's organization owns; other tenants get 404. */
export async function listJobApplicants(actor: Actor | null, jobId: string, filters: unknown = {}) {
  assertActor(actor);
  const f = parseInput(applicantFilterSchema, filters);
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) throw notFound();
  requireOrgAccess(actor, job.orgId, ATS_ROLES);
  const apps = await prisma.application.findMany({
    where: { jobId, ...(f.stage ? { status: f.stage } : {}) },
    orderBy: { submittedAt: "asc" },
    include: {
      events: { orderBy: { createdAt: "asc" } },
      notes: { orderBy: { createdAt: "asc" } },
      messages: { orderBy: { createdAt: "asc" } },
    },
  });
  const withSnap = apps.map((a) => ({ ...a, snapshot: jsonObject<ApplicationSnapshot>(a.sharedSnapshot, {} as ApplicationSnapshot) }));
  const filtered = f.requirement
    ? withSnap.filter((a) => (a.snapshot.requirementMatches ?? []).some((m: RequirementMatch) => m.requirementId === f.requirement && m.status === "MET"))
    : withSnap;
  return { job, requirements: jobRequirements(job), applicants: filtered };
}

export function salaryLabel(snapshot: ApplicationSnapshot): string | null {
  return snapshot.salaryExpectation ? `${formatMoney(snapshot.salaryExpectation.amount, snapshot.salaryExpectation.currency)} / año` : null;
}
