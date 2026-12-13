import { z } from "zod";
import { prisma } from "@/server/db";
import { parseInput, conflict, notFound } from "@/server/errors";
import { audit } from "@/server/support";
import { toJson } from "@/server/json";
import { seedDemo } from "@/server/seed";
import { SYSTEM_USER_EMAIL } from "./credentials";

/** Users offered in the visibly-labelled DEMO role switch. Never a production auth mechanism. */
export async function listDemoUsers() {
  return prisma.user.findMany({
    where: { isDemo: true, status: "ACTIVE", email: { not: SYSTEM_USER_EMAIL } },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    include: {
      profile: { select: { headline: true, visibility: true } },
      memberships: { include: { org: { select: { legalName: true, kybStatus: true } } } },
    },
  });
}

export async function getDemoUser(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.isDemo || user.status !== "ACTIVE" || user.email === SYSTEM_USER_EMAIL) throw notFound();
  return user;
}

const accountSchema = z.object({
  name: z.string().trim().min(3, "Indica un nombre ficticio.").max(80),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[^\s@]+@([a-z0-9-]+\.)+(example|test)$/, "Usa un correo ficticio (.example o .test); no introduzcas datos reales."),
  kind: z.enum(["CANDIDATE", "COMPANY"]),
});

export async function createDemoAccount(input: unknown) {
  const d = parseInput(accountSchema, input);
  const exists = await prisma.user.findUnique({ where: { email: d.email } });
  if (exists) throw conflict("Ya existe una cuenta demo con ese correo.");
  const user = await prisma.user.create({
    data: {
      email: d.email,
      name: d.name,
      role: d.kind === "CANDIDATE" ? "CANDIDATE" : "ORG_MEMBER",
      ...(d.kind === "CANDIDATE"
        ? {
            profile: {
              create: {
                displayName: d.name,
                skills: toJson([]),
                languages: toJson([]),
                preferences: toJson({ workModes: [] }),
              },
            },
          }
        : {}),
    },
  });
  await audit(prisma, { actorId: user.id, action: "demo.account.create", targetType: "User", targetId: user.id, metadata: { kind: d.kind } });
  return user;
}

export async function listDemoInbox(take = 25) {
  return prisma.outbox.findMany({ where: { type: "EMAIL" }, orderBy: { createdAt: "desc" }, take });
}

/** Ids used by the "security walkthrough" links on /demo. */
export async function getSecurityDemoTargets() {
  const [cloudJob, pendingOrg, pendingJob] = await Promise.all([
    prisma.job.findFirst({ where: { org: { legalName: "CloudStack Labs" }, status: "PUBLISHED" }, orderBy: { createdAt: "asc" } }),
    prisma.organization.findFirst({ where: { legalName: "Digital Systems" } }),
    prisma.job.findFirst({ where: { org: { legalName: "Digital Systems" } } }),
  ]);
  return { cloudJobId: cloudJob?.id ?? null, pendingOrgId: pendingOrg?.id ?? null, pendingJobId: pendingJob?.id ?? null };
}

export async function resetDemoData() {
  await seedDemo(prisma);
}
