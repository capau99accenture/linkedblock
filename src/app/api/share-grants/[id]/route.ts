import { apiRoute } from "@/server/api";
import { revokeShareGrant } from "@/server/services/sharing";

export const DELETE = apiRoute<{ id: string }>(async ({ actor, params }) => {
  await revokeShareGrant(actor, params.id);
  return { id: params.id, revoked: true };
});
