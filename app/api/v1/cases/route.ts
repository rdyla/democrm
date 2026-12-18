import type { NextRequest } from "next/server";
import { ApiError, readJson, str, withApi } from "@/lib/api";
import { createCase, getCase, listCases, addCaseNote, type CaseFilter } from "@/lib/cases";
import { getPrescription } from "@/lib/clinical";
import { findPatientsByPhone, resolvePatient } from "@/lib/patients";
import { caseView, originOf } from "@/lib/apiViews";
import { categoryLabel, normalizeDob } from "@/lib/format";
import { CASE_STATUSES, type CaseStatus, type NoteAuthorType, type Patient } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * GET ?patientId=|mrn=|phone=&status=open|all|<status>&engagementId=&limit=
 * Default status filter is "open".
 */
export const GET = withApi(async (req: NextRequest, _ctx: unknown, log) => {
  const q = req.nextUrl.searchParams;
  const filter: CaseFilter = { limit: Number(q.get("limit") ?? 25) || 25 };

  const patientRef = q.get("patientId") ?? q.get("mrn");
  if (patientRef) {
    const p = await resolvePatient(patientRef);
    if (!p) throw new ApiError(404, "not_found", `No patient with id or MRN ${patientRef}.`);
    filter.patientId = p.id;
  }
  if (q.get("phone")) filter.phone = q.get("phone")!;
  if (q.get("engagementId")) filter.engagementId = q.get("engagementId")!;
  if (q.get("category")) filter.category = q.get("category")!;

  const status = (q.get("status") ?? "open").toLowerCase();
  if (status === "open") filter.status = "open-any";
  else if (status === "all") filter.status = "all";
  else if ((CASE_STATUSES as readonly string[]).includes(status)) filter.status = status as CaseStatus;
  else throw new ApiError(400, "invalid_request", `status must be open, all, or one of: ${CASE_STATUSES.join(", ")}`);

  const cases = await listCases(filter);
  const origin = originOf(req.url);
  log.summary = `Listed ${cases.length} ${status} case(s)${patientRef ? ` for ${patientRef}` : ""}`;
  return Response.json({
    count: cases.length,
    latestCaseNumber: cases[0]?.caseNumber ?? null,
    latestCaseSubject: cases[0]?.subject ?? null,
    latestCaseStatus: cases[0]?.status ?? null,
    cases: cases.map((c) => caseView(c, origin)),
  });
});

/**
 * Create a case. Identify the patient by patientId, mrn, or phone (+ dateOfBirth
 * when a phone is shared by several patients). If no patient can be matched the
 * case is still created against the caller's name/phone so nothing is lost.
 */
export const POST = withApi(async (req: NextRequest, _ctx: unknown, log) => {
  const body = await readJson(req);

  let patient: Patient | null = null;
  const patientRef = str(body.patientId) || str(body.mrn);
  const phone = str(body.phone) || str(body.callerPhone);
  if (patientRef) {
    patient = await resolvePatient(patientRef);
    if (!patient) throw new ApiError(404, "not_found", `No patient with id or MRN ${patientRef}.`);
  } else if (phone) {
    const candidates = await findPatientsByPhone(phone);
    const dob = normalizeDob(str(body.dateOfBirth));
    const narrowed = dob ? candidates.filter((p) => p.dateOfBirth === dob) : candidates;
    patient = narrowed.length === 1 ? narrowed[0] : null;
  }

  let prescriptionId: string | null = null;
  const rxRef = str(body.rxNumber) || str(body.prescriptionId);
  if (rxRef) {
    const rx = await getPrescription(rxRef);
    if (rx && (!patient || rx.patientId === patient.id)) {
      prescriptionId = rx.id;
      if (!patient) patient = await resolvePatient(rx.patientId);
    }
  }

  const category = str(body.category) || "general";
  const sourceSystem = str(body.sourceSystem) || req.headers.get("x-client-name") || "External API";
  const created = await createCase({
    patientId: patient?.id ?? null,
    callerName: str(body.callerName) || (patient ? "" : "Unverified caller"),
    callerPhone: phone,
    subject: str(body.subject) || categoryLabel(category),
    description: str(body.description),
    category,
    priority: str(body.priority),
    status: str(body.status),
    queue: str(body.queue),
    assignedTo: str(body.assignedTo),
    channel: str(body.channel) || "virtual-agent",
    sourceSystem,
    prescriptionId,
    zoomEngagementId: str(body.engagementId) || str(body.zoomEngagementId) || null,
    createdBy: sourceSystem,
    createdByType: channelAuthor(str(body.channel) || "virtual-agent"),
  });

  const note = str(body.note) || str(body.transcriptSummary);
  if (note) {
    await addCaseNote(created.id, {
      author: sourceSystem,
      authorType: channelAuthor(created.channel),
      body: note,
    });
  }

  const final = (await getCase(created.id))!;
  log.summary = `Created ${final.caseNumber} (${categoryLabel(final.category)}) ${
    patient ? `for ${patient.mrn}` : "— no patient match"
  } → ${final.queue}`;
  return Response.json(
    {
      ...caseView(final, originOf(req.url)),
      patientMatched: Boolean(patient),
      message: `I've opened case ${final.caseNumber.replace("-", " ")} for you, and our ${final.queue} team will follow up.`,
    },
    { status: 201 },
  );
});

function channelAuthor(channel: string): NoteAuthorType {
  return channel === "virtual-agent" ? "virtual-agent" : "integration";
}
