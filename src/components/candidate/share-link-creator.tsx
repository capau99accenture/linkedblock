"use client";

import * as React from "react";
import { Copy, Check } from "lucide-react";
import { ActionForm, type FormAction } from "@/components/action-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form-controls";

export interface ShareableCredential {
  id: string;
  label: string;
  detail: string;
}

function CreatedLink({ path }: { path: string }) {
  const [copied, setCopied] = React.useState(false);
  const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
  return (
    <Alert variant="warning" title="Copia el enlace ahora: no volveremos a mostrarlo">
      <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input readOnly value={url} aria-label="Enlace para compartir" className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Copiado" : "Copiar"}
        </Button>
      </div>
      <p className="mt-1 text-xs">
        Solo guardamos una huella (hash) del enlace. Quien lo tenga podrá ver las credenciales seleccionadas hasta que caduque o lo revoques.
      </p>
    </Alert>
  );
}

/** Creates a consent-controlled, expiring share link for selected credentials. */
export function ShareLinkCreator({ action, credentials }: { action: FormAction; credentials: ShareableCredential[] }) {
  const [createdPath, setCreatedPath] = React.useState<string | null>(null);

  if (credentials.length === 0) {
    return <p className="text-sm text-navy-600">No tienes credenciales vigentes y visibles para compartir.</p>;
  }

  return (
    <div className="space-y-4">
      <ActionForm
        action={action}
        submitLabel="Crear enlace"
        submitVariant="teal"
        successMessage={false}
        onSuccess={(s) => {
          const p = s.data?.path;
          if (typeof p === "string") setCreatedPath(p);
        }}
      >
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold text-navy-900">Credenciales que se mostrarán</legend>
          {credentials.map((c) => (
            <label key={c.id} className="flex items-start gap-3 text-sm">
              <input type="checkbox" name="credentialIds" value={c.id} defaultChecked className="mt-0.5 size-4 accent-teal-700" />
              <span>
                <span className="font-medium">{c.label}</span>
                <span className="block text-xs text-navy-600">{c.detail}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre del enlace" htmlFor="share-label" hint="Solo lo ves tú. P. ej. «Proceso NovaTech».">
            <Input id="share-label" name="label" required minLength={2} maxLength={80} aria-describedby="share-label-hint" />
          </Field>
          <Field label="Caduca en" htmlFor="share-days">
            <Select id="share-days" name="expiresInDays" defaultValue="14">
              <option value="1">1 día</option>
              <option value="7">7 días</option>
              <option value="14">14 días</option>
              <option value="30">30 días</option>
              <option value="90">90 días (máximo)</option>
            </Select>
          </Field>
        </div>
        <p className="text-xs text-navy-600">
          El enlace muestra solo tu nombre profesional y los campos acreditados de las credenciales elegidas. Nunca incluye evidencias, correo,
          identificadores personales ni preferencias privadas.
        </p>
      </ActionForm>
      {createdPath && <CreatedLink path={createdPath} />}
    </div>
  );
}
