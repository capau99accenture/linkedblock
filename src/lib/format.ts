// Formatting helpers (es-ES). Money is stored in integer minor units (cents).
const TZ = "Europe/Madrid";

export function formatMoney(minor: number, currency = "EUR"): string {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency,
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
    useGrouping: true,
  }).format(minor / 100);
}

export function formatSalaryRange(min: number, max: number, currency: string, period: string): string {
  const per = period === "YEAR" ? "año" : period === "MONTH" ? "mes" : "hora";
  return `${formatMoney(min, currency)} – ${formatMoney(max, currency)} / ${per}`;
}

function toDate(d: Date | string): Date {
  return typeof d === "string" ? new Date(d) : d;
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(toDate(d));
}

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  }).format(toDate(d));
}

export function formatMonthYear(d: Date | string | null | undefined): string {
  if (!d) return "Actualidad";
  return new Intl.DateTimeFormat("es-ES", { month: "short", year: "numeric", timeZone: "UTC" }).format(toDate(d));
}

export function formatPeriod(start: Date | string | null | undefined, end: Date | string | null | undefined): string {
  return `${formatMonthYear(start)} – ${end ? formatMonthYear(end) : "Actualidad"}`;
}

/** yyyy-mm-dd in UTC, used for credential payloads and <input type="date"> */
export function isoDay(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  return toDate(d).toISOString().slice(0, 10);
}

export function shortHash(h: string | null | undefined, len = 10): string {
  if (!h) return "—";
  const s = h.startsWith("0x") ? h : `0x${h}`;
  return s.length > len + 6 ? `${s.slice(0, len)}…${s.slice(-6)}` : s;
}

export function yearsLabel(years: number): string {
  const rounded = Math.round(years * 10) / 10;
  return `${rounded.toLocaleString("es-ES")} ${rounded === 1 ? "año" : "años"}`;
}
