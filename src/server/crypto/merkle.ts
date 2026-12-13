import { sha256 } from "./hash";

/**
 * Binary Merkle tree with domain separation between leaves (0x00) and inner nodes (0x01).
 * An odd node at the end of a level is promoted unchanged (no duplication), which avoids
 * the classic duplicate-leaf ambiguity.
 */
export interface MerkleStep {
  position: "left" | "right";
  hash: string;
}

const LEAF_PREFIX = Buffer.from([0x00]);
const NODE_PREFIX = Buffer.from([0x01]);

export function leafHash(commitmentHex: string): Buffer {
  return sha256(LEAF_PREFIX, Buffer.from(commitmentHex, "hex"));
}

function nodeHash(left: Buffer, right: Buffer): Buffer {
  return sha256(NODE_PREFIX, left, right);
}

export function buildMerkleTree(commitments: string[]): { root: string; layers: Buffer[][] } {
  if (commitments.length === 0) throw new Error("Cannot build a Merkle tree without leaves");
  const layers: Buffer[][] = [commitments.map(leafHash)];
  while (layers[layers.length - 1]!.length > 1) {
    const prev = layers[layers.length - 1]!;
    const next: Buffer[] = [];
    for (let i = 0; i < prev.length; i += 2) {
      const left = prev[i]!;
      const right = prev[i + 1];
      next.push(right ? nodeHash(left, right) : left);
    }
    layers.push(next);
  }
  return { root: layers[layers.length - 1]![0]!.toString("hex"), layers };
}

export function merkleProof(layers: Buffer[][], index: number): MerkleStep[] {
  const path: MerkleStep[] = [];
  let idx = index;
  for (let level = 0; level < layers.length - 1; level++) {
    const nodes = layers[level]!;
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : idx + 1;
    const sibling = nodes[siblingIdx];
    if (sibling) path.push({ position: isRight ? "left" : "right", hash: sibling.toString("hex") });
    idx = Math.floor(idx / 2);
  }
  return path;
}

export function computeRootFromProof(commitmentHex: string, path: MerkleStep[]): string {
  let acc = leafHash(commitmentHex);
  for (const step of path) {
    const sibling = Buffer.from(step.hash, "hex");
    acc = step.position === "left" ? nodeHash(sibling, acc) : nodeHash(acc, sibling);
  }
  return acc.toString("hex");
}

export function verifyMerkleProof(commitmentHex: string, path: MerkleStep[], rootHex: string): boolean {
  try {
    return computeRootFromProof(commitmentHex, path) === rootHex;
  } catch {
    return false;
  }
}
