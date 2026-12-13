import { Activity, Link2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Field, Input } from "@/components/ui/form-controls";
import { AccessDenied } from "@/components/access-denied";
import { ActionForm } from "@/components/action-form";
import { EmptyState } from "@/components/empty-state";
import { AnchorStatusBadge } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { guarded } from "@/server/page-guard";
import { listAnchors } from "@/server/services/ledger";
import { failNextAction, processQueueAction, reconcileAction, retryAnchorAction } from "@/server/actions/admin";
import { formatDateTime, shortHash } from "@/lib/format";

export const metadata = { title: "Libro mayor (simulado)" };

export default async function AdminLedgerPage() {
  const actor = await getActor();
  const res = await guarded(() => listAnchors(actor));
  if (res.denied) return <AccessDenied message={res.denied.message} />;
  const { anchors, health, failNext, pendingJobs } = res.data;

  return (
    <>
      <PageHeader
        title="Libro mayor de integridad"
        description="Lotes de compromisos criptográficos anclados mediante el adaptador MockLedger. Los recibos son sintéticos y se marcan como simulados."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="size-4" aria-hidden /> Estado del adaptador
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={health.ok ? "success" : "danger"}>{health.ok ? "Operativo" : "Sin conexión"}</Badge>
              {health.simulated && <Badge variant="demo">Simulado</Badge>}
            </div>
            <p>
              Red: <span className="font-mono">{health.network}</span>
            </p>
            <p>
              Último bloque: <span className="font-mono">{health.latestBlock ?? "—"}</span>
            </p>
            {health.detail && <p className="text-xs text-navy-600">{health.detail}</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cola de anclaje</CardTitle>
            <CardDescription>
              {pendingJobs} compromiso(s) pendientes en el outbox transaccional. La cola se procesa al emitir y también manualmente.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <ActionForm action={processQueueAction} submitLabel="Procesar cola" submitSize="sm" inline />
            <ActionForm action={reconcileAction} submitLabel="Conciliar recibos" submitVariant="outline" submitSize="sm" inline />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Simular fallos</CardTitle>
            <CardDescription>
              Los próximos N anclajes fallarán para demostrar reintentos idempotentes. Actualmente: <strong>{failNext}</strong>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={failNextAction} submitLabel="Guardar" submitSize="sm" submitVariant="outline" inline>
              <Field label="Fallos a simular (0–5)" htmlFor="count">
                <Input id="count" name="count" type="number" min={0} max={5} defaultValue={failNext} className="w-28" />
              </Field>
            </ActionForm>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link2 className="size-4" aria-hidden /> Lotes anclados
          </CardTitle>
          <CardDescription>Un reintento reutiliza el mismo lote y la misma raíz: nunca se duplica un anclaje.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {anchors.length === 0 ? (
            <EmptyState title="Todavía no hay lotes" />
          ) : (
            <table className="w-full min-w-[860px] text-left text-sm">
              <caption className="sr-only">Lotes de anclaje y su estado</caption>
              <thead className="border-b border-navy-100 text-xs text-navy-500">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">Lote</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Raíz Merkle</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Hojas</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Estado</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Intentos</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Transacción · bloque</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Fechas</th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-50 align-top">
                {anchors.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 pr-3 font-mono text-xs">{a.batchId}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{shortHash(a.root)}</td>
                    <td className="py-2 pr-3">{a.leafCount}</td>
                    <td className="py-2 pr-3">
                      <AnchorStatusBadge status={a.status} />
                      {a.lastError && <p className="mt-1 max-w-56 text-xs text-red-800">{a.lastError}</p>}
                    </td>
                    <td className="py-2 pr-3">{a.attempts}</td>
                    <td className="py-2 pr-3 font-mono text-xs">
                      {shortHash(a.txHash)}
                      <br />
                      {a.blockNumber ?? "—"}
                    </td>
                    <td className="py-2 pr-3 text-xs text-navy-600">
                      Creado {formatDateTime(a.createdAt)}
                      {a.confirmedAt && (
                        <>
                          <br />
                          Confirmado {formatDateTime(a.confirmedAt)}
                        </>
                      )}
                    </td>
                    <td className="py-2 pr-3">
                      {a.status !== "CONFIRMED" && (
                        <ActionForm action={retryAnchorAction.bind(null, a.id)} submitLabel="Reintentar" submitSize="sm" submitVariant="outline" inline />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Alert variant="info" className="mt-6" title="Qué se registra en la cadena (y qué no)">
        <ul className="list-disc space-y-1 pl-4">
          <li>Solo la raíz Merkle de cada lote. Nunca nombres, correos, identificadores, documentos, hashes por persona, URLs, ofertas ni candidaturas.</li>
          <li>El nonce aleatorio, la ruta Merkle y la relación credencial–lote se guardan fuera de la cadena y pueden suprimirse.</li>
          <li>Una raíz no es automáticamente anónima: un despliegue real exige EIPD y evaluación legal y de seguridad de la vinculabilidad.</li>
          <li>La blockchain prueba integridad, no veracidad: una credencial firmada puede ser incorrecta y por eso existen disputas y revocación.</li>
          <li>El adaptador Besu/QBFT es opcional y está separado de la demo principal (ver contracts/README.md).</li>
        </ul>
      </Alert>
    </>
  );
}
