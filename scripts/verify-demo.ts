/**
 * CLI: independently re-verifies every credential in the local demo database
 * (signature, consistency, issuer, status, expiry, Merkle inclusion in an anchored root).
 *   npm run verify:demo
 */
import "dotenv/config";
import { prisma } from "../src/server/db";
import { verifyCredential } from "../src/server/services/credentials";

async function main() {
  const anchors = await prisma.ledgerAnchor.findMany({ orderBy: { createdAt: "asc" } });
  console.log("Lotes de anclaje (MockLedger, SIMULADO):");
  for (const a of anchors) console.log(`  ${a.batchId}  ${a.status.padEnd(9)} hojas=${a.leafCount} intentos=${a.attempts}${a.lastError ? `  error="${a.lastError}"` : ""}`);
  console.log("\nCredenciales:");
  const creds = await prisma.credential.findMany({ include: { subject: { select: { name: true } } }, orderBy: { issuedAt: "asc" } });
  for (const c of creds) {
    const v = await verifyCredential(c.id);
    const checks = v.checks.map((x) => `${x.key}:${x.status}`).join(" ");
    console.log(`  ${c.subject.name.padEnd(20)} ${c.issuerLabel.slice(0, 28).padEnd(28)} v${c.version} ${c.status.padEnd(10)} válida=${v.validNow ? "sí" : "no"}  ${checks}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
