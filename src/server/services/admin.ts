import { prisma } from "@/server/db";
import { requireRole, type Actor } from "@/server/auth/actor";

export async function getAdminOverview(actor: Actor | null) {
  requireRole(actor, "PLATFORM_ADMIN");
  const [kybPending, reviewsPending, disputesOpen, reportsOpen, jobsInReview, anchorsFailed, privacyOpen, audits] = await Promise.all([
    prisma.organization.count({ where: { kybStatus: { in: ["PENDING", "NEEDS_INFO"] } } }),
    prisma.verificationRequest.count({ where: { method: "DOCUMENT_REVIEW", status: "PENDING" } }),
    prisma.dispute.count({ where: { status: "OPEN" } }),
    prisma.report.count({ where: { status: "OPEN" } }),
    prisma.job.count({ where: { status: "IN_REVIEW" } }),
    prisma.ledgerAnchor.count({ where: { status: "FAILED" } }),
    prisma.privacyRequest.count({ where: { status: { in: ["RECEIVED", "IN_PROGRESS"] } } }),
    prisma.auditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 40 }),
  ]);
  const actorIds = [...new Set(audits.map((a) => a.actorId).filter((x): x is string => Boolean(x)))];
  const actors = await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } });
  const names = new Map(actors.map((a) => [a.id, a.name]));
  return {
    counts: { kybPending, reviewsPending, disputesOpen, reportsOpen, jobsInReview, anchorsFailed, privacyOpen },
    audits: audits.map((a) => ({ ...a, actorName: a.actorId ? (names.get(a.actorId) ?? "—") : "Sistema" })),
  };
}
