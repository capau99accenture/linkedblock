import { apiRoute } from "@/server/api";
import { decideOrganization } from "@/server/services/organizations";

export const POST = apiRoute<{ id: string }>(async ({ actor, params, body }) => decideOrganization(actor, params.id, body));
