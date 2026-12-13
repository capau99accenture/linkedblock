"use server";

import { getActor } from "@/server/auth/session";
import { runAction, str } from "./run";
import type { ActionState } from "@/lib/action-state";
import { decideOrganization } from "@/server/services/organizations";
import { assignReviewer } from "@/server/services/reviews";
import { resolveReport } from "@/server/services/reports";
import { moderateJob } from "@/server/services/jobs";
import { retryAnchor, runAnchorQueue, runReconciliation, setLedgerFailNext } from "@/server/services/ledger";
import { processPrivacyRequest, runRetentionPurge } from "@/server/services/privacy";

export async function decideOrganizationAction(orgId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const r = await decideOrganization(await getActor(), orgId, { decision: str(fd, "decision"), note: str(fd, "note") });
    return r.linkedRequests ? `Decisión registrada. ${r.linkedRequests} invitación(es) pendiente(s) vinculada(s) a la empresa.` : "Decisión registrada.";
  });
}

export async function assignReviewerAction(requestId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await assignReviewer(await getActor(), requestId, { reviewerId: str(fd, "reviewerId") });
    return "Revisor asignado.";
  });
}

export async function resolveReportAction(reportId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await resolveReport(await getActor(), reportId, { action: str(fd, "action"), resolution: str(fd, "resolution") });
    return "Denuncia resuelta.";
  });
}

export async function moderateJobAction(jobId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await moderateJob(await getActor(), jobId, { decision: str(fd, "decision"), note: str(fd, "note") });
    return "Moderación registrada.";
  });
}

export async function retryAnchorAction(anchorId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async () => {
    const r = await retryAnchor(await getActor(), anchorId);
    return r.status === "CONFIRMED" ? "Lote anclado (simulado) tras el reintento." : `El reintento ha fallado: ${r.lastError ?? "error desconocido"}`;
  });
}

export async function processQueueAction(_: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async () => {
    const r = await runAnchorQueue(await getActor());
    return r.batched ? `${r.batched} compromiso(s) agrupados en un nuevo lote.` : "No había compromisos pendientes en la cola.";
  });
}

export async function reconcileAction(_: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async () => {
    const r = await runReconciliation(await getActor());
    return `Conciliación completada: ${r.checked} lote(s) revisados, ${r.fixed} corregido(s).`;
  });
}

export async function failNextAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const n = Number(str(fd, "count") || "0");
    await setLedgerFailNext(await getActor(), n);
    return n > 0 ? `Los próximos ${n} anclaje(s) fallarán (simulación).` : "Simulación de fallos desactivada.";
  });
}

export async function processPrivacyAction(requestId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const r = await processPrivacyRequest(await getActor(), requestId, { action: str(fd, "action"), response: str(fd, "response") });
    return `Solicitud ${r.status === "COMPLETED" ? "completada" : r.status === "REJECTED" ? "rechazada" : "en curso"}.`;
  });
}

export async function retentionPurgeAction(_: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async () => {
    const r = await runRetentionPurge(await getActor());
    return `Conservación aplicada: ${r.evidence} evidencia(s) eliminadas y ${r.applications} candidatura(s) redactadas.`;
  });
}
