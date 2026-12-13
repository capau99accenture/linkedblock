import { ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Field, Select, Textarea } from "@/components/ui/form-controls";
import { AccessDenied } from "@/components/access-denied";
import { ActionForm } from "@/components/action-form";
import { EmptyState } from "@/components/empty-state";
import { JobStatusBadge, KybBadge, Salary } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { guarded } from "@/server/page-guard";
import { listReportsForAdmin } from "@/server/services/reports";
import { listJobsInReview } from "@/server/services/jobs";
import { moderateJobAction, resolveReportAction } from "@/server/actions/admin";
import { REPORT_STATUS_LABEL, REPORT_TARGET_LABEL } from "@/lib/labels";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Denuncias y moderación" };

export default async function AdminReportsPage() {
  const actor = await getActor();
  const res = await guarded(async () => ({
    reports: await listReportsForAdmin(actor),
    inReview: await listJobsInReview(actor),
  }));
  if (res.denied) return <AccessDenied message={res.denied.message} />;
  const { reports, inReview } = res.data;

  return (
    <>
      <PageHeader
        title="Denuncias y moderación"
        description="Revisión humana de ofertas y conductas denunciadas. Tres denuncias abiertas retiran temporalmente una oferta hasta su revisión. No existen listas negras de trabajadores."
      />

      <section aria-labelledby="moderacion" className="mb-8">
        <h2 id="moderacion" className="mb-3 text-lg font-semibold text-navy-950">
          Ofertas en revisión manual ({inReview.length})
        </h2>
        {inReview.length === 0 ? (
          <EmptyState title="No hay ofertas pendientes de moderación" />
        ) : (
          <ul className="space-y-4">
            {inReview.map((j) => (
              <li key={j.id}>
                <Card>
                  <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle>{j.title}</CardTitle>
                      <CardDescription>{j.org.legalName}</CardDescription>
                    </div>
                    <JobStatusBadge status={j.status} />
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {j.reviewNote && (
                      <Alert variant="warning" title="Motivo de la revisión">
                        {j.reviewNote}
                      </Alert>
                    )}
                    <Salary job={j} />
                    <p className="whitespace-pre-line text-sm text-navy-800">{j.description}</p>
                    <ActionForm action={moderateJobAction.bind(null, j.id)} submitLabel="Registrar moderación" submitSize="sm">
                      <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
                        <Field label="Decisión" htmlFor={`mod-${j.id}`}>
                          <Select id={`mod-${j.id}`} name="decision" defaultValue="APPROVE">
                            <option value="APPROVE">Aprobar y publicar</option>
                            <option value="REJECT">Rechazar</option>
                          </Select>
                        </Field>
                        <Field label="Nota para la empresa" htmlFor={`modnote-${j.id}`} hint="Obligatoria al rechazar.">
                          <Textarea id={`modnote-${j.id}`} name="note" className="min-h-16" />
                        </Field>
                      </div>
                    </ActionForm>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="denuncias">
        <h2 id="denuncias" className="mb-3 text-lg font-semibold text-navy-950">
          Denuncias ({reports.filter((r) => r.status === "OPEN").length} abiertas)
        </h2>
        {reports.length === 0 ? (
          <EmptyState title="No hay denuncias" />
        ) : (
          <ul className="space-y-4">
            {reports.map((r) => {
              const open = r.status === "OPEN";
              return (
                <li key={r.id}>
                  <Card>
                    <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                      <div>
                        <CardTitle className="flex items-center gap-2">
                          <ShieldAlert className="size-4" aria-hidden /> {r.reason}
                        </CardTitle>
                        <CardDescription>
                          {REPORT_TARGET_LABEL[r.targetType]}
                          {r.job && (
                            <>
                              : «{r.job.title}» · {r.job.org.legalName}
                            </>
                          )}
                          {r.org && <>: {r.org.legalName}</>} · denunciada por {r.reporter.name} el {formatDateTime(r.createdAt)}
                        </CardDescription>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant={open ? "warning" : r.status === "ACTION_TAKEN" ? "danger" : "neutral"}>{REPORT_STATUS_LABEL[r.status]}</Badge>
                        {r.job && <JobStatusBadge status={r.job.status} />}
                        {r.job && <KybBadge status={r.job.org.kybStatus} />}
                        {r.org && <KybBadge status={r.org.kybStatus} />}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {r.details && <p className="text-sm text-navy-800">«{r.details}»</p>}
                      {r.resolution && <p className="text-sm text-navy-600">Resolución: {r.resolution}</p>}
                      {open && (
                        <ActionForm action={resolveReportAction.bind(null, r.id)} submitLabel="Resolver denuncia" submitSize="sm">
                          <div className="grid gap-3 sm:grid-cols-[260px_1fr]">
                            <Field label="Medida" htmlFor={`act-${r.id}`}>
                              <Select id={`act-${r.id}`} name="action" defaultValue="DISMISS">
                                <option value="DISMISS">Desestimar</option>
                                {r.targetType === "JOB" && <option value="PAUSE_JOB">Pausar la oferta</option>}
                                {r.targetType !== "APPLICATION" && <option value="SUSPEND_ORG">Suspender la organización</option>}
                              </Select>
                            </Field>
                            <Field label="Resolución" htmlFor={`res-${r.id}`} hint="Se comunica a quien denunció y, si procede, a la empresa.">
                              <Textarea id={`res-${r.id}`} name="resolution" required minLength={3} className="min-h-16" />
                            </Field>
                          </div>
                        </ActionForm>
                      )}
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
