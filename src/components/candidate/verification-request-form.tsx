"use client";

import * as React from "react";
import { FileText, Mail, ShieldCheck } from "lucide-react";
import { ActionForm, type FormAction } from "@/components/action-form";
import { Alert } from "@/components/ui/alert";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { EMPLOYMENT_FIELDS, EVIDENCE_SUPPORTED_FIELDS, type EmploymentField } from "@/lib/domain";
import { EVIDENCE_TYPE_LABEL, FIELD_LABEL, METHOD_LABEL, METHOD_SCOPE_HELP } from "@/lib/labels";

type Method = "HR_ATTESTATION" | "CORPORATE_EMAIL" | "DOCUMENT_REVIEW";
type EvidenceType = keyof typeof EVIDENCE_SUPPORTED_FIELDS;

const METHOD_ICON = { HR_ATTESTATION: ShieldCheck, CORPORATE_EMAIL: Mail, DOCUMENT_REVIEW: FileText } as const;

export interface ClaimSummary {
  role: string;
  employerLabel: string;
  orgName: string | null;
  employerDomain: string | null;
  period: string;
}

export function VerificationRequestForm({ action, claim }: { action: FormAction; claim: ClaimSummary }) {
  const [method, setMethod] = React.useState<Method>("HR_ATTESTATION");
  const [evidenceType, setEvidenceType] = React.useState<EvidenceType>("EMPLOYMENT_CERTIFICATE");
  const [fields, setFields] = React.useState<EmploymentField[]>([...EMPLOYMENT_FIELDS]);
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [corporateEmail, setCorporateEmail] = React.useState("");

  const supported: readonly EmploymentField[] =
    method === "DOCUMENT_REVIEW" ? EVIDENCE_SUPPORTED_FIELDS[evidenceType] : EMPLOYMENT_FIELDS;
  const effectiveFields = fields.filter((f) => supported.includes(f));

  const toggle = (f: EmploymentField, on: boolean) =>
    setFields((prev) => (on ? Array.from(new Set([...prev, f])) : prev.filter((x) => x !== f)));

  const recipient =
    method === "HR_ATTESTATION"
      ? claim.orgName
        ? `RR. HH. autorizado de ${claim.orgName}`
        : inviteEmail
          ? `Invitación simulada a ${inviteEmail} (la empresa debe registrarse y verificarse)`
          : "Indica el correo de RR. HH. de la empresa"
      : method === "CORPORATE_EMAIL"
        ? corporateEmail
          ? `Código de un solo uso a ${corporateEmail} (bandeja simulada)`
          : "Indica tu correo corporativo"
        : "Un revisor de la plataforma asignado (solo verá esta evidencia)";

  return (
    <ActionForm action={action} submitLabel="Solicitar verificación" submitVariant="teal" pendingLabel="Enviando…">
      <input type="hidden" name="method" value={method} />
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-navy-900">Método de acreditación</legend>
        <div className="grid gap-2 md:grid-cols-3">
          {(["HR_ATTESTATION", "CORPORATE_EMAIL", "DOCUMENT_REVIEW"] as const).map((m) => {
            const Icon = METHOD_ICON[m];
            return (
              <label
                key={m}
                className="flex cursor-pointer flex-col gap-1 rounded-lg border border-navy-100 p-3 has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50"
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="radio"
                    name="method-choice"
                    value={m}
                    checked={method === m}
                    onChange={() => setMethod(m)}
                    className="accent-teal-700"
                  />
                  <Icon className="size-4 text-teal-700" aria-hidden />
                  {METHOD_LABEL[m]}
                </span>
                <span className="text-xs text-navy-600">{METHOD_SCOPE_HELP[m]}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {method === "HR_ATTESTATION" &&
        (claim.orgName ? (
          <Alert variant="info">
            La solicitud llegará a las personas de RR. HH. autorizadas por <strong>{claim.orgName}</strong>, empresa verificada. No se avisa a tu
            empleador actual por ninguna otra vía.
          </Alert>
        ) : (
          <Field
            label="Correo de RR. HH. de la empresa (ficticio)"
            htmlFor="inviteEmail"
            hint="La empresa no está registrada: recibirá una invitación simulada (bandeja en /demo). Solo .example o .test."
          >
            <Input
              id="inviteEmail"
              name="inviteEmail"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder={`rrhh@${claim.employerDomain ?? "empresa.example"}`}
              aria-describedby="inviteEmail-hint"
            />
          </Field>
        ))}

      {method === "CORPORATE_EMAIL" && (
        <>
          <Field label="Tu correo corporativo (ficticio)" htmlFor="corporateEmail" hint="Recibirás un código de 6 dígitos en la bandeja simulada de /demo.">
            <Input
              id="corporateEmail"
              name="corporateEmail"
              type="email"
              required
              value={corporateEmail}
              onChange={(e) => setCorporateEmail(e.target.value)}
              placeholder={`nombre@${claim.employerDomain ?? "empresa.example"}`}
              aria-describedby="corporateEmail-hint"
            />
          </Field>
          <Alert variant="warning" title="Alcance limitado">
            Comprobar el correo solo demuestra que controlas una dirección de ese dominio en este momento. No acredita tu cargo, tus fechas ni tu
            antigüedad.
          </Alert>
        </>
      )}

      {method === "DOCUMENT_REVIEW" && (
        <Field
          label="Tipo de documento (muestra sintética)"
          htmlFor="evidenceType"
          hint="En la demo no se sube ningún archivo: se usa un documento sintético del tipo elegido."
        >
          <Select
            id="evidenceType"
            name="evidenceType"
            value={evidenceType}
            onChange={(e) => setEvidenceType(e.target.value as EvidenceType)}
            aria-describedby="evidenceType-hint"
          >
            {(Object.keys(EVIDENCE_SUPPORTED_FIELDS) as EvidenceType[]).map((t) => (
              <option key={t} value={t}>
                {EVIDENCE_TYPE_LABEL[t]} — acredita: {EVIDENCE_SUPPORTED_FIELDS[t].map((f) => FIELD_LABEL[f]).join(", ")}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {method !== "CORPORATE_EMAIL" && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold text-navy-900">Campos a acreditar</legend>
          {EMPLOYMENT_FIELDS.map((f) => {
            const isSupported = supported.includes(f);
            const isEmployer = f === "employer";
            const checked = isSupported && (isEmployer || fields.includes(f));
            return (
              <div key={f} className="flex items-start gap-3 text-sm">
                <input
                  id={`field-${f}`}
                  type="checkbox"
                  checked={checked}
                  disabled={!isSupported || isEmployer}
                  onChange={(e) => toggle(f, e.target.checked)}
                  className="mt-0.5 size-4 accent-teal-700"
                />
                <label htmlFor={`field-${f}`} className={isSupported ? "" : "text-navy-400"}>
                  {FIELD_LABEL[f]}
                  {isEmployer && <span className="block text-xs text-navy-600">Obligatorio: el empleador siempre forma parte del alcance.</span>}
                  {!isSupported && <span className="block text-xs">Este documento no puede acreditar este campo.</span>}
                </label>
                {checked && <input type="hidden" name="fields" value={f} />}
              </div>
            );
          })}
        </fieldset>
      )}

      <section aria-labelledby="preview-title" className="rounded-lg border border-navy-100 bg-navy-50/60 p-3 text-sm">
        <h3 id="preview-title" className="font-semibold text-navy-900">
          Vista previa de la solicitud
        </h3>
        <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-navy-500">Experiencia</dt>
            <dd>
              {claim.role} · {claim.employerLabel} ({claim.period})
            </dd>
          </div>
          <div>
            <dt className="text-xs text-navy-500">Método</dt>
            <dd>{METHOD_LABEL[method]}</dd>
          </div>
          <div>
            <dt className="text-xs text-navy-500">Destinatario</dt>
            <dd>{recipient}</dd>
          </div>
          <div>
            <dt className="text-xs text-navy-500">Alcance solicitado</dt>
            <dd>
              {method === "CORPORATE_EMAIL"
                ? "Solo control del dominio de correo"
                : ["employer", ...effectiveFields.filter((f) => f !== "employer")].map((f) => FIELD_LABEL[f]).join(", ")}
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-navy-600">
          Quien acredite verá tu nombre y los datos declarados de esta experiencia. No verá el resto de tu perfil ni tus preferencias privadas.
        </p>
      </section>
    </ActionForm>
  );
}
