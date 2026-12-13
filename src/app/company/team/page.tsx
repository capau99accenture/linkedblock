import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import { AccessDenied } from "@/components/access-denied";
import { getActor } from "@/server/auth/session";
import { canIssueCredentials } from "@/server/auth/actor";
import { guarded } from "@/server/page-guard";
import { listTeam } from "@/server/services/organizations";
import { inviteMemberAction, updateMemberAction } from "@/server/actions/company";
import { MEMBERSHIP_ROLE_LABEL, MEMBERSHIP_STATUS_LABEL, PLAN_LABEL } from "@/lib/labels";
import { PLAN_LIMITS } from "@/lib/domain";
import { initials } from "@/lib/utils";

export const metadata = { title: "Equipo" };

const ROLES = ["EMPLOYER_ADMIN", "HR_ISSUER", "RECRUITER"] as const;

export default async function TeamPage() {
  const actor = await getActor();
  const result = await guarded(() => listTeam(actor));
  if (result.denied) return <AccessDenied message={result.denied.message} />;
  const { org, members, me } = result.data;
  const isAdmin = me.role === "EMPLOYER_ADMIN";
  const limits = PLAN_LIMITS[org.plan];
  const recruiters = members.filter((m) => m.role === "RECRUITER" && m.status !== "REVOKED").length;

  return (
    <>
      <PageHeader
        title="Equipo y permisos"
        description="La pertenencia a la empresa y cada autorización (contratar, emitir credenciales) son explícitas y se registran en auditoría."
      />

      <Alert variant="info" className="mb-4" title="Quién puede emitir credenciales">
        La administración de la empresa y RR. HH. (emisor autorizado) pueden emitir y revocar credenciales. Un recruiter gestiona ofertas y
        candidaturas, pero no puede emitir credenciales salvo que se le autorice expresamente con «Puede emitir».
      </Alert>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Miembros</CardTitle>
            <CardDescription>
              Plan {PLAN_LABEL[org.plan]}: {recruiters}/{limits.recruiters >= 1000 ? "∞" : limits.recruiters} recruiter(s) (activos o invitados).
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-navy-100">
            {members.map((m) => {
              const issuer = canIssueCredentials(m);
              return (
                <li key={m.id} className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-navy-800 text-sm font-semibold text-white" aria-hidden>
                      {initials(m.user.name)}
                    </span>
                    <div className="min-w-0 text-sm">
                      <p className="font-medium text-navy-950">
                        {m.user.name} {m.id === me.id && <span className="text-xs text-navy-500">(tú)</span>}
                      </p>
                      <p className="truncate text-navy-600">{m.user.email}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <Badge variant="neutral">{MEMBERSHIP_ROLE_LABEL[m.role]}</Badge>
                        <Badge variant={m.status === "ACTIVE" ? "success" : m.status === "INVITED" ? "warning" : "danger"}>
                          {MEMBERSHIP_STATUS_LABEL[m.status]}
                        </Badge>
                        {issuer && m.status !== "REVOKED" && <Badge variant="info">Puede emitir credenciales</Badge>}
                      </div>
                    </div>
                  </div>
                  {isAdmin && m.status !== "REVOKED" && (
                    <div className="flex flex-wrap items-start gap-2">
                      <ActionForm action={updateMemberAction.bind(null, m.id)} submitLabel="Guardar" submitSize="sm" submitVariant="outline" inline>
                        <input type="hidden" name="intent" value="update" />
                        <label htmlFor={`role-${m.id}`} className="sr-only">
                          Rol de {m.user.name}
                        </label>
                        <Select id={`role-${m.id}`} name="role" defaultValue={m.role} className="h-8 w-auto text-xs">
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {MEMBERSHIP_ROLE_LABEL[r]}
                            </option>
                          ))}
                        </Select>
                        <label className="flex items-center gap-1.5 text-xs">
                          <input type="checkbox" name="canIssue" defaultChecked={m.canIssue} className="size-4 accent-teal-700" />
                          Puede emitir
                        </label>
                      </ActionForm>
                      {m.id !== me.id && (
                        <ConfirmAction
                          action={updateMemberAction.bind(null, m.id)}
                          triggerLabel="Revocar acceso"
                          title={`Revocar el acceso de ${m.user.name}`}
                          description="Perderá el acceso a la empresa, sus ofertas y candidaturas. Las credenciales que emitió siguen siendo válidas."
                          confirmLabel="Revocar acceso"
                          confirmVariant="destructive"
                          variant="ghost"
                        >
                          <input type="hidden" name="intent" value="revoke" />
                        </ConfirmAction>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-navy-600">
            «Puede emitir» es una autorización adicional e independiente del rol. En la administración y RR. HH. la emisión ya está incluida.
          </p>
        </CardContent>
      </Card>

      {isAdmin ? (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Invitar a una persona</CardTitle>
            <CardDescription>
              Se envía una invitación simulada (bandeja en /demo). La persona debe aceptarla entrando con su cuenta demo. El correo debe ser del
              dominio {org.domain}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={inviteMemberAction} submitLabel="Enviar invitación" submitVariant="teal" resetOnSuccess>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Nombre" htmlFor="invite-name">
                  <Input id="invite-name" name="name" required minLength={3} placeholder="Nombre ficticio" />
                </Field>
                <Field label="Correo corporativo" htmlFor="invite-email">
                  <Input id="invite-email" name="email" type="email" required placeholder={`nombre@${org.domain}`} />
                </Field>
                <Field label="Rol" htmlFor="invite-role">
                  <Select id="invite-role" name="role" defaultValue="RECRUITER">
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {MEMBERSHIP_ROLE_LABEL[r]}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </ActionForm>
          </CardContent>
        </Card>
      ) : (
        <Alert className="mt-4" variant="info">
          Solo la administración de la empresa puede invitar personas o cambiar permisos.
        </Alert>
      )}
    </>
  );
}
