import { apiRoute } from "@/server/api";
import { disputeCredential } from "@/server/services/credentials";

export const POST = apiRoute<{ id: string }>(
  async ({ actor, params, body }) => {
    const d = await disputeCredential(actor, params.id, body);
    return { id: d.id, credentialId: d.credentialId, status: d.status, createdAt: d.createdAt };
  },
  { status: 201 },
);
