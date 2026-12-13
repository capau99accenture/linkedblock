"use client";

import * as React from "react";
import { CheckCircle2, ShieldCheck, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form-controls";
import { ActionForm, type FormAction } from "@/components/action-form";

export interface ApplyOption {
  id: string;
  label: string;
  detail: string;
}

export interface InstantApplyProps {
  action: FormAction;
  jobTitle: string;
  orgName: string;
  profile: { displayName: string; headline: string; location: string; identityVerified: boolean };
  credentials: ApplyOption[];
  declared: ApplyOption[];
  salaryDefault: number | null;
  availabilityDefault: number | null;
  questions: { id: string; label: string }[];
}

/**
 * Instant Apply: the candidate previews exactly what will be shared, chooses optional data,
 * answers only essential questions and confirms explicitly. One submission per idempotency key.
 */
export function InstantApplyDialog(props: InstantApplyProps) {
  const [open, setOpen] = React.useState(false);
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());
  const [shareSalary, setShareSalary] = React.useState(false);
  const [shareAvailability, setShareAvailability] = React.useState(props.availabilityDefault !== null);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="teal" size="lg" className="w-full sm:w-auto">
          <Zap aria-hidden /> Instant Apply
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Revisa y confirma tu candidatura"
        description={`${props.jobTitle} · ${props.orgName}`}
        className="max-w-2xl"
      >
        <ActionForm action={props.action} submitLabel="Confirmar candidatura" submitVariant="teal" pendingLabel="Enviando candidatura…" submitClassName="w-full sm:w-auto">
          <input type="hidden" name="idempotencyKey" value={idempotencyKey} />

          <section aria-labelledby="ia-identity" className="rounded-lg border border-navy-100 p-3">
            <h3 id="ia-identity" className="text-sm font-semibold text-navy-900">
              Información que compartirás siempre
            </h3>
            <ul className="mt-2 space-y-1 text-sm">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal-700" aria-hidden />
                Identidad profesional: {props.profile.displayName}
                {props.profile.headline ? ` · ${props.profile.headline}` : ""}
                {props.profile.location ? ` · ${props.profile.location}` : ""}
                {props.profile.identityVerified ? " · identidad verificada (simulada)" : ""}
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal-700" aria-hidden />
                Habilidades e idiomas declarados, y un CV generado automáticamente con lo que selecciones
              </li>
            </ul>
          </section>

          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-semibold text-navy-900">Historial laboral acreditado</legend>
            {props.credentials.length === 0 ? (
              <p className="text-sm text-navy-600">No tienes credenciales vigentes que compartir.</p>
            ) : (
              props.credentials.map((c) => (
                <label key={c.id} className="flex items-start gap-3 text-sm">
                  <input type="checkbox" name="credentialIds" value={c.id} defaultChecked className="mt-0.5 size-4 accent-teal-700" />
                  <span>
                    <span className="flex items-center gap-1 font-medium">
                      <ShieldCheck className="size-3.5 shrink-0 text-teal-700" aria-hidden />
                      {c.label}
                    </span>
                    <span className="block text-xs text-navy-600">{c.detail}</span>
                  </span>
                </label>
              ))
            )}
          </fieldset>

          {props.declared.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-semibold text-navy-900">Experiencia declarada</legend>
              {props.declared.map((c) => (
                <label key={c.id} className="flex items-start gap-3 text-sm">
                  <input type="checkbox" name="declaredClaimIds" value={c.id} defaultChecked className="mt-0.5 size-4 accent-teal-700" />
                  <span>
                    <span className="font-medium">{c.label}</span>
                    <span className="block text-xs text-navy-600">Declarada, sin acreditar · {c.detail}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}

          <fieldset className="space-y-3">
            <legend className="mb-1 text-sm font-semibold text-navy-900">Datos privados opcionales</legend>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <label className="flex items-center gap-2 text-sm sm:w-64">
                <input
                  type="checkbox"
                  name="shareSalary"
                  checked={shareSalary}
                  onChange={(e) => setShareSalary(e.target.checked)}
                  className="size-4 accent-teal-700"
                />
                Compartir expectativas salariales
              </label>
              <Field label="Importe anual (€)" htmlFor="ia-salary" className="sm:flex-1">
                <Input
                  id="ia-salary"
                  name="salaryExpectation"
                  type="number"
                  min={0}
                  step={500}
                  inputMode="numeric"
                  defaultValue={props.salaryDefault ?? ""}
                  disabled={!shareSalary}
                  required={shareSalary}
                />
              </Field>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <label className="flex items-center gap-2 text-sm sm:w-64">
                <input
                  type="checkbox"
                  name="shareAvailability"
                  checked={shareAvailability}
                  onChange={(e) => setShareAvailability(e.target.checked)}
                  className="size-4 accent-teal-700"
                />
                Compartir disponibilidad
              </label>
              <Field label="Días para incorporarte" htmlFor="ia-availability" className="sm:flex-1">
                <Input
                  id="ia-availability"
                  name="availabilityDays"
                  type="number"
                  min={0}
                  max={365}
                  inputMode="numeric"
                  defaultValue={props.availabilityDefault ?? ""}
                  disabled={!shareAvailability}
                  required={shareAvailability}
                />
              </Field>
            </div>
          </fieldset>

          {props.questions.length > 0 && (
            <fieldset className="space-y-3">
              <legend className="mb-1 text-sm font-semibold text-navy-900">Preguntas esenciales de la empresa</legend>
              {props.questions.map((q) => (
                <div key={q.id}>
                  <input type="hidden" name="questionIds" value={q.id} />
                  <Field label={q.label} htmlFor={`answer-${q.id}`}>
                    <Textarea id={`answer-${q.id}`} name={`answer-${q.id}`} required maxLength={1000} className="min-h-16" />
                  </Field>
                </div>
              ))}
            </fieldset>
          )}

          <p className="rounded-md bg-navy-50 p-3 text-xs text-navy-700">
            No se comparten evidencias documentales, tu correo, tus enlaces ni tus preferencias privadas salvo lo que marques arriba. La empresa
            recibe una copia fija de lo seleccionado; puedes retirar la candidatura y ejercer tus derechos de privacidad en cualquier momento.
          </p>

          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="confirm" required className="mt-0.5 size-4 accent-teal-700" />
            <span>
              Confirmo que quiero enviar esta candidatura a <strong>{props.orgName}</strong> con la información seleccionada.
            </span>
          </label>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
