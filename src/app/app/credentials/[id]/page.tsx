import Link from "next/link";
import { Download, EyeOff, Eye } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import {
  ClaimStatusBadge,
  CredentialStatusBadge,
  LedgerReceipt,
  MethodBadge,
  RequestStatusBadge,
  ScopeChips,
  VerificationChecks,
  VerifiedFieldsList,
} from "@/components/domain";
import { VerificationRequestForm } from "@/components/candidate/verification-request-form";
import { getActor } from "@/server/auth/session";
import { getMyClaim } from "@/server/services/claims";
import { verifyCredential } from "@/server/services/credentials";
import { guarded } from "@/server/page-guard";
import { jsonArray } from "@/server/json";
import {
  cancelRequestAction,
  confirmOtpAction,
  disputeCredentialAction,
  requestVerificationAction,
  resubmitRequestAction,
  toggleHiddenAction,
} from "@/server/actions/candidate";
import { DISPUTE_STATUS_LABEL, EVIDENCE_TYPE_LABEL, FIELD_LABEL, METHOD_LABEL } from "@/lib/labels";
import { formatDate, formatDateTime, formatPeriod, isoDay } from "@/lib/format";

export const metadata = { title: "Detalle de experiencia" };

const OPEN = ["PENDING", "AWAITING_EMPLOYER", "NEEDS_INFO"];

export default async function ClaimDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  const { data: claim } = await guarded(() => getMyClaim(actor, id));
  if (!claim) return null;

  const now = new Date();
  const verifications = new Map(
    await Promise.all(claim.credentials.map(async (c) => [c.id, await verifyCredential(c.id)] as const)),
  );
  const current = claim.credentials.filter((c) => c.status === "ACTIVE");
  const history = claim.credentials.filter((c) => c.status !== "ACTIVE");
  const openRequest = claim.requests.find((r) => OPEN.includes(r.status));
  const period = formatPeriod(claim.startDate, claim.endDate);

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/app/credentials" className="hover:underline">
            ← Credenciales
          </Link>
        }
        title={claim.role}
        description={
          <>
            {claim.employerLabel} · {period}
            {claim.org && <span className="ml-1">· empresa registrada en la plataforma</span>}
          </>
        }
        actions={<ClaimStatusBadge status={claim.status} />}
      />

      {claim.description && <p className="mb-4 max-w-3xl text-sm text-navy-700">{claim.description}</p>}
      <Alert variant="info" className="mb-4">
        Los datos declarados son tuyos. Lo acreditado solo cambia mediante una nueva credencial firmada: si detectas un error, abre una disputa o
        solicita la acreditación por otro método. Que algo no esté acreditado no significa que sea falso.
      </Alert>

      {/* ───────── Open request ───────── */}
      {openRequest ? (
        <Card className="mb-4">
          <CardHeader>
            <CardTitle>Solicitud en curso</CardTitle>
            <CardDescription>
              {METHOD_LABEL[openRequest.method]} · creada el {formatDateTime(openRequest.createdAt)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <RequestStatusBadge status={openRequest.status} />
              {openRequest.targetOrg && <span>Destinatario: RR. HH. de {openRequest.targetOrg.legalName}</span>}
              {openRequest.inviteEmail && !openRequest.targetOrg && <span>Invitación enviada a {openRequest.inviteEmail}</span>}
              {openRequest.corporateEmail && <span>Correo: {openRequest.corporateEmail}</span>}
            </div>
            <p className="text-sm text-navy-700">
              Alcance solicitado:{" "}
              {jsonArray<string>(openRequest.requestedFields)
                .map((f) => FIELD_LABEL[f] ?? f)
                .join(", ")}
            </p>
            {openRequest.reason && (
              <Alert variant="warning" title="Mensaje de quien revisa">
                {openRequest.reason}
              </Alert>
            )}

            {openRequest.method === "CORPORATE_EMAIL" && openRequest.status === "PENDING" && (
              <div className="rounded-lg border border-navy-100 p-4">
                <ActionForm action={confirmOtpAction.bind(null, openRequest.id)} submitLabel="Comprobar código" submitVariant="teal">
                  <Field
                    label="Código de verificación"
                    htmlFor="otp-code"
                    hint="Consulta la bandeja simulada en /demo (correo DEMO, no se envía nada real). Caduca en 15 minutos."
                  >
                    <Input
                      id="otp-code"
                      name="code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="\d{6}"
                      maxLength={6}
                      required
                      className="max-w-40 font-mono tracking-widest"
                      aria-describedby="otp-code-hint"
                    />
                  </Field>
                </ActionForm>
                <p className="mt-2 text-xs">
                  <Link href="/demo#h-bandeja" className="font-medium text-teal-700 underline">
                    Abrir bandeja simulada
                  </Link>
                </p>
              </div>
            )}

            {openRequest.status === "NEEDS_INFO" && (
              <div className="rounded-lg border border-navy-100 p-4">
                <ActionForm action={resubmitRequestAction.bind(null, openRequest.id)} submitLabel="Enviar información" submitVariant="teal">
                  {openRequest.method === "DOCUMENT_REVIEW" ? (
                    <Field label="Aportar otro documento (muestra sintética)" htmlFor="resubmit-evidence">
                      <Select id="resubmit-evidence" name="evidenceType" defaultValue="EMPLOYMENT_CERTIFICATE">
                        {Object.entries(EVIDENCE_TYPE_LABEL).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  ) : (
                    <p className="text-sm text-navy-700">Confirma que has resuelto lo indicado para volver a enviar la solicitud.</p>
                  )}
                </ActionForm>
              </div>
            )}

            <ConfirmAction
              action={cancelRequestAction.bind(null, openRequest.id)}
              triggerLabel="Cancelar solicitud"
              title="¿Cancelar esta solicitud?"
              description="Podrás solicitar de nuevo la acreditación, por este u otro método."
              confirmLabel="Cancelar solicitud"
              confirmVariant="destructive"
            />
          </CardContent>
        </Card>
      ) : (
        <Card className="mb-4">
          <CardHeader>
            <CardTitle>{current.length ? "Solicitar otra acreditación" : "Solicitar verificación"}</CardTitle>
            <CardDescription>
              Elige un método, revisa la vista previa y envía. Cada método acredita solo lo que puede respaldar.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <VerificationRequestForm
              action={requestVerificationAction.bind(null, claim.id)}
              claim={{
                role: claim.role,
                employerLabel: claim.employerLabel,
                orgName: claim.org?.kybStatus === "APPROVED" ? claim.org.legalName : null,
                employerDomain: claim.employerDomain,
                period,
              }}
            />
          </CardContent>
        </Card>
      )}

      {/* ───────── Current credentials ───────── */}
      <h2 className="mb-3 mt-6 text-lg font-semibold text-navy-950">Credenciales vigentes</h2>
      {current.length === 0 ? (
        <p className="text-sm text-navy-600">Esta experiencia aún no tiene credenciales vigentes.</p>
      ) : (
        <div className="space-y-4">
          {current.map((c) => {
            const v = verifications.get(c.id)!;
            const expired = c.expiresAt ? c.expiresAt.getTime() <= now.getTime() : false;
            const openDispute = c.disputes.find((d) => d.status === "OPEN");
            const fields = (c.verifiedFields ?? {}) as Record<string, string | null>;
            return (
              <Card key={c.id}>
                <CardHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    <MethodBadge method={c.method} />
                    <CredentialStatusBadge status={c.status} expired={expired} />
                    <Badge variant="neutral">Versión {c.version}</Badge>
                    {c.hidden && <Badge variant="warning">Oculta</Badge>}
                  </div>
                  <CardDescription>
                    Emisor: <strong>{c.issuerLabel}</strong> · {METHOD_LABEL[c.method]} · emitida el {formatDate(c.issuedAt)} · caduca el{" "}
                    {formatDate(c.expiresAt)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="space-y-3">
                      <VerifiedFieldsList fields={fields} />
                      <div>
                        <p className="mb-1 text-xs font-medium text-navy-600">Alcance</p>
                        {c.method === "CORPORATE_EMAIL" ? (
                          <ScopeChips fields={Object.keys(fields)} allFields={["emailDomain", "role", "startDate", "endDate"]} />
                        ) : (
                          <ScopeChips fields={Object.keys(fields)} />
                        )}
                      </div>
                    </div>
                    <VerificationChecks checks={v.checks} validNow={v.validNow} />
                  </div>
                  <LedgerReceipt anchor={v.anchor} commitment={c.proof?.commitment} leafIndex={c.proof?.leafIndex} />

                  {openDispute && (
                    <Alert variant="warning" title="Disputa abierta (privada)">
                      {openDispute.reason} — enviada el {formatDate(openDispute.createdAt)}. El emisor puede corregirla con una nueva versión.
                    </Alert>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/api/credentials/${c.id}/proof`}
                      download={`credencial-${c.id}.json`}
                      className="inline-flex h-8 items-center gap-2 rounded-md border border-navy-200 bg-white px-3 text-xs font-medium text-navy-900 hover:bg-navy-50"
                    >
                      <Download className="size-4" aria-hidden /> Descargar prueba (JSON)
                    </a>
                    <ActionForm
                      action={toggleHiddenAction.bind(null, c.id, !c.hidden)}
                      inline
                      submitLabel={
                        c.hidden ? (
                          <>
                            <Eye aria-hidden /> Mostrar
                          </>
                        ) : (
                          <>
                            <EyeOff aria-hidden /> Ocultar
                          </>
                        )
                      }
                      submitVariant="outline"
                      submitSize="sm"
                    />
                    {!openDispute && (
                      <ConfirmAction
                        action={disputeCredentialAction.bind(null, c.id)}
                        triggerLabel="Disputar"
                        title="Abrir una disputa"
                        description="La disputa llega al emisor y a la plataforma. Nunca se publica en tu perfil."
                        confirmLabel="Enviar disputa"
                      >
                        <Field label="Motivo" htmlFor={`reason-${c.id}`}>
                          <Textarea id={`reason-${c.id}`} name="reason" required minLength={10} maxLength={1000} />
                        </Field>
                        {"role" in fields && (
                          <Field label="Cargo correcto (opcional)" htmlFor={`rr-${c.id}`}>
                            <Input id={`rr-${c.id}`} name="requestedRole" maxLength={120} />
                          </Field>
                        )}
                        {"startDate" in fields && (
                          <Field label="Fecha de inicio correcta (opcional)" htmlFor={`rs-${c.id}`}>
                            <Input id={`rs-${c.id}`} name="requestedStartDate" type="date" defaultValue="" />
                          </Field>
                        )}
                        {"endDate" in fields && (
                          <Field label="Fecha de fin correcta (opcional)" htmlFor={`re-${c.id}`}>
                            <Input id={`re-${c.id}`} name="requestedEndDate" type="date" defaultValue="" />
                          </Field>
                        )}
                      </ConfirmAction>
                    )}
                  </div>
                  {c.hidden && (
                    <p className="text-xs text-navy-600">Oculta: no aparece en enlaces compartidos ni se puede adjuntar a candidaturas.</p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* ───────── Version history (private) ───────── */}
      {history.length > 0 && (
        <details className="mt-6 rounded-xl border border-navy-100 bg-white p-4">
          <summary className="text-sm font-semibold text-navy-900">
            Historial de versiones (privado) · {history.length} {history.length === 1 ? "versión" : "versiones"}
          </summary>
          <p className="mt-2 text-xs text-navy-600">
            Las versiones sustituidas o revocadas se conservan firmadas, sin sobrescribirse. No se muestran en tu perfil ni en enlaces.
          </p>
          <ul className="mt-3 space-y-3">
            {history.map((c) => {
              const v = verifications.get(c.id)!;
              return (
                <li key={c.id} className="rounded-lg border border-navy-100 p-3">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Badge variant="neutral">Versión {c.version}</Badge>
                    <CredentialStatusBadge status={c.status} />
                    <MethodBadge method={c.method} />
                    <span className="text-xs text-navy-600">
                      Emitida el {formatDate(c.issuedAt)}
                      {c.revokedAt && ` · fuera de vigor desde el ${formatDate(c.revokedAt)}`}
                    </span>
                  </div>
                  <VerifiedFieldsList fields={(c.verifiedFields ?? {}) as Record<string, string | null>} />
                  <div className="mt-3">
                    <VerificationChecks checks={v.checks} validNow={v.validNow} />
                  </div>
                  {c.disputes.length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs text-navy-700">
                      {c.disputes.map((d) => (
                        <li key={d.id}>
                          Disputa: {DISPUTE_STATUS_LABEL[d.status]} {d.resolution ? `— ${d.resolution}` : ""}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {/* ───────── Requests and evidence ───────── */}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Historial de solicitudes</CardTitle>
          </CardHeader>
          <CardContent>
            {claim.requests.length === 0 ? (
              <p className="text-sm text-navy-600">Aún no has solicitado ninguna acreditación.</p>
            ) : (
              <ul className="divide-y divide-navy-100">
                {claim.requests.map((r) => (
                  <li key={r.id} className="py-2.5 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{METHOD_LABEL[r.method]}</span>
                      <RequestStatusBadge status={r.status} />
                    </div>
                    <p className="text-xs text-navy-500">
                      {formatDateTime(r.createdAt)}
                      {r.decidedAt && ` · decidida el ${formatDate(r.decidedAt)}`}
                    </p>
                    {r.approvedFields && (
                      <p className="text-xs text-navy-700">
                        Acreditado:{" "}
                        {jsonArray<string>(r.approvedFields)
                          .map((f) => FIELD_LABEL[f] ?? f)
                          .join(", ")}
                      </p>
                    )}
                    {r.reason && <p className="text-xs text-navy-700">Motivo: {r.reason}</p>}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Evidencias aportadas</CardTitle>
            <CardDescription>Nunca se muestran a recruiters. Solo el revisor asignado puede verlas.</CardDescription>
          </CardHeader>
          <CardContent>
            {claim.evidence.length === 0 ? (
              <p className="text-sm text-navy-600">Sin evidencias documentales.</p>
            ) : (
              <ul className="divide-y divide-navy-100">
                {claim.evidence.map((e) => (
                  <li key={e.id} className="py-2.5 text-sm">
                    <p className="font-medium">{e.label}</p>
                    <p className="text-xs text-navy-600">
                      {EVIDENCE_TYPE_LABEL[e.type]} · {e.synthetic ? "documento sintético (DEMO)" : "documento"} · aportado el {formatDate(e.createdAt)}
                    </p>
                    <p className="text-xs text-navy-600">
                      Puede acreditar:{" "}
                      {jsonArray<string>(e.supportsFields)
                        .map((f) => FIELD_LABEL[f] ?? f)
                        .join(", ")}
                    </p>
                    <p className="text-xs text-navy-500">
                      {e.deletedAt
                        ? `Eliminado el ${formatDate(e.deletedAt)} por plazo de conservación`
                        : e.retentionUntil
                          ? `Se eliminará el ${isoDay(e.retentionUntil)} (30 días tras la revisión)`
                          : "Se conservará 30 días después de la revisión"}
                    </p>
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
