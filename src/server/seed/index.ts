/**
 * Demo seed — fictional people and companies only. Every credential is really signed with the
 * DEMO key and anchored on the MockLedger (simulated), so verification works end to end.
 */
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { loadActor, type Actor } from "@/server/auth/actor";
import { resetRateLimits, addDays, enqueueEmail } from "@/server/support";
import { toJson } from "@/server/json";
import { FAIL_NEXT_SETTING } from "@/server/ledger/mock-ledger";
import { ensureSystemUser, issueCredentialTx, refreshClaimStatus, disputeCredential } from "@/server/services/credentials";
import { processAnchorQueue } from "@/server/services/ledger";
import { createJob, publishJob, setJobStatus } from "@/server/services/jobs";
import { submitApplication, changeStage, withdrawApplication, addInternalNote, sendApplicationMessage } from "@/server/services/applications";
import { createReport } from "@/server/services/reports";
import { hashShareToken } from "@/server/services/sharing";
import { fieldsFromClaim } from "@/server/services/reviews";
import { EVIDENCE_SUPPORTED_FIELDS, type EmploymentField } from "@/lib/domain";
import { EVIDENCE_TYPE_LABEL } from "@/lib/labels";
import type { EvidenceType, VerificationMethod } from "@/generated/prisma/enums";

export const DEMO_SHARE_TOKENS = {
  active: "demo-alejandro-enlace-vigente-0001",
  expired: "demo-alejandro-enlace-caducado-0001",
} as const;

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const daysAgo = (n: number) => addDays(new Date(), -n);
const inDays = (n: number) => addDays(new Date(), n).toISOString().slice(0, 10);

export async function wipeDatabase(db: PrismaClient) {
  await db.applicationNote.deleteMany();
  await db.applicationMessage.deleteMany();
  await db.applicationEvent.deleteMany();
  await db.application.deleteMany();
  await db.job.deleteMany();
  await db.dispute.deleteMany();
  await db.credentialProof.deleteMany();
  await db.credential.updateMany({ data: { supersedesId: null } });
  await db.credential.deleteMany();
  await db.evidence.deleteMany();
  await db.verificationRequest.deleteMany();
  await db.claim.deleteMany();
  await db.ledgerAnchor.deleteMany();
  await db.mockChainTx.deleteMany();
  await db.shareGrant.deleteMany();
  await db.notification.deleteMany();
  await db.outbox.deleteMany();
  await db.privacyRequest.deleteMany();
  await db.report.deleteMany();
  await db.auditEvent.deleteMany();
  await db.demoSetting.deleteMany();
  await db.membership.deleteMany();
  await db.profile.deleteMany();
  await db.organization.deleteMany();
  await db.user.deleteMany();
}

async function actor(userId: string): Promise<Actor> {
  const a = await loadActor(userId);
  if (!a) throw new Error("seed actor missing");
  return a;
}

export async function seedDemo(db: PrismaClient) {
  resetRateLimits();
  await wipeDatabase(db);
  const system = await ensureSystemUser(db);

  // ───────────── Organizations ─────────────
  const novatech = await db.organization.create({
    data: {
      legalName: "NovaTech Solutions",
      country: "ES",
      registrationId: "DEMO-B0000001",
      domain: "novatech.example",
      representativeName: "Laura Gómez",
      representativeEmail: "laura.gomez@novatech.example",
      kybStatus: "APPROVED",
      kybNote: "KYB simulado: registro mercantil y dominio comprobados (DEMO).",
      plan: "PRO",
      reviewedAt: daysAgo(300),
    },
  });
  const cloudstack = await db.organization.create({
    data: {
      legalName: "CloudStack Labs",
      country: "ES",
      registrationId: "DEMO-B0000002",
      domain: "cloudstack.example",
      representativeName: "Diego Romero",
      representativeEmail: "diego.romero@cloudstack.example",
      kybStatus: "APPROVED",
      kybNote: "KYB simulado (DEMO). Emisor de credenciales aprobado.",
      plan: "STARTER",
      reviewedAt: daysAgo(250),
    },
  });
  const digital = await db.organization.create({
    data: {
      legalName: "Digital Systems",
      country: "ES",
      registrationId: "DEMO-B0000003",
      domain: "digitalsystems.example",
      representativeName: "Óscar Molina",
      representativeEmail: "oscar.molina@digitalsystems.example",
      kybStatus: "PENDING",
      plan: "FREE",
    },
  });

  // ───────────── Users ─────────────
  const mkCandidate = async (
    name: string,
    email: string,
    profile: { headline: string; bio: string; location: string; skills: string[]; languages: { name: string; level: string }[]; prefs: object; visibility?: "PRIVATE" | "RECRUITERS" },
    verified = true,
  ) =>
    db.user.create({
      data: {
        name,
        email,
        role: "CANDIDATE",
        identityStatus: verified ? "VERIFIED_SIMULATED" : "UNVERIFIED",
        identityCheckedAt: verified ? daysAgo(320) : null,
        profile: {
          create: {
            displayName: name,
            headline: profile.headline,
            bio: profile.bio,
            location: profile.location,
            skills: toJson(profile.skills),
            languages: toJson(profile.languages),
            preferences: toJson(profile.prefs),
            visibility: profile.visibility ?? "PRIVATE",
          },
        },
      },
    });

  const alejandro = await mkCandidate("Alejandro Martínez", "alejandro.martinez@demo.test", {
    headline: "Senior Software Engineer",
    bio: "Ingeniero de software con experiencia en backend Java y plataformas cloud. Perfil ficticio de demostración.",
    location: "España · Disponible para trabajar en remoto",
    skills: ["Java", "Spring Boot", "Backend", "Docker", "PostgreSQL", "Kubernetes", "AWS"],
    languages: [{ name: "Español", level: "Nativo" }, { name: "Inglés", level: "B2" }],
    prefs: { salaryExpectation: 6_000_000, currency: "EUR", availabilityDays: 30, workModes: ["REMOTE", "HYBRID"] },
    visibility: "RECRUITERS",
  });
  const lucia = await mkCandidate("Lucía Torres", "lucia.torres@demo.test", {
    headline: "Ingeniera de Software",
    bio: "Perfil privado: solo comparte información al presentar candidaturas o mediante enlaces.",
    location: "Valencia",
    skills: ["Java", "Backend", "Python", "SQL", "Kafka"],
    languages: [{ name: "Español", level: "Nativo" }, { name: "Inglés", level: "C1" }],
    prefs: { salaryExpectation: 5_800_000, currency: "EUR", availabilityDays: 15, workModes: ["REMOTE"] },
    visibility: "PRIVATE",
  });
  const sergio = await mkCandidate("Sergio Navarro", "sergio.navarro@demo.test", {
    headline: "Data Scientist",
    bio: "Perfil ficticio.",
    location: "Madrid",
    skills: ["Python", "SQL", "Java"],
    languages: [{ name: "Inglés", level: "B2" }],
    prefs: { availabilityDays: 60, workModes: ["REMOTE", "HYBRID"] },
  });
  const elena = await mkCandidate("Elena Castro", "elena.castro@demo.test", {
    headline: "Frontend Developer",
    bio: "Perfil ficticio.",
    location: "Madrid",
    skills: ["React", "TypeScript", "Next.js", "CSS"],
    languages: [{ name: "Inglés", level: "B1" }],
    prefs: { availabilityDays: 30, workModes: ["HYBRID"] },
  }, false);
  const pablo = await mkCandidate("Pablo Herrera", "pablo.herrera@demo.test", {
    headline: "Data Engineer junior",
    bio: "Perfil ficticio.",
    location: "Barcelona",
    skills: ["Python", "SQL"],
    languages: [{ name: "Inglés", level: "B1" }],
    prefs: { workModes: ["HYBRID", "ONSITE"] },
  }, false);

  const mkMember = async (name: string, email: string, orgId: string, role: "EMPLOYER_ADMIN" | "HR_ISSUER" | "RECRUITER") =>
    db.user.create({
      data: { name, email, role: "ORG_MEMBER", memberships: { create: { orgId, role, status: "ACTIVE" } } },
    });
  const laura = await mkMember("Laura Gómez", "laura.gomez@novatech.example", novatech.id, "EMPLOYER_ADMIN");
  const raul = await mkMember("Raúl Sánchez", "raul.sanchez@novatech.example", novatech.id, "HR_ISSUER");
  const marta = await mkMember("Marta Vidal", "marta.vidal@novatech.example", novatech.id, "RECRUITER");
  const diego = await mkMember("Diego Romero", "diego.romero@cloudstack.example", cloudstack.id, "EMPLOYER_ADMIN");
  const irene = await mkMember("Irene Prieto", "irene.prieto@cloudstack.example", cloudstack.id, "RECRUITER");
  const oscar = await mkMember("Óscar Molina", "oscar.molina@digitalsystems.example", digital.id, "EMPLOYER_ADMIN");

  const nuria = await db.user.create({ data: { name: "Nuria Blanco", email: "nuria.blanco@proofcareer.test", role: "REVIEWER" } });
  await db.user.create({ data: { name: "Hugo Ramos", email: "hugo.ramos@proofcareer.test", role: "REVIEWER" } });
  await db.user.create({ data: { name: "Sofía Herrera", email: "sofia.herrera@proofcareer.test", role: "PLATFORM_ADMIN" } });

  // ───────────── Verified experience ─────────────
  async function verifiedClaim(o: {
    subjectId: string;
    orgId: string | null;
    employerLabel: string;
    employerDomain?: string;
    role: string;
    start: string;
    end: string | null;
    method: VerificationMethod;
    issuer: { userId: string; orgId: string | null; label: string; attestationRole: string };
    fields: EmploymentField[];
    issuedAt: Date;
    expiresAt?: Date;
    evidenceType?: EvidenceType;
  }) {
    return db.$transaction(async (tx) => {
      const claim = await tx.claim.create({
        data: {
          subjectId: o.subjectId,
          orgId: o.orgId,
          employerLabel: o.employerLabel,
          employerDomain: o.employerDomain ?? null,
          role: o.role,
          startDate: d(o.start),
          endDate: o.end ? d(o.end) : null,
          createdAt: addDays(o.issuedAt, -5),
        },
      });
      const request = await tx.verificationRequest.create({
        data: {
          claimId: claim.id,
          subjectId: o.subjectId,
          method: o.method,
          requestedFields: toJson(o.fields),
          approvedFields: toJson(o.fields),
          status: "APPROVED",
          targetOrgId: o.method === "HR_ATTESTATION" ? o.orgId : null,
          reviewerId: o.method === "DOCUMENT_REVIEW" ? o.issuer.userId : null,
          decidedById: o.issuer.userId,
          decidedAt: o.issuedAt,
          createdAt: addDays(o.issuedAt, -4),
        },
      });
      if (o.evidenceType) {
        await tx.evidence.create({
          data: {
            claimId: claim.id,
            requestId: request.id,
            type: o.evidenceType,
            label: `${EVIDENCE_TYPE_LABEL[o.evidenceType]} — documento de muestra sintético`,
            supportsFields: toJson(EVIDENCE_SUPPORTED_FIELDS[o.evidenceType]),
            privateObjectRef: `mock-object-store://evidence/${randomUUID()}`,
            retentionUntil: addDays(o.issuedAt, 30),
          },
        });
      }
      const credential = await issueCredentialTx(tx, {
        claim,
        requestId: request.id,
        method: o.method,
        issuer: o.issuer,
        fields: fieldsFromClaim(claim, o.fields),
        issuedAt: o.issuedAt,
        expiresAt: o.expiresAt,
      });
      await refreshClaimStatus(tx, claim.id);
      return { claim, request, credential };
    });
  }

  const ALL: EmploymentField[] = ["employer", "role", "startDate", "endDate"];
  const aNova = await verifiedClaim({
    subjectId: alejandro.id, orgId: novatech.id, employerLabel: "NovaTech Solutions", employerDomain: "novatech.example",
    role: "Senior Software Engineer", start: "2023-03-01", end: null, method: "HR_ATTESTATION",
    issuer: { userId: raul.id, orgId: novatech.id, label: "NovaTech Solutions", attestationRole: "HR_ISSUER" },
    fields: ALL, issuedAt: daysAgo(60),
  });
  const aCloud = await verifiedClaim({
    subjectId: alejandro.id, orgId: cloudstack.id, employerLabel: "CloudStack Labs", employerDomain: "cloudstack.example",
    role: "Backend Developer", start: "2020-02-03", end: "2023-02-28", method: "HR_ATTESTATION",
    issuer: { userId: diego.id, orgId: cloudstack.id, label: "CloudStack Labs", attestationRole: "EMPLOYER_ADMIN" },
    fields: ALL, issuedAt: daysAgo(120),
  });
  await verifiedClaim({
    subjectId: alejandro.id, orgId: null, employerLabel: "Digital Systems",
    role: "Software Developer", start: "2018-01-08", end: "2020-01-31", method: "DOCUMENT_REVIEW",
    issuer: { userId: nuria.id, orgId: null, label: "ProofCareer · Revisión documental (DEMO)", attestationRole: "PLATFORM_REVIEWER" },
    fields: ALL, issuedAt: daysAgo(200), evidenceType: "EMPLOYMENT_CERTIFICATE",
  });

  // Corporate e-mail proof on the NovaTech experience: domain control only, never role or dates.
  await db.$transaction(async (tx) => {
    const req = await tx.verificationRequest.create({
      data: {
        claimId: aNova.claim.id, subjectId: alejandro.id, method: "CORPORATE_EMAIL", requestedFields: toJson(["emailDomain"]),
        approvedFields: toJson(["emailDomain"]), status: "APPROVED", corporateEmail: "a.martinez@novatech.example",
        decidedById: system.id, decidedAt: daysAgo(59), createdAt: daysAgo(59),
      },
    });
    await issueCredentialTx(tx, {
      claim: aNova.claim, requestId: req.id, method: "CORPORATE_EMAIL",
      issuer: { userId: system.id, orgId: null, label: "ProofCareer · Verificación de plataforma (DEMO)", attestationRole: "EMAIL_OTP" },
      fields: { emailDomain: "novatech.example" }, issuedAt: daysAgo(59),
    });
  });

  // Pending claim: WebStudio is not registered → invitation in the mock outbox.
  await db.$transaction(async (tx) => {
    const claim = await tx.claim.create({
      data: { subjectId: alejandro.id, employerLabel: "WebStudio", employerDomain: "webstudio.example", role: "Junior Developer", startDate: d("2017-01-09"), endDate: d("2017-12-22"), status: "PENDING" },
    });
    const req = await tx.verificationRequest.create({
      data: { claimId: claim.id, subjectId: alejandro.id, method: "HR_ATTESTATION", requestedFields: toJson(ALL), status: "AWAITING_EMPLOYER", inviteEmail: "rrhh@webstudio.example", createdAt: daysAgo(12) },
    });
    await enqueueEmail(tx, {
      to: "rrhh@webstudio.example",
      subject: "[DEMO] Invitación para acreditar una experiencia laboral en ProofCareer",
      body: "Un antiguo empleado te invita a acreditar su experiencia como «Junior Developer» en WebStudio (2017-01-09 – 2017-12-22).\n\nRegistra tu empresa en ProofCareer y completa la verificación (KYB). Correo simulado.",
      idempotencyKey: `invite:${req.id}`,
    });
  });

  // Lucía: expired document-reviewed credential (work-history report: employer and dates, NOT role).
  await verifiedClaim({
    subjectId: lucia.id, orgId: null, employerLabel: "Banco Ficticio del Norte", role: "Desarrolladora Java",
    start: "2016-09-01", end: "2019-08-31", method: "DOCUMENT_REVIEW",
    issuer: { userId: nuria.id, orgId: null, label: "ProofCareer · Revisión documental (DEMO)", attestationRole: "PLATFORM_REVIEWER" },
    fields: ["employer", "startDate", "endDate"], issuedAt: d("2023-01-10"), expiresAt: d("2025-01-10"), evidenceType: "WORK_HISTORY_REPORT",
  });

  // Lucía: pending documentary review assigned to Nuria.
  await db.$transaction(async (tx) => {
    const claim = await tx.claim.create({
      data: { subjectId: lucia.id, employerLabel: "DataCorp Iberia", role: "Analista de datos (freelance)", startDate: d("2024-06-03"), endDate: null, status: "PENDING" },
    });
    const req = await tx.verificationRequest.create({
      data: { claimId: claim.id, subjectId: lucia.id, method: "DOCUMENT_REVIEW", requestedFields: toJson(["employer", "role", "startDate"]), status: "PENDING", reviewerId: nuria.id, createdAt: daysAgo(3) },
    });
    await tx.evidence.create({
      data: {
        claimId: claim.id, requestId: req.id, type: "EMPLOYMENT_CONTRACT", label: "Contrato laboral — documento de muestra sintético",
        supportsFields: toJson(EVIDENCE_SUPPORTED_FIELDS.EMPLOYMENT_CONTRACT), privateObjectRef: `mock-object-store://evidence/${randomUUID()}`,
      },
    });
  });

  // Sergio: HR request waiting in NovaTech's issuer inbox.
  await db.$transaction(async (tx) => {
    const claim = await tx.claim.create({
      data: { subjectId: sergio.id, orgId: novatech.id, employerLabel: "NovaTech Solutions", employerDomain: "novatech.example", role: "Analista de datos", startDate: d("2019-01-14"), endDate: d("2021-06-30"), status: "PENDING" },
    });
    await tx.verificationRequest.create({
      data: { claimId: claim.id, subjectId: sergio.id, method: "HR_ATTESTATION", requestedFields: toJson(ALL), status: "PENDING", targetOrgId: novatech.id, createdAt: daysAgo(2) },
    });
    await tx.claim.create({
      data: { subjectId: sergio.id, employerLabel: "Startup Ficticia S.L.", role: "Data Scientist", startDate: d("2021-07-01"), endDate: null },
    });
    await tx.notification.create({ data: { userId: raul.id, title: "Nueva solicitud de verificación", body: "Sergio Navarro solicita acreditar su experiencia como Analista de datos.", link: "/company/credentials" } });
  });
  await db.claim.create({ data: { subjectId: elena.id, employerLabel: "Agencia Creativa Demo", role: "Frontend Developer", startDate: d("2018-03-01"), endDate: null } });
  await db.claim.create({ data: { subjectId: pablo.id, employerLabel: "Consultora Demo", role: "Data Engineer junior", startDate: d("2022-09-01"), endDate: null } });

  // First anchoring batch → confirmed on the MockLedger.
  await processAnchorQueue();

  // Lucía's CloudStack credential lands in a second batch whose anchoring FAILS (retry from /admin/ledger).
  const lCloud = await verifiedClaim({
    subjectId: lucia.id, orgId: cloudstack.id, employerLabel: "CloudStack Labs", employerDomain: "cloudstack.example",
    role: "Ingeniera de Software", start: "2019-09-02", end: "2024-05-31", method: "HR_ATTESTATION",
    issuer: { userId: diego.id, orgId: cloudstack.id, label: "CloudStack Labs", attestationRole: "EMPLOYER_ADMIN" },
    fields: ALL, issuedAt: daysAgo(10),
  });
  await db.demoSetting.upsert({ where: { key: FAIL_NEXT_SETTING }, create: { key: FAIL_NEXT_SETTING, value: "1" }, update: { value: "1" } });
  await processAnchorQueue();

  // ───────────── Jobs ─────────────
  const [lauraA, martaA, ireneA, oscarA] = await Promise.all([actor(laura.id), actor(marta.id), actor(irene.id), actor(oscar.id)]);
  const job = async (a: Actor, input: Record<string, unknown>, publish = true) => {
    const j = await createJob(a, { currency: "EUR", expiresAt: inDays(60), ...input });
    if (publish) await publishJob(a, j.id);
    return j;
  };
  const seniorBackend = await job(martaA, {
    title: "Senior Backend Engineer",
    description:
      "Buscamos una persona Senior Backend Engineer para diseñar y operar servicios Java/Spring Boot en un equipo de plataforma. " +
      "Trabajo 100 % remoto desde España, guardias opcionales retribuidas y presupuesto de formación. Oferta ficticia de demostración.",
    salaryMin: 55000, salaryMax: 70000, period: "YEAR", location: "España (remoto)", workMode: "REMOTE", contract: "PERMANENT",
    skills: "Java, Spring Boot, Docker, PostgreSQL", minVerifiedYears: 5, requiredSkills: "Java, Backend", requireWorkMode: true,
    language: "Inglés", languageLevel: "B2", questions: ["¿Dispones de permiso de trabajo en España?"], ownerId: marta.id,
  });
  const frontend = await job(martaA, {
    title: "Frontend Developer (React)",
    description: "Desarrollo de interfaces accesibles con React y TypeScript para productos B2B. Modelo híbrido: 2 días en la oficina de Madrid. Oferta ficticia.",
    salaryMin: 40000, salaryMax: 50000, period: "YEAR", location: "Madrid (híbrido)", workMode: "HYBRID", contract: "PERMANENT",
    skills: "React, TypeScript, Next.js", minVerifiedYears: 3, requiredSkills: "React", requireWorkMode: true, ownerId: marta.id,
  });
  const devops = await job(lauraA, {
    title: "DevOps Engineer",
    description: "Automatización de infraestructura con Terraform y Kubernetes sobre AWS. Equipo distribuido, trabajo remoto. Oferta ficticia de demostración.",
    salaryMin: 50000, salaryMax: 62000, period: "YEAR", location: "España (remoto)", workMode: "REMOTE", contract: "PERMANENT",
    skills: "Kubernetes, Terraform, AWS", minVerifiedYears: 4, requiredSkills: "Kubernetes", ownerId: marta.id,
  });
  await job(martaA, {
    title: "QA Automation Engineer",
    description: "Automatización de pruebas end-to-end y de API. Contrato temporal de 12 meses en Valencia. Borrador ficticio pendiente de publicar.",
    salaryMin: 30000, salaryMax: 36000, period: "YEAR", location: "Valencia", workMode: "ONSITE", contract: "TEMPORARY",
    skills: "Playwright, Cypress, API testing", minVerifiedYears: 2, requiredSkills: "Playwright", ownerId: marta.id,
  }, false);
  const platform = await job(ireneA, {
    title: "Platform Engineer (Kubernetes)",
    description: "Construcción de la plataforma interna de despliegue sobre Kubernetes y Go. Remoto con encuentros trimestrales en Barcelona. Oferta ficticia.",
    salaryMin: 52000, salaryMax: 65000, period: "YEAR", location: "Barcelona (remoto)", workMode: "REMOTE", contract: "PERMANENT",
    skills: "Kubernetes, Go, Terraform", minVerifiedYears: 4, requiredSkills: "Kubernetes, Go", ownerId: irene.id,
  });
  const dataEng = await job(ireneA, {
    title: "Data Engineer",
    description: "Pipelines de datos en Python y SQL, modelado y calidad de datos. Híbrido en Barcelona (3 días). Oferta ficticia de demostración.",
    salaryMin: 45000, salaryMax: 58000, period: "YEAR", location: "Barcelona (híbrido)", workMode: "HYBRID", contract: "PERMANENT",
    skills: "Python, SQL, Airflow", minVerifiedYears: 2, requiredSkills: "Python, SQL", language: "Inglés", languageLevel: "B2", ownerId: irene.id,
  });
  const intern = await job(ireneA, {
    title: "Becario/a de Desarrollo Backend",
    description: "Prácticas remuneradas de 6 meses en el equipo backend, con mentoría y plan de formación. Presencial en Barcelona. Oferta ficticia.",
    salaryMin: 1000, salaryMax: 1200, period: "MONTH", location: "Barcelona", workMode: "ONSITE", contract: "INTERNSHIP",
    skills: "Java, Git", requiredSkills: "Java", ownerId: irene.id,
  });
  await setJobStatus(ireneA, intern.id, "PAUSED");
  // Digital Systems is still pending KYB: it can draft, but publishing is blocked.
  await job(oscarA, {
    title: "Analista Programador/a .NET",
    description: "Mantenimiento evolutivo de aplicaciones .NET para clientes del sector público. Presencial en Sevilla. Borrador ficticio.",
    salaryMin: 30000, salaryMax: 38000, period: "YEAR", location: "Sevilla", workMode: "ONSITE", contract: "PERMANENT",
    skills: ".NET, C#, SQL Server", minVerifiedYears: 2, requiredSkills: "C#", ownerId: oscar.id,
  }, false);

  // ───────────── Applications (6, across stages) ─────────────
  const [alejandroA, luciaA, sergioA, elenaA, pabloA] = await Promise.all([
    actor(alejandro.id), actor(lucia.id), actor(sergio.id), actor(elena.id), actor(pablo.id),
  ]);
  const credsOf = async (userId: string) =>
    (await db.credential.findMany({ where: { subjectId: userId, status: "ACTIVE", hidden: false, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } })).map((c) => c.id);
  const declaredOf = async (userId: string) =>
    (await db.claim.findMany({ where: { subjectId: userId, credentials: { none: { status: "ACTIVE" } } } })).map((c) => c.id);
  const apply = async (a: Actor, jobId: string, extra: Record<string, unknown> = {}) => {
    const questions = (await db.job.findUniqueOrThrow({ where: { id: jobId } })).questions as { id: string }[];
    const r = await submitApplication(a, jobId, {
      idempotencyKey: randomUUID(),
      credentialIds: await credsOf(a.userId),
      declaredClaimIds: await declaredOf(a.userId),
      shareSalary: false,
      shareAvailability: true,
      availabilityDays: 30,
      answers: questions.map((q) => ({ questionId: q.id, answer: "Sí, dispongo de permiso de trabajo." })),
      confirm: true,
      ...extra,
    });
    return r.application;
  };
  const moveThrough = async (a: Actor, appId: string, stages: string[]) => {
    for (const s of stages) await changeStage(a, appId, { status: s });
  };

  const app1 = await apply(alejandroA, platform.id, { shareSalary: true, salaryExpectation: 60000 });
  await moveThrough(ireneA, app1.id, ["RECEIVED", "REVIEWING"]);
  const app2 = await apply(luciaA, seniorBackend.id, { shareSalary: true, salaryExpectation: 58000, availabilityDays: 15 });
  await moveThrough(martaA, app2.id, ["RECEIVED", "REVIEWING", "INTERVIEW"]);
  await addInternalNote(martaA, app2.id, { body: "Buen encaje técnico. Validar nivel de inglés en la entrevista. (Nota interna)" });
  await sendApplicationMessage(martaA, app2.id, { body: "Hola Lucía, te proponemos una entrevista técnica el martes a las 10:00. ¿Te encaja?" });
  await sendApplicationMessage(luciaA, app2.id, { body: "¡Perfecto, allí estaré! Gracias." });
  await apply(sergioA, seniorBackend.id);
  const app4 = await apply(elenaA, frontend.id);
  await moveThrough(martaA, app4.id, ["RECEIVED", "REVIEWING", "INTERVIEW", "OFFER"]);
  const app5 = await apply(pabloA, dataEng.id);
  await moveThrough(ireneA, app5.id, ["RECEIVED", "REJECTED"]);
  await sendApplicationMessage(ireneA, app5.id, { body: "Gracias por tu interés. En esta ocasión seguimos con otros perfiles más cercanos a los requisitos." });
  const app6 = await apply(luciaA, dataEng.id);
  await withdrawApplication(luciaA, app6.id);

  // ───────────── Trust & safety ─────────────
  await disputeCredential(alejandroA, aCloud.credential.id, {
    reason: "Mi último día en CloudStack Labs fue el 15 de marzo de 2023, no el 28 de febrero.",
    requestedEndDate: "2023-03-15",
  });
  await createReport(luciaA, {
    targetType: "JOB",
    targetId: devops.id,
    reason: "Información salarial engañosa",
    details: "En la llamada inicial indicaron una banda salarial inferior a la publicada.",
  });
  await db.privacyRequest.create({ data: { userId: elena.id, type: "ACCESS", details: "Quiero saber qué datos tiene la plataforma sobre mí." } });

  // Share links (DEMO tokens, documented in README): one valid, one expired.
  await db.shareGrant.create({
    data: {
      ownerId: alejandro.id,
      tokenHash: hashShareToken(DEMO_SHARE_TOKENS.active),
      label: "Enlace para procesos de selección (demo)",
      credentialIds: toJson([aNova.credential.id, aCloud.credential.id]),
      expiresAt: addDays(new Date(), 30),
    },
  });
  await db.shareGrant.create({
    data: {
      ownerId: alejandro.id,
      tokenHash: hashShareToken(DEMO_SHARE_TOKENS.expired),
      label: "Enlace antiguo (caducado)",
      credentialIds: toJson([aNova.credential.id]),
      expiresAt: daysAgo(1),
      createdAt: daysAgo(31),
    },
  });

  void lCloud;
  return { users: await db.user.count(), credentials: await db.credential.count(), jobs: await db.job.count() };
}
