import { apiRoute } from "@/server/api";
import { getLedger } from "@/server/ledger";

export const GET = apiRoute(async () => ({ ok: true, demo: true, ledger: await getLedger().health() }));
