import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AccessDenied } from "@/components/access-denied";
import { KybBadge } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { guarded } from "@/server/page-guard";
import { listOrgMembersForSelect } from "@/server/services/jobs";
import { createJobAction } from "@/server/actions/company";
import { CEFR_LEVELS } from "@/lib/domain";
import { CONTRACT_LABEL, MEMBERSHIP_ROLE_LABEL, PERIOD_LABEL, WORK_MODE_LABEL } from "@/lib/labels";
import { addDays } from "@/server/support";

export const metadata = { title: "Nueva oferta" };

export default async function NewJobPage() {
  const actor = await getActor();
  const result = await guarded(() => listOrgMembersForSelect(actor));
  if (result.denied) return <AccessDenied message={result.denied.message} />;
  const members = result.data;
  const me = actor!.memberships[0]!;
  if (me.role !== "EMPLOYER_ADMIN" && me.role !== "RECRUITER") {
    return <AccessDenied message="Solo la administración de la empresa y los recruiters gestionan ofertas." />;
  }
  const defaultExpiry = addDays(new Date(), 60).toISOString().slice(0, 10);
  const minExpiry = addDays(new Date(), 1).toISOString().slice(0, 10);
  const maxExpiry = addDays(new Date(), 119).toISOString().slice(0, 10);

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/company/jobs" className="hover:underline">
            ← Ofertas
          </Link>
        }
        title="Nueva oferta"
        description="Todos los campos marcados son obligatorios. El rango salarial es obligatorio y los requisitos deben ser objetivos."
      />

      {me.org.kybStatus !== "APPROVED" && (
        <Alert variant="warning" className="mb-4" title={<span className="inline-flex items-center gap-2">Empresa: <KybBadge status={me.org.kybStatus} /></span>}>
          Puedes guardar la oferta como borrador, pero no se publicará hasta que la empresa esté verificada.
        </Alert>
      )}

      <ActionForm action={createJobAction} hideSubmit className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Puesto</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Título del puesto *" htmlFor="title" className="sm:col-span-2">
              <Input id="title" name="title" required minLength={4} maxLength={120} placeholder="p. ej. Senior Backend Engineer" />
            </Field>
            <Field label="Descripción *" htmlFor="description" className="sm:col-span-2" hint="Funciones, equipo y condiciones. Mínimo 30 caracteres.">
              <Textarea id="description" name="description" required minLength={30} maxLength={6000} rows={6} />
            </Field>
            <Field label="Ubicación *" htmlFor="location">
              <Input id="location" name="location" required placeholder="p. ej. Madrid (híbrido)" />
            </Field>
            <Field label="Modalidad *" htmlFor="workMode">
              <Select id="workMode" name="workMode" defaultValue="REMOTE" required>
                {Object.entries(WORK_MODE_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tipo de contrato *" htmlFor="contract">
              <Select id="contract" name="contract" defaultValue="PERMANENT" required>
                {Object.entries(CONTRACT_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tecnologías (separadas por comas)" htmlFor="skills">
              <Input id="skills" name="skills" placeholder="Java, Spring Boot, Docker" />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Salario</CardTitle>
            <CardDescription>Rango salarial obligatorio. El máximo no puede superar 2,5 veces el mínimo.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <Field label="Mínimo (€) *" htmlFor="salaryMin">
              <Input id="salaryMin" name="salaryMin" type="number" inputMode="decimal" min={1} step="any" required />
            </Field>
            <Field label="Máximo (€) *" htmlFor="salaryMax">
              <Input id="salaryMax" name="salaryMax" type="number" inputMode="decimal" min={1} step="any" required />
            </Field>
            <Field label="Periodo *" htmlFor="period">
              <Select id="period" name="period" defaultValue="YEAR" required>
                {Object.entries(PERIOD_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Requisitos objetivos</CardTitle>
            <CardDescription>
              Se muestran a cada candidato como «cumple / sin acreditar / no cumple». Nunca descartan a nadie de forma automática. No se
              permiten requisitos sobre atributos protegidos.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Años mínimos de experiencia acreditada" htmlFor="minVerifiedYears">
              <Input id="minVerifiedYears" name="minVerifiedYears" type="number" min={0} max={40} defaultValue={0} />
            </Field>
            <Field label="Habilidades requeridas (separadas por comas)" htmlFor="requiredSkills">
              <Input id="requiredSkills" name="requiredSkills" placeholder="Java, Backend" />
            </Field>
            <Field label="Idioma requerido" htmlFor="language">
              <Input id="language" name="language" placeholder="p. ej. Inglés" />
            </Field>
            <Field label="Nivel de idioma" htmlFor="languageLevel">
              <Select id="languageLevel" name="languageLevel" defaultValue="">
                <option value="">Sin requisito de idioma</option>
                {CEFR_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <label className="flex items-start gap-3 text-sm sm:col-span-2">
              <input type="checkbox" name="requireWorkMode" className="mt-0.5 size-4 accent-teal-700" />
              <span>
                <span className="font-medium">Requerir disponibilidad para la modalidad indicada</span>
                <span className="block text-xs text-navy-600">Se compara con las preferencias declaradas del candidato.</span>
              </span>
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Preguntas esenciales (opcional, máx. 3)</CardTitle>
            <CardDescription>Pregunta solo lo imprescindible: Instant Apply reutiliza el perfil acreditado.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {[1, 2, 3].map((i) => (
              <Field key={i} label={`Pregunta ${i}`} htmlFor={`question${i}`}>
                <Input id={`question${i}`} name={`question${i}`} maxLength={200} />
              </Field>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Publicación</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Fecha de caducidad *" htmlFor="expiresAt" hint="Entre mañana y 120 días.">
              <Input id="expiresAt" name="expiresAt" type="date" required defaultValue={defaultExpiry} min={minExpiry} max={maxExpiry} />
            </Field>
            <Field label="Persona responsable de la contratación *" htmlFor="ownerId">
              <Select id="ownerId" name="ownerId" defaultValue={actor!.userId} required>
                {members.map((m) => (
                  <option key={m.userId} value={m.user.id}>
                    {m.user.name} — {MEMBERSHIP_ROLE_LABEL[m.role]}
                  </option>
                ))}
              </Select>
            </Field>
            <Alert variant="warning" className="sm:col-span-2">
              No se permiten cuotas, tasas ni pagos de ningún tipo a los candidatos. Las ofertas que lo sugieran quedan en revisión manual y
              pueden suponer la suspensión de la empresa.
            </Alert>
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-2">
          <SubmitButton name="intent" value="draft" variant="outline" pendingLabel="Guardando…">
            Guardar borrador
          </SubmitButton>
          <SubmitButton name="intent" value="publish" variant="teal" pendingLabel="Publicando…">
            Guardar y publicar
          </SubmitButton>
        </div>
      </ActionForm>
    </>
  );
}
