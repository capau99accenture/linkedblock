import { NextResponse } from "next/server";
import { getActor } from "@/server/auth/session";
import type { Actor } from "@/server/auth/actor";
import { AppError, isAppError } from "@/server/errors";

export interface ApiContext<P> {
  req: Request;
  actor: Actor | null;
  params: P;
  body: unknown;
}

type Handler<P> = (ctx: ApiContext<P>) => Promise<unknown>;

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF protection for state-changing requests:
 * - if the browser sends `Origin`, it must match the request host;
 * - without `Origin`, a custom header (`x-requested-with: proofcareer`) is required, which a
 *   cross-site page cannot send without a CORS preflight.
 */
function assertSameOrigin(req: Request): void {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin) {
    let originHost: string | null = null;
    try {
      originHost = new URL(origin).host;
    } catch {
      originHost = null;
    }
    if (!host || originHost !== host) {
      throw new AppError("FORBIDDEN", "Origen de la petición no permitido (protección CSRF).");
    }
    return;
  }
  if (req.headers.get("x-requested-with")?.toLowerCase() !== "proofcareer") {
    throw new AppError("FORBIDDEN", "Falta la cabecera x-requested-with: proofcareer (protección CSRF).");
  }
}

async function readBody(req: Request): Promise<unknown> {
  if (SAFE_METHODS.has(req.method) || req.method === "DELETE") return undefined;
  const text = await req.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AppError("VALIDATION", "El cuerpo de la petición no es JSON válido.");
  }
}

export function errorResponse(e: unknown): NextResponse {
  if (isAppError(e)) {
    return NextResponse.json(
      { error: { code: e.code, message: e.message, details: e.details ?? null } },
      { status: e.status, headers: { "Cache-Control": "no-store" } },
    );
  }
  console.error("[api] unexpected error", e instanceof Error ? e.message : String(e));
  return NextResponse.json(
    { error: { code: "INTERNAL", message: "Error interno inesperado.", details: null } },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Wraps a route handler: CSRF check, safe JSON parsing, server-derived actor, awaited params
 * and AppError → HTTP status mapping. The handler may return a NextResponse to fully control
 * the response; anything else is serialized as JSON with `opts.status` (default 200).
 */
export function apiRoute<P = Record<string, never>>(handler: Handler<P>, opts: { status?: number } = {}) {
  return async (req: Request, ctx: { params: Promise<P> }): Promise<NextResponse> => {
    try {
      if (!SAFE_METHODS.has(req.method)) assertSameOrigin(req);
      const body = await readBody(req);
      const actor = await getActor();
      const params = ctx?.params ? await ctx.params : ({} as P);
      const result = await handler({ req, actor, params, body });
      if (result instanceof NextResponse) return result;
      return NextResponse.json(result ?? { ok: true }, {
        status: opts.status ?? 200,
        headers: { "Cache-Control": "no-store" },
      });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** Base URL for links shown to users (configured, or derived from the request). */
export function baseUrl(req: Request): string {
  const configured = process.env.APP_BASE_URL;
  if (configured) return configured.replace(/\/$/, "");
  return new URL(req.url).origin;
}
