import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { AnchorStatusBadge, ClaimStatusBadge, CredentialStatusBadge, MethodBadge, RequestStatusBadge } from "@/components/domain";
import { ShareLinkCreator, type ShareableCredential } from "@/components/candidate/share-link-creator";
import { getActor } from "@/server/auth/session";
import { listMyClaims } from "@/server/services/claims";
import { guarded } from "@/server/page-guard";
import { createShareAction } from "@/server/actions/candidate";
import { METHOD_SHORT_LABEL } from "@/lib/labels";
import { formatDate, formatPeriod } from "@/lib/format";

export const metadata = { title: "Credenciales" };

export default async function CredentialsPage() {
  const actor = await getActor();
  const { data: claims } = await guarded(() => listMyClaims(actor));
  if (!claims) return null;
  const now = new Date().getTime();

  const shareable: ShareableCredential[] = claims.flatMap((c) =>
    c.credentials
      .filter((cr) => cr.status === "ACTIVE" && !cr.hidden && (!cr.expiresAt || cr.expiresAt.getTime() > now))
      .map((cr) => ({
        id: cr.id,
        label: `${c.role} · ${c.employerLabel}`,
        detail: `${METHOD_SHORT_LABEL[cr.method]} · ${cr.issuerLabel} · versión ${cr.version}`,
      })),
  );

  return (
    <>
      <PageHeader
        title="Credenciales y experiencia"
        description="Cada experiencia puede acreditarse por distintos métodos. Cada credencial muestra su emisor, alcance, método, fechas y estado."
        actions={
          <Button asChild variant="teal">
            <Link href="/app/credentials/new">
              <Plus aria-hidden /> Añadir experiencia
            </Link>
          </Button>
        }
      />

      {claims.length === 0 ? (
        <EmptyState
          title="Todavía no has añadido experiencia"
          description="Añade una experiencia y elige cómo acreditarla: RR. HH. de la empresa, correo corporativo o revisión documental."
          action={
            <Button asChild>
              <Link href="/app/credentials/new">Añadir experiencia</Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {claims.map((c) => {
            const current = c.credentials.filter((cr) => cr.status === "ACTIVE");
            const lastRequest = c.requests[0];
            return (
              <li key={c.id}>
                <Card>
                  <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <h2 className="font-semibold text-navy-950">
                        <Link href={`/app/credentials/${c.id}`} className="hover:underline">
                          {c.role}
                        </Link>
                      </h2>
                      <p className="text-sm text-navy-700">{c.employerLabel}</p>
                      <p className="text-xs text-navy-500">{formatPeriod(c.startDate, c.endDate)}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <ClaimStatusBadge status={c.status} />
                        {lastRequest && ["PENDING", "AWAITING_EMPLOYER", "NEEDS_INFO"].includes(lastRequest.status) && (
                          <RequestStatusBadge status={lastRequest.status} />
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 sm:items-end">
                      {current.length === 0 ? (
                        <p className="text-xs text-navy-500">Sin credenciales vigentes</p>
                      ) : (
                        <ul className="space-y-1.5">
                          {current.map((cr) => {
                            const expired = cr.expiresAt ? cr.expiresAt.getTime() <= now : false;
                            return (
                              <li key={cr.id} className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                                <MethodBadge method={cr.method} />
                                <CredentialStatusBadge status={cr.status} expired={expired} />
                                <AnchorStatusBadge status={cr.proof?.anchor?.status} />
                                {cr.hidden && <span className="text-xs text-navy-500">(oculta)</span>}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/app/credentials/${c.id}`}>Ver detalle</Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Compartir credenciales con un enlace</CardTitle>
          <CardDescription>
            Crea un enlace con caducidad para mostrar solo las credenciales que elijas. Puedes revocarlo cuando quieras desde{" "}
            <Link href="/app/settings/privacy" className="underline">
              Privacidad
            </Link>
            .
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ShareLinkCreator action={createShareAction} credentials={shareable} />
          <p className="mt-3 text-xs text-navy-500">Fecha de hoy: {formatDate(new Date())}. Las credenciales caducadas, revocadas u ocultas no se pueden compartir.</p>
        </CardContent>
      </Card>
    </>
  );
}
