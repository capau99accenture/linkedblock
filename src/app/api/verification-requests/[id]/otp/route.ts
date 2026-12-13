import { apiRoute } from "@/server/api";
import { confirmEmailOtp } from "@/server/services/claims";

export const POST = apiRoute<{ id: string }>(async ({ actor, params, body }) => {
  const c = await confirmEmailOtp(actor, params.id, body);
  return { credentialId: c.id, method: c.method, verifiedFields: c.verifiedFields, issuedAt: c.issuedAt, expiresAt: c.expiresAt };
});
