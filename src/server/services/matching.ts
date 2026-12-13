import {
  CEFR_LEVELS,
  type CefrLevel,
  type DeclaredLanguage,
  type JobRequirement,
  type ProfilePreferences,
  type RequirementMatch,
} from "@/lib/domain";
import { WORK_MODE_LABEL } from "@/lib/labels";
import { yearsLabel } from "@/lib/format";

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

export interface Interval {
  start: Date;
  end: Date;
}

/** Total years covered by intervals, merging overlaps so concurrent jobs are not double-counted. */
export function coveredYears(intervals: Interval[]): number {
  const sorted = intervals
    .filter((i) => i.end.getTime() > i.start.getTime())
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  let total = 0;
  let cur: Interval | null = null;
  for (const i of sorted) {
    if (!cur) cur = { ...i };
    else if (i.start.getTime() <= cur.end.getTime()) {
      if (i.end.getTime() > cur.end.getTime()) cur.end = i.end;
    } else {
      total += cur.end.getTime() - cur.start.getTime();
      cur = { ...i };
    }
  }
  if (cur) total += cur.end.getTime() - cur.start.getTime();
  return total / YEAR_MS;
}

export interface VerifiedEmploymentInput {
  verifiedFields: Record<string, string | null>;
  issuedAt: Date;
}

/**
 * Years backed by valid credentials that verify both dates. An ongoing role ("actualidad")
 * counts only until the issuance date — that is what the issuer attested.
 */
export function verifiedYears(credentials: VerifiedEmploymentInput[]): number {
  const intervals: Interval[] = [];
  for (const c of credentials) {
    const f = c.verifiedFields;
    if (!f.startDate || !("endDate" in f)) continue;
    const start = new Date(`${f.startDate}T00:00:00Z`);
    const end = f.endDate ? new Date(`${f.endDate}T00:00:00Z`) : c.issuedAt;
    intervals.push({ start, end });
  }
  return coveredYears(intervals);
}

export function declaredYears(claims: { startDate: Date; endDate: Date | null }[], now = new Date()): number {
  return coveredYears(claims.map((c) => ({ start: c.startDate, end: c.endDate ?? now })));
}

function levelIndex(level: string): number {
  return CEFR_LEVELS.indexOf(level as CefrLevel);
}

export interface MatchContext {
  verifiedYears: number;
  declaredYears: number;
  skills: string[];
  languages: DeclaredLanguage[];
  preferences: ProfilePreferences;
}

/**
 * Explains each objective requirement as met / unknown / not met. This is guidance for the
 * candidate and recruiter — it NEVER rejects or ranks anyone automatically.
 */
export function matchRequirements(requirements: JobRequirement[], ctx: MatchContext): RequirementMatch[] {
  return requirements.map((r): RequirementMatch => {
    switch (r.kind) {
      case "MIN_VERIFIED_YEARS": {
        if (ctx.verifiedYears >= r.years) {
          return { requirementId: r.id, label: r.label, status: "MET", basis: `Acreditado: ${yearsLabel(ctx.verifiedYears)} en credenciales vigentes.` };
        }
        if (ctx.declaredYears >= r.years) {
          return {
            requirementId: r.id,
            label: r.label,
            status: "UNKNOWN",
            basis: `Declarado: ${yearsLabel(ctx.declaredYears)}; acreditado: ${yearsLabel(ctx.verifiedYears)}. Pendiente de acreditar.`,
          };
        }
        return { requirementId: r.id, label: r.label, status: "NOT_MET", basis: `Según tu historial declarado: ${yearsLabel(ctx.declaredYears)}.` };
      }
      case "SKILL": {
        const has = ctx.skills.some((s) => s.trim().toLowerCase() === r.skill.trim().toLowerCase());
        return has
          ? { requirementId: r.id, label: r.label, status: "MET", basis: "Declarado en tu perfil." }
          : { requirementId: r.id, label: r.label, status: "UNKNOWN", basis: "No consta en tu perfil (no significa que no la tengas)." };
      }
      case "WORK_MODE": {
        const modes = ctx.preferences.workModes ?? [];
        if (modes.length === 0) return { requirementId: r.id, label: r.label, status: "UNKNOWN", basis: "No has indicado preferencias de modalidad." };
        return modes.includes(r.mode)
          ? { requirementId: r.id, label: r.label, status: "MET", basis: `Tu preferencia incluye ${WORK_MODE_LABEL[r.mode]?.toLowerCase()}.` }
          : { requirementId: r.id, label: r.label, status: "NOT_MET", basis: `Tus preferencias: ${modes.map((m) => WORK_MODE_LABEL[m]).join(", ")}.` };
      }
      case "LANGUAGE": {
        const lang = ctx.languages.find((l) => l.name.trim().toLowerCase() === r.language.trim().toLowerCase());
        if (!lang) return { requirementId: r.id, label: r.label, status: "UNKNOWN", basis: "Idioma no indicado en tu perfil." };
        if (levelIndex(lang.level) >= levelIndex(r.level)) {
          return { requirementId: r.id, label: r.label, status: "UNKNOWN", basis: `Declarado ${lang.level}; nivel pendiente de acreditar.` };
        }
        return { requirementId: r.id, label: r.label, status: "NOT_MET", basis: `Declarado ${lang.level} (se pide ${r.level}).` };
      }
    }
  });
}
