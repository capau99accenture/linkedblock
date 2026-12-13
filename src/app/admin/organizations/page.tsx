import { Building2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Field, Select, Textarea } from "@/components/ui/form-controls";
import { AccessDenied } from "@/components/access-denied";
import { ActionForm } from "@/components/action-form";
import { EmptyState } from "@/components/empty-state";
import { KybBadge } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { guarded } from "@/server/page-guard";
import { listOrganizationsForAdmin } from "@/server/services/organizations";
import { decideOrganizationAction } from "@/server/actions/admin";
import { PLAN_LABEL } from "@/lib/labels";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Empresas (KYB)" };

/** Valid KYB transitions per current status (mirrors the service rules). */
const DECISIONS: Record<string, { value: string; label: string }[]> = {
  PENDING: [
    { value: "APPROVE", label: "Aprobar (empresa verificada)" },
    { value: "NEEDS_INFO", label: "Solicitar más información" },
    { value: "REJECT", label: "Rechazar" },
  ],
  NEEDS_INFO: [
    { value: "APPROVE", label: "Aprobar (empresa verificada)" },
    { value: "REJECT", label: "Rechazar" },
  ],
  APPROVED: [{ value: "SUSPEND", label: "Suspender (no podrá publicar ni emitir)" }],
  SUSPENDED: [{ value: "REINSTATE", label: "Reactivar" }],
  REJECTED: [],
};

export default async function AdminOrganizationsPage() {
  const actor = await getActor();
  const res = await guarded(() => listOrganizationsForAdmin(actor));
  if (res.denied) return <AccessDenied message={res.denied.message} />;
  const orgs = res.data;

  return (
    <>
      <PageHeader
        title="Verificación de empresas (KYB)"
        description="Revisión simulada de existencia jurídica, dominio y representante. Solo las empresas aprobadas pueden publicar ofertas o emitir credenciales; las suspendidas no pueden hacer ninguna de las dos cosas."
      />
      <Alert variant="info" className="mb-6" title="La aprobación de la empresa es independiente de la moderación de ofertas">
        Una empresa verificada no garantiza que cada oferta sea legítima: las ofertas pasan sus propias comprobaciones y pueden ser denunciadas.
        Al aprobar una empresa, las invitaciones pendientes de candidatos dirigidas a su dominio se vinculan automáticamente a su bandeja de RR. HH.
      </Alert>

      {orgs.length === 0 ? (
        <EmptyState title="No hay organizaciones registradas" />
      ) : (
        <ul className="space-y-4">
          {orgs.map((o) => {
            const options = DECISIONS[o.kybStatus] ?? [];
            return (
              <li key={o.id}>
                <Card>
                  <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-navy-800 text-white" aria-hidden>
                        <Building2 className="size-5" />
                      </span>
                      <div>
                        <CardTitle>{o.legalName}</CardTitle>
                        <p className="text-sm text-navy-600">
                          {o.domain} · {o.country} · Registro {o.registrationId}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <KybBadge status={o.kybStatus} />
                      <Badge variant="neutral">{PLAN_LABEL[o.plan]}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <dt className="text-xs text-navy-500">Representante</dt>
                        <dd className="font-medium">{o.representativeName}</dd>
                        <dd className="text-xs text-navy-600">{o.representativeEmail}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-navy-500">Alta · última revisión</dt>
                        <dd>
                          {formatDate(o.createdAt)} · {formatDate(o.reviewedAt)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-navy-500">Miembros · ofertas</dt>
                        <dd>
                          {o._count.memberships} · {o._count.jobs}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-navy-500">Credenciales emitidas</dt>
                        <dd>{o._count.credentials}</dd>
                      </div>
                    </dl>
                    {o.kybNote && <p className="rounded-md bg-navy-50 p-3 text-sm text-navy-700">Nota: {o.kybNote}</p>}
                    {options.length > 0 ? (
                      <ActionForm action={decideOrganizationAction.bind(null, o.id)} submitLabel="Registrar decisión" submitSize="sm">
                        <div className="grid gap-3 sm:grid-cols-[260px_1fr]">
                          <Field label="Decisión" htmlFor={`decision-${o.id}`}>
                            <Select id={`decision-${o.id}`} name="decision" defaultValue={options[0]!.value}>
                              {options.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </Select>
                          </Field>
                          <Field label="Nota para la empresa" htmlFor={`note-${o.id}`} hint="Obligatoria al rechazar, pedir información o suspender.">
                            <Textarea id={`note-${o.id}`} name="note" className="min-h-16" />
                          </Field>
                        </div>
                      </ActionForm>
                    ) : (
                      <p className="text-sm text-navy-600">No hay decisiones disponibles para este estado.</p>
                    )}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
