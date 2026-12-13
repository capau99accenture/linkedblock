import { Clock, LinkIcon, ShieldOff } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import {
  IdentityBadge,
  LedgerReceipt,
  MethodBadge,
  ScopeChips,
  VerificationChecks,
  VerifiedFieldsList,
} from "@/components/domain";
import { resolveShareToken } from "@/server/services/sharing";
import { formatDate, formatDateTime } from "@/lib/format";
import { METHOD_LABEL } from "@/lib/labels";

export const metadata = { title: "Verificación de credenciales", robots: { index: false, follow: false } };

function Unavailable({ icon: Icon, title, text }: { icon: typeof Clock; title: string; text: string }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center" role="alert">
      <Icon className="mx-auto mb-3 size-10 text-navy-400" aria-hidden />
      <h1 className="text-2xl font-semibold text-navy-950">{title}</h1>
      <p className="mt-2 text-sm text-navy-600">{text}</p>
    </div>
  );
}

export default async function VerifyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await resolveShareToken(token);

  if (view.state === "not_found")
    return <Unavailable icon={LinkIcon} title="Enlace no válido" text="Este enlace no existe. Comprueba que lo has copiado completo." />;
  if (view.state === "revoked")
    return <Unavailable icon={ShieldOff} title="Enlace revocado" text="La persona titular ha retirado su consentimiento para compartir estas credenciales." />;
  if (view.state === "expired")
    return (
      <Unavailable
        icon={Clock}
        title="Enlace caducado"
        text={`Este enlace caducó el ${formatDateTime(view.expiredAt)}. Solicita a la persona titular un enlace nuevo si lo necesitas.`}
      />
    );

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Badge variant="demo">Demo · verificación simulada</Badge>
      <h1 className="mt-3 text-2xl font-semibold text-navy-950">Credenciales compartidas por {view.holder.displayName}</h1>
      <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-navy-600">
        <IdentityBadge verified={view.holder.identityVerified} />
        <span>«{view.label}»</span>
        <span>Caduca el {formatDateTime(view.expiresAt)}</span>
      </div>
      <Alert className="mt-4" variant="info">
        La persona titular decidió qué compartir y puede revocar este enlace en cualquier momento. No se muestran correos, documentos ni
        identificadores buscables. Una prueba de integridad demuestra que la credencial no ha cambiado desde su emisión, no que su contenido sea
        verdadero.
      </Alert>

      {view.credentials.length === 0 ? (
        <p className="mt-8 text-sm text-navy-600">No hay credenciales visibles en este enlace.</p>
      ) : (
        <div className="mt-6 space-y-5">
          {view.credentials.map((c) => {
            const expired = c.expiresAt ? c.expiresAt < new Date() : false;
            return (
              <Card key={c.id}>
                <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle>
                      {c.verifiedFields.role ?? (c.method === "CORPORATE_EMAIL" ? "Control de correo corporativo" : "Experiencia laboral")}
                      {c.verifiedFields.employer ? ` · ${c.verifiedFields.employer}` : ""}
                    </CardTitle>
                    <p className="text-sm text-navy-600">
                      Emisor: {c.issuerLabel} · Método: {METHOD_LABEL[c.method]} · Versión {c.version}
                    </p>
                    <p className="text-xs text-navy-500">
                      Emitida el {formatDate(c.issuedAt)} · {c.expiresAt ? `${expired ? "caducó" : "caduca"} el ${formatDate(c.expiresAt)}` : "sin caducidad"}
                    </p>
                  </div>
                  <MethodBadge method={c.method} />
                </CardHeader>
                <CardContent className="grid gap-5 md:grid-cols-2">
                  <div className="space-y-4">
                    <VerifiedFieldsList fields={c.verifiedFields} />
                    {c.method !== "CORPORATE_EMAIL" && <ScopeChips fields={Object.keys(c.verifiedFields)} />}
                    <VerificationChecks checks={c.verification.checks} validNow={c.verification.validNow} />
                  </div>
                  <LedgerReceipt anchor={c.verification.anchor} />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
