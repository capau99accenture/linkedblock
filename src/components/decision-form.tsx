"use client";

import * as React from "react";
import { ActionForm, type FormAction } from "@/components/action-form";
import { Field, Textarea } from "@/components/ui/form-controls";
import { FIELD_LABEL } from "@/lib/labels";

/**
 * Approve scoped fields / request more information / reject with reason.
 * Only fields that were requested AND that the decider is allowed to attest can be ticked.
 */
export function DecisionForm({
  action,
  requestedFields,
  allowedFields,
  scopeNote,
}: {
  action: FormAction;
  requestedFields: string[];
  allowedFields: string[];
  scopeNote?: React.ReactNode;
}) {
  const [decision, setDecision] = React.useState<"APPROVE" | "NEEDS_INFO" | "REJECT">("APPROVE");
  const options = [
    { value: "APPROVE", label: "Aprobar los campos indicados", hint: "Se emitirá una credencial firmada solo con esos campos." },
    { value: "NEEDS_INFO", label: "Solicitar más información", hint: "La persona candidata podrá aportar otra evidencia." },
    { value: "REJECT", label: "Rechazar", hint: "Indica el motivo. Que no se acredite no implica que sea falso." },
  ] as const;
  return (
    <ActionForm action={action} submitLabel={decision === "APPROVE" ? "Firmar y emitir credencial" : "Registrar decisión"} submitVariant={decision === "APPROVE" ? "teal" : "default"}>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold text-navy-900">Decisión</legend>
        {options.map((o) => (
          <label key={o.value} className="flex cursor-pointer items-start gap-3 rounded-lg border border-navy-100 p-3 has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50">
            <input
              type="radio"
              name="decision"
              value={o.value}
              checked={decision === o.value}
              onChange={() => setDecision(o.value)}
              className="mt-0.5 accent-teal-700"
            />
            <span className="text-sm">
              <span className="font-medium">{o.label}</span>
              <span className="block text-xs text-navy-600">{o.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {decision === "APPROVE" ? (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold text-navy-900">Campos que acreditas</legend>
          {requestedFields.map((f) => {
            const allowed = allowedFields.includes(f);
            return (
              <label key={f} className="flex items-start gap-3 text-sm">
                <input type="checkbox" name="fields" value={f} defaultChecked={allowed} disabled={!allowed} className="mt-0.5 size-4 accent-teal-700" />
                <span className={allowed ? "" : "text-navy-400"}>
                  {FIELD_LABEL[f] ?? f}
                  {!allowed && <span className="block text-xs">No está respaldado por la evidencia o tu autorización.</span>}
                </span>
              </label>
            );
          })}
          {scopeNote && <p className="text-xs text-navy-600">{scopeNote}</p>}
        </fieldset>
      ) : (
        <Field label="Motivo (visible para la persona candidata)" htmlFor="reason">
          <Textarea id="reason" name="reason" required minLength={5} placeholder="Explica qué falta o por qué no se puede acreditar." />
        </Field>
      )}
    </ActionForm>
  );
}
