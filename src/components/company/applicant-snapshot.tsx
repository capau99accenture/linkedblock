import { Badge } from "@/components/ui/badge";
import { MatchList, MethodBadge, VerifiedFieldsList, IdentityBadge } from "@/components/domain";
import type { ApplicationSnapshot } from "@/lib/domain";
import { formatDate, formatDateTime, formatMoney, formatPeriod } from "@/lib/format";

/**
 * Renders exactly what the candidate chose to share at submission time.
 * Evidence and private preferences are never part of the snapshot.
 */
export function ApplicantSnapshot({ snapshot }: { snapshot: ApplicationSnapshot }) {
  return (
    <div className="space-y-5 text-sm">
      <section aria-labelledby="snap-identity">
        <h3 id="snap-identity" className="mb-1 font-semibold text-navy-900">
          Identidad profesional compartida
        </h3>
        <p className="font-medium">{snapshot.candidate.displayName}</p>
        <p className="text-navy-700">{snapshot.candidate.headline}</p>
        <p className="text-navy-600">{snapshot.candidate.location}</p>
        <IdentityBadge verified={snapshot.candidate.identityVerified} />
        <p className="mt-1 text-xs text-navy-500">Compartido el {formatDateTime(snapshot.sharedAt)}. Instantánea inmutable en el flujo normal.</p>
      </section>

      <section aria-labelledby="snap-creds">
        <h3 id="snap-creds" className="mb-2 font-semibold text-navy-900">
          Credenciales compartidas ({snapshot.credentials.length})
        </h3>
        {snapshot.credentials.length === 0 ? (
          <p className="text-navy-600">No ha compartido credenciales.</p>
        ) : (
          <ul className="space-y-3">
            {snapshot.credentials.map((c) => (
              <li key={c.credentialId} className="rounded-lg border border-navy-100 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">
                    {c.claimLabel.role} · {c.claimLabel.employer}
                  </p>
                  <MethodBadge method={c.method} />
                </div>
                <VerifiedFieldsList fields={c.verifiedFields} />
                <p className="mt-2 text-xs text-navy-500">
                  Emisor: {c.issuerLabel} · versión {c.version} · emitida el {formatDate(c.issuedAt)}
                  {c.expiresAt ? ` · válida hasta el ${formatDate(c.expiresAt)}` : ""}
                </p>
                {c.method === "CORPORATE_EMAIL" && (
                  <p className="mt-1 text-xs text-navy-600">Solo acredita el control de una dirección del dominio; no acredita cargo ni fechas.</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {snapshot.declaredExperience.length > 0 && (
        <section aria-labelledby="snap-declared">
          <h3 id="snap-declared" className="mb-2 font-semibold text-navy-900">
            Experiencia declarada
          </h3>
          <ul className="space-y-1.5">
            {snapshot.declaredExperience.map((d) => (
              <li key={d.claimId} className="flex flex-wrap items-center gap-2">
                <span>
                  {d.role} · {d.employer} <span className="text-navy-500">({formatPeriod(d.startDate, d.endDate)})</span>
                </span>
                <Badge variant="neutral">Declarada, sin acreditar</Badge>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-navy-500">Que no esté acreditada no significa que sea falsa.</p>
        </section>
      )}

      <section aria-labelledby="snap-prefs" className="grid gap-2 sm:grid-cols-2">
        <h3 id="snap-prefs" className="sr-only">
          Datos opcionales
        </h3>
        <div>
          <p className="text-xs text-navy-500">Expectativas salariales</p>
          <p className="font-medium">
            {snapshot.salaryExpectation ? `${formatMoney(snapshot.salaryExpectation.amount, snapshot.salaryExpectation.currency)} / año` : "No compartidas"}
          </p>
        </div>
        <div>
          <p className="text-xs text-navy-500">Disponibilidad</p>
          <p className="font-medium">{snapshot.availabilityDays !== null ? `${snapshot.availabilityDays} días` : "No compartida"}</p>
        </div>
        {snapshot.skills.length > 0 && (
          <div className="sm:col-span-2">
            <p className="text-xs text-navy-500">Habilidades (declaradas)</p>
            <p>{snapshot.skills.join(", ")}</p>
          </div>
        )}
        {snapshot.languages.length > 0 && (
          <div className="sm:col-span-2">
            <p className="text-xs text-navy-500">Idiomas (declarados)</p>
            <p>{snapshot.languages.map((l) => `${l.name} ${l.level}`).join(", ")}</p>
          </div>
        )}
      </section>

      {snapshot.answers.length > 0 && (
        <section aria-labelledby="snap-answers">
          <h3 id="snap-answers" className="mb-2 font-semibold text-navy-900">
            Respuestas a preguntas esenciales
          </h3>
          <dl className="space-y-2">
            {snapshot.answers.map((a) => (
              <div key={a.questionId}>
                <dt className="text-xs text-navy-500">{a.question}</dt>
                <dd>{a.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section aria-labelledby="snap-matches">
        <h3 id="snap-matches" className="mb-2 font-semibold text-navy-900">
          Requisitos objetivos (en el momento de aplicar)
        </h3>
        <MatchList matches={snapshot.requirementMatches} />
        <p className="mt-1 text-xs text-navy-500">Orientativo: la plataforma no ordena ni descarta candidaturas automáticamente.</p>
      </section>

      <section aria-labelledby="snap-cv">
        <h3 id="snap-cv" className="mb-2 font-semibold text-navy-900">
          CV generado automáticamente
        </h3>
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-navy-50 p-3 font-sans text-xs text-navy-900">{snapshot.generatedCv}</pre>
      </section>
    </div>
  );
}
