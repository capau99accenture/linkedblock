import { randomUUID } from "node:crypto";
import { prisma } from "@/server/db";
import { buildMerkleTree, merkleProof } from "@/server/crypto/merkle";
import { getLedger } from "@/server/ledger";
import { FAIL_NEXT_SETTING } from "@/server/ledger/mock-ledger";
import { requireRole, type Actor } from "@/server/auth/actor";
import { conflict, notFound } from "@/server/errors";
import { audit } from "@/server/support";
import { toJson } from "@/server/json";

export const ANCHOR_JOB = "ANCHOR_CREDENTIAL";

function sanitizeError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  return msg.slice(0, 200);
}

/**
 * Submits (or re-submits) one batch root to the ledger. Idempotent: a confirmed anchor is
 * returned untouched, and the ledger itself refuses to record the same root twice.
 */
export async function submitAnchor(anchorId: string) {
  const anchor = await prisma.ledgerAnchor.findUnique({ where: { id: anchorId } });
  if (!anchor) throw notFound();
  if (anchor.status === "CONFIRMED") return anchor;

  await prisma.ledgerAnchor.update({
    where: { id: anchorId },
    data: { status: "SUBMITTED", attempts: { increment: 1 }, submittedAt: new Date() },
  });
  try {
    const receipt = await getLedger().anchorBatch(anchor.root);
    return await prisma.ledgerAnchor.update({
      where: { id: anchorId },
      data: {
        status: receipt.status === "confirmed" ? "CONFIRMED" : "SUBMITTED",
        txHash: receipt.txHash,
        blockNumber: receipt.blockNumber,
        confirmedAt: receipt.status === "confirmed" ? new Date() : null,
        network: receipt.network,
        simulated: receipt.simulated,
        lastError: null,
      },
    });
  } catch (e) {
    return prisma.ledgerAnchor.update({
      where: { id: anchorId },
      data: { status: "FAILED", lastError: sanitizeError(e) },
    });
  }
}

/**
 * Transactional-outbox worker: groups pending credential commitments into one Merkle batch,
 * persists the batch (root + private inclusion paths) and then submits the root.
 */
export async function processAnchorQueue(): Promise<{ batched: number; anchorId: string | null }> {
  const jobs = await prisma.outbox.findMany({
    where: { type: ANCHOR_JOB, status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: 256,
  });
  if (jobs.length === 0) return { batched: 0, anchorId: null };

  const credentialIds = jobs
    .map((j) => (j.payload as { credentialId?: string } | null)?.credentialId)
    .filter((x): x is string => typeof x === "string");
  const proofs = await prisma.credentialProof.findMany({
    where: { credentialId: { in: credentialIds }, anchorId: null },
    orderBy: [{ createdAt: "asc" }, { credentialId: "asc" }],
  });

  if (proofs.length === 0) {
    await prisma.outbox.updateMany({
      where: { id: { in: jobs.map((j) => j.id) } },
      data: { status: "SENT", processedAt: new Date() },
    });
    return { batched: 0, anchorId: null };
  }

  const { root, layers } = buildMerkleTree(proofs.map((p) => p.commitment));
  const anchor = await prisma.$transaction(async (tx) => {
    const created = await tx.ledgerAnchor.create({
      data: {
        batchId: `lote-${new Date().toISOString().slice(0, 10)}-${randomUUID().slice(0, 8)}`,
        root,
        leafCount: proofs.length,
        status: "PENDING",
      },
    });
    for (let i = 0; i < proofs.length; i++) {
      await tx.credentialProof.update({
        where: { credentialId: proofs[i]!.credentialId },
        data: { anchorId: created.id, leafIndex: i, merklePath: toJson(merkleProof(layers, i)) },
      });
    }
    await tx.outbox.updateMany({
      where: { id: { in: jobs.map((j) => j.id) } },
      data: { status: "SENT", processedAt: new Date(), attempts: { increment: 1 } },
    });
    return created;
  });

  await submitAnchor(anchor.id);
  return { batched: proofs.length, anchorId: anchor.id };
}

/** Best-effort trigger after an issuance commits. Failures stay visible as PENDING/FAILED. */
export async function processAnchorQueueSafely(): Promise<void> {
  try {
    await processAnchorQueue();
  } catch (e) {
    console.error("[ledger] anchor queue processing failed:", sanitizeError(e));
  }
}

/** Reconciliation: confirm anchors whose root is on the ledger, flag receipts that vanished. */
export async function reconcileAnchors(): Promise<{ checked: number; fixed: number }> {
  const ledger = getLedger();
  const anchors = await prisma.ledgerAnchor.findMany({ where: { status: { in: ["SUBMITTED", "CONFIRMED", "PENDING"] } } });
  let fixed = 0;
  for (const a of anchors) {
    if (a.txHash) {
      const receipt = await ledger.getReceipt(a.txHash);
      if (!receipt && a.status === "CONFIRMED") {
        await prisma.ledgerAnchor.update({ where: { id: a.id }, data: { status: "FAILED", lastError: "Recibo no encontrado en conciliación" } });
        fixed++;
      } else if (receipt && a.status !== "CONFIRMED") {
        await prisma.ledgerAnchor.update({ where: { id: a.id }, data: { status: "CONFIRMED", confirmedAt: new Date(), blockNumber: receipt.blockNumber } });
        fixed++;
      }
    } else if (ledger.findByRoot) {
      // Crash between "sent" and "recorded": the root may already be on the ledger.
      const receipt = await ledger.findByRoot(a.root);
      if (receipt) {
        await prisma.ledgerAnchor.update({
          where: { id: a.id },
          data: { status: "CONFIRMED", txHash: receipt.txHash, blockNumber: receipt.blockNumber, confirmedAt: new Date(), lastError: null },
        });
        fixed++;
      }
    }
  }
  return { checked: anchors.length, fixed };
}

// ───────────── Admin operations ─────────────

export async function listAnchors(actor: Actor | null) {
  requireRole(actor, "PLATFORM_ADMIN");
  const [anchors, health, failNext, pendingJobs] = await Promise.all([
    prisma.ledgerAnchor.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    getLedger().health(),
    prisma.demoSetting.findUnique({ where: { key: FAIL_NEXT_SETTING } }),
    prisma.outbox.count({ where: { type: ANCHOR_JOB, status: "PENDING" } }),
  ]);
  return { anchors, health, failNext: Number(failNext?.value ?? "0"), pendingJobs };
}

export async function retryAnchor(actor: Actor | null, anchorId: string) {
  const a = requireRole(actor, "PLATFORM_ADMIN");
  const anchor = await prisma.ledgerAnchor.findUnique({ where: { id: anchorId } });
  if (!anchor) throw notFound();
  if (anchor.status === "CONFIRMED") throw conflict("Este lote ya está confirmado; no se vuelve a anclar.");
  const result = await submitAnchor(anchorId);
  await audit(prisma, {
    actorId: a.userId,
    action: "ledger.anchor.retry",
    targetType: "LedgerAnchor",
    targetId: anchorId,
    metadata: { status: result.status, attempts: result.attempts },
  });
  return result;
}

export async function runAnchorQueue(actor: Actor | null) {
  requireRole(actor, "PLATFORM_ADMIN");
  return processAnchorQueue();
}

export async function runReconciliation(actor: Actor | null) {
  requireRole(actor, "PLATFORM_ADMIN");
  return reconcileAnchors();
}

export async function setLedgerFailNext(actor: Actor | null, count: number) {
  const a = requireRole(actor, "PLATFORM_ADMIN");
  const value = String(Math.max(0, Math.min(5, Math.floor(count))));
  await prisma.demoSetting.upsert({
    where: { key: FAIL_NEXT_SETTING },
    create: { key: FAIL_NEXT_SETTING, value },
    update: { value },
  });
  await audit(prisma, { actorId: a.userId, action: "ledger.failure_injection", targetType: "DemoSetting", metadata: { count: value } });
}
