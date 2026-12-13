import { notFound, redirect } from "next/navigation";
import { isAppError } from "@/server/errors";

export type Guarded<T> = { data: T; denied?: undefined } | { data?: undefined; denied: { message: string; code: 403 } };

/**
 * Runs a server-side read for a page: 404 → notFound(), 401 → /demo, 403 → `denied`
 * (render <AccessDenied/>). Authorization always lives in the service layer.
 */
export async function guarded<T>(fn: () => Promise<T>): Promise<Guarded<T>> {
  try {
    return { data: await fn() };
  } catch (e) {
    if (isAppError(e)) {
      if (e.code === "NOT_FOUND") notFound();
      if (e.code === "UNAUTHENTICATED") redirect("/demo");
      if (e.code === "FORBIDDEN") return { denied: { message: e.message, code: 403 } };
    }
    throw e;
  }
}
