import { apiRoute } from "@/server/api";
import { createClaim } from "@/server/services/claims";

export const POST = apiRoute(async ({ actor, body }) => createClaim(actor, body), { status: 201 });
