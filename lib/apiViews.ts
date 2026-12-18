import type { Case, CaseNote, Patient, Prescription, Visit } from "./types";
import { ageFromDob, categoryLabel } from "./format";
import { fullName } from "./patients";
import { isOpen } from "./cases";

// Response shapes for /api/v1. Deliberately flat where a Zoom Contact Center
// flow or Virtual Agent tool needs to map fields into variables.

export function originOf(url: string | URL): string {
  return new URL(url).origin;
}

/** Minimal identity for unverified lookups. Never includes DOB or clinical data. */
export function patientMatchView(p: Patient, origin: string) {
  return {
    patientId: p.id,
    mrn: p.mrn,
    firstName: p.preferredName || p.firstName,
    lastInitial: p.lastName[0] ?? "",
    preferredLanguage: p.preferredLanguage,
    chartUrl: `${origin}/patients/${p.id}`,
  };
}

export function patientView(p: Patient, origin: string, cases: Case[] = []) {
  const open = cases.filter(isOpen);
  return {
    patientId: p.id,
    mrn: p.mrn,
    firstName: p.firstName,
    lastName: p.lastName,
    preferredName: p.preferredName,
    fullName: fullName(p),
    dateOfBirth: p.dateOfBirth,
    age: ageFromDob(p.dateOfBirth),
    sex: p.sex,
    phone: p.phone,
    email: p.email,
    address: { line1: p.addressLine, city: p.city, state: p.state, zip: p.zip },
    preferredLanguage: p.preferredLanguage,
    primaryProvider: p.primaryProvider,
    pharmacy: p.pharmacy,
    paymentType: p.paymentType,
    allergies: p.allergies,
    conditions: p.conditions,
    flags: p.flags,
    portalStatus: p.portalStatus,
    openCaseCount: open.length,
    latestOpenCaseNumber: open[0]?.caseNumber ?? null,
    latestOpenCaseSubject: open[0]?.subject ?? null,
    chartUrl: `${origin}/patients/${p.id}`,
  };
}

export function rxView(rx: Prescription) {
  return {
    prescriptionId: rx.id,
    rxNumber: rx.rxNumber,
    medication: rx.medication,
    strength: rx.strength,
    displayName: `${rx.medication} ${rx.strength}`,
    directions: rx.sig,
    quantity: rx.quantity,
    treatmentCategory: rx.treatmentCategory,
    status: rx.status,
    prescriber: rx.prescriber,
    refillsRemaining: rx.refillsRemaining,
    fulfillmentMethod: rx.fulfillmentMethod,
    fulfillmentStatus: rx.fulfillmentStatus,
    carrier: rx.carrier || null,
    trackingNumber: rx.trackingNumber || null,
    writtenAt: iso(rx.writtenAt),
    lastFilledAt: iso(rx.lastFilledAt),
    nextRefillAt: iso(rx.nextRefillAt),
    statusMessage: rxStatusMessage(rx),
  };
}

/** Plain-language status a virtual agent can read back to the caller. */
export function rxStatusMessage(rx: Prescription): string {
  const name = rx.medication;
  switch (rx.status) {
    case "pending-review":
      return `Your ${name} prescription is waiting for provider review. Most reviews are completed within 1 business day.`;
    case "denied":
      return `Your provider did not approve the ${name} prescription. A care team member can explain next steps.`;
    case "on-hold":
      return `Your ${name} prescription is on hold until you complete a follow-up visit with your provider.`;
    case "discontinued":
      return `Your ${name} prescription has been discontinued.`;
  }
  switch (rx.fulfillmentStatus) {
    case "processing":
      return `Your ${name} order is being prepared by the pharmacy.`;
    case "shipped":
      return `Your ${name} order shipped via ${rx.carrier || "the carrier"}${rx.trackingNumber ? `, tracking number ${rx.trackingNumber}` : ""}.`;
    case "delayed":
      return `Your ${name} shipment is delayed in transit. We're working with ${rx.carrier || "the carrier"} to resolve it.`;
    case "delivered":
      return `Your most recent ${name} order was delivered.`;
    case "ready-for-pickup":
      return `Your ${name} is ready for pickup.`;
    case "picked-up":
      return `Your ${name} was picked up.`;
    default:
      return `Your ${name} prescription is ${rx.status}.`;
  }
}

export function visitView(v: Visit) {
  return {
    visitId: v.id,
    type: v.visitType,
    treatmentCategory: v.treatmentCategory,
    reason: v.reason,
    provider: v.provider,
    status: v.status,
    scheduledAt: iso(v.scheduledAt),
    completedAt: iso(v.completedAt),
  };
}

export function caseView(c: Case, origin: string) {
  return {
    caseId: c.id,
    caseNumber: c.caseNumber,
    patientId: c.patientId,
    callerName: c.callerName || null,
    callerPhone: c.callerPhone || null,
    subject: c.subject,
    description: c.description,
    category: c.category,
    categoryLabel: categoryLabel(c.category),
    priority: c.priority,
    status: c.status,
    isOpen: isOpen(c),
    queue: c.queue,
    assignedTo: c.assignedTo || null,
    channel: c.channel,
    sourceSystem: c.sourceSystem,
    prescriptionId: c.prescriptionId,
    callActivityId: c.callActivityId,
    zoomEngagementId: c.zoomEngagementId,
    createdAt: iso(c.createdAt),
    updatedAt: iso(c.updatedAt),
    resolvedAt: iso(c.resolvedAt),
    caseUrl: `${origin}/cases/${c.caseNumber}`,
  };
}

export function noteView(n: CaseNote) {
  return {
    noteId: n.id,
    author: n.author,
    authorType: n.authorType,
    body: n.body,
    createdAt: iso(n.createdAt),
  };
}

function iso(ms: number | null): string | null {
  return ms == null ? null : new Date(ms).toISOString();
}
