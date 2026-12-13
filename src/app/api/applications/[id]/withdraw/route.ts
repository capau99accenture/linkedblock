import { apiRoute } from "@/server/api";
import { withdrawApplication } from "@/server/services/applications";

export const POST = apiRoute<{ id: string }>(async ({ actor, params }) => {
  await withdrawApplication(actor, params.id);
  return { applicationId: params.id, status: "WITHDRAWN" };
});
