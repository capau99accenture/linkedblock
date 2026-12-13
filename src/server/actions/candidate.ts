"use server";

import { redirect } from "next/navigation";
import { getActor } from "@/server/auth/session";
import { bool, optStr, runAction, safeNext, str, strs } from "./run";
import type { ActionState } from "@/lib/action-state";
import { importSampleCv, markNotificationsRead, simulateIdentityCheck, updateProfile } from "@/server/services/profile";
import { cancelRequest, confirmEmailOtp, createClaim, requestVerification, resubmitRequest } from "@/server/services/claims";
import { disputeCredential, setCredentialHidden } from "@/server/services/credentials";
import { createShareGrant, revokeShareGrant } from "@/server/services/sharing";
import { createPrivacyRequest, updatePrivacySettings } from "@/server/services/privacy";
import { sendApplicationMessage, submitApplication, withdrawApplication } from "@/server/services/applications";
import { createReport } from "@/server/services/reports";

export async function updateProfileAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await updateProfile(await getActor(), {
      displayName: str(fd, "displayName"),
      headline: str(fd, "headline"),
      bio: str(fd, "bio"),
      location: str(fd, "location"),
      skills: str(fd, "skills"),
      languages: str(fd, "languages"),
      salaryExpectation: str(fd, "salaryExpectation"),
      availabilityDays: str(fd, "availabilityDays"),
      workModes: strs(fd, "workModes"),
    });
    return "Perfil actualizado.";
  });
}

export async function simulateIdentityAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const next = safeNext(fd);
  const res = await runAction(async () => {
    await simulateIdentityCheck(await getActor());
    return "Identidad marcada como verificada (simulación DEMO).";
  });
  if (res?.ok && next) redirect(next);
  return res;
}

export async function importCvAction(_: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async () => {
    const r = await importSampleCv(await getActor());
    return r.created ? `CV de muestra importado: ${r.created} experiencias declaradas (sin acreditar).` : "Habilidades actualizadas desde el CV de muestra.";
  });
}

export async function createClaimAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const next = safeNext(fd);
  let claimId = "";
  const res = await runAction(async () => {
    const c = await createClaim(await getActor(), {
      employerLabel: str(fd, "employerLabel") || str(fd, "orgLabel"),
      orgId: str(fd, "orgId"),
      role: str(fd, "role"),
      startDate: str(fd, "startDate"),
      endDate: bool(fd, "current") ? "" : str(fd, "endDate"),
      description: str(fd, "description"),
    });
    claimId = c.id;
    return "Experiencia añadida como declarada.";
  });
  if (res?.ok) redirect(next ? `${next}${next.includes("?") ? "&" : "?"}claim=${claimId}` : `/app/credentials/${claimId}`);
  return res;
}

export async function requestVerificationAction(claimId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const next = safeNext(fd);
  const res = await runAction(async () => {
    const method = str(fd, "method");
    const r = await requestVerification(await getActor(), claimId, {
      method,
      fields: strs(fd, "fields"),
      inviteEmail: str(fd, "inviteEmail"),
      corporateEmail: str(fd, "corporateEmail"),
      evidenceType: str(fd, "evidenceType"),
    });
    if (r.status === "AWAITING_EMPLOYER") return "Invitación enviada a la empresa (correo simulado). Te avisaremos cuando pueda acreditarla.";
    if (method === "CORPORATE_EMAIL") return "Te hemos enviado un código (bandeja simulada en /demo). Introdúcelo para completar la comprobación.";
    return "Solicitud enviada.";
  });
  if (res?.ok && next) redirect(next);
  return res;
}

export async function confirmOtpAction(requestId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await confirmEmailOtp(await getActor(), requestId, { code: str(fd, "code") });
    return "Dominio de correo comprobado. Recuerda: no acredita cargo ni fechas.";
  });
}

export async function cancelRequestAction(requestId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async () => {
    await cancelRequest(await getActor(), requestId);
    return "Solicitud cancelada.";
  });
}

export async function resubmitRequestAction(requestId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await resubmitRequest(await getActor(), requestId, { evidenceType: str(fd, "evidenceType") });
    return "Información enviada. La solicitud vuelve a revisión.";
  });
}

export async function disputeCredentialAction(credentialId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await disputeCredential(await getActor(), credentialId, {
      reason: str(fd, "reason"),
      requestedRole: str(fd, "requestedRole"),
      requestedStartDate: str(fd, "requestedStartDate"),
      requestedEndDate: str(fd, "requestedEndDate"),
    });
    return "Disputa enviada al emisor. No se publica en tu perfil.";
  });
}

export async function toggleHiddenAction(credentialId: string, hidden: boolean, _: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async () => {
    await setCredentialHidden(await getActor(), credentialId, hidden);
    return hidden ? "Credencial oculta: no se mostrará ni se podrá compartir." : "Credencial visible de nuevo.";
  });
}

export async function createShareAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const r = await createShareGrant(await getActor(), {
      label: str(fd, "label"),
      credentialIds: strs(fd, "credentialIds"),
      expiresInDays: str(fd, "expiresInDays"),
    });
    return { message: "Enlace creado. Cópialo ahora: por seguridad no volveremos a mostrarlo.", data: { path: r.path } };
  });
}

export async function revokeShareAction(grantId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async () => {
    await revokeShareGrant(await getActor(), grantId);
    return "Enlace revocado.";
  });
}

export async function privacySettingsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await updatePrivacySettings(await getActor(), {
      visibility: str(fd, "visibility"),
      openToWorkPublic: bool(fd, "openToWorkPublic"),
    });
    return "Preferencias de privacidad guardadas.";
  });
}

export async function privacyRequestAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await createPrivacyRequest(await getActor(), { type: str(fd, "type"), details: str(fd, "details") });
    return "Solicitud registrada. La plataforma la tramitará y te notificará la respuesta.";
  });
}

export async function applyAction(jobId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  let applicationId = "";
  const res = await runAction(async () => {
    const questionIds = strs(fd, "questionIds");
    const r = await submitApplication(await getActor(), jobId, {
      idempotencyKey: str(fd, "idempotencyKey"),
      credentialIds: strs(fd, "credentialIds"),
      declaredClaimIds: strs(fd, "declaredClaimIds"),
      shareSalary: bool(fd, "shareSalary"),
      salaryExpectation: optStr(fd, "salaryExpectation"),
      shareAvailability: bool(fd, "shareAvailability"),
      availabilityDays: optStr(fd, "availabilityDays"),
      answers: questionIds.map((id) => ({ questionId: id, answer: str(fd, `answer-${id}`) })),
      confirm: bool(fd, "confirm") ? true : undefined,
    });
    applicationId = r.application.id;
    return r.replayed ? "Esta candidatura ya estaba enviada: mostramos el mismo recibo." : "Candidatura enviada.";
  });
  if (res?.ok) redirect(`/app/applications/${applicationId}?recibo=1`);
  return res;
}

export async function withdrawAction(applicationId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async () => {
    await withdrawApplication(await getActor(), applicationId);
    return "Candidatura retirada.";
  });
}

export async function candidateMessageAction(applicationId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await sendApplicationMessage(await getActor(), applicationId, { body: str(fd, "body") });
    return "Mensaje enviado.";
  });
}

export async function reportAction(targetType: "JOB" | "APPLICATION" | "ORGANIZATION", targetId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await createReport(await getActor(), { targetType, targetId, reason: str(fd, "reason"), details: str(fd, "details") });
    return "Denuncia enviada. El equipo de moderación la revisará.";
  });
}

export async function markReadAction(_: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async () => {
    await markNotificationsRead(await getActor());
    return "Notificaciones marcadas como leídas.";
  });
}
