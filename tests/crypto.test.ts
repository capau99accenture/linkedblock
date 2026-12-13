import { describe, expect, it } from "vitest";
import { canonicalize } from "@/server/crypto/canonical";
import { signCanonical, verifyCanonical } from "@/server/crypto/signing";
import { computeCommitment, newNonce } from "@/server/crypto/commitment";
import { buildMerkleTree, merkleProof, verifyMerkleProof } from "@/server/crypto/merkle";

describe("canonical JSON", () => {
  it("is independent of key order and stable for nested values", () => {
    const a = canonicalize({ b: 1, a: { d: [3, { y: 1, x: 2 }], c: "ñ" } });
    const b = canonicalize({ a: { c: "ñ", d: [3, { x: 2, y: 1 }] }, b: 1 });
    expect(a).toBe(b);
    expect(a).toBe('{"a":{"c":"ñ","d":[3,{"x":2,"y":1}]},"b":1}');
  });
});

describe("Ed25519 signatures", () => {
  const payload = canonicalize({ credentialSubject: { employment: { employer: "NovaTech", role: "Senior" } } });

  it("verifies an untouched payload", () => {
    const { signature, keyId } = signCanonical(payload);
    expect(verifyCanonical(payload, signature, keyId)).toBe(true);
  });

  it("rejects a tampered payload, a tampered signature and an unknown key", () => {
    const { signature, keyId } = signCanonical(payload);
    expect(verifyCanonical(payload.replace("Senior", "Director"), signature, keyId)).toBe(false);
    const flipped = (signature[0] === "A" ? "B" : "A") + signature.slice(1);
    expect(verifyCanonical(payload, flipped, keyId)).toBe(false);
    expect(verifyCanonical(payload, signature, "otra-clave")).toBe(false);
  });
});

describe("commitments and Merkle proofs", () => {
  it("uses a random nonce so equal payloads produce different commitments", () => {
    const c1 = computeCommitment(newNonce(), "{}", "sig");
    const c2 = computeCommitment(newNonce(), "{}", "sig");
    expect(c1).not.toBe(c2);
    expect(c1).toMatch(/^[0-9a-f]{64}$/);
  });

  it("proves inclusion for every leaf, including odd-sized trees, and rejects foreign leaves", () => {
    for (const size of [1, 2, 3, 5, 8]) {
      const leaves = Array.from({ length: size }, () => computeCommitment(newNonce(), "{}", "s"));
      const { root, layers } = buildMerkleTree(leaves);
      leaves.forEach((leaf, i) => expect(verifyMerkleProof(leaf, merkleProof(layers, i), root)).toBe(true));
      const outsider = computeCommitment(newNonce(), "{}", "s");
      expect(verifyMerkleProof(outsider, merkleProof(layers, 0), root)).toBe(false);
    }
  });
});
