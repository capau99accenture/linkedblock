import { apiRoute } from "@/server/api";
import { createReport } from "@/server/services/reports";

export const POST = apiRoute(
  async ({ actor, body }) => {
    const r = await createReport(actor, body);
    return { id: r.id, status: r.status, targetType: r.targetType, targetId: r.targetId };
  },
  { status: 201 },
);
