import { prisma, type Db } from "@/server/db";
import { forbidden, notFound, unauthenticated } from "@/server/errors";
import { ISSUER_MEMBERSHIP_ROLES } from "@/lib/domain";
import type { KybStatus, MembershipRole, Plan, UserRole } from "@/generated/prisma/enums";

export interface ActorMembership {
  id: string;
  orgId: string;
  role: MembershipRole;
  canIssue: boolean;
  org: { id: string; legalName: string; kybStatus: KybStatus; plan: Plan; domain: string };
}

/** Server-derived identity. Roles and organization IDs never come from the client. */
export interface Actor {
  userId: string;
  role: UserRole;
  name: string;
  email: string;
  identityVerified: boolean;
  /** ACTIVE memberships only. */
  memberships: ActorMembership[];
}

export async function loadActor(userId: string, db: Db = prisma): Promise<Actor | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    include: {
      memberships: {
        where: { status: "ACTIVE" },
        include: { org: { select: { id: true, legalName: true, kybStatus: true, plan: true, domain: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!user || user.status !== "ACTIVE") return null;
  return {
    userId: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    identityVerified: user.identityStatus === "VERIFIED_SIMULATED",
    memberships: user.memberships.map((m) => ({
      id: m.id,
      orgId: m.orgId,
      role: m.role,
      canIssue: m.canIssue,
      org: m.org,
    })),
  };
}

export function assertActor(actor: Actor | null | undefined): asserts actor is Actor {
  if (!actor) throw unauthenticated();
}

export function requireRole(actor: Actor | null | undefined, ...roles: UserRole[]): Actor {
  assertActor(actor);
  if (!roles.includes(actor.role)) throw forbidden();
  return actor;
}

/** Primary (first active) organization of an org member. */
export function primaryMembership(actor: Actor | null | undefined): ActorMembership {
  assertActor(actor);
  const m = actor.memberships[0];
  if (actor.role !== "ORG_MEMBER" || !m) throw forbidden("Esta acción requiere pertenecer a una empresa.");
  return m;
}

/**
 * Tenant check for a resource that belongs to `orgId`. Resources of other tenants are reported
 * as "not found" so that their existence is not disclosed.
 */
export function requireOrgAccess(
  actor: Actor | null | undefined,
  orgId: string,
  roles?: readonly MembershipRole[],
): ActorMembership {
  assertActor(actor);
  const m = actor.memberships.find((x) => x.orgId === orgId);
  if (!m) throw notFound();
  if (roles && !roles.includes(m.role)) throw forbidden("Tu rol en la empresa no permite esta acción.");
  return m;
}

export function canIssueCredentials(m: Pick<ActorMembership, "role" | "canIssue">): boolean {
  return ISSUER_MEMBERSHIP_ROLES.includes(m.role) || m.canIssue;
}

export function isOrgOperational(kyb: KybStatus): boolean {
  return kyb === "APPROVED";
}
