import { randomHex, sha256Hex } from "./hash";

/**
 * Domain-separated commitment to a signed credential:
 *   SHA-256("proofcareer:commitment:v1" || 0x00 || nonce || canonicalPayload || 0x00 || signature)
 * The 32-byte random nonce (kept private, off-chain) prevents dictionary attacks on the commitment.
 * Note: a commitment/root is NOT automatically anonymous — see README privacy notes.
 */
const COMMITMENT_DOMAIN = "proofcareer:commitment:v1";

export function newNonce(): string {
  return randomHex(32);
}

export function computeCommitment(nonceHex: string, canonicalPayload: string, signature: string): string {
  return sha256Hex(
    COMMITMENT_DOMAIN,
    Buffer.from([0]),
    Buffer.from(nonceHex, "hex"),
    canonicalPayload,
    Buffer.from([0]),
    signature,
  );
}
