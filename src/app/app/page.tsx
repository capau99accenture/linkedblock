import Link from "next/link";
import { ArrowRight, Bell } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/empty-state";
import { ActionForm } from "@/components/action-form";
import { ApplicationStatusBadge, ClaimStatusBadge, IdentityBadge, StatTile } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { getMyProfile, listNotifications } from "@/server/services/profile";
import { listMyApplications } from "@/server/services/applications";
import { guarded } from "@/server/page-guard";
import { markReadAction } from "@/server/actions/candidate";
import { formatDate, formatDateTime, yearsLabel } from "@/lib/format";

export const metadata = { title: "Inicio" };

export default async function CandidateDashboard() {
  const actor = await getActor();
  const { data } = await guarded(async () => ({
    me: await getMyProfile(actor),
    apps: await listMyApplications(actor),
    notifications: await listNotifications(actor, 8),
  }));
  if (!data) return null;
  const { me, apps, notifications } = data;

  const pending: { text: string; href: string }[] = [];
  if (me.user.identityStatus !== "VERIFIED_SIMULATED") pending.push({ text: "Completa la comprobación de identidad (simulada).", href: "/app/profile" });
  for (const c of me.claims) {
    const last = c.requests[0];
    if (c.status === "DECLARED") pending.push({ text: `Solicita la acreditación de «${c.role}» en ${c.employerLabel}.`, href: `/app/credentials/${c.id}` });
    if (last?.status === "NEEDS_INFO") pending.push({ text: `Se necesita más información para «${c.role}».`, href: `/app/credentials/${c.id}` });
    if (last?.status === "PENDING" && last.method === "CORPORATE_EMAIL") pending.push({ text: `Introduce el código de verificación de correo para «${c.role}».`, href: `/app/credentials/${c.id}` });
  }
  const activeApps = apps.filter((a) => !["WITHDRAWN", "REJECTED", "HIRED"].includes(a.status));

  return (
    <>
      <PageHeader
        title={`Hola, ${me.profile.displayName.split(" ")[0]}`}
        description="Tu pasaporte profesional: experiencia acreditada, candidaturas y privacidad en un solo lugar."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/app/credentials/new">Añadir experiencia</Link>
            </Button>
            <Button asChild variant="teal">
              <Link href="/app/jobs">Ver ofertas</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Resumen</CardTitle>
            <IdentityBadge verified={me.user.identityStatus === "VERIFIED_SIMULATED"} />
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatTile value={yearsLabel(me.stats.declaredYears)} label="Experiencia declarada" />
            <StatTile value={yearsLabel(me.stats.verifiedYears)} label="Experiencia acreditada" />
            <StatTile value={`${me.stats.accredited}/${me.stats.totalClaims}`} label="Empleos acreditados" />
            <StatTile value={me.stats.credentials} label="Credenciales vigentes" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Acciones pendientes</CardTitle>
          </CardHeader>
          <CardContent>
            {pending.length === 0 ? (
              <p className="text-sm text-navy-600">No tienes acciones pendientes.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {pending.slice(0, 6).map((p) => (
                  <li key={p.text}>
                    <Link href={p.href} className="flex items-start gap-2 text-navy-800 hover:underline">
                      <ArrowRight className="mt-0.5 size-4 shrink-0 text-teal-700" aria-hidden />
                      {p.text}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Experiencia</CardTitle>
            <CardDescription>Que una experiencia no esté acreditada no significa que sea falsa.</CardDescription>
          </CardHeader>
          <CardContent>
            {me.claims.length === 0 ? (
              <EmptyState title="Aún no has añadido experiencia" action={<Button asChild size="sm"><Link href="/app/credentials/new">Añadir experiencia</Link></Button>} />
            ) : (
              <ul className="divide-y divide-navy-100">
                {me.claims.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <Link href={`/app/credentials/${c.id}`} className="text-sm hover:underline">
                      <span className="font-medium">{c.role}</span> · {c.employerLabel}
                    </Link>
                    <ClaimStatusBadge status={c.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Candidaturas activas</CardTitle>
          </CardHeader>
          <CardContent>
            {activeApps.length === 0 ? (
              <EmptyState title="Sin candidaturas activas" description="Con tu perfil completo puedes aplicar en segundos." action={<Button asChild size="sm" variant="teal"><Link href="/app/jobs">Explorar ofertas</Link></Button>} />
            ) : (
              <ul className="divide-y divide-navy-100">
                {activeApps.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <Link href={`/app/applications/${a.id}`} className="text-sm hover:underline">
                      <span className="font-medium">{a.job.title}</span> · {a.job.org.legalName}
                      <span className="block text-xs text-navy-500">Enviada el {formatDate(a.submittedAt)}</span>
                    </Link>
                    <ApplicationStatusBadge status={a.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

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
      {me.profile.visibility === "PRIVATE" && (
        <Alert className="mt-4" variant="info" title="Tu perfil es privado">
          Solo compartes información cuando presentas una candidatura o creas un enlace. Puedes cambiarlo en{" "}
          <Link href="/app/settings/privacy" className="underline">
            Privacidad
          </Link>
          .
        </Alert>
      )}
    </>
  );
}
