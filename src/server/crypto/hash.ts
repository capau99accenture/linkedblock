import { createHash, randomBytes } from "node:crypto";

export function sha256(...parts: (Buffer | Uint8Array | string)[]): Buffer {
  const h = createHash("sha256");
  for (const p of parts) h.update(typeof p === "string" ? Buffer.from(p, "utf8") : p);
  return h.digest();
}

export function sha256Hex(...parts: (Buffer | Uint8Array | string)[]): string {
  return sha256(...parts).toString("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function randomHex(bytes = 32): string {
  return randomBytes(bytes).toString("hex");
}
