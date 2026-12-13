import Link from "next/link";
import { Building2, Flag, Zap } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Field, Select, Textarea } from "@/components/ui/form-controls";
import { ConfirmAction } from "@/components/confirm-action";
import { MatchList, Salary, SkillTags, VerifiedEmployerBadge } from "@/components/domain";
import { InstantApplyDialog } from "@/components/candidate/instant-apply";
import { getActor } from "@/server/auth/session";
import { prepareInstantApply } from "@/server/services/applications";
import { jobSkills } from "@/server/services/jobs";
import { guarded } from "@/server/page-guard";
import { applyAction, reportAction } from "@/server/actions/candidate";
import { CONTRACT_LABEL, METHOD_SHORT_LABEL, REPORT_REASONS, WORK_MODE_LABEL } from "@/lib/labels";
import { formatDate, formatPeriod } from "@/lib/format";

export const metadata = { title: "Oferta" };

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  const { data: prep } = await guarded(() => prepareInstantApply(actor, id));
  if (!prep) return null;
  const { job, matches, questions } = prep;

  const credentials = prep.credentials.map((c) => {
    const f = (c.verifiedFields ?? {}) as Record<string, string | null>;
    return {
      id: c.id,
      label:
        c.method === "CORPORATE_EMAIL"
          ? `Dominio de correo @${f.emailDomain ?? ""} · ${c.claim.employerLabel}`
          : `${f.role ?? c.claim.role} · ${f.employer ?? c.claim.employerLabel}`,
      detail: `${METHOD_SHORT_LABEL[c.method]} · ${c.issuerLabel}${c.method !== "CORPORATE_EMAIL" && "startDate" in f ? ` · ${formatPeriod(f.startDate ?? null, f.endDate ?? null)}` : ""}`,
    };
  });
  const declared = prep.declaredClaims.map((c) => ({
    id: c.id,
    label: `${c.role} · ${c.employerLabel}`,
    detail: formatPeriod(c.startDate, c.endDate),
  }));

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/app/jobs" className="hover:underline">
            ← Ofertas
          </Link>
        }
        title={job.title}
        description={`${job.org.legalName} · ${job.location} · ${WORK_MODE_LABEL[job.workMode]} · ${CONTRACT_LABEL[job.contract]}`}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-navy-800 text-white" aria-hidden>
                  <Building2 className="size-5" />
                </span>
                <div>
                  <p className="font-medium text-navy-900">{job.org.legalName}</p>
                  <VerifiedEmployerBadge kybStatus={job.org.kybStatus} />
                  <p className="mt-1 text-xs text-navy-600">
                    Empresa verificada no significa que cada oferta haya sido comprobada de forma independiente. Si algo no encaja,
                    denúnciala.
                  </p>
                </div>
              </div>
              <Salary job={job} />
              <SkillTags skills={jobSkills(job)} />
              <div className="whitespace-pre-line text-sm leading-relaxed text-navy-800">{job.description}</div>
              <dl className="grid gap-x-6 gap-y-2 border-t border-navy-100 pt-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-navy-500">Responsable de contratación</dt>
                  <dd className="font-medium">{job.owner.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-navy-500">Publicada</dt>
                  <dd>{formatDate(job.publishedAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-navy-500">Caduca</dt>
                  <dd>{formatDate(job.expiresAt)}</dd>
                </div>
              </dl>
              <p className="text-xs text-navy-500">Oferta ficticia de demostración. Ninguna oferta puede pedirte pagos para participar.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Compatibilidad con tu perfil</CardTitle>
              <CardDescription>
                Explicación orientativa de los requisitos objetivos. No hay rechazo automático: la decisión siempre la toma una persona.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MatchList matches={matches} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="border-teal-200">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Zap className="size-4 text-teal-700" aria-hidden /> Instant Apply
              </CardTitle>
              <CardDescription>
                {prep.existingApplicationId
                  ? "Ya tienes una candidatura activa para esta oferta."
                  : "Tu perfil contiene los datos necesarios. Revisarás exactamente qué se comparte antes de confirmar."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {prep.existingApplicationId ? (
                <Button asChild variant="outline" className="w-full">
                  <Link href={`/app/applications/${prep.existingApplicationId}`}>Ver mi candidatura</Link>
                </Button>
              ) : (
                <InstantApplyDialog
                  action={applyAction.bind(null, job.id)}
                  jobTitle={job.title}
                  orgName={job.org.legalName}
                  profile={{
                    displayName: prep.profile.displayName,
                    headline: prep.profile.headline,
                    location: prep.profile.location,
                    identityVerified: prep.profile.identityVerified,
                  }}
                  credentials={credentials}
                  declared={declared}
                  salaryDefault={prep.preferences.salaryExpectation ? Math.round(prep.preferences.salaryExpectation / 100) : null}
                  availabilityDefault={prep.preferences.availabilityDays ?? null}
                  questions={questions}
                />
              )}
              {!actor?.identityVerified && !prep.existingApplicationId && (
                <Alert variant="info" className="mt-3">
                  Puedes aplicar sin verificar tu identidad, pero la empresa verá que no está verificada.
                </Alert>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Flag className="size-4" aria-hidden /> ¿Algo no encaja?
              </CardTitle>
              <CardDescription>Denuncia ofertas fraudulentas, engañosas o que pidan pagos. La revisa una persona.</CardDescription>
            </CardHeader>
            <CardContent>
              <ConfirmAction
                action={reportAction.bind(null, "JOB", job.id)}
                triggerLabel="Denunciar oferta"
                title="Denunciar esta oferta"
                description="La denuncia es confidencial y la revisa el equipo de moderación."
                confirmLabel="Enviar denuncia"
              >
                <Field label="Motivo" htmlFor="report-reason">
                  <Select id="report-reason" name="reason" required defaultValue={REPORT_REASONS[0]}>
                    {REPORT_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Detalles (opcional)" htmlFor="report-details">
                  <Textarea id="report-details" name="details" maxLength={1500} />
                </Field>
              </ConfirmAction>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
