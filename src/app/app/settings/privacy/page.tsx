import Link from "next/link";
import { Download, EyeOff, Link2, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Field, Select, Textarea } from "@/components/ui/form-controls";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import { getActor } from "@/server/auth/session";
import { getMyProfile } from "@/server/services/profile";
import { listMyPrivacyRequests, ERASURE_EXPLANATION } from "@/server/services/privacy";
import { listMyShareGrants } from "@/server/services/sharing";
import { guarded } from "@/server/page-guard";
import { privacyRequestAction, privacySettingsAction, revokeShareAction } from "@/server/actions/candidate";
import { PRIVACY_STATUS_LABEL, PRIVACY_TYPE_LABEL } from "@/lib/labels";
import { RETENTION } from "@/lib/domain";
import { formatDate, formatDateTime } from "@/lib/format";
import { jsonArray } from "@/server/json";

export const metadata = { title: "Privacidad y datos" };

export default async function PrivacySettingsPage() {
  const actor = await getActor();
  const { data } = await guarded(async () => {
    const [me, requests, grants] = await Promise.all([getMyProfile(actor), listMyPrivacyRequests(actor), listMyShareGrants(actor)]);
    return { me, requests, grants };
  });
  if (!data) return null;
  const { me, requests, grants } = data;
  const now = new Date();

  return (
    <>
      <PageHeader
        title="Privacidad y datos"
        description="Controlas quién ve tu perfil, qué compartes y cuánto tiempo se conservan tus datos."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <EyeOff className="size-4" aria-hidden /> Visibilidad del perfil
            </CardTitle>
            <CardDescription>Por defecto tu perfil es privado y tu búsqueda de empleo no es pública.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={privacySettingsAction} submitLabel="Guardar preferencias">
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium text-navy-900">¿Quién puede encontrar tu perfil?</legend>
                <label className="flex items-start gap-3 rounded-lg border border-navy-100 p-3 text-sm has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50">
                  <input
                    type="radio"
                    name="visibility"
                    value="PRIVATE"
                    defaultChecked={me.profile.visibility === "PRIVATE"}
                    className="mt-0.5 size-4 accent-teal-700"
                  />
                  <span>
                    <span className="font-medium">Privado</span>
                    <span className="block text-xs text-navy-600">
                      Solo lo ven las empresas a las que aplicas (con lo que elijas compartir) y quien tenga un enlace tuyo vigente.
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-3 rounded-lg border border-navy-100 p-3 text-sm has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50">
                  <input
                    type="radio"
                    name="visibility"
                    value="RECRUITERS"
                    defaultChecked={me.profile.visibility === "RECRUITERS"}
                    className="mt-0.5 size-4 accent-teal-700"
                  />
                  <span>
                    <span className="font-medium">Visible para empresas verificadas</span>
                    <span className="block text-xs text-navy-600">
                      Las personas reclutadoras de empresas verificadas pueden ver tu titular y experiencia acreditada. Nunca tus evidencias.
                    </span>
                  </span>
                </label>
              </fieldset>
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  name="openToWorkPublic"
                  defaultChecked={me.profile.openToWorkPublic}
                  className="mt-0.5 size-4 accent-teal-700"
                />
                <span>
                  Mostrar que estoy buscando empleo
                  <span className="block text-xs text-navy-600">Desactivado por defecto para proteger a quien busca de forma discreta.</span>
                </span>
              </label>
            </ActionForm>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="size-4" aria-hidden /> Exportar mis datos
            </CardTitle>
            <CardDescription>
              Descarga un archivo JSON con tu perfil, experiencias, credenciales, candidaturas y enlaces. No incluye el contenido de las
              evidencias ni secretos de la plataforma.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button asChild variant="outline">
              <a href="/api/privacy/export" download>
                <Download aria-hidden /> Descargar exportación (JSON)
              </a>
            </Button>
            <dl className="grid gap-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-navy-600">Evidencias documentales</dt>
                <dd className="text-right">se borran {RETENTION.evidenceDaysAfterReview} días después de la revisión</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-600">Candidaturas no seleccionadas</dt>
                <dd className="text-right">se redactan a los {RETENTION.unsuccessfulApplicationDays} días</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-600">Validez de las credenciales</dt>
                <dd className="text-right">{Math.round(RETENTION.credentialValidityDays / 365)} años, renovables</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-600">Enlaces compartidos</dt>
                <dd className="text-right">caducan en un máximo de {RETENTION.shareLinkMaxDays} días</dd>
              </div>
            </dl>
            <p className="text-xs text-navy-500">Plazos de demostración, no una política de conservación revisada legalmente.</p>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link2 className="size-4" aria-hidden /> Enlaces compartidos
          </CardTitle>
          <CardDescription>
            Cada enlace muestra solo las credenciales que elegiste. Puedes revocarlo en cualquier momento.{" "}
            <Link href="/app/credentials" className="font-medium text-teal-800 underline-offset-2 hover:underline">
              Crear un enlace nuevo
            </Link>
          </CardDescription>
        </CardHeader>
        <CardContent>
          {grants.length === 0 ? (
            <p className="text-sm text-navy-600">No has creado enlaces para compartir.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <caption className="sr-only">Enlaces compartidos y su estado</caption>
                <thead className="border-b border-navy-100 text-xs uppercase tracking-wide text-navy-500">
                  <tr>
                    <th scope="col" className="py-2 pr-3 font-medium">Etiqueta</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Credenciales</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Estado</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Accesos</th>
                    <th scope="col" className="py-2 font-medium">
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100">
                  {grants.map((g) => {
                    const state = g.revokedAt ? "revoked" : g.expiresAt < now ? "expired" : "active";
                    return (
                      <tr key={g.id}>
                        <td className="py-2 pr-3">
                          <span className="font-medium">{g.label || "Sin etiqueta"}</span>
                          <span className="block text-xs text-navy-500">Creado el {formatDate(g.createdAt)}</span>
                        </td>
                        <td className="py-2 pr-3">{jsonArray<string>(g.credentialIds).length}</td>
                        <td className="py-2 pr-3">
                          {state === "active" && <Badge variant="success">Vigente hasta {formatDate(g.expiresAt)}</Badge>}
                          {state === "expired" && <Badge variant="warning">Caducado el {formatDate(g.expiresAt)}</Badge>}
                          {state === "revoked" && <Badge variant="neutral">Revocado el {formatDate(g.revokedAt)}</Badge>}
                        </td>
                        <td className="py-2 pr-3">
                          {g.accessCount}
                          {g.lastAccessAt && <span className="block text-xs text-navy-500">Último: {formatDateTime(g.lastAccessAt)}</span>}
                        </td>
                        <td className="py-2 text-right">
                          {state === "active" && (
                            <ConfirmAction
                              action={revokeShareAction.bind(null, g.id)}
                              triggerLabel="Revocar"
                              title="Revocar este enlace"
                              description="Quien tenga el enlace dejará de poder ver tus credenciales. Esta acción no se puede deshacer."
                              confirmLabel="Revocar enlace"
                              confirmVariant="destructive"
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4" aria-hidden /> Ejercer mis derechos
            </CardTitle>
            <CardDescription>
              Solicita acceso, rectificación, supresión, portabilidad, limitación u oposición. La revisa una persona del equipo de la
              plataforma.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <ActionForm action={privacyRequestAction} submitLabel="Enviar solicitud" resetOnSuccess>
              <Field label="Tipo de solicitud" htmlFor="privacy-type">
                <Select id="privacy-type" name="type" required defaultValue="ACCESS">
                  {Object.entries(PRIVACY_TYPE_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Detalles (opcional)" htmlFor="privacy-details" hint="Indica qué datos o qué tratamiento te preocupa.">
                <Textarea id="privacy-details" name="details" maxLength={2000} />
              </Field>
            </ActionForm>
            <Alert variant="warning" title="Qué significa la supresión">
              {ERASURE_EXPLANATION}
            </Alert>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Mis solicitudes</CardTitle>
            <CardDescription>Historial de solicitudes de privacidad y su respuesta.</CardDescription>
          </CardHeader>
          <CardContent>
            {requests.length === 0 ? (
              <p className="text-sm text-navy-600">No has enviado solicitudes.</p>
            ) : (
              <ul className="divide-y divide-navy-100">
                {requests.map((r) => (
                  <li key={r.id} className="py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{PRIVACY_TYPE_LABEL[r.type]}</span>
                      <Badge variant={r.status === "COMPLETED" ? "success" : r.status === "REJECTED" ? "danger" : "info"}>
                        {PRIVACY_STATUS_LABEL[r.status]}
                      </Badge>
                    </div>
                    <p className="text-xs text-navy-500">
                      Enviada el {formatDateTime(r.createdAt)}
                      {r.completedAt ? ` · cerrada el ${formatDateTime(r.completedAt)}` : ""}
                    </p>
                    {r.details && <p className="mt-1 text-navy-700">{r.details}</p>}
                    {r.response && <p className="mt-1 rounded-md bg-navy-50 p-2 text-navy-800">{r.response}</p>}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
