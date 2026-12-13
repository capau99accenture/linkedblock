import { apiRoute } from "@/server/api";
import { createPrivacyRequest } from "@/server/services/privacy";

export const POST = apiRoute(async ({ actor, body }) => createPrivacyRequest(actor, body), { status: 201 });
