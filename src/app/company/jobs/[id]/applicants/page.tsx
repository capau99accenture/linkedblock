import Link from "next/link";
import { Scale } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Field, Label, Select, Textarea } from "@/components/ui/form-controls";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import { AccessDenied } from "@/components/access-denied";
import { EmptyState } from "@/components/empty-state";
import { ApplicationStatusBadge, IdentityBadge, JobStatusBadge } from "@/components/domain";
import { ApplicantDialog } from "@/components/company/applicant-dialog";
import { ApplicantSnapshot } from "@/components/company/applicant-snapshot";
import { getActor } from "@/server/auth/session";
import { guarded } from "@/server/page-guard";
import { listJobApplicants } from "@/server/services/applications";
import { changeStageAction, internalNoteAction, orgMessageAction } from "@/server/actions/company";
import { reportAction } from "@/server/actions/candidate";
import { BOARD_COLUMNS, RECRUITER_STAGES } from "@/lib/domain";
import { APPLICATION_STATUS_LABEL, REPORT_REASONS } from "@/lib/labels";
import { formatDate, formatDateTime } from "@/lib/format";

export const metadata = { title: "Candidatos (ATS)" };

export default async function ApplicantsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ stage?: string; requirement?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const actor = await getActor();
  const result = await guarded(() => listJobApplicants(actor, id, { stage: sp.stage ?? "", requirement: sp.requirement ?? "" }));
  if (result.denied) return <AccessDenied message={result.denied.message} />;
  const { job, requirements, applicants } = result.data;
  const filtered = Boolean(sp.stage || sp.requirement);

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/company/jobs" className="hover:underline">
            ← Ofertas
          </Link>
        }
        title={job.title}
        description={`${applicants.length} candidatura(s)${filtered ? " con los filtros aplicados" : ""}.`}
        actions={<JobStatusBadge status={job.status} />}
      />

      <Alert variant="info" className="mb-4" title="Decisiones humanas: sin ranking ni descarte automático">
        La plataforma no puntúa, ordena ni rechaza candidaturas. Los requisitos se muestran como información (cumple / sin acreditar / no
        cumple) y cada cambio de etapa lo decide una persona del equipo. La persona candidata ve el historial de etapas, nunca las notas
        internas.
      </Alert>

      <form method="get" className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-navy-100 bg-white p-4" aria-label="Filtrar candidaturas">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="stage">Etapa</Label>
          <Select id="stage" name="stage" defaultValue={sp.stage ?? ""} className="w-48">
            <option value="">Todas</option>
            {BOARD_COLUMNS.map((s) => (
              <option key={s} value={s}>
                {APPLICATION_STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="requirement">Requisito objetivo</Label>
          <Select id="requirement" name="requirement" defaultValue={sp.requirement ?? ""} className="w-72">
            <option value="">Sin filtro</option>
            {requirements.map((r) => (
              <option key={r.id} value={r.id}>
                Cumple: {r.label}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
        {filtered && (
          <Button asChild variant="ghost">
            <Link href={`/company/jobs/${job.id}/applicants`}>Quitar filtros</Link>
          </Button>
        )}
      </form>

      {applicants.length === 0 ? (
        <EmptyState
          title={filtered ? "Ninguna candidatura coincide con los filtros" : "Todavía no hay candidaturas"}
          description={filtered ? "Prueba con otros filtros." : "Cuando alguien aplique con Instant Apply aparecerá aquí."}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" role="region" aria-label="Tablero de candidaturas por etapa">
          {BOARD_COLUMNS.map((stage) => {
            const items = applicants.filter((a) => a.status === stage);
            if (filtered && items.length === 0) return null;
            return (
              <section key={stage} aria-labelledby={`col-${stage}`} className="flex flex-col gap-3 rounded-xl bg-navy-100/60 p-3">
                <h2 id={`col-${stage}`} className="flex items-center justify-between text-sm font-semibold text-navy-900">
                  {APPLICATION_STATUS_LABEL[stage]}
                  <span className="rounded-full bg-white px-2 text-xs text-navy-700">{items.length}</span>
                </h2>
                {items.length === 0 && <p className="text-xs text-navy-500">Sin candidaturas.</p>}
                {items.map((app) => {
                  const snap = app.snapshot;
                  const redacted = Boolean(app.redactedAt) || !snap?.candidate;
                  const locked = redacted || app.status === "WITHDRAWN";
                  const met = redacted ? 0 : snap.requirementMatches.filter((m) => m.status === "MET").length;
                  const name = redacted ? "Candidatura suprimida" : snap.candidate.displayName;
                  return (
                    <Card key={app.id} className="shadow-none">
                      <CardContent className="space-y-3 p-4">
                        <div>
                          <p className="font-semibold text-navy-950">{name}</p>
                          {!redacted && (
                            <>
                              <p className="text-xs text-navy-600">{snap.candidate.headline}</p>
                              <IdentityBadge verified={snap.candidate.identityVerified} />
                            </>
                          )}
                        </div>
                        {!redacted && (
                          <div className="flex flex-wrap gap-1.5">
                            <Badge variant="success">{snap.credentials.length} credencial(es)</Badge>
                            {snap.requirementMatches.length > 0 && (
                              <Badge variant="neutral">
                                {met}/{snap.requirementMatches.length} requisitos cumplidos
                              </Badge>
                            )}
                          </div>
                        )}
                        <p className="text-xs text-navy-500">Enviada el {formatDate(app.submittedAt)}</p>

                        {locked ? (
                          <p className="text-xs text-navy-600">
                            {redacted ? "Datos suprimidos o fuera del plazo de conservación." : "Retirada por la persona candidata: no se puede mover."}
                          </p>
                        ) : (
                          <ActionForm action={changeStageAction.bind(null, app.id)} submitLabel="Mover" submitSize="sm" submitVariant="default" inline>
                            <label htmlFor={`stage-${app.id}`} className="text-xs font-medium text-navy-800">
                              Etapa de {name}
                            </label>
                            <Select id={`stage-${app.id}`} name="status" defaultValue={app.status} className="h-8 text-xs">
                              {RECRUITER_STAGES.map((s) => (
                                <option key={s} value={s}>
                                  {APPLICATION_STATUS_LABEL[s]}
                                </option>
                              ))}
                            </Select>
                          </ActionForm>
                        )}

                        <ApplicantDialog title={name} description={`Candidatura a «${job.title}» · ${APPLICATION_STATUS_LABEL[app.status]}`}>
                          <div className="space-y-6">
                            {redacted ? (
                              <Alert variant="info">El contenido de esta candidatura se ha suprimido (derecho de supresión o plazo de conservación).</Alert>
                            ) : (
                              <ApplicantSnapshot snapshot={snap} />
                            )}

                            <section aria-labelledby={`hist-${app.id}`}>
                              <h3 id={`hist-${app.id}`} className="mb-2 text-sm font-semibold text-navy-900">
                                Historial de etapas
                              </h3>
                              <ol className="space-y-1 text-sm">
                                {app.events.map((e) => (
                                  <li key={e.id} className="flex flex-wrap items-center gap-2">
                                    <ApplicationStatusBadge status={e.status} />
                                    <span className="text-xs text-navy-500">{formatDateTime(e.createdAt)}</span>
                                  </li>
                                ))}
                              </ol>
                            </section>

                            <section aria-labelledby={`notes-${app.id}`} className="rounded-lg border border-amber-300 bg-amber-50 p-3">
                              <h3 id={`notes-${app.id}`} className="mb-2 text-sm font-semibold text-amber-950">
                                Notas internas — no visibles para la persona candidata
                              </h3>
                              {app.notes.length === 0 ? (
                                <p className="text-xs text-amber-900">Sin notas internas.</p>
                              ) : (
                                <ul className="mb-3 space-y-2 text-sm">
                                  {app.notes.map((n) => (
                                    <li key={n.id}>
                                      <p>{n.body}</p>
                                      <p className="text-xs text-amber-900">{formatDateTime(n.createdAt)}</p>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {!redacted && (
                                <ActionForm action={internalNoteAction.bind(null, app.id)} submitLabel="Guardar nota interna" submitSize="sm" submitVariant="outline" resetOnSuccess>
                                  <Field label="Nueva nota interna" htmlFor={`note-${app.id}`}>
                                    <Textarea id={`note-${app.id}`} name="body" required maxLength={2000} className="min-h-16" />
                                  </Field>
                                </ActionForm>
                              )}
                            </section>

                            <section aria-labelledby={`msgs-${app.id}`} className="rounded-lg border border-navy-100 p-3">
                              <h3 id={`msgs-${app.id}`} className="mb-2 text-sm font-semibold text-navy-900">
                                Mensajes con la persona candidata (visibles para ella)
                              </h3>
                              {app.messages.length === 0 ? (
                                <p className="text-xs text-navy-600">Sin mensajes.</p>
                              ) : (
                                <ul className="mb-3 space-y-2 text-sm">
                                  {app.messages.map((m) => (
                                    <li key={m.id} className={m.fromOrg ? "rounded-md bg-navy-50 p-2" : "rounded-md bg-teal-50 p-2"}>
                                      <p className="text-xs font-medium text-navy-700">{m.fromOrg ? "Empresa" : "Persona candidata"}</p>
                                      <p>{m.body}</p>
                                      <p className="text-xs text-navy-500">{formatDateTime(m.createdAt)}</p>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {!locked && (
                                <ActionForm action={orgMessageAction.bind(null, app.id)} submitLabel="Enviar mensaje" submitSize="sm" resetOnSuccess>
                                  <Field label="Mensaje" htmlFor={`msg-${app.id}`}>
                                    <Textarea id={`msg-${app.id}`} name="body" required maxLength={2000} className="min-h-16" />
                                  </Field>
                                </ActionForm>
                              )}
                            </section>
                          </div>
                        </ApplicantDialog>

                        {!redacted && (
                          <ConfirmAction
                            action={reportAction.bind(null, "APPLICATION", app.id)}
                            triggerLabel="Denunciar abuso"
                            title="Denunciar esta candidatura"
                            description="Úsalo para spam, suplantación o comportamiento abusivo. La revisa el equipo de moderación."
                            confirmLabel="Enviar denuncia"
                            confirmVariant="destructive"
                            variant="ghost"
                          >
                            <Field label="Motivo" htmlFor={`reason-${app.id}`}>
                              <Select id={`reason-${app.id}`} name="reason" required defaultValue={REPORT_REASONS[4]}>
                                {REPORT_REASONS.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </Select>
                            </Field>
                            <Field label="Detalles (opcional)" htmlFor={`details-${app.id}`}>
                              <Textarea id={`details-${app.id}`} name="details" maxLength={1500} />
                            </Field>
                          </ConfirmAction>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </section>
            );
          })}
        </div>
      )}

      <p className="mt-4 flex items-center gap-2 text-xs text-navy-600">
        <Scale className="size-4" aria-hidden /> Sin filtros por atributos protegidos. Las candidaturas descartadas se conservan 180 días (valor
        por defecto de la demo, sujeto a revisión legal).
      </p>
    </>
  );
}
