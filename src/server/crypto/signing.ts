import { createPrivateKey, createPublicKey, sign, verify, type KeyObject } from "node:crypto";

/**
 * DEMO credential signing key (Ed25519) derived from CREDENTIAL_SIGNING_SEED.
 * Production: managed KMS/HSM, key rotation and an issuer trust registry.
 */
const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");
const SIGNING_DOMAIN = "proofcareer:credential-signature:v1\n";
const DEFAULT_DEMO_SEED = "7f3c1e5a9b2d4f6081a3c5e7f90b1d3f5a7c9e1b3d5f7092a4c6e8f0b2d4f6a8";

interface IssuerKey {
  keyId: string;
  privateKey: KeyObject;
  publicKey: KeyObject;
}

let cached: IssuerKey | null = null;

function loadKey(): IssuerKey {
  if (cached) return cached;
  const seedHex = process.env.CREDENTIAL_SIGNING_SEED || DEFAULT_DEMO_SEED;
  if (!/^[0-9a-f]{64}$/i.test(seedHex)) throw new Error("CREDENTIAL_SIGNING_SEED must be 32 bytes hex");
  const privateKey = createPrivateKey({
    key: Buffer.concat([PKCS8_ED25519_PREFIX, Buffer.from(seedHex, "hex")]),
    format: "der",
    type: "pkcs8",
  });
  cached = {
    keyId: process.env.CREDENTIAL_SIGNING_KEY_ID || "proofcareer-demo-key-1",
    privateKey,
    publicKey: createPublicKey(privateKey),
  };
  return cached;
}

export function currentKeyId(): string {
  return loadKey().keyId;
}

/** Signs the canonical payload. Returns a base64url signature. */
export function signCanonical(canonicalPayload: string): { signature: string; keyId: string } {
  const key = loadKey();
  const sig = sign(null, Buffer.from(SIGNING_DOMAIN + canonicalPayload, "utf8"), key.privateKey);
  return { signature: sig.toString("base64url"), keyId: key.keyId };
}

/** Verifies against the (demo) trust registry, which only knows the current key. */
export function verifyCanonical(canonicalPayload: string, signature: string, keyId: string): boolean {
  const key = loadKey();
  if (keyId !== key.keyId) return false;
  try {
    return verify(
      null,
      Buffer.from(SIGNING_DOMAIN + canonicalPayload, "utf8"),
      key.publicKey,
      Buffer.from(signature, "base64url"),
    );
  } catch {
    return false;
  }
}

export function publicKeyJwk(): { kid: string; kty: string; crv: string; x: string } {
  const key = loadKey();
  const jwk = key.publicKey.export({ format: "jwk" }) as { kty: string; crv: string; x: string };
  return { kid: key.keyId, kty: jwk.kty, crv: jwk.crv, x: jwk.x };
}
