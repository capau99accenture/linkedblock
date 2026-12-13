import { NextResponse } from "next/server";
import { apiRoute } from "@/server/api";
import { resolveShareToken } from "@/server/services/sharing";

const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" };

/** Machine-readable verification for relying parties holding a consent-controlled share link. */
export const GET = apiRoute<{ token: string }>(async ({ params }) => {
  const view = await resolveShareToken(params.token);
  if (view.state === "not_found") {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Enlace no encontrado.", details: null } }, { status: 404, headers });
  }
  if (view.state === "revoked") {
    return NextResponse.json({ error: { code: "GONE", message: "El titular ha revocado este enlace.", details: { state: "revoked" } } }, { status: 410, headers });
  }
  if (view.state === "expired") {
    return NextResponse.json(
      { error: { code: "GONE", message: "El enlace ha caducado.", details: { state: "expired", expiredAt: view.expiredAt } } },
      { status: 410, headers },
    );
  }
  return NextResponse.json(
    {
      demo: true,
      notice: "Datos ficticios. Libro mayor simulado. La integridad no demuestra la veracidad del contenido.",
      label: view.label,
      expiresAt: view.expiresAt,
      holder: view.holder,
      credentials: view.credentials,
    },
    { status: 200, headers },
  );
});
