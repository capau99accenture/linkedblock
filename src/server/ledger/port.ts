import type { MerkleStep } from "@/server/crypto/merkle";

/** Receipt for an anchored batch root. `simulated: true` means no real blockchain was involved. */
export interface AnchorReceipt {
  txHash: string;
  blockNumber: number;
  root: string;
  status: "confirmed" | "pending";
  simulated: boolean;
  network: string;
  timestamp: string;
}

export interface InclusionProof {
  commitment: string;
  path: MerkleStep[];
}

export interface LedgerHealth {
  ok: boolean;
  network: string;
  simulated: boolean;
  latestBlock: number | null;
  detail?: string;
}

/**
 * Port to an integrity ledger. Only batch Merkle roots are ever anchored — never names,
 * e-mails, IDs, documents, per-user hashes, URLs, jobs or applications.
 */
export interface LedgerPort {
  readonly network: string;
  readonly simulated: boolean;
  anchorBatch(root: string): Promise<AnchorReceipt>;
  getReceipt(txHash: string): Promise<AnchorReceipt | null>;
  verifyProof(root: string, proof: InclusionProof): Promise<boolean>;
  health(): Promise<LedgerHealth>;
}

export class LedgerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LedgerError";
  }
}
