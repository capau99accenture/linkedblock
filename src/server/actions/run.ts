import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { isAppError } from "@/server/errors";
import type { ActionState } from "@/lib/action-state";

type Result = void | string | { message?: string; data?: Record<string, unknown> };

/**
 * Runs a mutation for a Server Action and turns domain errors into form state.
 * Redirects (and other Next.js control-flow errors) are re-thrown untouched.
 */
export async function runAction(fn: () => Promise<Result>): Promise<ActionState> {
  try {
    const r = await fn();
    revalidatePath("/", "layout");
    if (typeof r === "string") return { ok: true, message: r };
    return { ok: true, message: r?.message ?? "Cambios guardados.", data: r?.data };
  } catch (e) {
    unstable_rethrow(e);
    if (isAppError(e)) {
      return {
        ok: false,
        message: e.message,
        fieldErrors: (e.details?.fieldErrors as Record<string, string> | undefined) ?? undefined,
        data: e.details ? Object.fromEntries(Object.entries(e.details).filter(([k]) => k !== "fieldErrors")) : undefined,
      };
    }
    console.error("[action] unexpected error", e instanceof Error ? e.message : e);
    return { ok: false, message: "Se ha producido un error inesperado. Inténtalo de nuevo." };
  }
}

export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

export function strs(fd: FormData, key: string): string[] {
  return fd.getAll(key).filter((v): v is string => typeof v === "string" && v.length > 0);
}

export function bool(fd: FormData, key: string): boolean {
  const v = fd.get(key);
  return v === "on" || v === "true" || v === "1";
}

export function optStr(fd: FormData, key: string): string | undefined {
  const v = str(fd, key).trim();
  return v === "" ? undefined : v;
}

/** A post-action redirect target from the form, restricted to same-site relative paths. */
export function safeNext(fd: FormData): string | undefined {
  const v = str(fd, "next").trim();
  return /^\/(?![\/\\])/.test(v) ? v : undefined;
}
