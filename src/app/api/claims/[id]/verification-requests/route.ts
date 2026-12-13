import { apiRoute } from "@/server/api";
import { requestVerification } from "@/server/services/claims";

export const POST = apiRoute<{ id: string }>(
  async ({ actor, params, body }) => {
    const r = await requestVerification(actor, params.id, body);
    // Never echo the OTP hash or its expiry internals.
    return {
      id: r.id,
      claimId: r.claimId,
      method: r.method,
      status: r.status,
      requestedFields: r.requestedFields,
      targetOrgId: r.targetOrgId,
      inviteEmail: r.inviteEmail,
      corporateEmail: r.corporateEmail,
      createdAt: r.createdAt,
    };
  },
  { status: 201 },
);
