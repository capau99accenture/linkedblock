import type { Db } from "@/server/db";
import { toJson } from "@/server/json";
import { AppError } from "@/server/errors";

// ───────────── Audit log (non-sensitive metadata only) ─────────────

const FORBIDDEN_AUDIT_KEYS = /otp|nonce|signedpayload|signature|evidence|objectref|secret|token|password/i;

export async function audit(
  db: Db,
  e: {
    actorId: string | null;
    action: string;
    targetType: string;
    targetId?: string | null;
    orgId?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const metadata = e.metadata
    ? Object.fromEntries(Object.entries(e.metadata).filter(([k]) => !FORBIDDEN_AUDIT_KEYS.test(k)))
    : undefined;
  await db.auditEvent.create({
    data: {
      actorId: e.actorId,
      action: e.action,
      targetType: e.targetType,
      targetId: e.targetId ?? null,
      orgId: e.orgId ?? null,
      metadata: metadata ? toJson(metadata) : undefined,
    },
  });
}

// ───────────── Notifications ─────────────

export async function notify(db: Db, userId: string, title: string, body: string, link?: string): Promise<void> {
  await db.notification.create({ data: { userId, title, body, link } });
}

// ───────────── Mock outbox (simulated e-mail, never really sent) ─────────────

export async function enqueueEmail(
  db: Db,
  e: { to: string; subject: string; body: string; idempotencyKey?: string },
): Promise<void> {
  if (e.idempotencyKey) {
    const existing = await db.outbox.findUnique({ where: { idempotencyKey: e.idempotencyKey } });
    if (existing) return;
  }
  await db.outbox.create({
    data: {
      type: "EMAIL",
      toAddress: e.to,
      subject: e.subject,
      body: e.body,
      // "Delivered" instantly to the simulated inbox shown in /demo.
      status: "SENT",
      processedAt: new Date(),
      idempotencyKey: e.idempotencyKey,
    },
  });
}

// ───────────── In-memory rate limiting (demo; production needs a shared store) ─────────────

const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): void {
  if (process.env.DISABLE_RATE_LIMIT === "1") return;
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  b.count += 1;
  if (b.count > limit) {
    throw new AppError("RATE_LIMITED", "Demasiadas solicitudes seguidas. Espera un momento e inténtalo de nuevo.");
  }
}

export function resetRateLimits(): void {
  buckets.clear();
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 24 * 60 * 60 * 1000);
}
