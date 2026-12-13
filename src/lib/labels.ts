// Spanish UI labels for domain enums. Code stays in English; copy is Spanish.

export const USER_ROLE_LABEL: Record<string, string> = {
  CANDIDATE: "Candidato/a",
  ORG_MEMBER: "Miembro de empresa",
  REVIEWER: "Revisor/a documental",
  PLATFORM_ADMIN: "Administración de plataforma",
};

export const MEMBERSHIP_ROLE_LABEL: Record<string, string> = {
  EMPLOYER_ADMIN: "Administración de empresa",
  HR_ISSUER: "RR. HH. (emisor autorizado)",
  RECRUITER: "Recruiter",
};

export const MEMBERSHIP_STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Activo",
  INVITED: "Invitado",
  REVOKED: "Revocado",
};

export const KYB_STATUS_LABEL: Record<string, string> = {
  PENDING: "Pendiente de revisión",
  NEEDS_INFO: "Requiere información",
  APPROVED: "Verificada",
  REJECTED: "Rechazada",
  SUSPENDED: "Suspendida",
};

export const PLAN_LABEL: Record<string, string> = {
  FREE: "Gratuito",
  STARTER: "Business Starter",
  PRO: "Business Pro",
  ENTERPRISE: "Enterprise",
};

export const CLAIM_STATUS_LABEL: Record<string, string> = {
  DECLARED: "Declarado por el candidato",
  PENDING: "Pendiente de acreditación",
  NEEDS_INFO: "Requiere más información",
  VERIFIED: "Acreditado",
  REJECTED: "No acreditado",
};

export const METHOD_LABEL: Record<string, string> = {
  HR_ATTESTATION: "Responsable de RR. HH. autorizado",
  CORPORATE_EMAIL: "Correo corporativo",
  DOCUMENT_REVIEW: "Revisión documental",
};

export const METHOD_SHORT_LABEL: Record<string, string> = {
  HR_ATTESTATION: "Validado por RR. HH.",
  CORPORATE_EMAIL: "Dominio de correo comprobado",
  DOCUMENT_REVIEW: "Documentación revisada",
};

export const METHOD_SCOPE_HELP: Record<string, string> = {
  HR_ATTESTATION:
    "Una persona de RR. HH. autorizada por una empresa verificada puede acreditar empleador, cargo y fechas exactas.",
  CORPORATE_EMAIL:
    "Demuestra que controlabas una dirección del dominio en un momento concreto. No acredita cargo, fechas ni antigüedad.",
  DOCUMENT_REVIEW:
    "Un revisor acredita solo los campos que aparecen en el documento aportado (en la demo, siempre un documento sintético).",
};

export const EVIDENCE_TYPE_LABEL: Record<string, string> = {
  EMPLOYMENT_CERTIFICATE: "Certificado de empresa",
  EMPLOYMENT_CONTRACT: "Contrato laboral",
  WORK_HISTORY_REPORT: "Informe de vida laboral",
};

export const REQUEST_STATUS_LABEL: Record<string, string> = {
  PENDING: "Pendiente",
  AWAITING_EMPLOYER: "Esperando a la empresa (invitación enviada)",
  NEEDS_INFO: "Requiere información",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
  CANCELLED: "Cancelada",
};

export const CREDENTIAL_STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Vigente",
  SUPERSEDED: "Sustituida por una versión corregida",
  REVOKED: "Revocada",
};

export const FIELD_LABEL: Record<string, string> = {
  employer: "Empleador",
  role: "Cargo",
  startDate: "Fecha de inicio",
  endDate: "Fecha de fin",
  emailDomain: "Dominio de correo",
};

export const ANCHOR_STATUS_LABEL: Record<string, string> = {
  PENDING: "En cola",
  SUBMITTED: "Enviada, esperando confirmación",
  CONFIRMED: "Confirmada (simulada)",
  FAILED: "Fallida — pendiente de reintento",
};

export const JOB_STATUS_LABEL: Record<string, string> = {
  DRAFT: "Borrador",
  IN_REVIEW: "En revisión",
  PUBLISHED: "Publicada",
  PAUSED: "Pausada",
  CLOSED: "Cerrada",
  EXPIRED: "Caducada",
  REJECTED: "Rechazada por moderación",
};

export const WORK_MODE_LABEL: Record<string, string> = {
  REMOTE: "Remoto",
  HYBRID: "Híbrido",
  ONSITE: "Presencial",
};

export const CONTRACT_LABEL: Record<string, string> = {
  PERMANENT: "Contrato indefinido",
  TEMPORARY: "Contrato temporal",
  FREELANCE: "Autónomo / freelance",
  INTERNSHIP: "Prácticas",
};

export const PERIOD_LABEL: Record<string, string> = {
  YEAR: "Anual",
  MONTH: "Mensual",
  HOUR: "Por hora",
};

export const APPLICATION_STATUS_LABEL: Record<string, string> = {
  SUBMITTED: "Enviada",
  RECEIVED: "Recibida",
  REVIEWING: "En revisión",
  INTERVIEW: "Entrevista",
  OFFER: "Oferta",
  REJECTED: "Descartada",
  WITHDRAWN: "Retirada",
  HIRED: "Contratación",
};

export const DISPUTE_STATUS_LABEL: Record<string, string> = {
  OPEN: "Abierta",
  RESOLVED_CORRECTED: "Resuelta con corrección",
  RESOLVED_UPHELD: "Resuelta: se mantiene la credencial",
  REJECTED: "Rechazada",
};

export const REPORT_STATUS_LABEL: Record<string, string> = {
  OPEN: "Abierta",
  ACTION_TAKEN: "Medida aplicada",
  DISMISSED: "Desestimada",
};

export const REPORT_TARGET_LABEL: Record<string, string> = {
  JOB: "Oferta",
  APPLICATION: "Candidatura",
  ORGANIZATION: "Organización",
};

export const PRIVACY_TYPE_LABEL: Record<string, string> = {
  ACCESS: "Acceso a mis datos",
  RECTIFICATION: "Rectificación",
  ERASURE: "Supresión",
  PORTABILITY: "Portabilidad",
  RESTRICTION: "Limitación del tratamiento",
  OBJECTION: "Oposición",
};

export const PRIVACY_STATUS_LABEL: Record<string, string> = {
  RECEIVED: "Recibida",
  IN_PROGRESS: "En curso",
  COMPLETED: "Completada",
  REJECTED: "Rechazada",
};

export const MATCH_STATUS_LABEL: Record<string, string> = {
  MET: "Cumple",
  UNKNOWN: "Sin acreditar / desconocido",
  NOT_MET: "No cumple según tu perfil",
};

export const REPORT_REASONS = [
  "Posible fraude o suplantación",
  "Solicita pagos al candidato",
  "Información salarial engañosa",
  "Contenido discriminatorio",
  "Spam o comportamiento abusivo",
  "Otro motivo",
] as const;
