import Link from "next/link";
import { Lock } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Field, Input, Textarea } from "@/components/ui/form-controls";
import { ActionForm } from "@/components/action-form";
import { EmptyState } from "@/components/empty-state";
import { IdentityBadge, ProfileTimeline, StatTile, type TimelineItem } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { getMyProfile, readLanguages, readPreferences, readSkills } from "@/server/services/profile";
import { guarded } from "@/server/page-guard";
import { importCvAction, simulateIdentityAction, updateProfileAction } from "@/server/actions/candidate";
import { WORK_MODE_LABEL } from "@/lib/labels";
import { initials } from "@/lib/utils";
import { yearsLabel } from "@/lib/format";

export const metadata = { title: "Mi perfil" };

export default async function ProfilePage() {
  const actor = await getActor();
  const { data: me } = await guarded(() => getMyProfile(actor));
  if (!me) return null;

  const { profile, user, claims, stats } = me;
  const prefs = readPreferences(profile.preferences);
  const skills = readSkills(profile.skills);
  const languages = readLanguages(profile.languages);
  const verified = user.identityStatus === "VERIFIED_SIMULATED";

  const timeline: TimelineItem[] = claims.map((c) => {
    const employment = c.credentials.find((cr) => cr.method !== "CORPORATE_EMAIL");
    return {
      id: c.id,
      role: c.role,
      employer: c.employerLabel,
      startDate: c.startDate,
      endDate: c.endDate,
      status: c.status,
      method: employment?.method ?? null,
      href: `/app/credentials/${c.id}`,
    };
  });

  return (
    <>
      <PageHeader
        title="Mi perfil"
        description="Tu perfil tiene dos partes: datos dinámicos que puedes editar libremente e historial acreditado, que solo cambia mediante nuevas credenciales firmadas."
        actions={
          <Button asChild variant="outline">
            <Link href="/app/credentials/new">Añadir experiencia</Link>
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="overflow-hidden lg:col-span-3">
          <div className="h-16 bg-navy-900" aria-hidden />
          <CardContent className="pt-0">
            <div className="-mt-8 flex flex-wrap items-end gap-4">
              <span
                className="grid size-16 place-items-center rounded-full bg-teal-600 text-xl font-semibold text-white ring-4 ring-white"
                aria-hidden
              >
                {initials(profile.displayName)}
              </span>
              <div className="min-w-0 pb-1">
                <h2 className="text-xl font-semibold text-navy-950">{profile.displayName}</h2>
                <IdentityBadge verified={verified} />
              </div>
            </div>
            <p className="mt-3 text-sm font-medium text-navy-900">{profile.headline || "Sin titular profesional"}</p>
            <p className="text-sm text-navy-600">{profile.location || "Ubicación no indicada"}</p>
            {profile.bio && <p className="mt-3 text-sm text-navy-700">{profile.bio}</p>}

            <div className="mt-5 grid grid-cols-3 gap-4 border-y border-navy-100 py-4">
              <StatTile value={yearsLabel(stats.declaredYears)} label="Experiencia declarada" />
              <StatTile value={`${stats.accredited}/${stats.totalClaims}`} label="Empleos acreditados" />
              <StatTile value={stats.credentials} label="Credenciales vigentes" />
            </div>

            <h3 className="mb-3 mt-5 text-sm font-semibold text-navy-900">Historial profesional</h3>
            {timeline.length === 0 ? (
              <EmptyState
                title="Sin experiencia añadida"
                description="Añade tus experiencias o importa un CV de muestra para empezar."
              />
            ) : (
              <ProfileTimeline items={timeline} />
            )}
            <p className="mt-5 flex items-start gap-1.5 border-t border-navy-100 pt-3 text-xs text-navy-600">
              <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Las credenciales acreditadas tienen firma digital y prueba de integridad (libro mayor simulado). No puedes sobrescribir una
              experiencia acreditada: las correcciones generan una nueva versión emitida por quien la acreditó.
            </p>
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Identidad</CardTitle>
              <CardDescription>
                En esta demo la comprobación de identidad es una simulación: no se solicitan ni almacenan documentos reales.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {verified ? (
                <Alert variant="success">Identidad marcada como verificada (simulada).</Alert>
              ) : (
                <ActionForm action={simulateIdentityAction} submitLabel="Simular comprobación de identidad" submitVariant="teal" />
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Importar CV de muestra</CardTitle>
              <CardDescription>
                Simula la lectura de un CV: crea experiencias <strong>declaradas</strong> (sin acreditar) y añade habilidades. No se sube
                ningún archivo.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ActionForm action={importCvAction} submitLabel="Importar CV de muestra" submitVariant="outline" />
            </CardContent>
          </Card>
          <Alert variant="info" title="Qué se puede editar aquí">
            Fotografía (iniciales en la demo), titular, biografía, ubicación, habilidades, idiomas declarados y preferencias privadas. El historial
            acreditado se gestiona en{" "}
            <Link href="/app/credentials" className="underline">
              Credenciales
            </Link>
            .
          </Alert>
        </div>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Perfil dinámico</CardTitle>
          <CardDescription>
            Las expectativas salariales y la disponibilidad son privadas: solo se comparten si las marcas al presentar una candidatura.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ActionForm action={updateProfileAction} submitLabel="Guardar perfil">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre profesional" htmlFor="displayName">
                <Input id="displayName" name="displayName" defaultValue={profile.displayName} required minLength={2} maxLength={80} />
              </Field>
              <Field label="Titular" htmlFor="headline" hint="Por ejemplo: Senior Software Engineer">
                <Input id="headline" name="headline" defaultValue={profile.headline} maxLength={120} aria-describedby="headline-hint" />
              </Field>
              <Field label="Ubicación" htmlFor="location">
                <Input id="location" name="location" defaultValue={profile.location} maxLength={80} />
              </Field>
              <Field label="Habilidades" htmlFor="skills" hint="Separadas por comas. Son autodeclaradas.">
                <Input id="skills" name="skills" defaultValue={skills.join(", ")} aria-describedby="skills-hint" />
              </Field>
              <Field label="Idiomas" htmlFor="languages" hint="Formato «Idioma:Nivel», p. ej. Inglés:B2, Español:Nativo">
                <Input
                  id="languages"
                  name="languages"
                  defaultValue={languages.map((l) => `${l.name}:${l.level}`).join(", ")}
                  aria-describedby="languages-hint"
                />
              </Field>
              <Field label="Expectativa salarial anual (€) — privada" htmlFor="salaryExpectation">
                <Input
                  id="salaryExpectation"
                  name="salaryExpectation"
                  type="number"
                  min={0}
                  step={500}
                  inputMode="numeric"
                  defaultValue={prefs.salaryExpectation ? Math.round(prefs.salaryExpectation / 100) : ""}
                />
              </Field>
              <Field label="Disponibilidad para incorporarte (días) — privada" htmlFor="availabilityDays">
                <Input
                  id="availabilityDays"
                  name="availabilityDays"
                  type="number"
                  min={0}
                  max={365}
                  inputMode="numeric"
                  defaultValue={prefs.availabilityDays ?? ""}
                />
              </Field>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-medium text-navy-900">Modalidades que te interesan</legend>
                <div className="flex flex-wrap gap-4">
                  {(["REMOTE", "HYBRID", "ONSITE"] as const).map((m) => (
                    <label key={m} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="workModes"
                        value={m}
                        defaultChecked={(prefs.workModes ?? []).includes(m)}
                        className="size-4 accent-teal-700"
                      />
                      {WORK_MODE_LABEL[m]}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            <Field label="Biografía" htmlFor="bio">
              <Textarea id="bio" name="bio" defaultValue={profile.bio} maxLength={1500} />
            </Field>
          </ActionForm>
        </CardContent>
      </Card>
    </>
  );
}
