import { z } from "zod";
import { prisma } from "@/server/db";
import { assertActor, requireOrgAccess, requireRole, type Actor } from "@/server/auth/actor";
import { conflict, invalid, notFound, parseInput } from "@/server/errors";
import { audit, notify, rateLimit } from "@/server/support";

const AUTO_REVIEW_THRESHOLD = 3;

const reportSchema = z.object({
  targetType: z.enum(["JOB", "APPLICATION", "ORGANIZATION"]),
  targetId: z.string().uuid(),
  reason: z.string().trim().min(3, "Selecciona un motivo.").max(120),
  details: z.string().trim().max(1500).optional().default(""),
});

/** Manual abuse reports. Candidates report jobs/organizations; recruiters report applications of their own org. */
export async function createReport(actor: Actor | null, input: unknown) {
  assertActor(actor);
  const d = parseInput(reportSchema, input);
  rateLimit(`report:${actor.userId}`, 5, 10 * 60_000);

  if (d.targetType === "JOB") {
    const job = await prisma.job.findUnique({ where: { id: d.targetId } });
    if (!job || job.status !== "PUBLISHED") throw notFound();
  } else if (d.targetType === "APPLICATION") {
    const app = await prisma.application.findUnique({ where: { id: d.targetId } });
    if (!app) throw notFound();
    requireOrgAccess(actor, app.orgId);
  } else {
    const org = await prisma.organization.findUnique({ where: { id: d.targetId } });
    if (!org) throw notFound();
  }

  const dup = await prisma.report.findFirst({ where: { reporterId: actor.userId, targetType: d.targetType, targetId: d.targetId, status: "OPEN" } });
  if (dup) throw conflict("Ya has denunciado este elemento; está pendiente de revisión.");

  return prisma.$transaction(async (tx) => {
    const r = await tx.report.create({ data: { reporterId: actor.userId, ...d } });
    if (d.targetType === "JOB") {
      const open = await tx.report.count({ where: { targetType: "JOB", targetId: d.targetId, status: "OPEN" } });
      if (open >= AUTO_REVIEW_THRESHOLD) {
        // Several independent reports: take the listing out of circulation until a human reviews it.
        await tx.job.update({ where: { id: d.targetId }, data: { status: "IN_REVIEW", reviewNote: "Retirada temporalmente por varias denuncias; pendiente de moderación." } });
      }
    }
    const admins = await tx.user.findMany({ where: { role: "PLATFORM_ADMIN", status: "ACTIVE" } });
    for (const ad of admins) await notify(tx, ad.id, "Nueva denuncia", `${d.targetType}: ${d.reason}`, "/admin/reports");
    await audit(tx, { actorId: actor.userId, action: "report.create", targetType: d.targetType, targetId: d.targetId });
    return r;
  });
}

export async function listReportsForAdmin(actor: Actor | null) {
  requireRole(actor, "PLATFORM_ADMIN");
  const reports = await prisma.report.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: { reporter: { select: { name: true } } },
  });
  const jobIds = reports.filter((r) => r.targetType === "JOB").map((r) => r.targetId);
  const orgIds = reports.filter((r) => r.targetType === "ORGANIZATION").map((r) => r.targetId);
  const [jobs, orgs] = await Promise.all([
    prisma.job.findMany({ where: { id: { in: jobIds } }, select: { id: true, title: true, status: true, orgId: true, org: { select: { legalName: true, kybStatus: true } } } }),
    prisma.organization.findMany({ where: { id: { in: orgIds } }, select: { id: true, legalName: true, kybStatus: true } }),
  ]);
  const jobMap = new Map(jobs.map((j) => [j.id, j]));
  const orgMap = new Map(orgs.map((o) => [o.id, o]));
  return reports.map((r) => ({ ...r, job: jobMap.get(r.targetId) ?? null, org: orgMap.get(r.targetId) ?? null }));
}

const resolveSchema = z.object({
  action: z.enum(["DISMISS", "PAUSE_JOB", "SUSPEND_ORG"]),
  resolution: z.string().trim().min(3, "Indica la resolución.").max(1000),
});

export async function resolveReport(actor: Actor | null, reportId: string, input: unknown) {
  const a = requireRole(actor, "PLATFORM_ADMIN");
  const d = parseInput(resolveSchema, input);
  const report = await prisma.report.findUnique({ where: { id: reportId } });
  if (!report) throw notFound();
  if (report.status !== "OPEN") throw conflict("La denuncia ya está resuelta.");
  await prisma.$transaction(async (tx) => {
    let orgId: string | null = null;
    if (d.action === "PAUSE_JOB") {
      if (report.targetType !== "JOB") throw invalid("Esta acción solo aplica a ofertas.");
      const job = await tx.job.update({ where: { id: report.targetId }, data: { status: "PAUSED", reviewNote: `Pausada por moderación: ${d.resolution}` } });
      orgId = job.orgId;
      await notify(tx, job.ownerId, "Oferta pausada por moderación", d.resolution, "/company/jobs");
    }
    if (d.action === "SUSPEND_ORG") {
      orgId =
        report.targetType === "ORGANIZATION"
          ? report.targetId
          : report.targetType === "JOB"
            ? (await tx.job.findUniqueOrThrow({ where: { id: report.targetId } })).orgId
            : null;
      if (!orgId) throw invalid("No se puede determinar la organización.");
      await tx.organization.update({ where: { id: orgId }, data: { kybStatus: "SUSPENDED", kybNote: d.resolution, reviewedAt: new Date() } });
      await tx.job.updateMany({ where: { orgId, status: { in: ["PUBLISHED", "IN_REVIEW"] } }, data: { status: "PAUSED", reviewNote: "Pausada automáticamente: organización suspendida." } });
    }
    if (d.action === "DISMISS" && report.targetType === "JOB") {
      // If the job was auto-withdrawn for review and no other report remains, restore it.
      const job = await tx.job.findUnique({ where: { id: report.targetId }, include: { org: true } });
      const others = await tx.report.count({ where: { targetType: "JOB", targetId: report.targetId, status: "OPEN", id: { not: reportId } } });
      if (job && job.status === "IN_REVIEW" && others === 0 && job.org.kybStatus === "APPROVED" && job.reviewNote?.includes("denuncias")) {
        await tx.job.update({ where: { id: job.id }, data: { status: "PUBLISHED", reviewNote: "Restablecida tras moderación." } });
      }
    }
    await tx.report.update({
      where: { id: reportId },
      data: { status: d.action === "DISMISS" ? "DISMISSED" : "ACTION_TAKEN", resolution: d.resolution, resolvedAt: new Date() },
    });
    await notify(tx, report.reporterId, "Tu denuncia ha sido revisada", d.resolution, undefined);
    await audit(tx, { actorId: a.userId, action: `report.${d.action.toLowerCase()}`, targetType: "Report", targetId: reportId, orgId });
  });
}
