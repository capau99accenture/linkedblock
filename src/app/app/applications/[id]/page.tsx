import Link from "next/link";
import { CheckCircle2, MessageSquare, Receipt } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Field, Textarea } from "@/components/ui/form-controls";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import { ApplicationStatusBadge, MatchList, MethodBadge, VerifiedFieldsList } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { getMyApplication, salaryLabel } from "@/server/services/applications";
import { guarded } from "@/server/page-guard";
import { candidateMessageAction, withdrawAction } from "@/server/actions/candidate";
import { APPLICATION_STATUS_LABEL, WORK_MODE_LABEL } from "@/lib/labels";
import { FINAL_APPLICATION_STATUSES, type ApplicationSnapshot, type ApplicationStatus } from "@/lib/domain";
import { formatDate, formatDateTime, formatPeriod, shortHash } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Candidatura" };

export default async function ApplicationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ recibo?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const actor = await getActor();
  const { data: app } = await guarded(() => getMyApplication(actor, id));
  if (!app) return null;

  const isFinal = FINAL_APPLICATION_STATUSES.includes(app.status as ApplicationStatus);
  const redacted = Boolean(app.redactedAt) || (app.snapshot as unknown as { redacted?: boolean }).redacted === true;
  const snap: ApplicationSnapshot | null = redacted ? null : app.snapshot;

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/app/applications" className="hover:underline">
            ← Mis candidaturas
          </Link>
        }
        title={app.job.title}
        description={`${app.job.org.legalName} · ${app.job.location} · ${WORK_MODE_LABEL[app.job.workMode] ?? app.job.workMode}`}
        actions={
          !isFinal && !redacted ? (
            <ConfirmAction
              action={withdrawAction.bind(null, app.id)}
              triggerLabel="Retirar candidatura"
              title="¿Retirar esta candidatura?"
              description="La empresa verá que la has retirado y no podrá avanzar el proceso. Podrás volver a aplicar más adelante si la oferta sigue abierta."
              confirmLabel="Retirar"
              confirmVariant="destructive"
            />
          ) : undefined
        }
      />

      {sp.recibo === "1" && (
        <Alert variant="success" title="Candidatura enviada" className="mb-4">
          {app.job.org.legalName} ha recibido una copia fija de la información que seleccionaste. Te avisaremos de cada cambio de etapa.
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Estado del proceso</CardTitle>
              <CardDescription>Los cambios de etapa que registra la empresa aparecen aquí en el momento.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-4 flex items-center gap-2">
                <span className="text-sm text-navy-600">Estado actual:</span>
                <ApplicationStatusBadge status={app.status} />
              </div>
              <ol className="relative ml-2 border-l border-navy-200" aria-label="Historial de etapas">
                {app.events.map((e, i) => {
                  const last = i === app.events.length - 1;
                  return (
                    <li key={e.id} className="mb-3 ml-4 last:mb-0">
                      <span
                        className={cn(
                          "absolute -left-1.5 mt-1.5 size-3 rounded-full border-2 border-white",
                          last ? "bg-teal-600" : "bg-navy-300",
                        )}
                        aria-hidden
                      />
                      <p className={cn("text-sm", last ? "font-semibold text-navy-900" : "text-navy-700")}>
                        {APPLICATION_STATUS_LABEL[e.status] ?? e.status}
                      </p>
                      <p className="text-xs text-navy-500">{formatDateTime(e.createdAt)}</p>
                    </li>
                  );
                })}
              </ol>
              {app.status === "REJECTED" && (
                <p className="mt-3 text-sm text-navy-600">
                  La empresa ha cerrado tu candidatura. La decisión la tomó una persona; no hay descartes automáticos en la plataforma.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Lo que compartiste</CardTitle>
              <CardDescription>
                Copia fija enviada a la empresa. Tus cambios posteriores en el perfil no la modifican.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {!snap ? (
                <Alert variant="info" title="Datos suprimidos">
                  El contenido compartido en esta candidatura se suprimió {app.redactedAt ? `el ${formatDate(app.redactedAt)}` : ""} por plazo de
                  conservación o a petición tuya. Solo se conservan la oferta, las fechas y el estado.
                </Alert>
              ) : (
                <SnapshotView snap={snap} />
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Receipt className="size-4" aria-hidden /> Recibo
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="text-xs text-navy-500">Identificador</dt>
                  <dd className="break-all font-mono text-xs">{app.id}</dd>
                </div>
                <div>
                  <dt className="text-xs text-navy-500">Huella del contenido compartido</dt>
                  <dd className="font-mono text-xs" title={app.receiptHash}>
                    {shortHash(app.receiptHash, 16)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-navy-500">Enviada</dt>
                  <dd>{formatDateTime(app.submittedAt)}</dd>
                </div>
                {app.withdrawnAt && (
                  <div>
                    <dt className="text-xs text-navy-500">Retirada</dt>
                    <dd>{formatDateTime(app.withdrawnAt)}</dd>
                  </div>
                )}
                {app.retentionUntil && (
                  <div>
                    <dt className="text-xs text-navy-500">Se conserva hasta</dt>
                    <dd>{formatDate(app.retentionUntil)}</dd>
                  </div>
                )}
              </dl>
              <p className="mt-3 text-xs text-navy-500">
                La huella permite comprobar que el contenido no se ha alterado. Es un registro interno de la plataforma, no una transacción en
                blockchain.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="size-4" aria-hidden /> Mensajes
              </CardTitle>
              <CardDescription>Conversación con la empresa sobre esta candidatura. Las notas internas del equipo no se muestran.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {app.messages.length === 0 ? (
                <p className="text-sm text-navy-600">Todavía no hay mensajes.</p>
              ) : (
                <ul className="space-y-2" aria-label="Mensajes">
                  {app.messages.map((m) => (
                    <li
                      key={m.id}
                      className={cn(
                        "rounded-lg p-2.5 text-sm",
                        m.fromOrg ? "mr-6 bg-navy-50 text-navy-900" : "ml-6 bg-teal-50 text-teal-950",
                      )}
                    >
                      <p className="text-xs font-medium text-navy-600">
                        {m.fromOrg ? app.job.org.legalName : "Tú"} · {formatDateTime(m.createdAt)}
                      </p>
                      <p className="mt-0.5 whitespace-pre-line">{m.body}</p>
                    </li>
                  ))}
                </ul>
              )}
              {!redacted && app.status !== "WITHDRAWN" && (
                <ActionForm action={candidateMessageAction.bind(null, app.id)} submitLabel="Enviar mensaje" resetOnSuccess>
                  <Field label="Nuevo mensaje" htmlFor="message-body">
                    <Textarea id="message-body" name="body" required maxLength={2000} className="min-h-20" />
                  </Field>
                </ActionForm>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function SnapshotView({ snap }: { snap: ApplicationSnapshot }) {
  return (
    <>
      <section aria-labelledby="snap-identity">
        <h3 id="snap-identity" className="mb-1 text-sm font-semibold text-navy-900">
          Identidad profesional
        </h3>
        <p className="text-sm">
          {snap.candidate.displayName}
          {snap.candidate.headline ? ` · ${snap.candidate.headline}` : ""}
          {snap.candidate.location ? ` · ${snap.candidate.location}` : ""}
        </p>
        <p className="text-xs text-navy-600">
          {snap.candidate.identityVerified ? "Identidad verificada (simulada en la demo)" : "Identidad no verificada"}
        </p>
        {snap.skills.length > 0 && <p className="mt-1 text-xs text-navy-600">Habilidades: {snap.skills.join(", ")}</p>}
        {snap.languages.length > 0 && (
          <p className="text-xs text-navy-600">Idiomas: {snap.languages.map((l) => `${l.name} (${l.level})`).join(", ")}</p>
        )}
      </section>

      <section aria-labelledby="snap-creds">
        <h3 id="snap-creds" className="mb-2 text-sm font-semibold text-navy-900">
          Credenciales verificadas ({snap.credentials.length})
        </h3>
        {snap.credentials.length === 0 ? (
          <p className="text-sm text-navy-600">No compartiste credenciales.</p>
        ) : (
          <ul className="space-y-2">
            {snap.credentials.map((c) => (
              <li key={c.credentialId} className="rounded-lg border border-navy-100 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <CheckCircle2 className="size-4 text-teal-700" aria-hidden />
                  <span className="text-sm font-medium">
                    {c.claimLabel.role} · {c.claimLabel.employer}
                  </span>
                  <MethodBadge method={c.method} />
                </div>
                <p className="mt-1 text-xs text-navy-600">
                  Emitida por {c.issuerLabel} el {formatDate(c.issuedAt)} · versión {c.version}
                  {c.expiresAt ? ` · válida hasta ${formatDate(c.expiresAt)}` : ""}
                </p>
                <VerifiedFieldsList fields={c.verifiedFields} className="mt-2" />
              </li>
            ))}
          </ul>
        )}
      </section>

      {snap.declaredExperience.length > 0 && (
        <section aria-labelledby="snap-declared">
          <h3 id="snap-declared" className="mb-2 text-sm font-semibold text-navy-900">
            Experiencia declarada
          </h3>
          <ul className="space-y-1 text-sm">
            {snap.declaredExperience.map((d) => (
              <li key={d.claimId} className="flex flex-wrap items-center gap-2">
                <span>
                  {d.role} · {d.employer} · {formatPeriod(d.startDate, d.endDate)}
                </span>
                <Badge variant="neutral">Declarada, sin acreditar</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="snap-private">
        <h3 id="snap-private" className="mb-1 text-sm font-semibold text-navy-900">
          Datos privados
        </h3>
        <ul className="text-sm">
          <li>Expectativa salarial: {salaryLabel(snap) ?? "no compartida"}</li>
          <li>
            Disponibilidad:{" "}
            {snap.availabilityDays === null
              ? "no compartida"
              : snap.availabilityDays === 0
                ? "inmediata"
                : `${snap.availabilityDays} días`}
          </li>
        </ul>
      </section>

      {snap.answers.length > 0 && (
        <section aria-labelledby="snap-answers">
          <h3 id="snap-answers" className="mb-1 text-sm font-semibold text-navy-900">
            Respuestas
          </h3>
          <dl className="space-y-2 text-sm">
            {snap.answers.map((a) => (
              <div key={a.questionId}>
                <dt className="font-medium">{a.question}</dt>
                <dd className="whitespace-pre-line text-navy-700">{a.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {snap.requirementMatches.length > 0 && (
        <section aria-labelledby="snap-matches">
          <h3 id="snap-matches" className="mb-2 text-sm font-semibold text-navy-900">
            Compatibilidad en el momento de aplicar
          </h3>
          <MatchList matches={snap.requirementMatches} />
        </section>
      )}

      <details className="rounded-lg border border-navy-100 p-3">
        <summary className="cursor-pointer text-sm font-medium text-navy-900">CV generado automáticamente</summary>
        <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap font-sans text-xs text-navy-800">{snap.generatedCv}</pre>
      </details>
    </>
  );
}
