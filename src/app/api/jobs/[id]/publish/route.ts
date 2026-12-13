import { apiRoute } from "@/server/api";
import { publishJob } from "@/server/services/jobs";

export const POST = apiRoute<{ id: string }>(async ({ actor, params }) => {
  const j = await publishJob(actor, params.id);
  return { id: j.id, status: j.status, publishedAt: j.publishedAt, reviewNote: j.reviewNote };
});
