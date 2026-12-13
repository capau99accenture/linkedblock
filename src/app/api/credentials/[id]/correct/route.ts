import { apiRoute } from "@/server/api";
import { correctCredential } from "@/server/services/credentials";

export const POST = apiRoute<{ id: string }>(
  async ({ actor, params, body }) => {
    const c = await correctCredential(actor, params.id, body);
    return { credentialId: c.id, version: c.version, supersedes: params.id, status: c.status, verifiedFields: c.verifiedFields };
  },
  { status: 201 },
);
