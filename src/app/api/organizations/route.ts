import { apiRoute } from "@/server/api";
import { createOrganization } from "@/server/services/organizations";

export const POST = apiRoute(async ({ actor, body }) => createOrganization(actor, body), { status: 201 });
