import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { ApplicationStatusBadge } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { listMyApplications } from "@/server/services/applications";
import { guarded } from "@/server/page-guard";
import { formatDate, formatDateTime } from "@/lib/format";
import { FINAL_APPLICATION_STATUSES, type ApplicationStatus } from "@/lib/domain";

export const metadata = { title: "Mis candidaturas" };

export default async function ApplicationsPage() {
  const actor = await getActor();
  const { data: apps } = await guarded(() => listMyApplications(actor));
  if (!apps) return null;

  const active = apps.filter((a) => !FINAL_APPLICATION_STATUSES.includes(a.status as ApplicationStatus));
  const closed = apps.filter((a) => FINAL_APPLICATION_STATUSES.includes(a.status as ApplicationStatus));

  return (
    <>
      <PageHeader
        title="Mis candidaturas"
        description="Sigue el estado de cada proceso en tiempo real. Ves los mismos cambios de etapa que registra la empresa."
        actions={
          <Button asChild variant="teal">
            <Link href="/app/jobs">Buscar ofertas</Link>
          </Button>
        }
      />

      {apps.length === 0 ? (
        <EmptyState
          title="Todavía no has aplicado a ninguna oferta"
          description="Con Instant Apply envías tu perfil verificado en menos de un minuto, eligiendo qué compartes."
          action={
            <Button asChild variant="teal">
              <Link href="/app/jobs">Ver ofertas abiertas</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          <ApplicationGroup title={`En curso (${active.length})`} apps={active} emptyText="No tienes procesos abiertos." />
          {closed.length > 0 && <ApplicationGroup title={`Finalizadas (${closed.length})`} apps={closed} />}
        </div>
      )}
    </>
  );
}

type AppRow = Awaited<ReturnType<typeof listMyApplications>>[number];

function ApplicationGroup({ title, apps, emptyText }: { title: string; apps: AppRow[]; emptyText?: string }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-navy-600">{title}</h2>
      {apps.length === 0 ? (
        <p className="text-sm text-navy-600">{emptyText}</p>
      ) : (
        <Card>
          <CardContent className="p-0">
            <ul className="divide-y divide-navy-100">
              {apps.map((a) => (
                <li key={a.id}>
                  <Link
                    href={`/app/applications/${a.id}`}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-navy-50 focus-visible:bg-navy-50 focus-visible:outline-none"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-navy-900">{a.job.title}</p>
                      <p className="text-sm text-navy-600">
                        {a.job.org.legalName} · enviada el {formatDate(a.submittedAt)}
                      </p>
                      <p className="text-xs text-navy-500">Última actualización: {formatDateTime(a.updatedAt)}</p>
                    </div>
                    <ApplicationStatusBadge status={a.status} />
                    {a.redactedAt && <span className="text-xs text-navy-500">Datos suprimidos</span>}
                    <ChevronRight className="size-4 text-navy-400" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
