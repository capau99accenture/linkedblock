import { describe, expect, it } from "vitest";
import { coveredYears, matchRequirements, verifiedYears, type MatchContext } from "@/server/services/matching";
import type { JobRequirement } from "@/lib/domain";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("experience years", () => {
  it("does not double-count overlapping roles", () => {
    const years = coveredYears([
      { start: d("2018-01-01"), end: d("2020-01-01") },
      { start: d("2019-01-01"), end: d("2021-01-01") },
    ]);
    expect(years).toBeCloseTo(3, 1);
  });

  it("only counts credentials that verify both dates, and ongoing roles until issuance", () => {
    const years = verifiedYears([
      { verifiedFields: { employer: "A", startDate: "2020-01-01", endDate: null }, issuedAt: d("2022-01-01") },
      { verifiedFields: { employer: "B", role: "Dev" }, issuedAt: d("2023-01-01") },
    ]);
    expect(years).toBeCloseTo(2, 1);
  });
});

describe("requirement explanations", () => {
  const ctx: MatchContext = {
    verifiedYears: 3,
    declaredYears: 6,
    skills: ["Java"],
    languages: [{ name: "Inglés", level: "B2" }],
    preferences: { workModes: ["REMOTE"] },
  };
  const reqs: JobRequirement[] = [
    { id: "1", kind: "MIN_VERIFIED_YEARS", years: 5, label: "5 años" },
    { id: "2", kind: "SKILL", skill: "java", label: "Java" },
    { id: "3", kind: "SKILL", skill: "Go", label: "Go" },
    { id: "4", kind: "WORK_MODE", mode: "ONSITE", label: "Presencial" },
    { id: "5", kind: "LANGUAGE", language: "Inglés", level: "B2", label: "Inglés B2" },
  ];

  it("never presents declared data as verified and never auto-rejects missing data", () => {
    const m = Object.fromEntries(matchRequirements(reqs, ctx).map((r) => [r.requirementId, r.status]));
    expect(m["1"]).toBe("UNKNOWN"); // declared 6 years, only 3 verified
    expect(m["2"]).toBe("MET");
    expect(m["3"]).toBe("UNKNOWN"); // absent ≠ not met
    expect(m["4"]).toBe("NOT_MET");
    expect(m["5"]).toBe("UNKNOWN"); // declared language level is pending proof
  });
});
