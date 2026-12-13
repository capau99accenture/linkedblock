import { apiRoute } from "@/server/api";
import { revokeCredential } from "@/server/services/credentials";

export const POST = apiRoute<{ id: string }>(async ({ actor, params, body }) => {
  await revokeCredential(actor, params.id, body);
  return { ok: true, credentialId: params.id, status: "REVOKED" };
});
