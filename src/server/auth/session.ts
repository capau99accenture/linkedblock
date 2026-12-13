import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "node:crypto";
import { loadActor, type Actor } from "./actor";
import { unauthenticated } from "@/server/errors";

/**
 * DEMO session: a signed cookie holding the user id chosen in /demo.
 * This is a role switcher for local demos, NOT a production authentication mechanism.
 */
export const SESSION_COOKIE = "pc_demo_session";

function secret(): string {
  return process.env.SESSION_SECRET || "proofcareer-demo-insecure-fallback-secret";
}

function mac(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

export function encodeSession(userId: string): string {
  return `${userId}.${mac(userId)}`;
}

export function decodeSession(raw: string | undefined): string | null {
  if (!raw) return null;
  const idx = raw.lastIndexOf(".");
  if (idx <= 0) return null;
  const userId = raw.slice(0, idx);
  const sig = Buffer.from(raw.slice(idx + 1));
  const expected = Buffer.from(mac(userId));
  if (sig.length !== expected.length || !timingSafeEqual(sig, expected)) return null;
  return userId;
}

export async function getActor(): Promise<Actor | null> {
  const store = await cookies();
  const userId = decodeSession(store.get(SESSION_COOKIE)?.value);
  return userId ? loadActor(userId) : null;
}

export async function requireActor(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) throw unauthenticated();
  return actor;
}

export async function setSessionUser(userId: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, encodeSession(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export function homeFor(actor: Actor | null): string {
  if (!actor) return "/demo";
  switch (actor.role) {
    case "CANDIDATE":
      return "/app";
    case "ORG_MEMBER":
      return "/company";
    case "REVIEWER":
      return "/admin/reviews";
    case "PLATFORM_ADMIN":
      return "/admin";
  }
}
