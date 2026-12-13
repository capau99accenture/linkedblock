import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/empty-state";
import { AccessDenied } from "@/components/access-denied";
import { AnchorStatusBadge, CredentialStatusBadge, MethodBadge, RequestStatusBadge } from "@/components/domain";
import { RequestedFields } from "@/components/company/requested-fields";
import { getActor } from "@/server/auth/session";
import { guarded } from "@/server/page-guard";
import { listOrgVerificationQueue } from "@/server/services/reviews";
import { jsonArray } from "@/server/json";
import { formatDate, formatPeriod } from "@/lib/format";

export const metadata = { title: "Credenciales" };

export default async function CompanyCredentialsPage() {
  const actor = await getActor();
  const result = await guarded(() => listOrgVerificationQueue(actor));
  if (result.denied) {
    return (
      <AccessDenied
        message={`${result.denied.message} Los recruiters solo pueden emitir credenciales si la administración de la empresa se lo autoriza expresamente.`}
      />
    );
  }
  const { membership, pending, decided, issued, disputes } = result.data;
  const now = new Date();

  return (
    <>
      <PageHeader
        title="Credenciales laborales"
        description="Solicitudes de verificación dirigidas a tu empresa y credenciales emitidas. Acredita solo los campos que puedas confirmar."
      />

      {membership.org.kybStatus !== "APPROVED" && (
        <Alert variant="danger" className="mb-4">
          La empresa no está verificada o está suspendida: no puede emitir credenciales. El servidor rechazará cualquier aprobación.
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Solicitudes pendientes ({pending.length})</CardTitle>
          <CardDescription>La persona candidata ha pedido que acreditéis su experiencia. Nunca verás documentos personales aquí.</CardDescription>
        </CardHeader>
        <CardContent>
          {pending.length === 0 ? (
            <EmptyState title="No hay solicitudes pendientes" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="sr-only">Solicitudes de verificación pendientes</caption>
                <thead className="border-b border-navy-100 text-xs text-navy-600">
                  <tr>
                    <th scope="col" className="py-2 pr-3 font-medium">Persona candidata</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Cargo y periodo declarados</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Campos solicitados</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Estado</th>
                    <th scope="col" className="py-2 font-medium">
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100">
                  {pending.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 pr-3 font-medium">{r.claim.subject.name}</td>
                      <td className="py-3 pr-3">
                        {r.claim.role}
                        <span className="block text-xs text-navy-500">{formatPeriod(r.claim.startDate, r.claim.endDate)}</span>
                      </td>
                      <td className="py-3 pr-3">
                        <RequestedFields fields={jsonArray<string>(r.requestedFields)} />
                      </td>
                      <td className="py-3 pr-3">
                        <RequestStatusBadge status={r.status} />
                        <span className="block text-xs text-navy-500">{formatDate(r.createdAt)}</span>
                      </td>
                      <td className="py-3 text-right">
                        <Link href={`/company/credentials/${r.id}`} className="font-medium text-teal-700 hover:underline">
                          Revisar<span className="sr-only"> la solicitud de {r.claim.subject.name}</span>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Disputas abiertas ({disputes.length})</CardTitle>
          <CardDescription>Las disputas no se publican. Puedes mantener la credencial, corregirla con una nueva versión o rechazar la disputa.</CardDescription>
        </CardHeader>
        <CardContent>
          {disputes.length === 0 ? (
            <p className="text-sm text-navy-600">No hay disputas abiertas.</p>
          ) : (
            <ul className="divide-y divide-navy-100">
              {disputes.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <p className="font-medium">
                      {d.openedBy.name} · versión {d.credential.version}
                    </p>
                    <p className="text-navy-600">{d.reason}</p>
                  </div>
                  {d.credential.requestId && (
                    <Link href={`/company/credentials/${d.credential.requestId}`} className="font-medium text-teal-700 hover:underline">
                      Gestionar disputa
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Credenciales emitidas ({issued.length})</CardTitle>
          <CardDescription>Cada corrección crea una nueva versión; la original firmada nunca se sobrescribe.</CardDescription>
        </CardHeader>
        <CardContent>
          {issued.length === 0 ? (
            <p className="text-sm text-navy-600">Tu empresa todavía no ha emitido credenciales.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="sr-only">Credenciales emitidas por la empresa</caption>
                <thead className="border-b border-navy-100 text-xs text-navy-600">
                  <tr>
                    <th scope="col" className="py-2 pr-3 font-medium">Titular</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Método</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Versión y estado</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Integridad</th>
                    <th scope="col" className="py-2 font-medium">
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100">
                  {issued.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 pr-3 font-medium">
                        {c.subject.name}
                        <span className="block text-xs font-normal text-navy-500">Emitida el {formatDate(c.issuedAt)}</span>
                      </td>
                      <td className="py-3 pr-3">
                        <MethodBadge method={c.method} />
                      </td>
                      <td className="py-3 pr-3">
                        <span className="mr-2 text-xs text-navy-600">v{c.version}</span>
                        <CredentialStatusBadge status={c.status} expired={Boolean(c.expiresAt && c.expiresAt <= now)} />
                      </td>
                      <td className="py-3 pr-3">
                        <AnchorStatusBadge status={c.proof?.anchor?.status} />
                      </td>
                      <td className="py-3 text-right">
                        {c.requestId && (
                          <Link href={`/company/credentials/${c.requestId}`} className="font-medium text-teal-700 hover:underline">
                            Ver<span className="sr-only"> credencial de {c.subject.name}</span>
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {decided.length > 0 && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Decisiones recientes</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-navy-100">
              {decided.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <Link href={`/company/credentials/${r.id}`} className="hover:underline">
                    <span className="font-medium">{r.claim.subject.name}</span> · {r.claim.role}
                    <span className="block text-xs text-navy-500">{formatDate(r.decidedAt)}</span>
                  </Link>
                  <RequestStatusBadge status={r.status} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
