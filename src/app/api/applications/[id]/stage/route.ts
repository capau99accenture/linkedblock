import { apiRoute } from "@/server/api";
import { changeStage } from "@/server/services/applications";

export const PATCH = apiRoute<{ id: string }>(async ({ actor, params, body }) => {
  const a = await changeStage(actor, params.id, body);
  return { applicationId: a.id, status: a.status };
});
