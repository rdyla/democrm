// ---------- Patients ----------

export type Sex = "F" | "M" | "X" | "U";

export interface Patient {
  id: string;
  mrn: string;
  firstName: string;
  lastName: string;
  preferredName: string;
  dateOfBirth: string; // YYYY-MM-DD
  sex: Sex;
  phone: string; // E.164
  email: string;
  addressLine: string;
  city: string;
  state: string;
  zip: string;
  preferredLanguage: string;
  pharmacy: string;
  paymentType: string;
  primaryProvider: string;
  allergies: string[];
  conditions: string[];
  flags: string[];
  portalStatus: string;
  createdAt: number;
  updatedAt: number;
}

export type PatientInput = Omit<Patient, "id" | "mrn" | "createdAt" | "updatedAt">;

// ---------- Clinical ----------

export const RX_STATUSES = [
  "pending-review",
  "approved",
  "active",
  "on-hold",
  "denied",
  "discontinued",
] as const;
export type RxStatus = (typeof RX_STATUSES)[number];

export const FULFILLMENT_STATUSES = [
  "none",
  "processing",
  "shipped",
  "delivered",
  "ready-for-pickup",
  "picked-up",
  "delayed",
] as const;
export type FulfillmentStatus = (typeof FULFILLMENT_STATUSES)[number];

export interface Prescription {
  id: string;
  rxNumber: string;
  patientId: string;
  medication: string;
  strength: string;
  sig: string;
  quantity: string;
  treatmentCategory: string;
  status: RxStatus;
  prescriber: string;
  refillsRemaining: number;
  fulfillmentMethod: "mail" | "pickup";
  fulfillmentStatus: FulfillmentStatus;
  carrier: string;
  trackingNumber: string;
  writtenAt: number | null;
  lastFilledAt: number | null;
  nextRefillAt: number | null;
}

export type VisitType = "async" | "video" | "phone";
export type VisitStatus = "requested" | "scheduled" | "in-review" | "completed" | "cancelled";

export interface Visit {
  id: string;
  patientId: string;
  visitType: VisitType;
  treatmentCategory: string;
  reason: string;
  provider: string;
  status: VisitStatus;
  scheduledAt: number | null;
  completedAt: number | null;
  outcome: string;
}

// ---------- Cases ----------

export const CASE_STATUSES = ["new", "open", "pending", "escalated", "resolved", "closed"] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const OPEN_CASE_STATUSES: readonly CaseStatus[] = ["new", "open", "pending", "escalated"];

export const CASE_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type CasePriority = (typeof CASE_PRIORITIES)[number];

export const CASE_CATEGORIES = [
  "prescription-status",
  "refill-request",
  "order-shipping",
  "visit-scheduling",
  "side-effects",
  "billing",
  "account-access",
  "cancellation",
  "general",
] as const;
export type CaseCategory = (typeof CASE_CATEGORIES)[number];

export const CASE_QUEUES = [
  "Patient Support",
  "Pharmacy",
  "Clinical Review",
  "Billing",
] as const;

export const CASE_CHANNELS = [
  "phone",
  "virtual-agent",
  "ivr",
  "chat",
  "sms",
  "email",
  "portal",
] as const;
export type CaseChannel = (typeof CASE_CHANNELS)[number];

export interface Case {
  id: string;
  caseNumber: string;
  patientId: string | null;
  callerName: string;
  callerPhone: string;
  subject: string;
  description: string;
  category: CaseCategory | string;
  priority: CasePriority;
  status: CaseStatus;
  queue: string;
  assignedTo: string;
  channel: CaseChannel | string;
  sourceSystem: string;
  prescriptionId: string | null;
  callActivityId: string | null;
  zoomEngagementId: string | null;
  createdAt: number;
  updatedAt: number;
  resolvedAt: number | null;
}

export type NoteAuthorType = "agent" | "system" | "virtual-agent" | "integration" | "clinician";

export interface CaseNote {
  id: string;
  caseId: string;
  author: string;
  authorType: NoteAuthorType;
  body: string;
  createdAt: number;
}

// ---------- Calls ----------

export type CallDirection = "inbound" | "outbound";

export type CallDisposition =
  | "completed"
  | "voicemail"
  | "missed"
  | "no-answer"
  | "callback-scheduled"
  | "wrong-number";

export interface CallActivity {
  id: string;
  patientId: string | null;
  direction: CallDirection;
  phoneNumber: string;
  startedAt: number;
  endedAt: number | null;
  durationSeconds: number | null;
  disposition: CallDisposition | null;
  notes: string | null;
  zoomEngagementId: string | null;
  rawEvent: string | null;
  createdAt: number;
}

export interface CallActivityInput {
  patientId?: string | null;
  direction: CallDirection;
  phoneNumber: string;
  startedAt?: number;
  endedAt?: number | null;
  durationSeconds?: number | null;
  disposition?: CallDisposition | null;
  notes?: string | null;
  zoomEngagementId?: string | null;
  rawEvent?: unknown;
}

// ---------- Integration log ----------

export interface ApiRequestLogEntry {
  id: string;
  method: string;
  path: string;
  query: string;
  status: number;
  caller: string;
  durationMs: number;
  summary: string;
  createdAt: number;
}
