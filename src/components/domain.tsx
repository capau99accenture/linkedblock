import * as React from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  CircleDashed,
  Clock,
  FileText,
  HelpCircle,
  Link2,
  Mail,
  MinusCircle,
  ShieldCheck,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  ANCHOR_STATUS_LABEL,
  APPLICATION_STATUS_LABEL,
  CLAIM_STATUS_LABEL,
  CONTRACT_LABEL,
  CREDENTIAL_STATUS_LABEL,
  FIELD_LABEL,
  JOB_STATUS_LABEL,
  KYB_STATUS_LABEL,
  METHOD_SHORT_LABEL,
  REQUEST_STATUS_LABEL,
  WORK_MODE_LABEL,
} from "@/lib/labels";
import { formatDate, formatDateTime, formatPeriod, formatSalaryRange, shortHash } from "@/lib/format";
import type { RequirementMatch } from "@/lib/domain";

// ───────────── Status badges ─────────────

type V = "neutral" | "success" | "warning" | "danger" | "info" | "solid";

export function ClaimStatusBadge({ status }: { status: string }) {
  const v: Record<string, V> = { DECLARED: "neutral", PENDING: "warning", NEEDS_INFO: "warning", VERIFIED: "success", REJECTED: "neutral" };
  return <Badge variant={v[status] ?? "neutral"}>{CLAIM_STATUS_LABEL[status] ?? status}</Badge>;
}

export function RequestStatusBadge({ status }: { status: string }) {
  const v: Record<string, V> = { PENDING: "warning", AWAITING_EMPLOYER: "info", NEEDS_INFO: "warning", APPROVED: "success", REJECTED: "danger", CANCELLED: "neutral" };
  return <Badge variant={v[status] ?? "neutral"}>{REQUEST_STATUS_LABEL[status] ?? status}</Badge>;
}

export function CredentialStatusBadge({ status, expired }: { status: string; expired?: boolean }) {
  if (status === "ACTIVE" && expired) return <Badge variant="danger">Caducada</Badge>;
  const v: Record<string, V> = { ACTIVE: "success", SUPERSEDED: "neutral", REVOKED: "danger" };
  return <Badge variant={v[status] ?? "neutral"}>{CREDENTIAL_STATUS_LABEL[status] ?? status}</Badge>;
}

export function KybBadge({ status }: { status: string }) {
  const v: Record<string, V> = { PENDING: "warning", NEEDS_INFO: "warning", APPROVED: "success", REJECTED: "danger", SUSPENDED: "danger" };
  return <Badge variant={v[status] ?? "neutral"}>{KYB_STATUS_LABEL[status] ?? status}</Badge>;
}

export function JobStatusBadge({ status }: { status: string }) {
  const v: Record<string, V> = { DRAFT: "neutral", IN_REVIEW: "warning", PUBLISHED: "success", PAUSED: "info", CLOSED: "neutral", EXPIRED: "neutral", REJECTED: "danger" };
  return <Badge variant={v[status] ?? "neutral"}>{JOB_STATUS_LABEL[status] ?? status}</Badge>;
}

export function ApplicationStatusBadge({ status }: { status: string }) {
  const v: Record<string, V> = { SUBMITTED: "neutral", RECEIVED: "info", REVIEWING: "info", INTERVIEW: "warning", OFFER: "success", HIRED: "success", REJECTED: "danger", WITHDRAWN: "neutral" };
  return <Badge variant={v[status] ?? "neutral"}>{APPLICATION_STATUS_LABEL[status] ?? status}</Badge>;
}

export function AnchorStatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return <Badge variant="warning">En cola</Badge>;
  const v: Record<string, V> = { PENDING: "warning", SUBMITTED: "info", CONFIRMED: "success", FAILED: "danger" };
  return <Badge variant={v[status] ?? "neutral"}>{ANCHOR_STATUS_LABEL[status] ?? status}</Badge>;
}

export function MethodBadge({ method }: { method: string }) {
  const Icon = method === "HR_ATTESTATION" ? ShieldCheck : method === "CORPORATE_EMAIL" ? Mail : FileText;
  return (
    <Badge variant={method === "CORPORATE_EMAIL" ? "info" : "success"}>
      <Icon aria-hidden />
      {METHOD_SHORT_LABEL[method] ?? method}
    </Badge>
  );
}

export function VerifiedEmployerBadge({ kybStatus }: { kybStatus: string }) {
  if (kybStatus !== "APPROVED") return <KybBadge status={kybStatus} />;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-700">
      <BadgeCheck className="size-3.5" aria-hidden /> Empresa verificada
    </span>
  );
}

export function IdentityBadge({ verified }: { verified: boolean }) {
  return verified ? (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-700">
      <CheckCircle2 className="size-3.5" aria-hidden /> Identidad verificada <span className="text-navy-500">(simulada)</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-navy-500">
      <CircleDashed className="size-3.5" aria-hidden /> Identidad sin verificar
    </span>
  );
}

// ───────────── Credential details ─────────────

export function VerifiedFieldsList({ fields, className }: { fields: Record<string, string | null>; className?: string }) {
  const entries = Object.entries(fields);
  return (
    <dl className={cn("grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2", className)}>
      {entries.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs text-navy-500">{FIELD_LABEL[k] ?? k} · acreditado</dt>
          <dd className="font-medium text-navy-950">
            {k === "endDate" && v === null ? "Actualidad (a fecha de emisión)" : k.endsWith("Date") && v ? formatDate(v) : (v ?? "—")}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function ScopeChips({ fields, allFields = ["employer", "role", "startDate", "endDate"] }: { fields: string[]; allFields?: string[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Alcance de la acreditación">
      {allFields.map((f) => {
        const on = fields.includes(f);
        return (
          <li key={f}>
            <Badge variant={on ? "success" : "neutral"} className={cn(!on && "line-through opacity-70")}>
              {on ? <CheckCircle2 aria-hidden /> : <MinusCircle aria-hidden />}
              {FIELD_LABEL[f] ?? f}
              <span className="sr-only">{on ? " (acreditado)" : " (no acreditado)"}</span>
            </Badge>
          </li>
        );
      })}
    </ul>
  );
}

export interface CheckView {
  key: string;
  label: string;
  status: "pass" | "fail" | "pending" | "warn";
  detail: string;
}

export function VerificationChecks({ checks, validNow }: { checks: CheckView[]; validNow: boolean }) {
  const icon = {
    pass: <CheckCircle2 className="size-4 text-teal-700" aria-hidden />,
    fail: <XCircle className="size-4 text-red-700" aria-hidden />,
    pending: <Clock className="size-4 text-amber-700" aria-hidden />,
    warn: <AlertTriangle className="size-4 text-amber-700" aria-hidden />,
  };
  const text = { pass: "Correcto", fail: "Falla", pending: "Pendiente", warn: "Aviso" };
  return (
    <div className="space-y-2">
      <p className={cn("text-sm font-semibold", validNow ? "text-teal-800" : "text-red-800")}>
        {validNow ? "Válida en este momento" : "No válida en este momento"}
      </p>
      <ul className="space-y-1.5">
        {checks.map((c) => (
          <li key={c.key} className="flex gap-2 text-sm">
            <span className="mt-0.5">{icon[c.status]}</span>
            <span>
              <span className="font-medium">{c.label}</span> <span className="sr-only">({text[c.status]})</span>
              <span className="block text-xs text-navy-600">{c.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface AnchorView {
  batchId: string;
  root: string;
  status: string;
  txHash: string | null;
  blockNumber: number | null;
  network: string;
  simulated: boolean;
  confirmedAt: Date | null;
  attempts: number;
  lastError: string | null;
}

/** Ledger receipt panel — shows pending/failed honestly and labels simulated receipts. */
export function LedgerReceipt({ anchor, commitment, leafIndex }: { anchor: AnchorView | null; commitment?: string | null; leafIndex?: number | null }) {
  return (
    <div className="rounded-lg border border-navy-100 bg-navy-50/60 p-3 text-sm">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-semibold text-navy-900">
          <Link2 className="size-4" aria-hidden /> Recibo de integridad
        </p>
        <div className="flex gap-1.5">
          <AnchorStatusBadge status={anchor?.status} />
          {(anchor?.simulated ?? true) && <Badge variant="demo">Simulado</Badge>}
        </div>
      </div>
      <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
        <div>
          <dt className="text-navy-500">Compromiso (privado)</dt>
          <dd className="font-mono break-all">{shortHash(commitment)}</dd>
        </div>
        <div>
          <dt className="text-navy-500">Lote</dt>
          <dd className="font-mono">{anchor?.batchId ?? "Pendiente de agrupar"}</dd>
        </div>
        <div>
          <dt className="text-navy-500">Raíz Merkle anclada</dt>
          <dd className="font-mono break-all">{shortHash(anchor?.root)}</dd>
        </div>
        <div>
          <dt className="text-navy-500">Posición en el lote</dt>
          <dd className="font-mono">{leafIndex ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-navy-500">Transacción</dt>
          <dd className="font-mono break-all">{shortHash(anchor?.txHash)}</dd>
        </div>
        <div>
          <dt className="text-navy-500">Bloque · red</dt>
          <dd className="font-mono">
            {anchor?.blockNumber ?? "—"} · {anchor?.network ?? "mock-ledger (SIMULADO)"}
          </dd>
        </div>
        {anchor?.confirmedAt && (
          <div>
            <dt className="text-navy-500">Confirmado</dt>
            <dd>{formatDateTime(anchor.confirmedAt)}</dd>
          </div>
        )}
        {anchor?.lastError && (
          <div className="sm:col-span-2">
            <dt className="text-navy-500">Último error ({anchor.attempts} intento/s)</dt>
            <dd className="text-red-800">{anchor.lastError}</dd>
          </div>
        )}
      </dl>
      <p className="mt-2 text-xs text-navy-600">
        En la cadena solo se registra la raíz del lote: ni nombres, ni correos, ni identificadores, ni documentos. La prueba demuestra que la
        credencial no ha cambiado desde su emisión; no demuestra que su contenido sea verdadero.
      </p>
    </div>
  );
}

// ───────────── Jobs ─────────────

export function MatchList({ matches }: { matches: RequirementMatch[] }) {
  if (matches.length === 0) return <p className="text-sm text-navy-600">Esta oferta no define requisitos objetivos.</p>;
  const icon = {
    MET: <CheckCircle2 className="size-4 text-teal-700" aria-hidden />,
    UNKNOWN: <HelpCircle className="size-4 text-amber-700" aria-hidden />,
    NOT_MET: <MinusCircle className="size-4 text-navy-500" aria-hidden />,
  };
  const label = { MET: "Cumple", UNKNOWN: "Sin acreditar o desconocido", NOT_MET: "No cumple según tu perfil" };
  return (
    <ul className="space-y-2">
      {matches.map((m) => (
        <li key={m.requirementId} className="flex gap-2 text-sm">
          <span className="mt-0.5">{icon[m.status]}</span>
          <span>
            <span className="font-medium">{m.label}</span>
            <span className="sr-only"> — {label[m.status]}</span>
            <span className="block text-xs text-navy-600">{m.basis}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function JobMeta({ job }: { job: { location: string; workMode: string; contract: string } }) {
  return (
    <p className="text-sm text-navy-600">
      {job.location} · {WORK_MODE_LABEL[job.workMode]} · {CONTRACT_LABEL[job.contract]}
    </p>
  );
}

export function Salary({ job }: { job: { salaryMin: number; salaryMax: number; currency: string; period: string } }) {
  return <p className="font-semibold text-teal-800">{formatSalaryRange(job.salaryMin, job.salaryMax, job.currency, job.period)}</p>;
}

export function SkillTags({ skills }: { skills: string[] }) {
  if (!skills.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Tecnologías">
      {skills.map((s) => (
        <li key={s} className="rounded-md bg-navy-100 px-2 py-0.5 text-xs font-medium text-navy-800">
          {s}
        </li>
      ))}
    </ul>
  );
}

export function JobCard({
  job,
  href,
  applied,
}: {
  job: {
    id: string;
    title: string;
    location: string;
    workMode: string;
    contract: string;
    salaryMin: number;
    salaryMax: number;
    currency: string;
    period: string;
    skills: unknown;
    org: { legalName: string; kybStatus: string };
  };
  href: string;
  applied?: boolean;
}) {
  const skills = Array.isArray(job.skills) ? (job.skills as string[]) : [];
  return (
    <article className="flex flex-col gap-3 rounded-xl border border-navy-100 bg-white p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-navy-800 text-white" aria-hidden>
          <Building2 className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-navy-900">{job.org.legalName}</p>
          <VerifiedEmployerBadge kybStatus={job.org.kybStatus} />
        </div>
        {applied && (
          <Badge variant="info" className="ml-auto">
            Ya te has inscrito
          </Badge>
        )}
      </div>
      <div>
        <h2 className="text-lg font-semibold text-navy-950">
          <Link href={href} className="hover:underline">
            {job.title}
          </Link>
        </h2>
        <JobMeta job={job} />
      </div>
      <Salary job={job} />
      <SkillTags skills={skills} />
    </article>
  );
}

// ───────────── Profile timeline ─────────────

export interface TimelineItem {
  id: string;
  role: string;
  employer: string;
  startDate: Date;
  endDate: Date | null;
  status: string;
  method: string | null;
  href?: string;
}

export function ProfileTimeline({ items }: { items: TimelineItem[] }) {
  return (
    <ol className="relative space-y-5 border-l border-navy-200 pl-6">
      {items.map((it) => {
        const verified = it.status === "VERIFIED";
        const Icon = verified ? (it.method === "DOCUMENT_REVIEW" ? FileText : ShieldCheck) : it.status === "PENDING" || it.status === "NEEDS_INFO" ? Clock : CircleDashed;
        return (
          <li key={it.id} className="relative">
            <span
              className={cn(
                "absolute -left-[33px] grid size-5 place-items-center rounded-full bg-white ring-4 ring-white",
                verified ? "text-teal-700" : "text-navy-400",
              )}
              aria-hidden
            >
              <Icon className="size-5" />
            </span>
            <p className="font-semibold text-navy-950">
              {it.href ? (
                <Link href={it.href} className="hover:underline">
                  {it.role}
                </Link>
              ) : (
                it.role
              )}
            </p>
            <p className="text-sm text-navy-700">{it.employer}</p>
            <p className="text-xs text-navy-500">{formatPeriod(it.startDate, it.endDate)}</p>
            <p className={cn("mt-1 text-xs font-medium", verified ? "text-teal-700" : "text-navy-600")}>
              {verified && it.method ? METHOD_SHORT_LABEL[it.method] : CLAIM_STATUS_LABEL[it.status]}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

export function StatTile({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div>
      <p className="text-2xl font-semibold text-navy-950">{value}</p>
      <p className="text-xs text-navy-600">{label}</p>
    </div>
  );
}
