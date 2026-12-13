import { FileText, Lock } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Field, Select } from "@/components/ui/form-controls";
import { AccessDenied } from "@/components/access-denied";
import { ActionForm } from "@/components/action-form";
import { DecisionForm } from "@/components/decision-form";
import { EmptyState } from "@/components/empty-state";
import { RequestStatusBadge, ScopeChips } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { guarded } from "@/server/page-guard";
import { getRequestForDecision, listReviewQueue } from "@/server/services/reviews";
import { decideRequestAction } from "@/server/actions/company";
import { assignReviewerAction } from "@/server/actions/admin";
import { jsonArray } from "@/server/json";
import { EVIDENCE_TYPE_LABEL, FIELD_LABEL } from "@/lib/labels";
import { formatDate, formatDateTime, formatPeriod } from "@/lib/format";

export const metadata = { title: "Revisión documental" };

export default async function ReviewsPage() {
  const actor = await getActor();
  const res = await guarded(async () => {
    const queue = await listReviewQueue(actor);
    // Evidence details are loaded only for the assigned reviewer's pending items.
    const details =
      queue.viewer === "REVIEWER"
        ? await Promise.all(queue.requests.filter((r) => r.status === "PENDING").map((r) => getRequestForDecision(actor, r.id)))
        : [];
    return { queue, details };
  });
  if (res.denied) return <AccessDenied message={res.denied.message} />;
  const { queue, details } = res.data;
  const detailById = new Map(details.map((d) => [d.id, d]));
  const isReviewer = queue.viewer === "REVIEWER";
  const pending = queue.requests.filter((r) => r.status === "PENDING");
  const others = queue.requests.filter((r) => r.status !== "PENDING");

  return (
    <>
      <PageHeader
        title={isReviewer ? "Mis revisiones asignadas" : "Cola de revisión documental"}
        description={
          isReviewer
            ? "Solo ves las evidencias que se te han asignado. Puedes acreditar únicamente los campos que el documento evidencia."
            : "Vista de metadatos para asignar revisores. La administración no puede ver evidencias ni aprobarlas (mínimo privilegio)."
        }
      />
      <Alert variant="warning" className="mb-6" title="Documentos sintéticos">
        En esta demo nunca se suben documentos reales: cada evidencia es una muestra sintética generada por la plataforma.
      </Alert>

      <section aria-labelledby="pendientes">
        <h2 id="pendientes" className="mb-3 text-lg font-semibold text-navy-950">
          Pendientes ({pending.length})
        </h2>
        {pending.length === 0 ? (
          <EmptyState title="No hay revisiones pendientes" description={isReviewer ? "Cuando se te asigne una evidencia aparecerá aquí." : undefined} />
        ) : (
          <ul className="space-y-4">
            {pending.map((r) => {
              const requested = jsonArray<string>(r.requestedFields);
              const detail = detailById.get(r.id);
              const evidenced = new Set(detail ? detail.evidence.flatMap((e) => jsonArray<string>(e.supportsFields)) : []);
              const allowed = requested.filter((f) => evidenced.has(f));
              return (
                <li key={r.id}>
                  <Card>
                    <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                      <div>
                        <CardTitle>
                          {r.claim.role} · {r.claim.employerLabel}
                        </CardTitle>
                        <CardDescription>
                          {r.claim.subject.name} · solicitada el {formatDateTime(r.createdAt)} · {r._count.evidence} evidencia(s)
                        </CardDescription>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <RequestStatusBadge status={r.status} />
                        <Badge variant="neutral">Revisor: {r.reviewer?.name ?? "sin asignar"}</Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <p className="mb-1 text-xs font-medium text-navy-600">Campos solicitados</p>
                        <ScopeChips fields={requested} />
                      </div>

                      {isReviewer && detail ? (
                        <>
                          <dl className="grid gap-3 text-sm sm:grid-cols-3">
                            <div>
                              <dt className="text-xs text-navy-500">Empleador declarado</dt>
                              <dd className="font-medium">{detail.claim.employerLabel}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-navy-500">Cargo declarado</dt>
                              <dd className="font-medium">{detail.claim.role}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-navy-500">Periodo declarado</dt>
                              <dd className="font-medium">{formatPeriod(detail.claim.startDate, detail.claim.endDate)}</dd>
                            </div>
                          </dl>
                          <div className="grid gap-3 md:grid-cols-2">
                            {detail.evidence.map((e) => (
                              <figure key={e.id} className="rounded-lg border-2 border-dashed border-amber-400 bg-amber-50/60 p-4">
                                <div className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                                  <FileText className="size-4" aria-hidden />
                                  {EVIDENCE_TYPE_LABEL[e.type]}
                                </div>
                                <p className="mt-1 text-xs font-bold uppercase tracking-wide text-amber-900">Documento sintético — muestra de demostración</p>
                                <div className="mt-3 space-y-1 rounded bg-white p-3 font-mono text-xs text-navy-800" aria-label="Contenido de la muestra sintética">
                                  {jsonArray<string>(e.supportsFields).map((f) => (
                                    <p key={f}>
                                      {FIELD_LABEL[f]}:{" "}
                                      {f === "employer"
                                        ? detail.claim.employerLabel
                                        : f === "role"
                                          ? detail.claim.role
                                          : f === "startDate"
                                            ? formatDate(detail.claim.startDate)
                                            : detail.claim.endDate
                                              ? formatDate(detail.claim.endDate)
                                              : "vigente"}
                                    </p>
                                  ))}
                                </div>
                                <figcaption className="mt-3 space-y-2">
                                  <p className="text-xs text-navy-600">Este documento puede respaldar:</p>
                                  <ScopeChips fields={jsonArray<string>(e.supportsFields)} />
                                  <p className="text-xs text-navy-500">
                                    Recibida el {formatDate(e.createdAt)} · conservación {e.retentionUntil ? `hasta el ${formatDate(e.retentionUntil)}` : "30 días tras la decisión"}
                                  </p>
                                </figcaption>
                              </figure>
                            ))}
                          </div>
                          <DecisionForm
                            action={decideRequestAction.bind(null, r.id)}
                            requestedFields={requested}
                            allowedFields={allowed}
                            scopeNote="La revisión documental solo puede acreditar los campos que aparecen en la evidencia. El resto debe acreditarse por otro método (por ejemplo, RR. HH.)."
                          />
                        </>
                      ) : (
                        <div className="space-y-3">
                          <p className="flex items-center gap-1.5 text-sm text-navy-600">
                            <Lock className="size-4" aria-hidden /> Contenido de la evidencia no visible para la administración.
                          </p>
                          {queue.reviewers.length > 0 && (
                            <ActionForm action={assignReviewerAction.bind(null, r.id)} submitLabel="Reasignar" submitSize="sm" inline>
                              <Field label="Revisor asignado" htmlFor={`reviewer-${r.id}`}>
                                <Select id={`reviewer-${r.id}`} name="reviewerId" defaultValue={r.reviewer?.id ?? queue.reviewers[0]!.id}>
                                  {queue.reviewers.map((rv) => (
                                    <option key={rv.id} value={rv.id}>
                                      {rv.name}
                                    </option>
                                  ))}
                                </Select>
                              </Field>
                            </ActionForm>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="historial" className="mt-8">
        <h2 id="historial" className="mb-3 text-lg font-semibold text-navy-950">
          Historial ({others.length})
        </h2>
        {others.length === 0 ? (
          <p className="text-sm text-navy-600">Sin decisiones anteriores.</p>
        ) : (
          <Card>
            <CardContent className="overflow-x-auto pt-5">
              <table className="w-full min-w-[560px] text-left text-sm">
                <caption className="sr-only">Revisiones decididas</caption>
                <thead className="border-b border-navy-100 text-xs text-navy-500">
                  <tr>
                    <th scope="col" className="py-2 pr-3 font-medium">Experiencia</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Candidato/a</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Revisor</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Estado</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Decisión</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-50">
                  {others.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 pr-3">
                        {r.claim.role} · {r.claim.employerLabel}
                      </td>
                      <td className="py-2 pr-3">{r.claim.subject.name}</td>
                      <td className="py-2 pr-3">{r.reviewer?.name ?? "—"}</td>
                      <td className="py-2 pr-3">
                        <RequestStatusBadge status={r.status} />
                      </td>
                      <td className="py-2 pr-3 text-navy-600">{formatDate(r.decidedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </section>
    </>
  );
}
