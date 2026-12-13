"use server";

import { redirect } from "next/navigation";
import { clearSession, homeFor, setSessionUser } from "@/server/auth/session";
import { loadActor } from "@/server/auth/actor";
import { createDemoAccount, getDemoUser, resetDemoData } from "@/server/services/demo";
import { runAction, safeNext, str } from "./run";
import type { ActionState } from "@/lib/action-state";

/** DEMO role switch — clearly labelled, never a production login. */
export async function loginAsAction(userId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const next = safeNext(fd);
  let target = "/demo";
  const res = await runAction(async () => {
    const user = await getDemoUser(userId);
    await setSessionUser(user.id);
    target = next ? next : homeFor(await loadActor(user.id));
  });
  if (res?.ok) redirect(target);
  return res;
}

export async function logoutAction(_: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  await clearSession();
  redirect("/demo");
}

export async function resetDemoAction(_: ActionState, fd: FormData): Promise<ActionState> {
  if (str(fd, "confirmText").trim().toUpperCase() !== "RESTABLECER") {
    return { ok: false, message: "Escribe RESTABLECER para confirmar." };
  }
  const res = await runAction(async () => {
    await resetDemoData();
    await clearSession();
  });
  if (res?.ok) redirect("/demo?restablecida=1");
  return res;
}

export async function createAccountAction(kind: "CANDIDATE" | "COMPANY", _: ActionState, fd: FormData): Promise<ActionState> {
  const res = await runAction(async () => {
    const user = await createDemoAccount({ name: str(fd, "name"), email: str(fd, "email"), kind });
    await setSessionUser(user.id);
  });
  if (res?.ok) redirect(kind === "CANDIDATE" ? "/onboarding/candidate?paso=2" : "/onboarding/company?paso=2");
  return res;
}
