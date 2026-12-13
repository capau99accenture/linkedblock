import { apiRoute } from "@/server/api";
import { getCredentialProof } from "@/server/services/credentials";

export const GET = apiRoute<{ id: string }>(async ({ actor, params }) => getCredentialProof(actor, params.id));
