import { z } from "zod";

export type ErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "VALIDATION"
  | "RATE_LIMITED";

const STATUS: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  VALIDATION: 422,
  RATE_LIMITED: 429,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.details = details;
  }

  get status(): number {
    return STATUS[this.code];
  }
}

export const unauthenticated = (m = "Necesitas iniciar sesión (demo) para continuar.") =>
  new AppError("UNAUTHENTICATED", m);
export const forbidden = (m = "No tienes permiso para realizar esta acción.") => new AppError("FORBIDDEN", m);
export const notFound = (m = "No encontrado o no tienes acceso.") => new AppError("NOT_FOUND", m);
export const conflict = (m: string, details?: Record<string, unknown>) => new AppError("CONFLICT", m, details);
export const invalid = (m: string, details?: Record<string, unknown>) => new AppError("VALIDATION", m, details);

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}

/** Validate untrusted input. Throws a 422 AppError with per-field messages. */
export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".") || "_";
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    throw invalid("Revisa los datos del formulario.", { fieldErrors });
  }
  return result.data;
}
