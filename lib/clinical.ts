import type { FulfillmentStatus, Prescription, RxStatus, Visit, VisitStatus, VisitType } from "./types";
import { db } from "./d1";

interface PrescriptionRow {
  id: string;
  rx_number: string;
  patient_id: string;
  medication: string;
  strength: string;
  sig: string;
  quantity: string;
  treatment_category: string;
  status: string;
  prescriber: string;
  refills_remaining: number;
  fulfillment_method: string;
  fulfillment_status: string;
  carrier: string;
  tracking_number: string;
  written_at: number | null;
  last_filled_at: number | null;
  next_refill_at: number | null;
}

function rowToRx(r: PrescriptionRow): Prescription {
  return {
    id: r.id,
    rxNumber: r.rx_number,
    patientId: r.patient_id,
    medication: r.medication,
    strength: r.strength,
    sig: r.sig,
    quantity: r.quantity,
    treatmentCategory: r.treatment_category,
    status: r.status as RxStatus,
    prescriber: r.prescriber,
    refillsRemaining: r.refills_remaining,
    fulfillmentMethod: r.fulfillment_method === "pickup" ? "pickup" : "mail",
    fulfillmentStatus: r.fulfillment_status as FulfillmentStatus,
    carrier: r.carrier,
    trackingNumber: r.tracking_number,
    writtenAt: r.written_at,
    lastFilledAt: r.last_filled_at,
    nextRefillAt: r.next_refill_at,
  };
}

const RX_ORDER = `CASE status WHEN 'pending-review' THEN 0 WHEN 'approved' THEN 1 WHEN 'active' THEN 2
  WHEN 'on-hold' THEN 3 ELSE 4 END, written_at DESC`;

export async function listPrescriptionsForPatient(patientId: string): Promise<Prescription[]> {
  const rs = await db()
    .prepare(`SELECT * FROM prescriptions WHERE patient_id = ? ORDER BY ${RX_ORDER}`)
    .bind(patientId)
    .all<PrescriptionRow>();
  return (rs.results ?? []).map(rowToRx);
}

export async function getPrescription(idOrRxNumber: string): Promise<Prescription | null> {
  const row = await db()
    .prepare("SELECT * FROM prescriptions WHERE id = ?1 OR UPPER(rx_number) = UPPER(?1) LIMIT 1")
    .bind(idOrRxNumber)
    .first<PrescriptionRow>();
  return row ? rowToRx(row) : null;
}

export async function getPrescriptionsByIds(ids: string[]): Promise<Map<string, Prescription>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rs = await db()
    .prepare(`SELECT * FROM prescriptions WHERE id IN (${unique.map(() => "?").join(",")})`)
    .bind(...unique)
    .all<PrescriptionRow>();
  return new Map((rs.results ?? []).map((r) => [r.id, rowToRx(r)]));
}

export function isCurrentRx(rx: Prescription): boolean {
  return rx.status !== "denied" && rx.status !== "discontinued";
}

interface VisitRow {
  id: string;
  patient_id: string;
  visit_type: string;
  treatment_category: string;
  reason: string;
  provider: string;
  status: string;
  scheduled_at: number | null;
  completed_at: number | null;
  outcome: string;
}

function rowToVisit(r: VisitRow): Visit {
  return {
    id: r.id,
    patientId: r.patient_id,
    visitType: r.visit_type as VisitType,
    treatmentCategory: r.treatment_category,
    reason: r.reason,
    provider: r.provider,
    status: r.status as VisitStatus,
    scheduledAt: r.scheduled_at,
    completedAt: r.completed_at,
    outcome: r.outcome,
  };
}

export async function listVisitsForPatient(patientId: string): Promise<Visit[]> {
  const rs = await db()
    .prepare(
      "SELECT * FROM visits WHERE patient_id = ? ORDER BY COALESCE(scheduled_at, completed_at, created_at) DESC",
    )
    .bind(patientId)
    .all<VisitRow>();
  return (rs.results ?? []).map(rowToVisit);
}

export async function countUpcomingVisits(): Promise<number> {
  const row = await db()
    .prepare(
      "SELECT COUNT(*) AS n FROM visits WHERE status IN ('scheduled','requested','in-review')",
    )
    .first<{ n: number }>();
  return row?.n ?? 0;
}
