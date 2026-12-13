"use server";

import { redirect } from "next/navigation";
import { getActor } from "@/server/auth/session";
import { bool, runAction, str, strs } from "./run";
import type { ActionState } from "@/lib/action-state";
import { acceptInvitation, createOrganization, inviteMember, resubmitKyb, updateMember } from "@/server/services/organizations";
import { createJob, publishJob, setJobStatus } from "@/server/services/jobs";
import { addInternalNote, changeStage, sendApplicationMessage } from "@/server/services/applications";
import { decideRequest } from "@/server/services/reviews";
import { correctCredential, resolveDispute, revokeCredential } from "@/server/services/credentials";

export async function createOrganizationAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const res = await runAction(async () => {
    await createOrganization(await getActor(), {
      legalName: str(fd, "legalName"),
      country: str(fd, "country"),
      registrationId: str(fd, "registrationId"),
      domain: str(fd, "domain"),
      representativeName: str(fd, "representativeName"),
      representativeEmail: str(fd, "representativeEmail"),
    });
    return "Organización registrada. Pendiente de verificación (KYB).";
  });
  if (res?.ok) redirect("/onboarding/company?paso=3");
  return res;
}

export async function resubmitKybAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await resubmitKyb(await getActor(), { representativeName: str(fd, "representativeName"), note: str(fd, "note") });
    return "Información enviada. La verificación vuelve a revisión.";
  });
}

export async function acceptInvitationAction(membershipId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async () => {
    await acceptInvitation(await getActor(), membershipId);
    return "Invitación aceptada.";
  });
}

export async function inviteMemberAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await inviteMember(await getActor(), { name: str(fd, "name"), email: str(fd, "email"), role: str(fd, "role") });
    return "Invitación enviada (correo simulado). La persona aparecerá en /demo para aceptarla.";
  });
}

export async function updateMemberAction(membershipId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const intent = str(fd, "intent");
    if (intent === "revoke") await updateMember(await getActor(), membershipId, { revoke: true });
    else await updateMember(await getActor(), membershipId, { role: str(fd, "role"), canIssue: bool(fd, "canIssue") });
    return intent === "revoke" ? "Acceso revocado." : "Permisos actualizados.";
  });
}

function jobInput(fd: FormData) {
  return {
    title: str(fd, "title"),
    description: str(fd, "description"),
    salaryMin: str(fd, "salaryMin"),
    salaryMax: str(fd, "salaryMax"),
    currency: "EUR",
    period: str(fd, "period"),
    location: str(fd, "location"),
    workMode: str(fd, "workMode"),
    contract: str(fd, "contract"),
    skills: str(fd, "skills"),
    minVerifiedYears: str(fd, "minVerifiedYears") || "0",
    requiredSkills: str(fd, "requiredSkills"),
    requireWorkMode: bool(fd, "requireWorkMode"),
    language: str(fd, "language"),
    languageLevel: str(fd, "languageLevel") || undefined,
    questions: [str(fd, "question1"), str(fd, "question2"), str(fd, "question3")].filter(Boolean),
    expiresAt: str(fd, "expiresAt"),
    ownerId: str(fd, "ownerId"),
  };
}

export async function createJobAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let publishError: string | null = null;
  const res = await runAction(async () => {
    const actor = await getActor();
    const job = await createJob(actor, jobInput(fd));
    if (str(fd, "intent") === "publish") {
      try {
        await publishJob(actor, job.id);
      } catch (e) {
        publishError = e instanceof Error ? e.message : "No se pudo publicar.";
      }
    }
    return "Oferta guardada.";
  });
  if (res?.ok) redirect(publishError ? `/company/jobs?aviso=${encodeURIComponent(`Guardada como borrador. ${publishError}`)}` : "/company/jobs");
  return res;
}

export async function jobTransitionAction(jobId: string, to: "PUBLISH" | "PAUSE" | "CLOSE", _: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async () => {
    const actor = await getActor();
    if (to === "PUBLISH") {
      const j = await publishJob(actor, jobId);
      return j.status === "IN_REVIEW" ? "La oferta pasa a revisión manual antes de publicarse." : "Oferta publicada.";
    }
    await setJobStatus(actor, jobId, to === "PAUSE" ? "PAUSED" : "CLOSED");
    return to === "PAUSE" ? "Oferta pausada." : "Oferta cerrada.";
  });
}

export async function changeStageAction(applicationId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await changeStage(await getActor(), applicationId, { status: str(fd, "status") });
    return "Etapa actualizada. La persona candidata verá el cambio.";
  });
}

export async function internalNoteAction(applicationId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await addInternalNote(await getActor(), applicationId, { body: str(fd, "body") });
    return "Nota interna guardada.";
  });
}

export async function orgMessageAction(applicationId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await sendApplicationMessage(await getActor(), applicationId, { body: str(fd, "body") });
    return "Mensaje enviado a la persona candidata.";
  });
}

export async function decideRequestAction(requestId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const decision = str(fd, "decision");
    const r = await decideRequest(await getActor(), requestId, { decision, fields: strs(fd, "fields"), reason: str(fd, "reason") });
    return r.status === "APPROVED" ? "Credencial firmada y emitida. Su compromiso se ha encolado para anclaje." : "Decisión registrada y comunicada a la persona candidata.";
  });
}

export async function revokeCredentialAction(credentialId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await revokeCredential(await getActor(), credentialId, { reason: str(fd, "reason") });
    return "Credencial revocada. El motivo es privado.";
  });
}

export async function correctCredentialAction(credentialId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const c = await correctCredential(await getActor(), credentialId, {
      reason: str(fd, "reason"),
      role: str(fd, "role"),
      startDate: str(fd, "startDate"),
      endDate: str(fd, "endDate"),
      endIsCurrent: bool(fd, "endIsCurrent"),
      disputeId: str(fd, "disputeId"),
    });
    return `Nueva versión ${c.version} emitida. La anterior queda sustituida (no se sobrescribe).`;
  });
}

export async function resolveDisputeAction(disputeId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await resolveDispute(await getActor(), disputeId, { decision: str(fd, "decision"), resolution: str(fd, "resolution") });
    return "Disputa resuelta.";
  });
}
