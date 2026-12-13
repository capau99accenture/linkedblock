import type { Db } from "@/server/db";
import { sha256Hex } from "@/server/crypto/hash";
import { verifyMerkleProof } from "@/server/crypto/merkle";
import { LedgerError, type AnchorReceipt, type InclusionProof, type LedgerHealth, type LedgerPort } from "./port";

export const MOCK_NETWORK = "mock-ledger (SIMULADO)";
export const FAIL_NEXT_SETTING = "ledger.failNext";
const GENESIS_BLOCK = 1_000_000;

/**
 * MockLedger — persists synthetic receipts in the MockChainTx table, which plays the role of
 * the AnchorRegistry contract: a batch root can be recorded only once (unique constraint).
 * Every receipt is marked simulated. Failures can be injected for demos/tests via DemoSetting.
 */
export class MockLedger implements LedgerPort {
  readonly network = MOCK_NETWORK;
  readonly simulated = true;

  constructor(private readonly db: Db) {}

  private toReceipt(tx: { txHash: string; blockNumber: number; root: string; createdAt: Date }): AnchorReceipt {
    return {
      txHash: tx.txHash,
      blockNumber: tx.blockNumber,
      root: tx.root,
      status: "confirmed",
      simulated: true,
      network: this.network,
      timestamp: tx.createdAt.toISOString(),
    };
  }

  async anchorBatch(root: string): Promise<AnchorReceipt> {
    if (!/^[0-9a-f]{64}$/.test(root)) throw new LedgerError("Raíz inválida");

    // Idempotency: the same root is never recorded twice (contract would reject a duplicate root,
    // and the relayer treats "already anchored" as success).
    const existing = await this.db.mockChainTx.findUnique({ where: { root } });
    if (existing) return this.toReceipt(existing);

    const failNext = await this.db.demoSetting.findUnique({ where: { key: FAIL_NEXT_SETTING } });
    const remaining = Number(failNext?.value ?? "0");
    if (remaining > 0) {
      await this.db.demoSetting.update({ where: { key: FAIL_NEXT_SETTING }, data: { value: String(remaining - 1) } });
      throw new LedgerError("Fallo simulado del nodo RPC (timeout). DEMO");
    }

    const last = await this.db.mockChainTx.findFirst({ orderBy: { blockNumber: "desc" } });
    const blockNumber = (last?.blockNumber ?? GENESIS_BLOCK) + 1;
    const txHash = `0x${sha256Hex("mock-ledger-tx:", root)}`;
    const created = await this.db.mockChainTx.create({ data: { txHash, root, blockNumber } });
    return this.toReceipt(created);
  }

  async getReceipt(txHash: string): Promise<AnchorReceipt | null> {
    const tx = await this.db.mockChainTx.findUnique({ where: { txHash } });
    return tx ? this.toReceipt(tx) : null;
  }

  async findByRoot(root: string): Promise<AnchorReceipt | null> {
    const tx = await this.db.mockChainTx.findUnique({ where: { root } });
    return tx ? this.toReceipt(tx) : null;
  }

  async verifyProof(root: string, proof: InclusionProof): Promise<boolean> {
    if (!verifyMerkleProof(proof.commitment, proof.path, root)) return false;
    const tx = await this.db.mockChainTx.findUnique({ where: { root } });
    return Boolean(tx);
  }

  async health(): Promise<LedgerHealth> {
    const last = await this.db.mockChainTx.findFirst({ orderBy: { blockNumber: "desc" } });
    return {
      ok: true,
      network: this.network,
      simulated: true,
      latestBlock: last?.blockNumber ?? GENESIS_BLOCK,
      detail: "Libro mayor simulado persistido en la base de datos local. No hay blockchain real.",
    };
  }
}
