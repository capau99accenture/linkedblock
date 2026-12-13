/**
 * Acceptance tests §13 (1–13) of the ProofCareer brief, exercised against the real service layer
 * and a seeded SQLite test database. Each block re-seeds so the scenarios are independent.
 */
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { actor, expectStatus, isoDaysFromNow, jobId, orgId, resetDemo } from "./helpers";
import { createJob, publishJob } from "@/server/services/jobs";
import { createClaim, requestVerification, confirmEmailOtp } from "@/server/services/claims";
import { decideRequest } from "@/server/services/reviews";
import { correctCredential, getCredentialProof, revokeCredential, verifyCredential } from "@/server/services/credentials";
import { processAnchorQueue, retryAnchor, setLedgerFailNext } from "@/server/services/ledger";
import {
  changeStage,
  getMyApplication,
  listJobApplicants,
  listMyApplications,
  submitApplication,
  withdrawApplication,
} from "@/server/services/applications";
import { createShareGrant, resolveShareToken } from "@/server/services/sharing";
import { DEMO_SHARE_TOKENS } from "@/server/seed";
import { createPrivacyRequest, exportMyData, processPrivacyRequest, ERASURE_EXPLANATION } from "@/server/services/privacy";
import { buildMatchContext } from "@/server/services/profile";
import { canonicalize } from "@/server/crypto/canonical";

const jobInput = (ownerId: string) => ({
  title: "Desarrollador/a Go",
  description: "Servicios backend en Go para una plataforma ficticia de demostración con equipo distribuido.",
  salaryMin: 40000,
  salaryMax: 50000,
  period: "YEAR",
  location: "Madrid",
  workMode: "HYBRID",
  contract: "PERMANENT",
  expiresAt: isoDaysFromNow(30),
  ownerId,
});

async function credentialOf(email: string, issuerDomain: string | null, method?: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  return prisma.credential.findFirstOrThrow({
    where: {
      subjectId: user.id,
      status: "ACTIVE",
      ...(issuerDomain ? { issuerOrg: { domain: issuerDomain } } : { issuerOrgId: null }),
      ...(method ? { method: method as "HR_ATTESTATION" } : {}),
    },
  });
}

describe("1. Una organización no verificada no puede publicar ni emitir", () => {
  beforeAll(resetDemo);

  it("permite borradores pero bloquea la publicación (403)", async () => {
    const oscar = await actor("oscar");
    const draft = await createJob(oscar, jobInput(oscar.userId));
    expect(draft.status).toBe("DRAFT");
    await expectStatus(publishJob(oscar, draft.id), 403);
    expect((await prisma.job.findUniqueOrThrow({ where: { id: draft.id } })).status).toBe("DRAFT");
  });

  it("no puede emitir credenciales aunque reciba una solicitud", async () => {
    const oscar = await actor("oscar");
    const digital = await orgId("digitalsystems.example");
    const pablo = await actor("pablo");
    const claim = await prisma.claim.create({
      data: { subjectId: pablo.userId, orgId: digital, employerLabel: "Digital Systems", role: "Dev", startDate: new Date("2020-01-01") },
    });
    const req = await prisma.verificationRequest.create({
      data: { claimId: claim.id, subjectId: pablo.userId, method: "HR_ATTESTATION", requestedFields: ["employer", "role"], status: "PENDING", targetOrgId: digital },
    });
    await expectStatus(decideRequest(oscar, req.id, { decision: "APPROVE", fields: ["employer", "role"] }), 403);
    expect(await prisma.credential.count({ where: { claimId: claim.id } })).toBe(0);
  });

  it("una empresa suspendida tampoco puede emitir", async () => {
    const sofia = await actor("sofia");
    const novatech = await orgId("novatech.example");
    await prisma.organization.update({ where: { id: novatech }, data: { kybStatus: "SUSPENDED" } });
    const raul = await actor("raul");
    const req = await prisma.verificationRequest.findFirstOrThrow({ where: { targetOrgId: novatech, status: "PENDING" } });
    await expectStatus(decideRequest(raul, req.id, { decision: "APPROVE", fields: ["employer"] }), 403);
    await prisma.organization.update({ where: { id: novatech }, data: { kybStatus: "APPROVED" } });
    expect(sofia.role).toBe("PLATFORM_ADMIN");
  });
});

describe("2. La prueba por correo nunca acredita cargo ni fechas", () => {
  beforeAll(resetDemo);

  it("solo emite control del dominio y no cuenta como experiencia verificada", async () => {
    const alejandro = await actor("alejandro");
    const before = await buildMatchContext(alejandro.userId);
    const claim = await createClaim(alejandro, {
      employerLabel: "Consultora Correo",
      role: "Arquitecto principal",
      startDate: "2010-01-01",
      endDate: "2016-12-31",
    });
    // Extra fields in the request are ignored by the discriminated schema.
    const req = await requestVerification(alejandro, claim.id, {
      method: "CORPORATE_EMAIL",
      corporateEmail: "alejandro@consultora.example",
      fields: ["employer", "role", "startDate", "endDate"],
    });
    expect(req.requestedFields).toEqual(["emailDomain"]);
    const mail = await prisma.outbox.findFirstOrThrow({ where: { toAddress: "alejandro@consultora.example" }, orderBy: { createdAt: "desc" } });
    const code = /(\d{6})/.exec(mail.body ?? "")![1]!;
    // Wrong code first: rejected without issuing.
    await expectStatus(confirmEmailOtp(alejandro, req.id, { code: code === "000000" ? "111111" : "000000" }), 422);
    const cred = await confirmEmailOtp(alejandro, req.id, { code });

    expect(cred.method).toBe("CORPORATE_EMAIL");
    expect(cred.verifiedFields).toEqual({ emailDomain: "consultora.example" });
    expect(cred.issuerOrgId).toBeNull();
    const payload = JSON.parse(cred.signedPayload) as { credentialSubject: Record<string, unknown> };
    expect(payload.credentialSubject.employment).toBeUndefined();

    const updatedClaim = await prisma.claim.findUniqueOrThrow({ where: { id: claim.id } });
    expect(updatedClaim.status).not.toBe("VERIFIED");
    const after = await buildMatchContext(alejandro.userId);
    expect(after.verifiedYears).toBeCloseTo(before.verifiedYears, 5);
  });
});

describe("3. Un revisor no autorizado no puede aprobar", () => {
  beforeAll(resetDemo);

  async function luciaDocRequest() {
    const lucia = await actor("lucia");
    return prisma.verificationRequest.findFirstOrThrow({ where: { subjectId: lucia.userId, method: "DOCUMENT_REVIEW", status: "PENDING" } });
  }

  it("rechaza a revisores no asignados, administración y empresas", async () => {
    const req = await luciaDocRequest();
    const approve = { decision: "APPROVE", fields: ["employer", "role"] };
    await expectStatus(decideRequest(await actor("hugo"), req.id, approve), 403);
    await expectStatus(decideRequest(await actor("sofia"), req.id, approve), 403);
    await expectStatus(decideRequest(await actor("raul"), req.id, approve), 403);
    expect((await prisma.verificationRequest.findUniqueOrThrow({ where: { id: req.id } })).status).toBe("PENDING");
  });

  it("las empresas solo deciden solicitudes dirigidas a ellas y con rol emisor", async () => {
    const sergio = await actor("sergio");
    const req = await prisma.verificationRequest.findFirstOrThrow({ where: { subjectId: sergio.userId, method: "HR_ATTESTATION", status: "PENDING" } });
    const approve = { decision: "APPROVE", fields: ["employer", "role"] };
    await expectStatus(decideRequest(await actor("diego"), req.id, approve), 404); // other tenant
    await expectStatus(decideRequest(await actor("marta"), req.id, approve), 403); // recruiter, not issuer
  });

  it("el revisor asignado no puede acreditar campos que el documento no respalda", async () => {
    const req = await luciaDocRequest();
    const nuria = await actor("nuria");
    await expectStatus(decideRequest(nuria, req.id, { decision: "APPROVE", fields: ["employer", "endDate"] }), 422);
    const ok = await decideRequest(nuria, req.id, { decision: "APPROVE", fields: ["employer", "role"] });
    expect(ok.status).toBe("APPROVED");
    const cred = await prisma.credential.findUniqueOrThrow({ where: { id: (ok as { credentialId: string }).credentialId } });
    expect(Object.keys(cred.verifiedFields as object).sort()).toEqual(["employer", "role"]);
    // Already decided → conflict, never a second credential.
    await expectStatus(decideRequest(nuria, req.id, { decision: "APPROVE", fields: ["employer"] }), 409);
  });
});

describe("4. Una credencial emitida no se sobrescribe: la corrección crea una sucesora", () => {
  beforeAll(resetDemo);

  it("emite la versión 2 y marca la original como sustituida sin alterarla", async () => {
    const original = await credentialOf("alejandro.martinez@demo.test", "cloudstack.example");
    const diego = await actor("diego");
    await expectStatus(correctCredential(await actor("irene"), original.id, { reason: "Ajuste de fechas", endDate: "2023-03-15" }), 403);
    await expectStatus(correctCredential(await actor("sofia"), original.id, { reason: "Ajuste de fechas", endDate: "2023-03-15" }), 403);
    await expectStatus(correctCredential(await actor("laura"), original.id, { reason: "Ajuste de fechas", endDate: "2023-03-15" }), 404);

    const successor = await correctCredential(diego, original.id, { reason: "Fecha de fin corregida tras disputa", endDate: "2023-03-15" });
    const old = await prisma.credential.findUniqueOrThrow({ where: { id: original.id } });

    expect(successor.version).toBe(original.version + 1);
    expect(successor.supersedesId).toBe(original.id);
    expect((successor.verifiedFields as Record<string, string>).endDate).toBe("2023-03-15");
    expect(old.status).toBe("SUPERSEDED");
    expect(old.signedPayload).toBe(original.signedPayload);
    expect(old.signature).toBe(original.signature);

    expect((await verifyCredential(old.id)).validNow).toBe(false);
    expect((await verifyCredential(successor.id)).validNow).toBe(true);
    // The open dispute on the original is resolved by the correction.
    expect(await prisma.dispute.count({ where: { credentialId: original.id, status: "OPEN" } })).toBe(0);
    // Only the current version can be corrected again.
    await expectStatus(correctCredential(diego, original.id, { reason: "Otra vez", role: "Otro cargo" }), 409);
  });

  it("una corrección no puede ampliar el alcance acreditado", async () => {
    const lucia = await actor("lucia");
    const nuria = await actor("nuria");
    const req = await prisma.verificationRequest.findFirstOrThrow({ where: { subjectId: lucia.userId, method: "DOCUMENT_REVIEW", status: "PENDING" } });
    const res = (await decideRequest(nuria, req.id, { decision: "APPROVE", fields: ["employer", "role"] })) as { credentialId: string };
    await expectStatus(correctCredential(nuria, res.credentialId, { reason: "Añadir fecha", startDate: "2024-06-03" }), 422);
  });
});

describe("5. Las credenciales revocadas o caducadas no son válidas hoy", () => {
  beforeAll(resetDemo);

  it("la credencial caducada de Lucía falla la comprobación de caducidad", async () => {
    const lucia = await actor("lucia");
    const expired = await prisma.credential.findFirstOrThrow({ where: { subjectId: lucia.userId, expiresAt: { lt: new Date() } } });
    const v = await verifyCredential(expired.id);
    expect(v.validNow).toBe(false);
    expect(v.checks.find((c) => c.key === "expiry")?.status).toBe("fail");
    expect(v.checks.find((c) => c.key === "signature")?.status).toBe("pass");
  });

  it("una credencial revocada deja de ser válida y el motivo no se expone", async () => {
    const cred = await credentialOf("alejandro.martinez@demo.test", "novatech.example");
    expect((await verifyCredential(cred.id)).validNow).toBe(true);
    await expectStatus(revokeCredential(await actor("marta"), cred.id, { reason: "Motivo privado" }), 403);
    await revokeCredential(await actor("raul"), cred.id, { reason: "Error administrativo (privado)" });
    const v = await verifyCredential(cred.id);
    expect(v.validNow).toBe(false);
    expect(v.checks.find((c) => c.key === "status")?.status).toBe("fail");
    expect(JSON.stringify(v)).not.toContain("Error administrativo");
    await expectStatus(revokeCredential(await actor("raul"), cred.id, { reason: "Repetir" }), 409);
  });
});

describe("6. Un contenido manipulado falla la firma y la prueba", () => {
  beforeAll(resetDemo);

  it("detecta la alteración de los campos firmados", async () => {
    const cred = await credentialOf("alejandro.martinez@demo.test", "novatech.example");
    const payload = JSON.parse(cred.signedPayload) as { credentialSubject: { employment: Record<string, string> } };
    payload.credentialSubject.employment.role = "Director de Ingeniería";
    await prisma.credential.update({ where: { id: cred.id }, data: { signedPayload: canonicalize(payload) } });
    const v = await verifyCredential(cred.id);
    expect(v.validNow).toBe(false);
    expect(v.checks.find((c) => c.key === "signature")?.status).toBe("fail");
    expect(v.checks.find((c) => c.key === "anchor")?.status).toBe("fail");
  });

  it("detecta datos mostrados que no coinciden con los firmados", async () => {
    const cred = await credentialOf("alejandro.martinez@demo.test", "cloudstack.example");
    await prisma.credential.update({ where: { id: cred.id }, data: { verifiedFields: { ...(cred.verifiedFields as object), role: "CTO" } } });
    const v = await verifyCredential(cred.id);
    expect(v.validNow).toBe(false);
    expect(v.checks.find((c) => c.key === "consistency")?.status).toBe("fail");
  });

  it("detecta una prueba Merkle manipulada", async () => {
    const cred = await credentialOf("alejandro.martinez@demo.test", null, "DOCUMENT_REVIEW");
    const proof = await prisma.credentialProof.findUniqueOrThrow({ where: { credentialId: cred.id } });
    const path = proof.merklePath as { hash: string; position: string }[];
    expect(path.length).toBeGreaterThan(0);
    path[0]!.hash = "0".repeat(64);
    await prisma.credentialProof.update({ where: { credentialId: cred.id }, data: { merklePath: path } });
    const v = await verifyCredential(cred.id);
    expect(v.integrityAnchored).toBe(false);
    expect(v.checks.find((c) => c.key === "anchor")?.status).toBe("fail");
  });
});

describe("7. Un fallo de anclaje queda pendiente/fallido y el reintento no duplica", () => {
  beforeAll(resetDemo);

  it("el lote fallido se reintenta una sola vez en el libro mayor simulado", async () => {
    const sofia = await actor("sofia");
    const failed = await prisma.ledgerAnchor.findFirstOrThrow({ where: { status: "FAILED" } });
    expect(failed.txHash).toBeNull();
    expect(failed.lastError).toBeTruthy();

    // The credential is still valid (signature/status), only its anchoring is pending.
    const proof = await prisma.credentialProof.findFirstOrThrow({ where: { anchorId: failed.id } });
    const v = await verifyCredential(proof.credentialId);
    expect(v.validNow).toBe(true);
    expect(v.integrityAnchored).toBe(false);

    await expectStatus(retryAnchor(await actor("raul"), failed.id), 403);
    const txBefore = await prisma.mockChainTx.count();
    await retryAnchor(sofia, failed.id);
    const confirmed = await prisma.ledgerAnchor.findUniqueOrThrow({ where: { id: failed.id } });
    expect(confirmed.status).toBe("CONFIRMED");
    expect(confirmed.attempts).toBe(failed.attempts + 1);
    expect(await prisma.mockChainTx.count()).toBe(txBefore + 1);

    // Retrying a confirmed batch is refused and never creates a second transaction.
    await expectStatus(retryAnchor(sofia, failed.id), 409);
    expect(await prisma.mockChainTx.count()).toBe(txBefore + 1);
    expect(await prisma.mockChainTx.count({ where: { root: confirmed.root } })).toBe(1);
    expect((await verifyCredential(proof.credentialId)).integrityAnchored).toBe(true);
  });

  it("una nueva emisión con el nodo caído queda en estado fallido sin perder la credencial", async () => {
    const sofia = await actor("sofia");
    await setLedgerFailNext(sofia, 1);
    const sergio = await actor("sergio");
    const req = await prisma.verificationRequest.findFirstOrThrow({ where: { subjectId: sergio.userId, status: "PENDING" } });
    const res = (await decideRequest(await actor("raul"), req.id, { decision: "APPROVE", fields: ["employer", "role", "startDate", "endDate"] })) as {
      credentialId: string;
    };
    const proof = await prisma.credentialProof.findUniqueOrThrow({ where: { credentialId: res.credentialId }, include: { anchor: true } });
    expect(proof.anchor?.status).toBe("FAILED");
    expect((await verifyCredential(res.credentialId)).validNow).toBe(true);
    const { batched } = await processAnchorQueue();
    expect(batched).toBe(0); // the job is not re-batched; it is retried via the anchor
  });
});

describe("8–9. Instant Apply comparte solo lo seleccionado y es idempotente", () => {
  beforeAll(resetDemo);

  it("el snapshot contiene solo los datos elegidos, sin evidencias ni preferencias privadas", async () => {
    const alejandro = await actor("alejandro");
    const job = await jobId("Senior Backend Engineer");
    const novatechCred = await credentialOf("alejandro.martinez@demo.test", "novatech.example");
    const docCred = await credentialOf("alejandro.martinez@demo.test", null, "DOCUMENT_REVIEW");
    const jobRow = await prisma.job.findUniqueOrThrow({ where: { id: job } });
    const question = (jobRow.questions as { id: string }[])[0]!;
    const key = randomUUID();

    // Foreign credential → rejected.
    const luciaCred = await prisma.credential.findFirstOrThrow({ where: { subject: { email: "lucia.torres@demo.test" } } });
    await expectStatus(
      submitApplication(alejandro, job, { idempotencyKey: randomUUID(), credentialIds: [luciaCred.id], answers: [{ questionId: question.id, answer: "Sí" }], confirm: true }),
      422,
    );
    // Missing explicit confirmation → rejected.
    await expectStatus(submitApplication(alejandro, job, { idempotencyKey: randomUUID(), answers: [{ questionId: question.id, answer: "Sí" }] }), 422);

    const { application, replayed } = await submitApplication(alejandro, job, {
      idempotencyKey: key,
      credentialIds: [novatechCred.id],
      answers: [{ questionId: question.id, answer: "Sí, tengo permiso de trabajo." }],
      shareSalary: false,
      shareAvailability: true,
      availabilityDays: 30,
      confirm: true,
    });
    expect(replayed).toBe(false);
    const snap = application.sharedSnapshot as Record<string, unknown>;
    const text = JSON.stringify(snap);
    expect((snap.credentials as unknown[]).length).toBe(1);
    expect(text).toContain(novatechCred.id);
    expect(text).not.toContain(docCred.id);
    expect(snap.salaryExpectation).toBeNull();
    expect(snap.availabilityDays).toBe(30);
    for (const forbiddenText of ["mock-object-store", "privateObjectRef", "evidence", "nonce", "6000000", "alejandro.martinez@demo.test"]) {
      expect(text).not.toContain(forbiddenText);
    }
    expect(Object.keys(snap.candidate as object).sort()).toEqual(["displayName", "headline", "identityVerified", "location"]);

    // The employer sees the snapshot only, never the live profile or evidence.
    const ats = await listJobApplicants(await actor("marta"), job);
    const mine = ats.applicants.find((a) => a.id === application.id)!;
    expect(JSON.stringify(mine)).not.toContain("mock-object-store");
    expect(JSON.stringify(mine)).not.toContain("6000000");
  });

  it("repetir el envío devuelve el mismo recibo; otro envío para la misma oferta es un conflicto", async () => {
    const alejandro = await actor("alejandro");
    const job = await jobId("Frontend Developer (React)");
    const key = randomUUID();
    const first = await submitApplication(alejandro, job, { idempotencyKey: key, confirm: true });
    const again = await submitApplication(alejandro, job, { idempotencyKey: key, confirm: true });
    expect(again.replayed).toBe(true);
    expect(again.application.id).toBe(first.application.id);
    expect(again.application.receiptHash).toBe(first.application.receiptHash);
    expect(first.application.receiptHash).toMatch(/^[0-9a-f]{64}$/);

    const dup = await expectStatus(submitApplication(alejandro, job, { idempotencyKey: randomUUID(), confirm: true }), 409);
    expect(dup.details?.applicationId).toBe(first.application.id);
    expect(await prisma.application.count({ where: { jobId: job, candidateId: alejandro.userId } })).toBe(1);

    // Another candidate cannot replay someone else's key.
    await expectStatus(submitApplication(await actor("sergio"), job, { idempotencyKey: key, confirm: true }), 409);
  });
});

describe("10. Un reclutador no accede a otra empresa ni a perfiles no compartidos", () => {
  beforeAll(resetDemo);

  it("aislamiento entre empresas en ATS, ofertas y credenciales", async () => {
    const irene = await actor("irene"); // CloudStack recruiter
    const novatechJob = await jobId("Senior Backend Engineer");
    await expectStatus(listJobApplicants(irene, novatechJob), 404);
    const luciaApp = await prisma.application.findFirstOrThrow({ where: { jobId: novatechJob, candidate: { email: "lucia.torres@demo.test" } } });
    await expectStatus(changeStage(irene, luciaApp.id, { status: "REJECTED" }), 404);

    // A recruiter cannot read credentials/proofs of candidates, even those issued by their own org.
    const marta = await actor("marta");
    const novatechCred = await credentialOf("alejandro.martinez@demo.test", "novatech.example");
    await expectStatus(getCredentialProof(marta, novatechCred.id), 404);
    await expectStatus(getCredentialProof(irene, novatechCred.id), 404);

    // Candidates are not reachable through the ATS of a job they did not apply to.
    const platformJob = await jobId("Platform Engineer (Kubernetes)");
    const cloudApplicants = await listJobApplicants(irene, platformJob);
    const emails = await prisma.user.findMany({ where: { id: { in: cloudApplicants.applicants.map((a) => a.candidateId) } }, select: { email: true } });
    expect(emails.map((e) => e.email)).not.toContain("lucia.torres@demo.test");
  });

  it("los candidatos no pueden actuar como empresa", async () => {
    const lucia = await actor("lucia");
    await expectStatus(listJobApplicants(lucia, await jobId("Senior Backend Engineer")), 404);
    await expectStatus(createJob(lucia, jobInput(lucia.userId)), 403);
  });
});

describe("11. El candidato ve los cambios del ATS y puede retirarse", () => {
  beforeAll(resetDemo);

  it("cambio de fase visible, notas internas ocultas y retirada", async () => {
    const sergio = await actor("sergio");
    const marta = await actor("marta");
    const app = await prisma.application.findFirstOrThrow({ where: { candidateId: sergio.userId, job: { title: "Senior Backend Engineer" } } });
    await changeStage(marta, app.id, { status: "REVIEWING" });
    await prisma.applicationNote.create({ data: { applicationId: app.id, authorId: marta.userId, body: "Nota interna confidencial" } });

    const seen = await getMyApplication(sergio, app.id);
    expect(seen.status).toBe("REVIEWING");
    expect(seen.events.map((e) => e.status)).toContain("REVIEWING");
    expect(JSON.stringify(seen)).not.toContain("Nota interna confidencial");
    expect(await prisma.notification.count({ where: { userId: sergio.userId } })).toBeGreaterThan(0);

    await expectStatus(getMyApplication(await actor("lucia"), app.id), 404);
    await withdrawApplication(sergio, app.id);
    const after = await prisma.application.findUniqueOrThrow({ where: { id: app.id } });
    expect(after.status).toBe("WITHDRAWN");
    expect(after.activeKey).toBeNull();
    await expectStatus(changeStage(marta, app.id, { status: "INTERVIEW" }), 409);
    expect((await listMyApplications(sergio)).find((a) => a.id === app.id)?.status).toBe("WITHDRAWN");
  });
});

describe("12. Un enlace compartido caducado no funciona", () => {
  beforeAll(resetDemo);

  it("los enlaces caducados, revocados o inexistentes no muestran datos", async () => {
    expect((await resolveShareToken(DEMO_SHARE_TOKENS.expired)).state).toBe("expired");
    expect((await resolveShareToken("token-que-no-existe-000000000")).state).toBe("not_found");
    const ok = await resolveShareToken(DEMO_SHARE_TOKENS.active);
    expect(ok.state).toBe("ok");

    const alejandro = await actor("alejandro");
    const cred = await credentialOf("alejandro.martinez@demo.test", "novatech.example");
    const grant = await createShareGrant(alejandro, { label: "Proceso de prueba", credentialIds: [cred.id], expiresInDays: 1 });
    const token = (grant as { path: string }).path.split("/").pop()!;
    expect((await resolveShareToken(token)).state).toBe("ok");
    const tomorrowPlus = new Date(Date.now() + 2 * 86_400_000);
    expect((await resolveShareToken(token, tomorrowPlus)).state).toBe("expired");
    // Only the hash is stored.
    expect(await prisma.shareGrant.count({ where: { tokenHash: token } })).toBe(0);
  });
});

describe("13. Flujo de privacidad sin presentar el borrado como borrado en cadena", () => {
  beforeAll(resetDemo);

  it("exporta datos sin rutas de evidencias y suprime fuera de la cadena", async () => {
    const lucia = await actor("lucia");
    const exported = JSON.stringify(await exportMyData(lucia));
    expect(exported).not.toContain("mock-object-store");
    expect(exported).not.toContain("privateObjectRef");

    const req = await createPrivacyRequest(lucia, { type: "ERASURE", details: "Quiero suprimir mi cuenta demo." });
    await expectStatus(processPrivacyRequest(lucia, req.id, { action: "COMPLETE" }), 403);

    const chainBefore = await prisma.mockChainTx.findMany({ orderBy: { blockNumber: "asc" } });
    const anchorsBefore = await prisma.ledgerAnchor.count();
    await processPrivacyRequest(await actor("sofia"), req.id, { action: "COMPLETE" });

    const user = await prisma.user.findUniqueOrThrow({ where: { id: lucia.userId } });
    expect(user.status).toBe("ERASED");
    expect(user.email).not.toContain("lucia");
    expect(await prisma.credential.count({ where: { subjectId: lucia.userId } })).toBe(0);
    expect(await prisma.claim.count({ where: { subjectId: lucia.userId } })).toBe(0);
    const apps = await prisma.application.findMany({ where: { candidateId: lucia.userId } });
    expect(apps.every((a) => a.redactedAt && JSON.stringify(a.sharedSnapshot).includes("redacted"))).toBe(true);
    expect(await prisma.applicationNote.count({ where: { applicationId: { in: apps.map((a) => a.id) } } })).toBe(0);

    // The (mock) ledger is append-only: nothing is "deleted on-chain", and the UI copy says so.
    expect(await prisma.mockChainTx.findMany({ orderBy: { blockNumber: "asc" } })).toEqual(chainBefore);
    expect(await prisma.ledgerAnchor.count()).toBe(anchorsBefore);
    expect(ERASURE_EXPLANATION).toContain("NO es un borrado de datos en una blockchain");
    const done = await prisma.privacyRequest.findUniqueOrThrow({ where: { id: req.id } });
    expect(done.status).toBe("COMPLETED");
    expect(done.response).toContain("no se pueden borrar");
  });
});
