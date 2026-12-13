import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Field, Input } from "@/components/ui/form-controls";
import { ActionForm } from "@/components/action-form";
import { KybBadge } from "@/components/domain";
import { Stepper } from "@/components/public/stepper";
import { getActor } from "@/server/auth/session";
import { createAccountAction } from "@/server/actions/demo";
import { createOrganizationAction } from "@/server/actions/company";

export const metadata = { title: "Alta de empresa" };

const STEPS = ["Cuenta demo", "Datos de la empresa", "Verificación (KYB)"];

export default async function CompanyOnboarding({ searchParams }: { searchParams: Promise<{ paso?: string }> }) {
  const sp = await searchParams;
  const actor = await getActor();
  const isMember = actor?.role === "ORG_MEMBER";
  const hasOrg = Boolean(actor?.memberships.length);
  let step = Number(sp.paso ?? (isMember ? (hasOrg ? 3 : 2) : 1));
  if (!isMember) step = 1;
  else if (hasOrg) step = 3;
  else if (step !== 2) step = 2;
  const m = actor?.memberships[0];

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Badge variant="demo">Alta demo · datos ficticios</Badge>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-navy-950">Registra tu empresa</h1>
      <p className="mt-2 text-navy-600">
        Solo las empresas verificadas pueden publicar ofertas y emitir credenciales. La verificación de la empresa es independiente de la
        moderación de cada oferta.
      </p>
      <div className="mt-6">
        <Stepper steps={STEPS} current={step} />
      </div>
      <div className="mt-6">
        {step === 1 && (
          <Card>
            <CardHeader>
              <CardTitle>1 · Cuenta de la persona representante</CardTitle>
              <CardDescription>Nombre y correo ficticios. No se envía ningún correo real.</CardDescription>
            </CardHeader>
            <CardContent>
              {actor && !isMember && (
                <Alert variant="warning" className="mb-4">
                  Tienes una sesión demo con otro rol. Al crear la cuenta se sustituirá.
                </Alert>
              )}
              <ActionForm action={createAccountAction.bind(null, "COMPANY")} submitLabel="Crear cuenta y continuar" submitVariant="teal">
                <Field label="Nombre (ficticio)" htmlFor="name">
                  <Input id="name" name="name" required minLength={3} autoComplete="off" placeholder="Ej. Teresa Demo" />
                </Field>
                <Field label="Correo corporativo (ficticio)" htmlFor="email" hint="Usa el dominio ficticio de tu empresa, p. ej. teresa@miempresa.example">
                  <Input id="email" name="email" type="email" required autoComplete="off" />
                </Field>
              </ActionForm>
            </CardContent>
          </Card>
        )}

        {step === 2 && (
          <Card>
            <CardHeader>
              <CardTitle>2 · Datos de la empresa</CardTitle>
              <CardDescription>
                Razón social, país, identificador registral (en España sería el NIF; en la demo, uno ficticio), dominio y representante.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ActionForm action={createOrganizationAction} submitLabel="Enviar a verificación" submitVariant="teal">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Razón social" htmlFor="legalName">
                    <Input id="legalName" name="legalName" required placeholder="Ej. WebStudio" />
                  </Field>
                  <Field label="País (ISO)" htmlFor="country">
                    <Input id="country" name="country" required maxLength={2} defaultValue="ES" />
                  </Field>
                  <Field label="Identificador registral (ficticio)" htmlFor="registrationId">
                    <Input id="registrationId" name="registrationId" required placeholder="DEMO-B0000099" />
                  </Field>
                  <Field label="Dominio corporativo" htmlFor="domain" hint="Solo dominios ficticios: .example o .test">
                    <Input id="domain" name="domain" required placeholder="webstudio.example" />
                  </Field>
                  <Field label="Persona representante" htmlFor="representativeName">
                    <Input id="representativeName" name="representativeName" required defaultValue={actor?.name} />
                  </Field>
                  <Field label="Correo de la persona representante" htmlFor="representativeEmail" hint="Debe pertenecer al dominio corporativo (control antiphishing).">
                    <Input id="representativeEmail" name="representativeEmail" type="email" required defaultValue={actor?.email} />
                  </Field>
                </div>
                <Alert variant="info">
                  Si algún candidato invitó a este dominio a acreditar su experiencia, su solicitud llegará a vuestra bandeja en cuanto la empresa
                  quede verificada.
                </Alert>
              </ActionForm>
            </CardContent>
          </Card>
        )}

        {step === 3 && m && (
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                3 · {m.org.legalName} <KybBadge status={m.org.kybStatus} />
              </CardTitle>
              <CardDescription>
                La verificación de empresa (KYB) está simulada: la revisa la administración de la plataforma en /admin/organizations.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {m.org.kybStatus === "APPROVED" ? (
                <Alert variant="success">Empresa verificada: ya puedes publicar ofertas y emitir credenciales.</Alert>
              ) : (
                <Alert variant="warning">
                  Mientras la verificación esté pendiente puedes preparar borradores e invitar a tu equipo, pero no publicar ofertas ni emitir
                  credenciales. Para continuar la demo, entra como <strong>Sofía</strong> (administración) en /demo y aprueba la empresa.
                </Alert>
              )}
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="teal">
                  <Link href="/company">Ir al panel de empresa</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/company/verification">Ver estado de verificación</Link>
                </Button>
                <Button asChild variant="ghost">
                  <Link href="/demo">Cambiar de rol</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
