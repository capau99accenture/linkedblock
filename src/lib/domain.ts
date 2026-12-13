// Client-safe domain constants and types shared by server services and UI.
import type {
  ApplicationStatus,
  EvidenceType,
  JobStatus,
  MembershipRole,
  Plan,
  VerificationMethod,
  WorkMode,
} from "@/generated/prisma/enums";

export type {
  ApplicationStatus,
  AnchorStatus,
  ClaimStatus,
  ContractType,
  CredentialStatus,
  DisputeStatus,
  EvidenceType,
  JobStatus,
  KybStatus,
  MembershipRole,
  MembershipStatus,
  Plan,
  PrivacyRequestStatus,
  PrivacyRequestType,
  ProfileVisibility,
  ReportStatus,
  ReportTarget,
  RequestStatus,
  SalaryPeriod,
  UserRole,
  VerificationMethod,
  WorkMode,
} from "@/generated/prisma/enums";

// ───────────── Verification scope ─────────────

export const EMPLOYMENT_FIELDS = ["employer", "role", "startDate", "endDate"] as const;
export type EmploymentField = (typeof EMPLOYMENT_FIELDS)[number];
export type VerifiableField = EmploymentField | "emailDomain";

/**
 * What each method is *able* to attest. Corporate e-mail proves control of an address
 * at a moment in time — it never verifies role, dates or tenure.
 */
export const METHOD_ALLOWED_FIELDS: Record<VerificationMethod, readonly VerifiableField[]> = {
  HR_ATTESTATION: ["employer", "role", "startDate", "endDate"],
  DOCUMENT_REVIEW: ["employer", "role", "startDate", "endDate"],
  CORPORATE_EMAIL: ["emailDomain"],
};

/** Documentary review can only support the fields the (synthetic) document evidences. */
export const EVIDENCE_SUPPORTED_FIELDS: Record<EvidenceType, readonly EmploymentField[]> = {
  EMPLOYMENT_CERTIFICATE: ["employer", "role", "startDate", "endDate"],
  EMPLOYMENT_CONTRACT: ["employer", "role", "startDate"],
  // Official Spanish work-history report: employer and periods, not job title.
  WORK_HISTORY_REPORT: ["employer", "startDate", "endDate"],
};

/** Roles inside an employer that may issue credentials (recruiters need explicit canIssue). */
export const ISSUER_MEMBERSHIP_ROLES: readonly MembershipRole[] = ["EMPLOYER_ADMIN", "HR_ISSUER"];

// ───────────── Plans (pricing hypotheses, not validated) ─────────────

export const PLAN_LIMITS: Record<Plan, { activeJobs: number; recruiters: number; priceEur: number | null }> = {
  FREE: { activeJobs: 1, recruiters: 1, priceEur: 0 },
  STARTER: { activeJobs: 3, recruiters: 1, priceEur: 49 },
  PRO: { activeJobs: 15, recruiters: 5, priceEur: 149 },
  ENTERPRISE: { activeJobs: 1000, recruiters: 1000, priceEur: 499 },
};

/** Job statuses that consume an "active job" slot of the plan. */
export const ACTIVE_JOB_STATUSES: readonly JobStatus[] = ["PUBLISHED", "IN_REVIEW"];

// ───────────── ATS ─────────────

/** Stages a recruiter can set (WITHDRAWN is candidate-only). Human decisions only. */
export const RECRUITER_STAGES: readonly ApplicationStatus[] = [
  "SUBMITTED",
  "RECEIVED",
  "REVIEWING",
  "INTERVIEW",
  "OFFER",
  "HIRED",
  "REJECTED",
];

export const BOARD_COLUMNS: readonly ApplicationStatus[] = [
  "SUBMITTED",
  "RECEIVED",
  "REVIEWING",
  "INTERVIEW",
  "OFFER",
  "HIRED",
  "REJECTED",
  "WITHDRAWN",
];

export const FINAL_APPLICATION_STATUSES: readonly ApplicationStatus[] = ["REJECTED", "WITHDRAWN", "HIRED"];

// ───────────── Retention (demo defaults, subject to legal review) ─────────────

export const RETENTION = {
  evidenceDaysAfterReview: 30,
  unsuccessfulApplicationDays: 180,
  credentialValidityDays: 730,
  shareLinkMaxDays: 90,
} as const;

// ───────────── Job requirements & matching ─────────────

export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2", "Nativo"] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export type JobRequirement =
  | { id: string; kind: "MIN_VERIFIED_YEARS"; years: number; label: string }
  | { id: string; kind: "SKILL"; skill: string; label: string }
  | { id: string; kind: "WORK_MODE"; mode: WorkMode; label: string }
  | { id: string; kind: "LANGUAGE"; language: string; level: CefrLevel; label: string };

export type MatchStatus = "MET" | "UNKNOWN" | "NOT_MET";

export interface RequirementMatch {
  requirementId: string;
  label: string;
  status: MatchStatus;
  basis: string;
}

export interface JobQuestion {
  id: string;
  label: string;
}

export interface ProfilePreferences {
  salaryExpectation?: number | null; // minor units
  currency?: string;
  availabilityDays?: number | null;
  workModes?: WorkMode[];
}

export interface DeclaredLanguage {
  name: string;
  level: CefrLevel;
}

// ───────────── Shared application snapshot ─────────────

export interface SnapshotCredential {
  credentialId: string;
  version: number;
  method: VerificationMethod;
  issuerLabel: string;
  issuedAt: string;
  expiresAt: string | null;
  verifiedFields: Record<string, string | null>;
  claimLabel: { employer: string; role: string };
}

export interface SnapshotDeclaredExperience {
  claimId: string;
  employer: string;
  role: string;
  startDate: string;
  endDate: string | null;
}

export interface ApplicationSnapshot {
  schemaVersion: 1;
  sharedAt: string;
  job: { id: string; title: string; organization: string };
  candidate: { displayName: string; headline: string; location: string; identityVerified: boolean };
  skills: string[];
  languages: DeclaredLanguage[];
  credentials: SnapshotCredential[];
  declaredExperience: SnapshotDeclaredExperience[];
  salaryExpectation: { amount: number; currency: string } | null;
  availabilityDays: number | null;
  answers: { questionId: string; question: string; answer: string }[];
  requirementMatches: RequirementMatch[];
  generatedCv: string;
}
