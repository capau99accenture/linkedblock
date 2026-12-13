import { prisma, type Db } from "@/server/db";
import { MockLedger } from "./mock-ledger";
import type { LedgerPort } from "./port";

/**
 * Ledger adapter selection. Only the mock adapter is part of the core demo.
 * A Besu/QBFT adapter is described in contracts/README.md and is intentionally not wired here.
 */
export function getLedger(db: Db = prisma): LedgerPort & { findByRoot?: MockLedger["findByRoot"] } {
  const adapter = process.env.LEDGER_ADAPTER ?? "mock";
  if (adapter !== "mock") {
    throw new Error(
      `LEDGER_ADAPTER="${adapter}" no está disponible en la demo principal. Usa "mock" (ver contracts/README.md).`,
    );
  }
  return new MockLedger(db);
}

export type { LedgerPort } from "./port";
