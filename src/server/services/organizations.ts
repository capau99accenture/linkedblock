import { z } from "zod";
import { prisma } from "@/server/db";
import { assertActor, primaryMembership, requireRole, type Actor } from "@/server/auth/actor";
import { conflict, forbidden, invalid, notFound, parseInput } from "@/server/errors";
import { audit, enqueueEmail, notify } from "@/server/support";
import { PLAN_LIMITS } from "@/lib/domain";
import { MEMBERSHIP_ROLE_LABEL } from "@/lib/labels";

const FICTIONAL_DOMAIN = /^([a-z0-9-]+\.)+(example|test)$/;
const FICTIONAL_EMAIL = /^[^\s@]+@([a-z0-9-]+\.)+(example|test)$/i;

const orgSchema = z
  .object({
    legalName: z.string().trim().min(2, "Indica la razón social.").max(160),
    country: z.string().trim().length(2, "Usa el código de país ISO de 2 letras (p. ej. ES).").toUpperCase(),
    registrationId: z.string().trim().min(4, "Indica el identificador registral (ficticio en la demo).").max(40).toUpperCase(),
    domain: z
      .string()
      .trim()
      .toLowerCase()
      .regex(FICTIONAL_DOMAIN, "En la demo solo se admiten dominios ficticios (.example o .test)."),
    representativeName: z.string().trim().min(3, "Indica la persona representante.").max(120),
    representativeEmail: z.string().trim().toLowerCase().regex(FICTIONAL_EMAIL, "Correo ficticio requerido (.example o .test)."),
  })
  .refine((d) => d.representativeEmail.endsWith(`@${d.domain}`), {
    message: "El correo de la persona representante debe pertenecer al dominio de la empresa.",
    path: ["representativeEmail"],
  });

/** Employer onboarding: the creator becomes EMPLOYER_ADMIN of a PENDING organization. */
export async function createOrganization(actor: Actor | null, input: unknown) {
  const a = requireRole(actor, "ORG_MEMBER");
  if (a.memberships.length > 0) throw conflict("Tu cuenta ya pertenece a una organización.");
  const data = parseInput(orgSchema, input);
  const dup = await prisma.organization.findUnique({
    where: { country_registrationId: { country: data.country, registrationId: data.registrationId } },
  });
  if (dup) throw conflict("Ya existe una organización con ese identificador registral.");
  const org = await prisma.$transaction(async (tx) => {
    const o = await tx.organization.create({ data: { ...data, kybStatus: "PENDING", plan: "FREE" } });
    await tx.membership.create({ data: { userId: a.userId, orgId: o.id, role: "EMPLOYER_ADMIN", status: "ACTIVE" } });
    const admins = await tx.user.findMany({ where: { role: "PLATFORM_ADMIN", status: "ACTIVE" } });
    for (const ad of admins) await notify(tx, ad.id, "Nueva solicitud KYB", `${o.legalName} solicita verificación de empresa.`, "/admin/organizations");
    await audit(tx, { actorId: a.userId, action: "organization.create", targetType: "Organization", targetId: o.id, orgId: o.id });
    return o;
  });
  return org;
}

const kybUpdateSchema = z.object({
  representativeName: z.string().trim().min(3).max(120),
  note: z.string().trim().max(500).optional().default(""),
});

/** Employer answers a NEEDS_INFO request and sends the KYB back to review. */
export async function resubmitKyb(actor: Actor | null, input: unknown) {
  const m = primaryMembership(actor);
  if (m.role !== "EMPLOYER_ADMIN") throw forbidden("Solo la administración de la empresa gestiona la verificación.");
  const data = parseInput(kybUpdateSchema, input);
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: m.orgId } });
  if (!["NEEDS_INFO", "REJECTED"].includes(org.kybStatus)) throw conflict("La verificación no está esperando información.");
  await prisma.organization.update({
    where: { id: org.id },
    data: { representativeName: data.representativeName, kybStatus: "PENDING", kybNote: data.note ? `Respuesta de la empresa: ${data.note}` : null },
  });
  await audit(prisma, { actorId: actor!.userId, action: "organization.kyb.resubmit", targetType: "Organization", targetId: org.id, orgId: org.id });
}

const decisionSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT", "NEEDS_INFO", "SUSPEND", "REINSTATE"]),
  note: z.string().trim().max(500).optional().default(""),
});

export async function decideOrganization(actor: Actor | null, orgId: string, input: unknown) {
  const a = requireRole(actor, "PLATFORM_ADMIN");
  const data = parseInput(decisionSchema, input);
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!org) throw notFound();

  const transitions: Record<string, string[]> = {
    APPROVE: ["PENDING", "NEEDS_INFO"],
    REJECT: ["PENDING", "NEEDS_INFO"],
    NEEDS_INFO: ["PENDING"],
    SUSPEND: ["APPROVED"],
    REINSTATE: ["SUSPENDED"],
  };
  if (!transitions[data.decision]!.includes(org.kybStatus)) {
    throw conflict("Transición no permitida desde el estado actual de la organización.");
  }
  if (["REJECT", "NEEDS_INFO", "SUSPEND"].includes(data.decision) && !data.note) {
    throw invalid("Indica el motivo para la empresa.");
  }
  const nextStatus =
    data.decision === "APPROVE" || data.decision === "REINSTATE"
      ? "APPROVED"
      : data.decision === "REJECT"
        ? "REJECTED"
        : data.decision === "NEEDS_INFO"
          ? "NEEDS_INFO"
          : "SUSPENDED";

  const linked = await prisma.$transaction(async (tx) => {
    await tx.organization.update({
      where: { id: orgId },
      data: { kybStatus: nextStatus, kybNote: data.note || null, reviewedAt: new Date() },
    });
    let linkedCount = 0;
    if (nextStatus === "APPROVED") {
      // Organic growth: pending invitations addressed to this domain now reach the employer.
      const waiting = await tx.verificationRequest.findMany({ where: { status: "AWAITING_EMPLOYER" } });
      for (const r of waiting) {
        if (r.inviteEmail?.endsWith(`@${org.domain}`)) {
          await tx.verificationRequest.update({ where: { id: r.id }, data: { status: "PENDING", targetOrgId: orgId } });
          await notify(tx, r.subjectId, "La empresa ya puede acreditar tu experiencia", `${org.legalName} se ha registrado y verificado. Tu solicitud está en su bandeja.`, "/app/credentials");
          linkedCount++;
        }
      }
    }
    if (nextStatus === "SUSPENDED") {
      // Suspended organizations cannot publish: live listings are paused.
      await tx.job.updateMany({
        where: { orgId, status: { in: ["PUBLISHED", "IN_REVIEW"] } },
        data: { status: "PAUSED", reviewNote: "Pausada automáticamente: organización suspendida." },
      });
    }
    const members = await tx.membership.findMany({ where: { orgId, status: "ACTIVE" } });
    for (const m of members) {
      await notify(tx, m.userId, "Estado de verificación de empresa actualizado", `Nuevo estado: ${nextStatus}${data.note ? ` — ${data.note}` : ""}`, "/company/verification");
    }
    await audit(tx, { actorId: a.userId, action: `organization.kyb.${data.decision.toLowerCase()}`, targetType: "Organization", targetId: orgId, orgId, metadata: { linkedRequests: linkedCount } });
    return linkedCount;
  });
  return { status: nextStatus, linkedRequests: linked };
}

export async function listOrganizationsForAdmin(actor: Actor | null) {
  requireRole(actor, "PLATFORM_ADMIN");
  return prisma.organization.findMany({
    orderBy: [{ kybStatus: "asc" }, { createdAt: "desc" }],
    include: { _count: { select: { memberships: true, jobs: true, credentials: true } } },
  });
}

export async function getMyOrganization(actor: Actor | null) {
  assertActor(actor);
  const m = primaryMembership(actor);
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: m.orgId } });
  return { org, membership: m };
}

/** Pending invitations for a user that has no active membership yet. */
export async function listMyInvitations(actor: Actor | null) {
  assertActor(actor);
  return prisma.membership.findMany({
    where: { userId: actor.userId, status: "INVITED" },
    include: { org: { select: { legalName: true, kybStatus: true } } },
  });
}

export async function acceptInvitation(actor: Actor | null, membershipId: string) {
  assertActor(actor);
  const m = await prisma.membership.findUnique({ where: { id: membershipId } });
  if (!m || m.userId !== actor.userId) throw notFound();
  if (m.status !== "INVITED") throw conflict("La invitación ya no está pendiente.");
  if (actor.memberships.length > 0) throw conflict("En la demo cada persona pertenece a una sola organización.");
  await prisma.membership.update({ where: { id: membershipId }, data: { status: "ACTIVE" } });
  await audit(prisma, { actorId: actor.userId, action: "membership.accept", targetType: "Membership", targetId: membershipId, orgId: m.orgId });
}

// ───────────────────────────── Team ─────────────────────────────

export async function listTeam(actor: Actor | null) {
  const m = primaryMembership(actor);
  const [org, members] = await Promise.all([
    prisma.organization.findUniqueOrThrow({ where: { id: m.orgId } }),
    prisma.membership.findMany({
      where: { orgId: m.orgId },
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      include: { user: { select: { id: true, name: true, email: true } } },
    }),
  ]);
  return { org, members, me: m };
}

const inviteSchema = z.object({
  name: z.string().trim().min(3, "Indica el nombre.").max(120),
  email: z.string().trim().toLowerCase().regex(FICTIONAL_EMAIL, "Correo ficticio requerido (.example o .test)."),
  role: z.enum(["EMPLOYER_ADMIN", "HR_ISSUER", "RECRUITER"]),
});

async function countRecruiters(orgId: string) {
  return prisma.membership.count({ where: { orgId, role: "RECRUITER", status: { in: ["ACTIVE", "INVITED"] } } });
}

export async function inviteMember(actor: Actor | null, input: unknown) {
  const m = primaryMembership(actor);
  if (m.role !== "EMPLOYER_ADMIN") throw forbidden("Solo la administración de la empresa gestiona el equipo.");
  const data = parseInput(inviteSchema, input);
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: m.orgId } });
  if (!data.email.endsWith(`@${org.domain}`)) throw invalid(`El correo debe pertenecer al dominio ${org.domain}.`);
  if (data.role === "RECRUITER" && (await countRecruiters(org.id)) >= PLAN_LIMITS[org.plan].recruiters) {
    throw conflict(`Tu plan permite ${PLAN_LIMITS[org.plan].recruiters} recruiter(s). Mejora el plan para invitar más.`);
  }
  const existing = await prisma.user.findUnique({ where: { email: data.email } });
  if (existing && existing.role !== "ORG_MEMBER") throw conflict("Ese correo pertenece a otro tipo de cuenta.");
  return prisma.$transaction(async (tx) => {
    const user = existing ?? (await tx.user.create({ data: { email: data.email, name: data.name, role: "ORG_MEMBER" } }));
    const already = await tx.membership.findUnique({ where: { userId_orgId: { userId: user.id, orgId: org.id } } });
    if (already && already.status !== "REVOKED") throw conflict("Esa persona ya forma parte del equipo o tiene una invitación pendiente.");
    const membership = already
      ? await tx.membership.update({ where: { id: already.id }, data: { role: data.role, status: "INVITED", canIssue: false } })
      : await tx.membership.create({ data: { userId: user.id, orgId: org.id, role: data.role, status: "INVITED" } });
    await enqueueEmail(tx, {
      to: data.email,
      subject: `[DEMO] Invitación a ${org.legalName} en ProofCareer`,
      body: `Has sido invitado/a como ${MEMBERSHIP_ROLE_LABEL[data.role]}. Acepta la invitación desde /demo entrando como ${data.name}.\n\nCorreo simulado.`,
    });
    await audit(tx, { actorId: actor!.userId, action: "membership.invite", targetType: "Membership", targetId: membership.id, orgId: org.id, metadata: { role: data.role } });
    return membership;
  });
}

const memberUpdateSchema = z.object({
  role: z.enum(["EMPLOYER_ADMIN", "HR_ISSUER", "RECRUITER"]).optional(),
  canIssue: z.boolean().optional(),
  revoke: z.boolean().optional(),
});

export async function updateMember(actor: Actor | null, membershipId: string, input: unknown) {
  const me = primaryMembership(actor);
  if (me.role !== "EMPLOYER_ADMIN") throw forbidden("Solo la administración de la empresa gestiona el equipo.");
  const data = parseInput(memberUpdateSchema, input);
  const target = await prisma.membership.findUnique({ where: { id: membershipId } });
  if (!target || target.orgId !== me.orgId) throw notFound();
  if (target.id === me.id && (data.revoke || (data.role && data.role !== "EMPLOYER_ADMIN"))) {
    throw conflict("No puedes retirarte a ti mismo/a la administración.");
  }
  if (data.role === "RECRUITER" && target.role !== "RECRUITER") {
    const org = await prisma.organization.findUniqueOrThrow({ where: { id: me.orgId } });
    if ((await countRecruiters(org.id)) >= PLAN_LIMITS[org.plan].recruiters) {
      throw conflict("Has alcanzado el número de recruiters de tu plan.");
    }
  }
  const updated = await prisma.membership.update({
    where: { id: membershipId },
    data: {
      ...(data.role ? { role: data.role } : {}),
      ...(data.canIssue !== undefined ? { canIssue: data.canIssue } : {}),
      ...(data.revoke ? { status: "REVOKED" } : {}),
    },
  });
  await audit(prisma, {
    actorId: actor!.userId,
    action: data.revoke ? "membership.revoke" : "membership.update",
    targetType: "Membership",
    targetId: membershipId,
    orgId: me.orgId,
    metadata: { role: data.role, canIssue: data.canIssue },
  });
  return updated;
}

export async function listApprovedEmployers() {
  return prisma.organization.findMany({
    where: { kybStatus: "APPROVED" },
    select: { id: true, legalName: true, domain: true },
    orderBy: { legalName: "asc" },
  });
}
