import Link from "next/link";
import { AlertTriangle, ScrollText } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Field, Select, Textarea } from "@/components/ui/form-controls";
import { AccessDenied } from "@/components/access-denied";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import { EmptyState } from "@/components/empty-state";
import { getActor } from "@/server/auth/session";
import { guarded } from "@/server/page-guard";
import { getAdminOverview } from "@/server/services/admin";
import { ERASURE_EXPLANATION, listPrivacyRequestsForAdmin } from "@/server/services/privacy";
import { processPrivacyAction, retentionPurgeAction } from "@/server/actions/admin";
import { PRIVACY_STATUS_LABEL, PRIVACY_TYPE_LABEL } from "@/lib/labels";
import { RETENTION } from "@/lib/domain";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Resumen y auditoría" };

const short = (id: string | null | undefined) => (id ? `${id.slice(0, 8)}…` : "—");

export default async function AdminOverviewPage() {
  const actor = await getActor();
  const res = await guarded(async () => ({
    overview: await getAdminOverview(actor),
    privacy: await listPrivacyRequestsForAdmin(actor),
  }));
  if (res.denied) return <AccessDenied message={res.denied.message} />;
  const { overview, privacy } = res.data;
  const c = overview.counts;

  const cards = [
    { label: "Empresas pendientes de KYB", value: c.kybPending, href: "/admin/organizations" },
    { label: "Revisiones documentales pendientes", value: c.reviewsPending, href: "/admin/reviews" },
    { label: "Disputas abiertas", value: c.disputesOpen, href: "/admin/disputes" },
    { label: "Denuncias abiertas", value: c.reportsOpen, href: "/admin/reports" },
    { label: "Ofertas en revisión manual", value: c.jobsInReview, href: "/admin/reports" },
    { label: "Lotes de anclaje fallidos", value: c.anchorsFailed, href: "/admin/ledger" },
    { label: "Solicitudes de privacidad abiertas", value: c.privacyOpen, href: "#privacidad" },
  ];

  return (
    <>
      <PageHeader
        title="Resumen de la plataforma"
        description="Colas de trabajo, solicitudes de privacidad y registro de auditoría. Principio de mínimo privilegio: la administración no puede leer evidencias documentales ni aprobarlas."
      />

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Colas de trabajo">
        {cards.map((card) => (
          <li key={card.label}>
            <Link
              href={card.href}
              className="flex h-full flex-col justify-between rounded-xl border border-navy-100 bg-white p-4 shadow-sm hover:border-teal-400"
            >
              <span className="text-3xl font-semibold text-navy-950">{card.value}</span>
              <span className="mt-1 text-sm text-navy-600">{card.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      <Card id="privacidad" className="mt-6 scroll-mt-6">
        <CardHeader>
          <CardTitle>Solicitudes de privacidad (RGPD)</CardTitle>
          <CardDescription>
            Acceso, rectificación, supresión, portabilidad, limitación y oposición. Una confirmación de envío no equivale a un consentimiento general:
            la base jurídica se determina por finalidad.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {privacy.length === 0 ? (
            <EmptyState title="No hay solicitudes de privacidad" />
          ) : (
            <ul className="space-y-4">
              {privacy.map((p) => {
                const open = p.status === "RECEIVED" || p.status === "IN_PROGRESS";
                return (
                  <li key={p.id} className="rounded-lg border border-navy-100 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">
                        {PRIVACY_TYPE_LABEL[p.type]} · <span className="text-navy-700">{p.user.name}</span>
                      </p>
                      <Badge variant={open ? "warning" : p.status === "COMPLETED" ? "success" : "neutral"}>{PRIVACY_STATUS_LABEL[p.status]}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-navy-500">Recibida el {formatDateTime(p.createdAt)}</p>
                    {p.details && <p className="mt-2 text-sm text-navy-800">«{p.details}»</p>}
                    {p.response && <p className="mt-2 text-sm text-navy-600">Respuesta: {p.response}</p>}
                    {open && (
                      <div className="mt-3 space-y-3">
                        {p.type === "ERASURE" && (
                          <Alert variant="warning" title="Antes de completar una supresión">
                            {ERASURE_EXPLANATION}
                          </Alert>
                        )}
                        <ActionForm action={processPrivacyAction.bind(null, p.id)} submitLabel="Registrar" submitSize="sm">
                          <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
                            <Field label="Acción" htmlFor={`action-${p.id}`}>
                              <Select id={`action-${p.id}`} name="action" defaultValue={p.status === "RECEIVED" ? "START" : "COMPLETE"}>
                                {p.status === "RECEIVED" && <option value="START">Marcar en curso</option>}
                                <option value="COMPLETE">{p.type === "ERASURE" ? "Completar supresión fuera de la cadena" : "Completar"}</option>
                                <option value="REJECT">Rechazar (con motivo)</option>
                              </Select>
                            </Field>
                            <Field label="Respuesta a la persona" htmlFor={`response-${p.id}`} hint="Obligatoria si rechazas; indica la vía de reclamación.">
                              <Textarea id={`response-${p.id}`} name="response" className="min-h-16" />
                            </Field>
                          </div>
                        </ActionForm>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Conservación de datos</CardTitle>
          <CardDescription>
            Valores por defecto de la demo, sujetos a revisión legal: evidencias {RETENTION.evidenceDaysAfterReview} días tras la revisión; candidaturas
            no exitosas {RETENTION.unsuccessfulApplicationDays} días; enlaces compartidos como máximo {RETENTION.shareLinkMaxDays} días.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ConfirmAction
            action={retentionPurgeAction}
            triggerLabel="Aplicar plazos de conservación"
            title="Aplicar plazos de conservación"
            description="Se eliminarán las evidencias vencidas y se redactará el contenido de las candidaturas cuyo plazo haya expirado. Esta acción no se puede deshacer."
            confirmLabel="Aplicar ahora"
            confirmVariant="destructive"
          />
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ScrollText className="size-4" aria-hidden /> Registro de auditoría
          </CardTitle>
          <CardDescription className="flex items-center gap-1.5">
            <AlertTriangle className="size-3.5" aria-hidden /> Solo metadatos no sensibles: nunca evidencias, códigos OTP, cargas firmadas ni secretos.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Últimos 40 eventos de auditoría</caption>
            <thead className="border-b border-navy-100 text-xs text-navy-500">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">Fecha</th>
                <th scope="col" className="py-2 pr-3 font-medium">Actor</th>
                <th scope="col" className="py-2 pr-3 font-medium">Acción</th>
                <th scope="col" className="py-2 pr-3 font-medium">Objeto</th>
                <th scope="col" className="py-2 pr-3 font-medium">Organización</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {overview.audits.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap py-2 pr-3 text-navy-600">{formatDateTime(a.createdAt)}</td>
                  <td className="py-2 pr-3">{a.actorName}</td>
                  <td className="py-2 pr-3 font-mono text-xs">{a.action}</td>
                  <td className="py-2 pr-3 text-xs">
                    {a.targetType} <span className="font-mono text-navy-500">{short(a.targetId)}</span>
                  </td>
                  <td className="py-2 pr-3 font-mono text-xs text-navy-500">{short(a.orgId)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </>
  );
}
