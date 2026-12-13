"use client";

import * as React from "react";
import { ActionForm, type FormAction } from "@/components/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";

const OTHER = "__other";

export function ClaimForm({ action, employers }: { action: FormAction; employers: { id: string; legalName: string; domain: string }[] }) {
  const [employer, setEmployer] = React.useState<string>(employers[0]?.id ?? OTHER);
  const [current, setCurrent] = React.useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const isOther = employer === OTHER;

  return (
    <ActionForm action={action} submitLabel="Guardar experiencia" submitVariant="teal" pendingLabel="Guardando…">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Empresa"
          htmlFor="employer-select"
          hint="Si la empresa está verificada en ProofCareer, su equipo de RR. HH. podrá acreditar la experiencia directamente."
        >
          <Select
            id="employer-select"
            value={employer}
            onChange={(e) => setEmployer(e.target.value)}
            aria-describedby="employer-select-hint"
          >
            {employers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.legalName} (empresa verificada)
              </option>
            ))}
            <option value={OTHER}>Empresa no registrada…</option>
          </Select>
        </Field>
        <input type="hidden" name="orgId" value={isOther ? "" : employer} />
        {isOther ? (
          <Field label="Nombre de la empresa no registrada" htmlFor="employerLabel" hint="Podrás invitarla a acreditar o usar documentación.">
            <Input id="employerLabel" name="employerLabel" required minLength={2} maxLength={120} aria-describedby="employerLabel-hint" />
          </Field>
        ) : (
          <input type="hidden" name="employerLabel" value={employers.find((o) => o.id === employer)?.legalName ?? ""} />
        )}
        <Field label="Cargo" htmlFor="role" className={isOther ? "" : "sm:col-span-1"}>
          <Input id="role" name="role" required minLength={2} maxLength={120} placeholder="Ej. Backend Developer" />
        </Field>
        <Field label="Fecha de inicio" htmlFor="startDate">
          <Input id="startDate" name="startDate" type="date" required max={today} />
        </Field>
        <Field label="Fecha de fin" htmlFor="endDate" hint={current ? "Desactivado: trabajas aquí actualmente." : undefined}>
          <Input id="endDate" name="endDate" type="date" max={today} disabled={current} required={!current} />
        </Field>
        <div className="flex items-center gap-2 self-end pb-2">
          <input
            id="current"
            name="current"
            type="checkbox"
            checked={current}
            onChange={(e) => setCurrent(e.target.checked)}
            className="size-4 accent-teal-700"
          />
          <label htmlFor="current" className="text-sm">
            Trabajo aquí actualmente
          </label>
        </div>
      </div>
      <Field label="Descripción (opcional)" htmlFor="description" hint="Responsabilidades y logros. Es información declarada por ti.">
        <Textarea id="description" name="description" maxLength={1000} aria-describedby="description-hint" />
      </Field>
      <p className="text-xs text-navy-600">
        La experiencia se guarda como <strong>declarada</strong>. En el siguiente paso eliges cómo acreditarla y ves exactamente qué se enviará.
      </p>
    </ActionForm>
  );
}
