import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { CheckboxRow, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { AccessDenied } from "@/components/access-denied";
import { ConfirmAction } from "@/components/confirm-action";
import { RequestedFields } from "@/components/company/requested-fields";
import { DecisionForm } from "@/components/decision-form";
import {
  CredentialStatusBadge,
  IdentityBadge,
  LedgerReceipt,
  MethodBadge,
  RequestStatusBadge,
  ScopeChips,
  VerificationChecks,
  VerifiedFieldsList,
} from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { guarded } from "@/server/page-guard";
import { getRequestForDecision } from "@/server/services/reviews";
import { verifyCredential } from "@/server/services/credentials";
import { decideRequestAction, correctCredentialAction, resolveDisputeAction, revokeCredentialAction } from "@/server/actions/company";
import { jsonArray } from "@/server/json";
import { EMPLOYMENT_FIELDS } from "@/lib/domain";
import { DISPUTE_STATUS_LABEL, FIELD_LABEL, METHOD_SCOPE_HELP } from "@/lib/labels";
import { formatDate, formatDateTime, formatPeriod } from "@/lib/format";

export const metadata = { title: "Solicitud de verificación" };

type Fields = Record<string, string | null>;

function describeChange(change: Record<string, string> | null): string | null {
  if (!change || Object.keys(change).length === 0) return null;
  return Object.entries(change)
    .map(([k, v]) => `${FIELD_LABEL[k] ?? k}: ${v}`)
    .join(" · ");
}

export default async function CompanyRequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  const result = await guarded(() => getRequestForDecision(actor, id));
  if (result.denied) return <AccessDenied message={result.denied.message} />;
  const req = result.data;

  const requested = jsonArray<string>(req.requestedFields);
  const approved = jsonArray<string>(req.approvedFields);
  const orgApproved = req.targetOrg?.kybStatus === "APPROVED";
  const now = new Date();
  const verifications = await Promise.all(req.credentials.map((c) => verifyCredential(c.id)));
  const verificationById = new Map(verifications.map((v) => [v.credentialId, v]));

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/company/credentials" className="hover:underline">
            ← Volver a credenciales
          </Link>
        }
        title={`${req.claim.subject.name} · ${req.claim.role}`}
        description={`Solicitud recibida el ${formatDate(req.createdAt)} para ${req.targetOrg?.legalName ?? req.claim.employerLabel}.`}
        actions={<RequestStatusBadge status={req.status} />}
      />

      {!orgApproved && (
        <Alert variant="danger" className="mb-4" title="Empresa no verificada">
          Mientras la verificación de empresa (KYB) no esté aprobada, el servidor rechaza emitir, revocar o corregir credenciales.
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Experiencia declarada</CardTitle>
            <CardDescription>Lo que la persona candidata afirma. Compruébalo con vuestros registros de RR. HH.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-navy-950">{req.claim.subject.name}</span>
              <IdentityBadge verified={req.claim.subject.identityStatus === "VERIFIED_SIMULATED"} />
            </div>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-navy-500">Empleador</dt>
                <dd className="font-medium">{req.claim.employerLabel}</dd>
              </div>
              <div>
                <dt className="text-xs text-navy-500">Cargo</dt>
                <dd className="font-medium">{req.claim.role}</dd>
              </div>
              <div>
                <dt className="text-xs text-navy-500">Periodo</dt>
                <dd className="font-medium">{formatPeriod(req.claim.startDate, req.claim.endDate)}</dd>
              </div>
              <div>
                <dt className="text-xs text-navy-500">Método</dt>
                <dd className="mt-0.5">
                  <MethodBadge method={req.method} />
                </dd>
              </div>
            </dl>
            {req.claim.description && <p className="text-sm text-navy-700">{req.claim.description}</p>}
            <div>
              <p className="mb-1.5 text-xs text-navy-500">Campos que pide acreditar</p>
              <RequestedFields fields={requested} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Qué firmas al aprobar</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-navy-700">
            {METHOD_SCOPE_HELP[req.method] && <p>{METHOD_SCOPE_HELP[req.method]}</p>}
            <p className="text-xs text-navy-600">
              Se emite una credencial firmada solo con los campos que marques. Su compromiso se ancla en un lote del libro mayor
              (simulado en esta demo). La firma prueba quién la emitió y que no ha cambiado; no prueba por sí sola que sea verdad.
            </p>
            <p className="text-xs text-navy-600">No hay documentos adjuntos: la atestación se basa en vuestros propios registros.</p>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Decisión</CardTitle>
          {req.status !== "PENDING" && req.decidedAt && <CardDescription>Registrada el {formatDateTime(req.decidedAt)}.</CardDescription>}
        </CardHeader>
        <CardContent>
          {req.status === "PENDING" ? (
            <DecisionForm
              action={decideRequestAction.bind(null, req.id)}
              requestedFields={requested}
              allowedFields={[...EMPLOYMENT_FIELDS]}
              scopeNote="Desmarca cualquier campo que no puedas confirmar con vuestros registros: se emitirá una acreditación parcial y la persona candidata verá exactamente qué se acreditó."
            />
          ) : (
            <div className="space-y-3 text-sm">
              <p className="flex items-center gap-2">
                Estado: <RequestStatusBadge status={req.status} />
              </p>
              {approved.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs text-navy-500">Campos acreditados</p>
                  <ScopeChips fields={approved} />
                </div>
              )}
              {req.reason && <p className="text-navy-700">Motivo comunicado: {req.reason}</p>}
              {req.status === "NEEDS_INFO" && (
                <p className="text-xs text-navy-600">Pendiente de que la persona candidata aporte la información solicitada.</p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {req.credentials.length > 0 && (
        <section aria-labelledby="credentials-title" className="mt-6">
          <h2 id="credentials-title" className="mb-1 text-lg font-semibold text-navy-950">
            Credenciales emitidas
          </h2>
          <p className="mb-3 text-sm text-navy-600">
            Historial de versiones. Una corrección emite una versión nueva y marca la anterior como sustituida: la credencial firmada
            original nunca se sobrescribe.
          </p>
          <div className="space-y-4">
            {req.credentials.map((c) => {
              const fields = (c.verifiedFields ?? {}) as Fields;
              const expired = Boolean(c.expiresAt && c.expiresAt <= now);
              const verification = verificationById.get(c.id);
              const openDispute = c.disputes.find((d) => d.status === "OPEN") ?? null;
              const change = (openDispute?.requestedChange ?? null) as Record<string, string> | null;
              const canManage = c.status === "ACTIVE" && orgApproved;
              const endIsCurrent = change?.endDate ? false : fields.endDate === null;
              return (
                <Card key={c.id}>
                  <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle as="h3">Versión {c.version}</CardTitle>
                      <CardDescription>
                        Emitida el {formatDateTime(c.issuedAt)} · {c.expiresAt ? `válida hasta ${formatDate(c.expiresAt)}` : "sin caducidad"}
                        {c.supersedesId ? " · sustituye a la versión anterior" : ""}
                      </CardDescription>
                    </div>
                    <CredentialStatusBadge status={c.status} expired={expired} />
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div className="space-y-2">
                        <VerifiedFieldsList fields={fields} />
                        {c.revocationReason && (
                          <p className="text-xs text-navy-600">Motivo interno (privado, no se publica): {c.revocationReason}</p>
                        )}
                      </div>
                      {verification && <VerificationChecks checks={verification.checks} validNow={verification.validNow} />}
                    </div>

                    <LedgerReceipt anchor={c.proof?.anchor ?? null} commitment={c.proof?.commitment} leafIndex={c.proof?.leafIndex} />

                    {c.disputes.length > 0 && (
                      <div>
                        <h4 className="mb-2 text-sm font-semibold text-navy-900">Disputas (privadas)</h4>
                        <ul className="space-y-2">
                          {c.disputes.map((d) => {
                            const requestedChange = describeChange((d.requestedChange ?? null) as Record<string, string> | null);
                            return (
                              <li key={d.id} className="rounded-lg border border-navy-100 p-3 text-sm">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs text-navy-500">Abierta el {formatDateTime(d.createdAt)}</span>
                                  <Badge variant={d.status === "OPEN" ? "warning" : "neutral"}>{DISPUTE_STATUS_LABEL[d.status] ?? d.status}</Badge>
                                </div>
                                <p className="mt-1 text-navy-800">{d.reason}</p>
                                {requestedChange && <p className="mt-1 text-xs text-navy-600">Cambio solicitado: {requestedChange}</p>}
                                {d.resolution && <p className="mt-1 text-xs text-navy-600">Resolución: {d.resolution}</p>}
                                {d.status === "OPEN" && orgApproved && (
                                  <div className="mt-2">
                                    <ConfirmAction
                                      action={resolveDisputeAction.bind(null, d.id)}
                                      triggerLabel="Resolver disputa"
                                      title="Resolver disputa"
                                      description="Si los datos firmados son incorrectos, usa mejor «Corregir»: emite una nueva versión y cierra la disputa automáticamente."
                                      confirmLabel="Registrar resolución"
                                    >
                                      <Field label="Decisión" htmlFor={`decision-${d.id}`}>
                                        <Select id={`decision-${d.id}`} name="decision" defaultValue="REJECT">
                                          <option value="REJECT">Rechazar: los datos firmados son correctos</option>
                                          <option value="UPHOLD">Dar la razón sin cambiar la credencial</option>
                                        </Select>
                                      </Field>
                                      <Field label="Resolución (se comunica a la persona candidata)" htmlFor={`resolution-${d.id}`}>
                                        <Textarea id={`resolution-${d.id}`} name="resolution" rows={3} required minLength={5} />
                                      </Field>
                                    </ConfirmAction>
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    {canManage && (
                      <div className="flex flex-wrap gap-2 border-t border-navy-100 pt-4">
                        <ConfirmAction
                          action={correctCredentialAction.bind(null, c.id)}
                          triggerLabel="Corregir (nueva versión)"
                          title="Corregir credencial"
                          description="Se firmará una versión nueva con los datos corregidos y esta quedará como «Sustituida». La credencial original no se sobrescribe ni se borra. No se puede ampliar el alcance: solo corregir campos ya acreditados."
                          confirmLabel="Firmar nueva versión"
                          confirmVariant="teal"
                        >
                          {openDispute && <input type="hidden" name="disputeId" value={openDispute.id} />}
                          {change && (
                            <Alert variant="info">
                              Prellenado con el cambio solicitado en la disputa abierta. Al corregir, la disputa se cierra como corregida.
                            </Alert>
                          )}
                          {"role" in fields && (
                            <Field label="Cargo" htmlFor={`role-${c.id}`}>
                              <Input id={`role-${c.id}`} name="role" defaultValue={change?.role ?? fields.role ?? ""} />
                            </Field>
                          )}
                          <div className="grid gap-3 sm:grid-cols-2">
                            {"startDate" in fields && (
                              <Field label="Fecha de inicio" htmlFor={`start-${c.id}`}>
                                <Input id={`start-${c.id}`} name="startDate" type="date" defaultValue={change?.startDate ?? fields.startDate ?? ""} />
                              </Field>
                            )}
                            {"endDate" in fields && (
                              <Field label="Fecha de fin" htmlFor={`end-${c.id}`} hint="Se ignora si marcas «Sigue en la empresa».">
                                <Input id={`end-${c.id}`} name="endDate" type="date" defaultValue={change?.endDate ?? fields.endDate ?? ""} />
                              </Field>
                            )}
                          </div>
                          {"endDate" in fields && (
                            <CheckboxRow id={`current-${c.id}`} name="endIsCurrent" defaultChecked={endIsCurrent} label="Sigue en la empresa (sin fecha de fin)" />
                          )}
                          <Field label="Motivo de la corrección (privado)" htmlFor={`creason-${c.id}`}>
                            <Textarea id={`creason-${c.id}`} name="reason" rows={2} required minLength={5} />
                          </Field>
                        </ConfirmAction>

                        <ConfirmAction
                          action={revokeCredentialAction.bind(null, c.id)}
                          triggerLabel="Revocar"
                          title="Revocar credencial"
                          description="La credencial dejará de mostrarse como válida y la persona candidata recibirá un aviso. El motivo es privado: no se publica ni se comparte con empresas."
                          confirmLabel="Revocar credencial"
                          confirmVariant="destructive"
                        >
                          <Field label="Motivo (privado)" htmlFor={`rreason-${c.id}`}>
                            <Textarea id={`rreason-${c.id}`} name="reason" rows={3} required minLength={5} />
                          </Field>
                        </ConfirmAction>
                      </div>
                    )}
                    {c.status === "ACTIVE" && !orgApproved && (
                      <p className="text-xs text-navy-600">La empresa no está verificada: no puede revocar ni corregir esta credencial.</p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
