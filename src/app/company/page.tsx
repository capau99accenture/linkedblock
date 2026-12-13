import Link from "next/link";
import { ArrowRight, Bell, Building2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/empty-state";
import { ActionForm } from "@/components/action-form";
import { AccessDenied } from "@/components/access-denied";
import { KybBadge, StatTile } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { canIssueCredentials } from "@/server/auth/actor";
import { guarded } from "@/server/page-guard";
import { listMyInvitations } from "@/server/services/organizations";
import { listOrgJobs } from "@/server/services/jobs";
import { listOrgVerificationQueue } from "@/server/services/reviews";
import { listNotifications } from "@/server/services/profile";
import { acceptInvitationAction } from "@/server/actions/company";
import { markReadAction } from "@/server/actions/candidate";
import { MEMBERSHIP_ROLE_LABEL, PLAN_LABEL } from "@/lib/labels";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Panel de empresa" };

export default async function CompanyDashboard() {
  const actor = await getActor();
  if (!actor) return null;
  const membership = actor.memberships[0];

  if (!membership) {
    const invitations = await listMyInvitations(actor);
    return (
      <>
        <PageHeader title="Panel de empresa" description="Tu cuenta aún no pertenece a ninguna organización activa." />
        {invitations.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>Invitaciones pendientes</CardTitle>
              <CardDescription>Al aceptar, tu rol en la empresa queda autorizado de forma explícita.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-navy-100">
                {invitations.map((inv) => (
                  <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="text-sm">
                      <p className="font-medium">{inv.org.legalName}</p>
                      <p className="text-navy-600">
                        Rol: {MEMBERSHIP_ROLE_LABEL[inv.role]} · <KybBadge status={inv.org.kybStatus} />
                      </p>
                    </div>
                    <ActionForm action={acceptInvitationAction.bind(null, inv.id)} submitLabel="Aceptar invitación" submitVariant="teal" submitSize="sm" inline />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : (
          <EmptyState
            title="Sin organización"
            description="Registra tu empresa para solicitar la verificación (KYB) o pide a la administración de tu empresa que te invite."
            action={
              <Button asChild variant="teal">
                <Link href="/onboarding/company">Registrar empresa</Link>
              </Button>
            }
          />
        )}
      </>
    );
  }

  const issuer = canIssueCredentials(membership);
  const result = await guarded(async () => ({
    jobs: await listOrgJobs(actor),
    queue: issuer ? await listOrgVerificationQueue(actor) : null,
    notifications: await listNotifications(actor, 6),
  }));
  if (result.denied) return <AccessDenied message={result.denied.message} />;
  const { jobs, queue, notifications } = result.data;
  const org = jobs.org;
  const applicants = jobs.jobs.reduce((n, j) => n + j._count.applications, 0);
  const approved = org.kybStatus === "APPROVED";

  return (
    <>
      <PageHeader
        eyebrow={
          <span className="inline-flex items-center gap-1.5">
            <Building2 className="size-4" aria-hidden /> {MEMBERSHIP_ROLE_LABEL[membership.role]}
          </span>
        }
        title={org.legalName}
        description={`Plan ${PLAN_LABEL[org.plan]} · dominio ${org.domain}`}
        actions={
          (membership.role === "EMPLOYER_ADMIN" || membership.role === "RECRUITER") && (
            <Button asChild variant="teal">
              <Link href="/company/jobs/new">Nueva oferta</Link>
            </Button>
          )
        }
      />

      {approved ? (
        <Alert variant="success" title="Empresa verificada (KYB simulado)">
          Puedes publicar ofertas y, con autorización, emitir credenciales. La insignia de empresa verificada no certifica que cada oferta
          haya sido comprobada de forma independiente: cada anuncio pasa su propia revisión y puede ser denunciado.
        </Alert>
      ) : (
        <Alert variant={org.kybStatus === "SUSPENDED" || org.kybStatus === "REJECTED" ? "danger" : "warning"} title={<span className="inline-flex items-center gap-2">Verificación de empresa: <KybBadge status={org.kybStatus} /></span>}>
          No puedes publicar ofertas ni emitir credenciales hasta que la empresa esté verificada.{" "}
          {org.kybNote && <span className="block">Nota de la plataforma: {org.kybNote}</span>}
          <Link href="/company/verification" className="font-medium underline">
            Ver estado de la verificación
          </Link>
        </Alert>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Resumen</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatTile value={`${jobs.active}/${jobs.limit >= 1000 ? "∞" : jobs.limit}`} label="Ofertas activas del plan" />
            <StatTile value={applicants} label="Candidaturas recibidas" />
            <StatTile value={queue ? queue.pending.length : "—"} label="Solicitudes de verificación" />
            <StatTile value={queue ? queue.disputes.length : "—"} label="Disputas abiertas" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Accesos rápidos</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {[
                { href: "/company/jobs", label: "Ofertas y candidatos (ATS)" },
                ...(issuer ? [{ href: "/company/credentials", label: "Solicitudes y credenciales emitidas" }] : []),
                { href: "/company/team", label: "Equipo y permisos" },
                { href: "/company/verification", label: "Verificación de empresa (KYB)" },
              ].map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="flex items-center gap-2 text-navy-800 hover:underline">
                    <ArrowRight className="size-4 text-teal-700" aria-hidden />
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
            {!issuer && (
              <p className="mt-3 text-xs text-navy-600">
                Tu rol no está autorizado para emitir credenciales. La administración de la empresa puede concederlo de forma explícita.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {queue && queue.pending.length > 0 && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Solicitudes de verificación pendientes</CardTitle>
            <CardDescription>Acredita solo lo que puedas confirmar con tus registros de RR. HH.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-navy-100">
              {queue.pending.slice(0, 5).map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <Link href={`/company/credentials/${r.id}`} className="hover:underline">
                    <span className="font-medium">{r.claim.subject.name}</span> · {r.claim.role}
                  </Link>
                  <Badge variant={r.status === "NEEDS_INFO" ? "warning" : "info"}>{r.status === "NEEDS_INFO" ? "Esperando información" : "Pendiente"}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card className="mt-4">
        <CardHeader className="flex-row items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Bell className="size-4" aria-hidden /> Notificaciones
          </CardTitle>
          {notifications.some((n) => !n.readAt) && (
            <ActionForm action={markReadAction} submitLabel="Marcar todo como leído" submitVariant="ghost" submitSize="sm" inline successMessage={false} />
          )}
        </CardHeader>
        <CardContent>
          {notifications.length === 0 ? (
            <p className="text-sm text-navy-600">No hay notificaciones.</p>
          ) : (
            <ul className="space-y-3">
              {notifications.map((n) => (
                <li key={n.id} className="text-sm">
                  <p className="font-medium">
                    {!n.readAt && <span className="mr-1.5 inline-block size-2 rounded-full bg-teal-600" aria-label="No leída" />}
                    {n.link ? (
                      <Link href={n.link} className="hover:underline">
                        {n.title}
                      </Link>
                    ) : (
                      n.title
                    )}
                  </p>
                  <p className="text-navy-600">{n.body}</p>
                  <p className="text-xs text-navy-500">{formatDateTime(n.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
