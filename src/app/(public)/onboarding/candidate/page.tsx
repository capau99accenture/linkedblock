import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Textarea, CheckboxRow } from "@/components/ui/form-controls";
import { ActionForm } from "@/components/action-form";
import { ClaimStatusBadge } from "@/components/domain";
import { Stepper } from "@/components/public/stepper";
import { getActor } from "@/server/auth/session";
import { prisma } from "@/server/db";
import { createAccountAction } from "@/server/actions/demo";
import { createClaimAction, importCvAction, simulateIdentityAction, updateProfileAction } from "@/server/actions/candidate";
import { listApprovedEmployers } from "@/server/services/organizations";
import { readLanguages, readPreferences, readSkills } from "@/server/services/profile";
import { formatPeriod } from "@/lib/format";

export const metadata = { title: "Alta de candidato" };

const STEPS = ["Cuenta demo", "Identidad", "Perfil", "Experiencia", "Verificación"];

export default async function CandidateOnboarding({ searchParams }: { searchParams: Promise<{ paso?: string; claim?: string }> }) {
  const sp = await searchParams;
  const actor = await getActor();
  const isCandidate = actor?.role === "CANDIDATE";
  let step = Number(sp.paso ?? (isCandidate ? 2 : 1));
  if (!isCandidate) step = 1;
  if (!Number.isInteger(step) || step < 1 || step > 5) step = isCandidate ? 2 : 1;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Badge variant="demo">Alta demo · datos ficticios</Badge>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-navy-950">Crea tu pasaporte profesional</h1>
      <p className="mt-2 text-navy-600">Rellenas tus datos una vez y los reutilizas en todas tus candidaturas, compartiendo solo lo que elijas.</p>
      <div className="mt-6">
        <Stepper steps={STEPS} current={step} />
      </div>
      <div className="mt-6">
        {step === 1 && <StepAccount hasOtherSession={Boolean(actor) && !isCandidate} />}
        {step === 2 && isCandidate && <StepIdentity verified={actor!.identityVerified} />}
        {step === 3 && isCandidate && <StepProfile userId={actor!.userId} />}
        {step === 4 && isCandidate && <StepExperience userId={actor!.userId} />}
        {step === 5 && isCandidate && <StepVerify userId={actor!.userId} claimId={sp.claim} />}
      </div>
    </div>
  );
}

function StepAccount({ hasOtherSession }: { hasOtherSession: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>1 · Crea una cuenta demo</CardTitle>
        <CardDescription>Usa un nombre y un correo ficticios. No introduzcas datos reales.</CardDescription>
      </CardHeader>
      <CardContent>
        {hasOtherSession && (
          <Alert variant="warning" className="mb-4">
            Tienes una sesión demo con otro rol. Al crear la cuenta se sustituirá.
          </Alert>
        )}
        <ActionForm action={createAccountAction.bind(null, "CANDIDATE")} submitLabel="Crear cuenta y continuar" submitVariant="teal">
          <Field label="Nombre (ficticio)" htmlFor="name">
            <Input id="name" name="name" required minLength={3} autoComplete="off" placeholder="Ej. Carmen Demo" />
          </Field>
          <Field label="Correo (ficticio)" htmlFor="email" hint="Debe terminar en .test o .example. No se envía ningún correo real.">
            <Input id="email" name="email" type="email" required autoComplete="off" placeholder="carmen@demo.test" />
          </Field>
        </ActionForm>
        <p className="mt-4 text-sm text-navy-600">
          ¿Prefieres usar un perfil ya preparado?{" "}
          <Link href="/demo" className="font-medium text-teal-700 underline">
            Entra como Alejandro en la demo
          </Link>
          .
        </p>
      </CardContent>
    </Card>
  );
}

function StepIdentity({ verified }: { verified: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>2 · Comprobación de identidad (simulada)</CardTitle>
        <CardDescription>
          En producción se usaría un proveedor de verificación de identidad evaluado. En la demo no se solicita ningún documento.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {verified ? (
          <Alert variant="success">Tu identidad ya figura como verificada (simulación).</Alert>
        ) : (
          <ActionForm action={simulateIdentityAction} submitLabel="Simular comprobación de identidad" submitVariant="teal">
            <input type="hidden" name="next" value="/onboarding/candidate?paso=3" />
          </ActionForm>
        )}
        <Button asChild variant="outline">
          <Link href="/onboarding/candidate?paso=3">{verified ? "Continuar" : "Saltar por ahora"}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

async function StepProfile({ userId }: { userId: string }) {
  const profile = await prisma.profile.findUniqueOrThrow({ where: { userId } });
  const prefs = readPreferences(profile.preferences);
  return (
    <Card>
      <CardHeader>
        <CardTitle>3 · Perfil profesional</CardTitle>
        <CardDescription>Tu perfil dinámico: lo puedes cambiar cuando quieras. Las preferencias salariales son privadas.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="rounded-lg bg-navy-50 p-4">
          <p className="text-sm font-medium">¿Tienes un CV?</p>
          <p className="text-xs text-navy-600">Simulamos la importación de un CV de muestra: crea experiencias declaradas (sin acreditar).</p>
          <div className="mt-2">
            <ActionForm action={importCvAction} submitLabel="Importar CV de muestra" submitVariant="outline" submitSize="sm" />
          </div>
        </div>
        <ActionForm action={updateProfileAction} submitLabel="Guardar perfil">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre profesional" htmlFor="displayName">
              <Input id="displayName" name="displayName" defaultValue={profile.displayName} required />
            </Field>
            <Field label="Titular" htmlFor="headline">
              <Input id="headline" name="headline" defaultValue={profile.headline} placeholder="Ej. Backend Developer" />
            </Field>
            <Field label="Ubicación" htmlFor="location">
              <Input id="location" name="location" defaultValue={profile.location} />
            </Field>
            <Field label="Habilidades (separadas por comas)" htmlFor="skills">
              <Input id="skills" name="skills" defaultValue={readSkills(profile.skills).join(", ")} />
            </Field>
            <Field label="Idiomas declarados" htmlFor="languages" hint="Formato: Inglés:B2, Español:Nativo">
              <Input id="languages" name="languages" defaultValue={readLanguages(profile.languages).map((l) => `${l.name}:${l.level}`).join(", ")} />
            </Field>
            <Field label="Expectativa salarial anual (€, privada)" htmlFor="salaryExpectation">
              <Input id="salaryExpectation" name="salaryExpectation" type="number" min={0} defaultValue={prefs.salaryExpectation ? prefs.salaryExpectation / 100 : ""} />
            </Field>
            <Field label="Disponibilidad (días)" htmlFor="availabilityDays">
              <Input id="availabilityDays" name="availabilityDays" type="number" min={0} defaultValue={prefs.availabilityDays ?? ""} />
            </Field>
          </div>
          <Field label="Sobre ti" htmlFor="bio">
            <Textarea id="bio" name="bio" defaultValue={profile.bio} />
          </Field>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Modalidades que te interesan</legend>
            <div className="flex flex-wrap gap-4">
              {[
                ["REMOTE", "Remoto"],
                ["HYBRID", "Híbrido"],
                ["ONSITE", "Presencial"],
              ].map(([v, l]) => (
                <CheckboxRow key={v} id={`wm-${v}`} name="workModes" value={v} label={l} defaultChecked={prefs.workModes?.includes(v as "REMOTE")} />
              ))}
            </div>
          </fieldset>
        </ActionForm>
        <Button asChild variant="teal">
          <Link href="/onboarding/candidate?paso=4">Continuar</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

async function StepExperience({ userId }: { userId: string }) {
  const [claims, employers] = await Promise.all([
    prisma.claim.findMany({ where: { subjectId: userId }, orderBy: { startDate: "desc" } }),
    listApprovedEmployers(),
  ]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>4 · Añade una experiencia</CardTitle>
        <CardDescription>Se guarda como «declarada». En el siguiente paso eliges cómo acreditarla.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {claims.length > 0 && (
          <ul className="divide-y divide-navy-100 rounded-lg border border-navy-100">
            {claims.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <span>
                  <span className="font-medium">{c.role}</span> · {c.employerLabel}
                  <span className="block text-xs text-navy-500">{formatPeriod(c.startDate, c.endDate)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <ClaimStatusBadge status={c.status} />
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/onboarding/candidate?paso=5&claim=${c.id}`}>Acreditar</Link>
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={createClaimAction} submitLabel="Añadir y continuar" submitVariant="teal">
          <input type="hidden" name="next" value="/onboarding/candidate?paso=5" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Empresa verificada en la plataforma" htmlFor="orgId" hint="Si no aparece, escríbela en el campo siguiente.">
              <Select id="orgId" name="orgId" defaultValue="">
                <option value="">— No está registrada —</option>
                {employers.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.legalName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Empresa (si no está registrada)" htmlFor="employerLabel">
              <Input id="employerLabel" name="employerLabel" placeholder="Ej. WebStudio" />
            </Field>
            <Field label="Cargo" htmlFor="role">
              <Input id="role" name="role" required />
            </Field>
            <div />
            <Field label="Fecha de inicio" htmlFor="startDate">
              <Input id="startDate" name="startDate" type="date" required />
            </Field>
            <Field label="Fecha de fin" htmlFor="endDate">
              <Input id="endDate" name="endDate" type="date" />
            </Field>
          </div>
          <CheckboxRow id="current" name="current" label="Trabajo aquí actualmente" />
        </ActionForm>
      </CardContent>
    </Card>
  );
}

async function StepVerify({ userId, claimId }: { userId: string; claimId?: string }) {
  const claim = claimId
    ? await prisma.claim.findFirst({ where: { id: claimId, subjectId: userId } })
    : await prisma.claim.findFirst({ where: { subjectId: userId, status: "DECLARED" }, orderBy: { createdAt: "desc" } });
  return (
    <Card>
      <CardHeader>
        <CardTitle>5 · Elige cómo acreditarla</CardTitle>
        <CardDescription>
          RR. HH. autorizado acredita cargo y fechas; el correo corporativo solo demuestra control del dominio; la revisión documental solo acredita
          lo que aparece en el documento (sintético en la demo).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {claim ? (
          <>
            <p className="text-sm">
              Experiencia seleccionada: <strong>{claim.role}</strong> en <strong>{claim.employerLabel}</strong> ({formatPeriod(claim.startDate, claim.endDate)}).
            </p>
            <Button asChild variant="teal">
              <Link href={`/app/credentials/${claim.id}`}>Elegir método, revisar y solicitar verificación</Link>
            </Button>
          </>
        ) : (
          <Alert variant="info">
            No tienes experiencias pendientes de acreditar.{" "}
            <Link className="underline" href="/onboarding/candidate?paso=4">
              Añade una
            </Link>
            .
          </Alert>
        )}
        <div className="flex flex-wrap gap-2 border-t border-navy-100 pt-4">
          <Button asChild variant="outline">
            <Link href="/app">Ir a mi panel</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/app/jobs">Ver ofertas</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
