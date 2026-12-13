import { apiRoute } from "@/server/api";
import { decideRequest } from "@/server/services/reviews";

export const POST = apiRoute<{ id: string }>(async ({ actor, params, body }) => decideRequest(actor, params.id, body));
