import { expect } from "vitest";
import { prisma } from "@/server/db";
import { loadActor, type Actor } from "@/server/auth/actor";
import { AppError } from "@/server/errors";
import { seedDemo } from "@/server/seed";
import { resetRateLimits } from "@/server/support";

export const EMAILS = {
  alejandro: "alejandro.martinez@demo.test",
  lucia: "lucia.torres@demo.test",
  sergio: "sergio.navarro@demo.test",
  elena: "elena.castro@demo.test",
  pablo: "pablo.herrera@demo.test",
  laura: "laura.gomez@novatech.example",
  raul: "raul.sanchez@novatech.example",
  marta: "marta.vidal@novatech.example",
  diego: "diego.romero@cloudstack.example",
  irene: "irene.prieto@cloudstack.example",
  oscar: "oscar.molina@digitalsystems.example",
  nuria: "nuria.blanco@proofcareer.test",
  hugo: "hugo.ramos@proofcareer.test",
  sofia: "sofia.herrera@proofcareer.test",
} as const;

export async function resetDemo() {
  resetRateLimits();
  await seedDemo(prisma);
}

export async function actor(key: keyof typeof EMAILS): Promise<Actor> {
  const user = await prisma.user.findUniqueOrThrow({ where: { email: EMAILS[key] } });
  const a = await loadActor(user.id);
  if (!a) throw new Error(`Actor ${key} not active`);
  return a;
}

export async function orgId(domain: string) {
  return (await prisma.organization.findFirstOrThrow({ where: { domain } })).id;
}

export async function jobId(title: string) {
  return (await prisma.job.findFirstOrThrow({ where: { title } })).id;
}

/** Asserts that a promise rejects with an AppError of the given HTTP status. */
export async function expectStatus(p: Promise<unknown>, status: number) {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    expect((e as AppError).status).toBe(status);
    return e as AppError;
  }
  throw new Error(`Expected rejection with status ${status}, but it resolved`);
}

export function isoDaysFromNow(days: number) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}
