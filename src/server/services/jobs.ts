import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/server/db";
import { assertActor, primaryMembership, requireOrgAccess, requireRole, type Actor } from "@/server/auth/actor";
import { conflict, forbidden, invalid, notFound, parseInput } from "@/server/errors";
import { audit, notify } from "@/server/support";
import { jsonArray, toJson } from "@/server/json";
import { ACTIVE_JOB_STATUSES, CEFR_LEVELS, PLAN_LIMITS, type JobQuestion, type JobRequirement } from "@/lib/domain";
import { WORK_MODE_LABEL } from "@/lib/labels";
import type { Prisma } from "@/generated/prisma/client";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const JOB_EDITOR_ROLES = ["EMPLOYER_ADMIN", "RECRUITER"] as const;

/** Phrases that suggest the employer asks candidates for money — never allowed. */
const FEE_PATTERNS = [
  /tasa de (inscripci[oó]n|solicitud)/i,
  /pag(ar|o) (por|para) (aplicar|inscribirte|la candidatura|el proceso)/i,
  /cuota (de|para) (inscripci[oó]n|acceso|formaci[oó]n)/i,
  /dep[oó]sito previo/i,
  /abonar? (una|la) (matr[ií]cula|fianza)/i,
  /bizum|western union|criptomoneda|transferencia previa/i,
  /curso (de pago|obligatorio de pago)/i,
];

export function detectFeeRequest(text: string): boolean {
  return FEE_PATTERNS.some((p) => p.test(text));
}

const csv = (s: string | undefined) =>
  (s ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

export const jobInputSchema = z
  .object({
    title: z.string().trim().min(4, "Título demasiado corto.").max(120),
    description: z.string().trim().min(30, "Describe el puesto (mínimo 30 caracteres).").max(6000),
    salaryMin: z.coerce.number({ message: "Salario mínimo obligatorio." }).positive("El salario mínimo debe ser mayor que 0."),
    salaryMax: z.coerce.number({ message: "Salario máximo obligatorio." }).positive("El salario máximo debe ser mayor que 0."),
    currency: z.enum(["EUR"]).default("EUR"),
    period: z.enum(["YEAR", "MONTH", "HOUR"]),
    location: z.string().trim().min(2, "Indica la ubicación.").max(120),
    workMode: z.enum(["REMOTE", "HYBRID", "ONSITE"]),
    contract: z.enum(["PERMANENT", "TEMPORARY", "FREELANCE", "INTERNSHIP"]),
    skills: z.string().max(400).optional().default(""),
    minVerifiedYears: z.coerce.number().int().min(0).max(40).optional().default(0),
    requiredSkills: z.string().max(400).optional().default(""),
    requireWorkMode: z.boolean().optional().default(false),
    language: z.string().trim().max(40).optional().default(""),
    languageLevel: z.enum(CEFR_LEVELS).optional(),
    questions: z.array(z.string().trim().max(200)).max(3, "Máximo 3 preguntas esenciales.").optional().default([]),
    expiresAt: z.string().regex(DAY, "Fecha de caducidad inválida."),
    ownerId: z.string().uuid("Selecciona la persona responsable."),
  })
  .refine((d) => d.salaryMax >= d.salaryMin, { message: "El máximo no puede ser inferior al mínimo.", path: ["salaryMax"] })
  .refine((d) => d.salaryMax <= d.salaryMin * 2.5, {
    message: "El rango salarial es demasiado amplio para ser informativo (máx. ×2,5).",
    path: ["salaryMax"],
  })
  .refine(
    (d) => {
      const t = new Date(`${d.expiresAt}T23:59:59Z`).getTime();
      return t > Date.now() && t < Date.now() + 120 * 24 * 3600 * 1000;
    },
    { message: "La caducidad debe estar entre mañana y 120 días.", path: ["expiresAt"] },
  )
  .refine((d) => !d.language || d.languageLevel, { message: "Indica el nivel de idioma.", path: ["languageLevel"] });

export type JobInput = z.infer<typeof jobInputSchema>;

function buildRequirements(d: JobInput): JobRequirement[] {
  const reqs: JobRequirement[] = [];
  if (d.minVerifiedYears > 0) {
    reqs.push({ id: randomUUID(), kind: "MIN_VERIFIED_YEARS", years: d.minVerifiedYears, label: `Experiencia mínima de ${d.minVerifiedYears} años acreditada` });
  }
  for (const s of csv(d.requiredSkills).slice(0, 6)) {
    reqs.push({ id: randomUUID(), kind: "SKILL", skill: s, label: `Experiencia en ${s}` });
  }
  if (d.requireWorkMode) {
    reqs.push({ id: randomUUID(), kind: "WORK_MODE", mode: d.workMode, label: `Disponibilidad para trabajo ${WORK_MODE_LABEL[d.workMode]!.toLowerCase()}` });
  }
  if (d.language && d.languageLevel) {
    reqs.push({ id: randomUUID(), kind: "LANGUAGE", language: d.language, level: d.languageLevel, label: `Nivel de ${d.language.toLowerCase()} ${d.languageLevel}` });
  }
  return reqs;
}

function toJobData(d: JobInput) {
  const questions: JobQuestion[] = d.questions.filter(Boolean).map((label) => ({ id: randomUUID(), label }));
  return {
    title: d.title,
    description: d.description,
    salaryMin: Math.round(d.salaryMin * 100),
    salaryMax: Math.round(d.salaryMax * 100),
    currency: d.currency,
    period: d.period,
    location: d.location,
    workMode: d.workMode,
    contract: d.contract,
    skills: toJson(csv(d.skills).slice(0, 12)),
    requirements: toJson(buildRequirements(d)),
    questions: toJson(questions),
    expiresAt: new Date(`${d.expiresAt}T23:59:59Z`),
    ownerId: d.ownerId,
  };
}

async function assertOwnerInOrg(ownerId: string, orgId: string) {
  const owner = await prisma.membership.findUnique({ where: { userId_orgId: { userId: ownerId, orgId } } });
  if (!owner || owner.status !== "ACTIVE") throw invalid("La persona responsable debe ser miembro activo de la empresa.");
}

export async function createJob(actor: Actor | null, input: unknown) {
  const m = primaryMembership(actor);
  if (!(JOB_EDITOR_ROLES as readonly string[]).includes(m.role)) throw forbidden("Tu rol no gestiona ofertas.");
  const d = parseInput(jobInputSchema, input);
  await assertOwnerInOrg(d.ownerId, m.orgId);
  const job = await prisma.job.create({ data: { ...toJobData(d), orgId: m.orgId, status: "DRAFT" } });
  await audit(prisma, { actorId: actor!.userId, action: "job.create", targetType: "Job", targetId: job.id, orgId: m.orgId });
  return job;
}

async function loadOrgJob(actor: Actor | null, jobId: string, editor = false) {
  assertActor(actor);
  const job = await prisma.job.findUnique({ where: { id: jobId }, include: { org: true } });
  if (!job) throw notFound();
  requireOrgAccess(actor, job.orgId, editor ? JOB_EDITOR_ROLES : undefined);
  return job;
}

export async function updateJob(actor: Actor | null, jobId: string, input: unknown) {
  const job = await loadOrgJob(actor, jobId, true);
  if (!["DRAFT", "PAUSED", "REJECTED"].includes(job.status)) throw conflict("Solo se editan ofertas en borrador, pausadas o rechazadas.");
  const d = parseInput(jobInputSchema, input);
  await assertOwnerInOrg(d.ownerId, job.orgId);
  return prisma.job.update({ where: { id: jobId }, data: { ...toJobData(d), status: job.status === "REJECTED" ? "DRAFT" : job.status } });
}

/**
 * Draft → automated review → published (or manual review). Only APPROVED organizations
 * publish; suspended ones never do. Verification of the employer is separate from
 * moderation of each listing.
 */
export async function publishJob(actor: Actor | null, jobId: string) {
  const job = await loadOrgJob(actor, jobId, true);
  if (job.org.kybStatus !== "APPROVED") {
    throw forbidden(
      job.org.kybStatus === "SUSPENDED"
        ? "La organización está suspendida: no puede publicar ofertas."
        : "Solo las empresas verificadas pueden publicar ofertas. Completa la verificación de empresa (KYB).",
    );
  }
  if (!["DRAFT", "PAUSED"].includes(job.status)) throw conflict("Esta oferta no se puede publicar desde su estado actual.");
  if (job.expiresAt.getTime() <= Date.now()) throw invalid("La oferta ha caducado: actualiza la fecha de caducidad.");
  if (job.salaryMin <= 0 || job.salaryMax < job.salaryMin) throw invalid("El rango salarial no es válido.");

  const active = await prisma.job.count({ where: { orgId: job.orgId, status: { in: [...ACTIVE_JOB_STATUSES] }, id: { not: job.id } } });
  const limit = PLAN_LIMITS[job.org.plan].activeJobs;
  if (active >= limit) throw conflict(`Tu plan permite ${limit} oferta(s) activa(s). Pausa o cierra otra, o mejora el plan.`);

  const flagged = detectFeeRequest(`${job.title}\n${job.description}`);
  const status = flagged ? "IN_REVIEW" : "PUBLISHED";
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.job.update({
      where: { id: jobId },
      data: {
        status,
        publishedAt: flagged ? null : new Date(),
        reviewNote: flagged ? "Revisión manual: el texto podría solicitar pagos a candidatos (no permitido)." : "Comprobaciones automáticas superadas.",
      },
    });
    if (flagged) {
      const admins = await tx.user.findMany({ where: { role: "PLATFORM_ADMIN", status: "ACTIVE" } });
      for (const ad of admins) await notify(tx, ad.id, "Oferta en revisión manual", `«${job.title}» necesita moderación.`, "/admin/reports");
    }
    await audit(tx, { actorId: actor!.userId, action: flagged ? "job.review.flagged" : "job.publish", targetType: "Job", targetId: jobId, orgId: job.orgId });
    return u;
  });
  return updated;
}

export async function setJobStatus(actor: Actor | null, jobId: string, next: "PAUSED" | "CLOSED") {
  const job = await loadOrgJob(actor, jobId, true);
  const allowed: Record<string, string[]> = { PAUSED: ["PUBLISHED"], CLOSED: ["PUBLISHED", "PAUSED", "DRAFT", "IN_REVIEW"] };
  if (!allowed[next]!.includes(job.status)) throw conflict("Transición no permitida.");
  const u = await prisma.job.update({ where: { id: jobId }, data: { status: next } });
  await audit(prisma, { actorId: actor!.userId, action: `job.${next.toLowerCase()}`, targetType: "Job", targetId: jobId, orgId: job.orgId });
  return u;
}

/** Lazily expire listings past their expiry date. */
export async function expireJobs(): Promise<number> {
  const r = await prisma.job.updateMany({
    where: { status: { in: ["PUBLISHED", "PAUSED", "IN_REVIEW"] }, expiresAt: { lt: new Date() } },
    data: { status: "EXPIRED" },
  });
  return r.count;
}

// ───────────────────────────── Reads ─────────────────────────────

const filterSchema = z.object({
  q: z.string().trim().max(80).optional(),
  workMode: z.enum(["REMOTE", "HYBRID", "ONSITE"]).optional().or(z.literal("")),
  contract: z.enum(["PERMANENT", "TEMPORARY", "FREELANCE", "INTERNSHIP"]).optional().or(z.literal("")),
  minSalary: z.coerce.number().min(0).optional().or(z.literal("")),
});

export async function listPublicJobs(filters: unknown = {}, viewerId?: string) {
  const f = parseInput(filterSchema, filters);
  await expireJobs();
  const where: Prisma.JobWhereInput = {
    status: "PUBLISHED",
    expiresAt: { gt: new Date() },
    org: { kybStatus: "APPROVED" },
  };
  if (f.workMode) where.workMode = f.workMode;
  if (f.contract) where.contract = f.contract;
  if (typeof f.minSalary === "number" && f.minSalary > 0) where.salaryMax = { gte: Math.round(f.minSalary * 100) };
  if (f.q) where.OR = [{ title: { contains: f.q } }, { description: { contains: f.q } }, { location: { contains: f.q } }];
  const jobs = await prisma.job.findMany({
    where,
    orderBy: { publishedAt: "desc" },
    include: { org: { select: { id: true, legalName: true, kybStatus: true } } },
  });
  let appliedJobIds = new Set<string>();
  if (viewerId) {
    const apps = await prisma.application.findMany({ where: { candidateId: viewerId, activeKey: { not: null } }, select: { jobId: true } });
    appliedJobIds = new Set(apps.map((a) => a.jobId));
  }
  return jobs.map((j) => ({ ...j, applied: appliedJobIds.has(j.id) }));
}

export async function getPublicJob(jobId: string) {
  await expireJobs();
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { org: { select: { id: true, legalName: true, kybStatus: true, domain: true } }, owner: { select: { name: true } } },
  });
  if (!job || job.status !== "PUBLISHED" || job.org.kybStatus !== "APPROVED" || job.expiresAt < new Date()) throw notFound();
  return job;
}

export async function listOrgJobs(actor: Actor | null) {
  const m = primaryMembership(actor);
  await expireJobs();
  const jobs = await prisma.job.findMany({
    where: { orgId: m.orgId },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    include: { owner: { select: { name: true } }, _count: { select: { applications: true } } },
  });
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: m.orgId } });
  const active = jobs.filter((j) => (ACTIVE_JOB_STATUSES as readonly string[]).includes(j.status)).length;
  return { jobs, org, membership: m, active, limit: PLAN_LIMITS[org.plan].activeJobs };
}

export async function getOrgJob(actor: Actor | null, jobId: string) {
  return loadOrgJob(actor, jobId);
}

export async function listOrgMembersForSelect(actor: Actor | null) {
  const m = primaryMembership(actor);
  return prisma.membership.findMany({
    where: { orgId: m.orgId, status: "ACTIVE" },
    include: { user: { select: { id: true, name: true } } },
  });
}

// ───────────────────────────── Moderation ─────────────────────────────

const moderateSchema = z.object({ decision: z.enum(["APPROVE", "REJECT"]), note: z.string().trim().max(500).optional().default("") });

export async function moderateJob(actor: Actor | null, jobId: string, input: unknown) {
  const a = requireRole(actor, "PLATFORM_ADMIN");
  const d = parseInput(moderateSchema, input);
  const job = await prisma.job.findUnique({ where: { id: jobId }, include: { org: true } });
  if (!job) throw notFound();
  if (job.status !== "IN_REVIEW") throw conflict("La oferta no está en revisión.");
  if (d.decision === "APPROVE" && job.org.kybStatus !== "APPROVED") throw conflict("La organización ya no está verificada.");
  if (d.decision === "REJECT" && !d.note) throw invalid("Indica el motivo del rechazo.");
  await prisma.$transaction(async (tx) => {
    await tx.job.update({
      where: { id: jobId },
      data: d.decision === "APPROVE" ? { status: "PUBLISHED", publishedAt: new Date(), reviewNote: d.note || "Aprobada por moderación." } : { status: "REJECTED", reviewNote: d.note },
    });
    await notify(tx, job.ownerId, d.decision === "APPROVE" ? "Oferta publicada tras revisión" : "Oferta rechazada por moderación", d.note || job.title, `/company/jobs`);
    await audit(tx, { actorId: a.userId, action: `job.moderate.${d.decision.toLowerCase()}`, targetType: "Job", targetId: jobId, orgId: job.orgId });
  });
}

export async function listJobsInReview(actor: Actor | null) {
  requireRole(actor, "PLATFORM_ADMIN");
  return prisma.job.findMany({ where: { status: "IN_REVIEW" }, include: { org: { select: { legalName: true } } }, orderBy: { updatedAt: "asc" } });
}

export function jobRequirements(job: { requirements: unknown }): JobRequirement[] {
  return jsonArray<JobRequirement>(job.requirements);
}

export function jobQuestions(job: { questions: unknown }): JobQuestion[] {
  return jsonArray<JobQuestion>(job.questions);
}

export function jobSkills(job: { skills: unknown }): string[] {
  return jsonArray<string>(job.skills);
}
