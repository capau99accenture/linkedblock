import Link from "next/link";
import { Users } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/empty-state";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import { AccessDenied } from "@/components/access-denied";
import { JobMeta, JobStatusBadge, KybBadge, Salary } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { guarded } from "@/server/page-guard";
import { listOrgJobs } from "@/server/services/jobs";
import { jobTransitionAction } from "@/server/actions/company";
import { formatDate } from "@/lib/format";
import { PLAN_LABEL } from "@/lib/labels";

export const metadata = { title: "Ofertas" };

export default async function CompanyJobsPage({ searchParams }: { searchParams: Promise<{ aviso?: string }> }) {
  const { aviso } = await searchParams;
  const actor = await getActor();
  const result = await guarded(() => listOrgJobs(actor));
  if (result.denied) return <AccessDenied message={result.denied.message} />;
  const { jobs, org, membership, active, limit } = result.data;
  const canEdit = membership.role === "EMPLOYER_ADMIN" || membership.role === "RECRUITER";
  const approved = org.kybStatus === "APPROVED";

  return (
    <>
      <PageHeader
        title="Ofertas y ATS"
        description={`Plan ${PLAN_LABEL[org.plan]}: ${active} de ${limit >= 1000 ? "∞" : limit} ofertas activas (publicadas o en revisión).`}
        actions={
          canEdit && (
            <Button asChild variant="teal">
              <Link href="/company/jobs/new">Nueva oferta</Link>
            </Button>
          )
        }
      />

      {aviso && (
        <Alert variant="warning" className="mb-4" role="status">
          {aviso}
        </Alert>
      )}
      {!approved && (
        <Alert variant="danger" className="mb-4" title={<span className="inline-flex items-center gap-2">Empresa no verificada: <KybBadge status={org.kybStatus} /></span>}>
          Puedes preparar borradores, pero el servidor rechazará cualquier publicación hasta que la verificación de empresa (KYB) esté aprobada.
          Las organizaciones suspendidas tampoco pueden publicar.
        </Alert>
      )}
      <p className="mb-4 text-xs text-navy-600">
        Al publicar, cada oferta pasa comprobaciones automáticas (rango salarial, caducidad, límite del plan y ausencia de cobros a
        candidatos). Si algo parece sospechoso, queda en revisión manual. Nunca se permite cobrar a los candidatos.
      </p>

      {jobs.length === 0 ? (
        <EmptyState
          title="Todavía no hay ofertas"
          description="Crea un borrador con salario, modalidad y requisitos objetivos."
          action={
            canEdit && (
              <Button asChild size="sm" variant="teal">
                <Link href="/company/jobs/new">Nueva oferta</Link>
              </Button>
            )
          }
        />
      ) : (
        <ul className="space-y-3">
          {jobs.map((job) => (
            <li key={job.id}>
              <Card>
                <CardContent className="flex flex-col gap-4 pt-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-navy-950">{job.title}</h2>
                      <JobStatusBadge status={job.status} />
                    </div>
                    <JobMeta job={job} />
                    <Salary job={job} />
                    <p className="text-xs text-navy-600">
                      Responsable: {job.owner.name} · Caduca el {formatDate(job.expiresAt)} · {job._count.applications} candidatura(s)
                    </p>
                    {job.reviewNote && <p className="text-xs text-navy-700">Revisión: {job.reviewNote}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/company/jobs/${job.id}/applicants`}>
                        <Users aria-hidden /> Ver candidatos
                      </Link>
                    </Button>
                    {canEdit && (job.status === "DRAFT" || job.status === "PAUSED") && (
                      <ActionForm
                        action={jobTransitionAction.bind(null, job.id, "PUBLISH")}
                        submitLabel={job.status === "PAUSED" ? "Reanudar publicación" : "Publicar"}
                        submitVariant="teal"
                        submitSize="sm"
                        inline
                      />
                    )}
                    {canEdit && job.status === "PUBLISHED" && (
                      <ActionForm action={jobTransitionAction.bind(null, job.id, "PAUSE")} submitLabel="Pausar" submitVariant="outline" submitSize="sm" inline />
                    )}
                    {canEdit && ["PUBLISHED", "PAUSED", "DRAFT", "IN_REVIEW"].includes(job.status) && (
                      <ConfirmAction
                        action={jobTransitionAction.bind(null, job.id, "CLOSE")}
                        triggerLabel="Cerrar"
                        title={`Cerrar «${job.title}»`}
                        description="La oferta dejará de aceptar candidaturas. Las candidaturas existentes se conservan en el ATS."
                        confirmLabel="Cerrar oferta"
                        confirmVariant="destructive"
                        variant="ghost"
                      />
                    )}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
