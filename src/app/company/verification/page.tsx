import type { ReactNode } from "react";
import { CheckCircle2, MinusCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Field, Input, Textarea } from "@/components/ui/form-controls";
import { ActionForm } from "@/components/action-form";
import { AccessDenied } from "@/components/access-denied";
import { KybBadge } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { guarded } from "@/server/page-guard";
import { getMyOrganization } from "@/server/services/organizations";
import { resubmitKybAction } from "@/server/actions/company";
import { formatDate, formatDateTime } from "@/lib/format";
import { PLAN_LABEL } from "@/lib/labels";

export const metadata = { title: "Verificación de empresa" };

export default async function CompanyVerificationPage() {
  const actor = await getActor();
  const result = await guarded(() => getMyOrganization(actor));
  if (result.denied) return <AccessDenied message={result.denied.message} />;
  const { org, membership } = result.data;
  const canResubmit = membership.role === "EMPLOYER_ADMIN" && (org.kybStatus === "NEEDS_INFO" || org.kybStatus === "REJECTED");

  const rows: [string, ReactNode][] = [
    ["Razón social", org.legalName],
    ["País de registro", org.country],
    ["Identificador registral", <span key="r" className="font-mono">{org.registrationId}</span>],
    ["Dominio corporativo", org.domain],
    ["Persona representante", org.representativeName],
    ["Correo de la persona representante", org.representativeEmail],
    ["Plan", PLAN_LABEL[org.plan]],
    ["Solicitud registrada", formatDate(org.createdAt)],
    ["Última revisión", org.reviewedAt ? formatDateTime(org.reviewedAt) : "Pendiente"],
  ];

  return (
    <>
      <PageHeader
        title="Verificación de empresa (KYB)"
        description="Solo las empresas verificadas pueden publicar ofertas y emitir credenciales. Las organizaciones suspendidas no pueden hacer ninguna de las dos cosas."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>Datos de la organización</CardTitle>
            <KybBadge status={org.kybStatus} />
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {rows.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-navy-500">{k}</dt>
                  <dd className="font-medium text-navy-950">{v}</dd>
                </div>
              ))}
            </dl>
            {org.kybNote && (
              <Alert className="mt-4" variant={org.kybStatus === "APPROVED" ? "info" : "warning"} title="Nota de la plataforma">
                {org.kybNote}
              </Alert>
            )}
            <p className="mt-4 text-xs text-navy-600">
              DEMO: la revisión KYB es simulada y la realiza manualmente la administración de la plataforma. En producción se evaluaría un
              proveedor real de KYC/KYB.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Qué acredita la verificación</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <ul className="space-y-2">
              {[
                "Existencia jurídica según el identificador registral aportado.",
                "Control del dominio corporativo.",
                "Identidad de la persona representante.",
                "Autorización explícita de quién puede contratar o emitir credenciales.",
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal-700" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
            <p className="font-medium text-navy-900">Qué NO acredita</p>
            <ul className="space-y-2">
              {[
                "Que cada oferta publicada sea legítima: cada anuncio se revisa y puede denunciarse.",
                "Que toda credencial emitida sea verdadera: existen disputas y revocación.",
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <MinusCircle className="mt-0.5 size-4 shrink-0 text-navy-500" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {canResubmit && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Aportar la información solicitada</CardTitle>
            <CardDescription>La verificación volverá al estado «Pendiente de revisión».</CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={resubmitKybAction} submitLabel="Enviar a revisión" submitVariant="teal">
              <Field label="Persona representante" htmlFor="representativeName">
                <Input id="representativeName" name="representativeName" defaultValue={org.representativeName} required minLength={3} />
              </Field>
              <Field label="Respuesta para la plataforma" htmlFor="note" hint="Explica qué has corregido o aportado (sin documentos reales en la demo).">
                <Textarea id="note" name="note" maxLength={500} />
              </Field>
            </ActionForm>
          </CardContent>
        </Card>
      )}
      {!canResubmit && (org.kybStatus === "NEEDS_INFO" || org.kybStatus === "REJECTED") && (
        <Alert className="mt-4" variant="info">
          Solo la administración de la empresa puede responder a la revisión.
        </Alert>
      )}
    </>
  );
}
