import { NextResponse } from "next/server";
import { apiRoute } from "@/server/api";
import { exportMyData } from "@/server/services/privacy";

/** Portability / access export as a downloadable JSON file. */
export const GET = apiRoute(async ({ actor }) => {
  const data = await exportMyData(actor);
  return new NextResponse(JSON.stringify(data, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="proofcareer-export.json"',
      "Cache-Control": "no-store",
    },
  });
});
