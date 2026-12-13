import { Gavel } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Field, Select, Textarea } from "@/components/ui/form-controls";
import { AccessDenied } from "@/components/access-denied";
import { ConfirmAction } from "@/components/confirm-action";
import { EmptyState } from "@/components/empty-state";
import { CredentialStatusBadge, MethodBadge, VerifiedFieldsList } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { guarded } from "@/server/page-guard";
import { listDisputesForAdmin } from "@/server/services/credentials";
import { resolveDisputeAction, revokeCredentialAction } from "@/server/actions/company";
import { DISPUTE_STATUS_LABEL, FIELD_LABEL } from "@/lib/labels";
import { formatDate, formatDateTime } from "@/lib/format";

export const metadata = { title: "Disputas" };

export default async function AdminDisputesPage() {
  const actor = await getActor();
  const res = await guarded(() => listDisputesForAdmin(actor));
  if (res.denied) return <AccessDenied message={res.denied.message} />;
  const disputes = res.data;

  return (
    <>
      <PageHeader
        title="Disputas de credenciales"
        description="Instancia de apelación de la plataforma. Las disputas son privadas: nunca se publican en el perfil ni en los enlaces compartidos."
      />
      <Alert variant="info" className="mb-6" title="Quién puede corregir">
        Las correcciones (nueva versión que sustituye a la anterior) solo las emite el emisor original: RR. HH. autorizado de la empresa o, para
        credenciales emitidas por la plataforma, el equipo de revisión. La administración puede resolver la disputa (mantener o rechazar) o
        revocar una credencial en casos de fraude o compromiso de claves, pero no vuelve a acreditar datos del empleador.
      </Alert>

      {disputes.length === 0 ? (
        <EmptyState title="No hay disputas" />
      ) : (
        <ul className="space-y-4">
          {disputes.map((d) => {
            const change = (d.requestedChange ?? null) as Record<string, string> | null;
            const fields = (d.credential.verifiedFields ?? {}) as Record<string, string | null>;
            const open = d.status === "OPEN";
            return (
              <li key={d.id}>
                <Card>
                  <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        <Gavel className="size-4" aria-hidden /> Disputa de {d.openedBy.name}
                      </CardTitle>
                      <CardDescription>
                        Abierta el {formatDateTime(d.createdAt)} · Emisor: {d.credential.issuerLabel} · versión {d.credential.version}
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant={open ? "warning" : "neutral"}>{DISPUTE_STATUS_LABEL[d.status]}</Badge>
                      <MethodBadge method={d.credential.method} />
                      <CredentialStatusBadge status={d.credential.status} />
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <p className="text-xs font-medium text-navy-500">Motivo</p>
                      <p className="text-sm text-navy-900">{d.reason}</p>
                    </div>
                    {change && Object.keys(change).length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-navy-500">Cambio solicitado</p>
                        <ul className="text-sm">
                          {Object.entries(change).map(([k, v]) => (
                            <li key={k}>
                              {FIELD_LABEL[k] ?? k}: <strong>{k.endsWith("Date") ? formatDate(v) : v}</strong>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="rounded-lg bg-navy-50 p-3">
                      <p className="mb-2 text-xs font-medium text-navy-500">Campos acreditados en la versión disputada</p>
                      <VerifiedFieldsList fields={fields} />
                    </div>
                    {d.resolution && (
                      <p className="text-sm text-navy-700">
                        Resolución: {d.resolution} {d.resolvedAt && <span className="text-navy-500">({formatDate(d.resolvedAt)})</span>}
                      </p>
                    )}
                    {open && (
                      <div className="flex flex-wrap gap-2">
                        <ConfirmAction
                          action={resolveDisputeAction.bind(null, d.id)}
                          triggerLabel="Resolver disputa"
                          title="Resolver disputa"
                          description="La persona candidata recibirá la resolución y podrá recurrir o usar otro método de acreditación."
                          confirmLabel="Registrar resolución"
                        >
                          <Field label="Decisión" htmlFor={`decision-${d.id}`}>
                            <Select id={`decision-${d.id}`} name="decision" defaultValue="UPHOLD">
                              <option value="UPHOLD">Mantener la credencial (sin cambios)</option>
                              <option value="REJECT">Rechazar la disputa</option>
                            </Select>
                          </Field>
                          <Field label="Resolución" htmlFor={`resolution-${d.id}`}>
                            <Textarea id={`resolution-${d.id}`} name="resolution" required minLength={5} />
                          </Field>
                        </ConfirmAction>
                        {d.credential.status === "ACTIVE" && (
                          <ConfirmAction
                            action={revokeCredentialAction.bind(null, d.credential.id)}
                            triggerLabel="Revocar credencial"
                            title="Revocar credencial"
                            description="Úsalo solo ante fraude o compromiso de claves. La credencial dejará de ser válida; el motivo es privado."
                            confirmLabel="Revocar"
                            variant="destructive"
                            confirmVariant="destructive"
                          >
                            <Field label="Motivo privado" htmlFor={`revoke-${d.id}`}>
                              <Textarea id={`revoke-${d.id}`} name="reason" required minLength={5} />
                            </Field>
                          </ConfirmAction>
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
    </>
  );
}
