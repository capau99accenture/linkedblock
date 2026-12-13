import { apiRoute, baseUrl } from "@/server/api";
import { createShareGrant } from "@/server/services/sharing";

/** The raw token appears only in this response; only its hash is stored. */
export const POST = apiRoute(
  async ({ req, actor, body }) => {
    const r = await createShareGrant(actor, body);
    return { id: r.grant.id, url: `${baseUrl(req)}${r.path}`, expiresAt: r.grant.expiresAt };
  },
  { status: 201 },
);
