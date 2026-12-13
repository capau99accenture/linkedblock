import Link from "next/link";
import { Building2, FlaskConical, Inbox, KeyRound, RotateCcw, ShieldAlert, UserRound } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Input, Label } from "@/components/ui/form-controls";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import { KybBadge } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { getSecurityDemoTargets, listDemoInbox, listDemoUsers } from "@/server/services/demo";
import { loginAsAction, logoutAction, resetDemoAction } from "@/server/actions/demo";
import { DEMO_SHARE_TOKENS } from "@/server/seed";
import { MEMBERSHIP_ROLE_LABEL, USER_ROLE_LABEL } from "@/lib/labels";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Demo y cambio de rol" };

const DESCRIPTIONS: Record<string, string> = {
  "alejandro.martinez@demo.test": "2 empleos validados por RR. HH., 1 por revisión documental, 1 pendiente (WebStudio) y una disputa abierta.",
  "lucia.torres@demo.test": "Perfil privado. Credencial en un lote cuyo anclaje falló, credencial caducada y revisión documental pendiente.",
  "sergio.navarro@demo.test": "Solicitud de verificación pendiente en NovaTech (RR. HH.).",
  "laura.gomez@novatech.example": "Administra NovaTech: equipo, ofertas, emisión y revocación.",
  "raul.sanchez@novatech.example": "RR. HH. autorizado: aprueba solicitudes y corrige credenciales.",
  "marta.vidal@novatech.example": "Recruiter: gestiona candidaturas (ATS). No puede emitir credenciales.",
  "diego.romero@cloudstack.example": "Admin y emisor de CloudStack Labs. Puede resolver la disputa de Alejandro.",
  "irene.prieto@cloudstack.example": "Recruiter de CloudStack Labs.",
  "oscar.molina@digitalsystems.example": "Empresa pendiente de KYB: no puede publicar ni emitir.",
  "sofia.herrera@proofcareer.test": "Administración: KYB, disputas, denuncias, privacidad, auditoría y libro mayor.",
  "nuria.blanco@proofcareer.test": "Revisora documental con una revisión asignada (Lucía).",
  "hugo.ramos@proofcareer.test": "Revisor sin asignaciones: no puede ver ni aprobar la evidencia de otros.",
};

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ next?: string; restablecida?: string }> }) {
  const sp = await searchParams;
  const [actor, users, inbox, targets] = await Promise.all([getActor(), listDemoUsers(), listDemoInbox(), getSecurityDemoTargets()]);
  const next = sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "";

  const candidates = users.filter((u) => u.role === "CANDIDATE");
  const platform = users.filter((u) => u.role === "PLATFORM_ADMIN" || u.role === "REVIEWER");
  const orgMembers = users.filter((u) => u.role === "ORG_MEMBER");
  const byOrg = new Map<string, typeof orgMembers>();
  for (const u of orgMembers) {
    const key = u.memberships[0]?.org.legalName ?? "Sin organización";
    byOrg.set(key, [...(byOrg.get(key) ?? []), u]);
  }

  const UserCard = ({ u }: { u: (typeof users)[number] }) => {
    const m = u.memberships[0];
    return (
      <li className="flex flex-col gap-2 rounded-lg border border-navy-100 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-medium text-navy-950">
            {u.name}
            {actor?.userId === u.id && (
              <Badge variant="success" className="ml-2">
                Sesión actual
              </Badge>
            )}
          </p>
          <p className="text-xs text-navy-600">
            {m ? `${MEMBERSHIP_ROLE_LABEL[m.role]}${m.status !== "ACTIVE" ? ` (${m.status === "INVITED" ? "invitación pendiente" : "revocado"})` : ""}` : USER_ROLE_LABEL[u.role]}
            {u.profile?.visibility === "PRIVATE" && u.role === "CANDIDATE" ? " · perfil privado" : ""}
          </p>
          {DESCRIPTIONS[u.email] && <p className="mt-0.5 text-xs text-navy-500">{DESCRIPTIONS[u.email]}</p>}
        </div>
        <ActionForm action={loginAsAction.bind(null, u.id)} submitLabel={`Entrar como ${u.name.split(" ")[0]}`} submitSize="sm" submitVariant="outline" inline successMessage={false}>
          {next && <input type="hidden" name="next" value={next} />}
        </ActionForm>
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Badge variant="demo">
            <FlaskConical aria-hidden /> Modo demostración
          </Badge>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-navy-950">Demo: cambio de rol y guiones</h1>
          <p className="mt-2 max-w-3xl text-navy-600">
            Este selector de rol es solo para la demo local: no es un mecanismo de autenticación y no debe desplegarse públicamente. Todos los
            datos son ficticios; la verificación de identidad, el KYB, el correo y el libro mayor están simulados.
          </p>
        </div>
        {actor && (
          <ActionForm action={logoutAction} submitLabel="Cerrar sesión demo" submitVariant="ghost" inline successMessage={false} />
        )}
      </div>

      {sp.restablecida && (
        <Alert className="mt-4" variant="success" role="status">
          Demo restablecida con los datos iniciales.
        </Alert>
      )}
      {next && (
        <Alert className="mt-4" variant="info">
          Elige un rol para continuar a <code className="font-mono">{next}</code>.
        </Alert>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <section aria-labelledby="h-candidatos" className="space-y-3">
          <h2 id="h-candidatos" className="flex items-center gap-2 text-lg font-semibold">
            <UserRound className="size-5 text-teal-700" aria-hidden /> Candidatos
          </h2>
          <ul className="space-y-2">
            {candidates.map((u) => (
              <UserCard key={u.id} u={u} />
            ))}
          </ul>
          <Link href="/onboarding/candidate" className="text-sm font-medium text-teal-700 hover:underline">
            + Crear una cuenta de candidato nueva
          </Link>
        </section>

        <section aria-labelledby="h-empresas" className="space-y-3">
          <h2 id="h-empresas" className="flex items-center gap-2 text-lg font-semibold">
            <Building2 className="size-5 text-teal-700" aria-hidden /> Empresas
          </h2>
          {[...byOrg.entries()].map(([org, members]) => (
            <div key={org} className="space-y-2">
              <p className="flex items-center gap-2 text-sm font-semibold text-navy-800">
                {org} {members[0]?.memberships[0] && <KybBadge status={members[0].memberships[0].org.kybStatus} />}
              </p>
              <ul className="space-y-2">
                {members.map((u) => (
                  <UserCard key={u.id} u={u} />
                ))}
              </ul>
            </div>
          ))}
          <Link href="/onboarding/company" className="text-sm font-medium text-teal-700 hover:underline">
            + Registrar una empresa nueva
          </Link>
        </section>

        <section aria-labelledby="h-plataforma" className="space-y-3">
          <h2 id="h-plataforma" className="flex items-center gap-2 text-lg font-semibold">
            <KeyRound className="size-5 text-teal-700" aria-hidden /> Plataforma
          </h2>
          <ul className="space-y-2">
            {platform.map((u) => (
              <UserCard key={u.id} u={u} />
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="h-guiones" className="mt-12">
        <h2 id="h-guiones" className="text-xl font-semibold">
          Guiones de demostración
        </h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle as="h3">1 · Verificar y aplicar en menos de 30 s</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="list-decimal space-y-1.5 pl-5 text-sm text-navy-700">
                <li>Entra como <strong>Alejandro</strong> → Credenciales → Añadir experiencia en <em>CloudStack Labs</em> (empresa verificada).</li>
                <li>Solicita verificación por <strong>RR. HH.</strong> con el alcance deseado.</li>
                <li>Cambia a <strong>Diego</strong> (CloudStack) → Credenciales → aprueba los campos.</li>
                <li>Vuelve a Alejandro → abre la experiencia → comprueba firma y prueba de integridad.</li>
                <li>Ofertas → <em>Senior Backend Engineer</em> → Instant Apply → confirma.</li>
                <li>Cambia a <strong>Marta</strong> (recruiter NovaTech) → ATS → mueve a «Entrevista».</li>
                <li>Vuelve a Alejandro → Candidaturas: verás el cambio y el historial.</li>
              </ol>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle as="h3">2 · Corregir sin sobrescribir</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="list-decimal space-y-1.5 pl-5 text-sm text-navy-700">
                <li>Alejandro tiene una disputa abierta sobre la fecha de fin en CloudStack Labs.</li>
                <li>Entra como <strong>Diego</strong> → Credenciales → abre la solicitud de Alejandro.</li>
                <li>Pulsa «Corregir»: se emite la versión 2 firmada; la versión 1 queda sustituida (no se borra ni se edita).</li>
                <li>Como Alejandro, el historial de versiones es privado y el enlace compartido muestra solo la versión vigente.</li>
              </ol>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle as="h3" className="flex items-center gap-2">
                <ShieldAlert className="size-4 text-red-700" aria-hidden /> 3 · Accesos denegados
              </CardTitle>
              <CardDescription>Las comprobaciones de rol y organización se hacen siempre en el servidor.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-navy-700">
                <li>
                  Como <strong>Marta</strong> (NovaTech), abre los candidatos de una oferta de CloudStack:{" "}
                  {targets.cloudJobId ? (
                    <Link className="font-medium text-teal-700 underline" href={`/company/jobs/${targets.cloudJobId}/applicants`}>
                      enlace de prueba
                    </Link>
                  ) : (
                    "—"
                  )}{" "}
                  → 404.
                </li>
                <li>
                  Como <strong>Óscar</strong> (Digital Systems, KYB pendiente) intenta publicar su borrador en{" "}
                  <Link className="font-medium text-teal-700 underline" href="/company/jobs">
                    Ofertas
                  </Link>{" "}
                  → 403.
                </li>
                <li>
                  Como <strong>Marta</strong> abre{" "}
                  <Link className="font-medium text-teal-700 underline" href="/company/credentials">
                    Credenciales
                  </Link>{" "}
                  → una recruiter no puede emitir.
                </li>
                <li>Como <strong>Hugo</strong> (revisor) no verás la evidencia asignada a Nuria.</li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </section>

      <section aria-labelledby="h-enlaces" className="mt-10 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle id="h-enlaces">Enlaces de verificación de ejemplo</CardTitle>
            <CardDescription>Enlaces con consentimiento y caducidad, sin identificadores personales buscables.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <Link className="font-medium text-teal-700 underline" href={`/verify/${DEMO_SHARE_TOKENS.active}`}>
                Enlace vigente de Alejandro
              </Link>
            </p>
            <p>
              <Link className="font-medium text-teal-700 underline" href={`/verify/${DEMO_SHARE_TOKENS.expired}`}>
                Enlace caducado
              </Link>{" "}
              (debe fallar)
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <RotateCcw className="size-4" aria-hidden /> Restablecer la demo
            </CardTitle>
            <CardDescription>Borra todos los cambios y vuelve a cargar los datos ficticios iniciales.</CardDescription>
          </CardHeader>
          <CardContent>
            <ConfirmAction
              action={resetDemoAction}
              triggerLabel="Restablecer datos de la demo"
              title="¿Restablecer la demo?"
              description="Se eliminarán todas las cuentas, credenciales, ofertas y candidaturas creadas y se cargarán de nuevo los datos ficticios iniciales. Esta acción no se puede deshacer."
              confirmLabel="Restablecer"
              confirmVariant="destructive"
              variant="destructive"
            >
              <div className="space-y-1.5">
                <Label htmlFor="confirmText">Escribe RESTABLECER para confirmar</Label>
                <Input id="confirmText" name="confirmText" autoComplete="off" required />
              </div>
            </ConfirmAction>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="h-bandeja" className="mt-10">
        <h2 id="h-bandeja" className="flex items-center gap-2 text-xl font-semibold">
          <Inbox className="size-5 text-teal-700" aria-hidden /> Bandeja de correo simulada
        </h2>
        <p className="mt-1 text-sm text-navy-600">
          Ningún correo sale de la aplicación. Aquí aparecen las invitaciones a empresas, invitaciones de equipo y códigos de verificación de correo
          corporativo.
        </p>
        {inbox.length === 0 ? (
          <p className="mt-4 text-sm text-navy-600">La bandeja está vacía.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {inbox.map((m) => (
              <li key={m.id} className="rounded-lg border border-navy-100 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <p className="font-semibold">{m.subject}</p>
                  <p className="text-xs text-navy-500">{formatDateTime(m.createdAt)}</p>
                </div>
                <p className="text-xs text-navy-600">Para: {m.toAddress}</p>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-sm text-navy-800">{m.body}</pre>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
