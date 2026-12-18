import type { NextRequest } from "next/server";
import { findPatientsByPhone } from "@/lib/patients";
import { linkCallToEngagementCases, listCases } from "@/lib/cases";
import {
  insertCallActivity,
  listRecentActivity,
  updateCallActivityByEngagementId,
} from "@/lib/calls";
import type {
  CallDirection,
  CallDisposition,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const limit = Number(request.nextUrl.searchParams.get("limit") ?? "25");
  const activity = await listRecentActivity(Number.isFinite(limit) ? limit : 25);
  return Response.json({ activity });
}

interface IncomingPayload {
  source?: string;
  payload?: unknown;
  direction?: CallDirection;
  phoneNumber?: string;
  patientId?: string;
  durationSeconds?: number;
  disposition?: CallDisposition;
  notes?: string;
  zoomEngagementId?: string;
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as IncomingPayload;

  const inferred = inferFromZoomMessage(body);
  const direction: CallDirection = body.direction ?? inferred.direction;
  const phoneNumber = body.phoneNumber ?? inferred.phoneNumber ?? "unknown";
  let patientId: string | null = body.patientId ?? inferred.patientId ?? null;
  if (!patientId && phoneNumber !== "unknown") {
    // Only auto-associate on an unambiguous match; shared household numbers
    // are left for the agent to resolve.
    const matches = await findPatientsByPhone(phoneNumber);
    patientId = matches.length === 1 ? matches[0].id : null;
  }
  const zoomEngagementId =
    body.zoomEngagementId ?? inferred.zoomEngagementId ?? null;

  if (zoomEngagementId) {
    // Only patch fields we actually resolved — never overwrite an
    // existing patient_id with null when a later event lacks patient data.
    const patch: Parameters<typeof updateCallActivityByEngagementId>[1] = {
      rawEvent: body.payload,
    };
    if (patientId) patch.patientId = patientId;
    const duration = body.durationSeconds ?? inferred.durationSeconds;
    if (duration !== undefined) patch.durationSeconds = duration;
    const disposition = body.disposition ?? inferred.disposition;
    if (disposition !== undefined) patch.disposition = disposition;
    const notes = body.notes ?? inferred.notes;
    if (notes !== undefined) patch.notes = notes;
    if (inferred.endedAt !== undefined) patch.endedAt = inferred.endedAt;

    const updated = await updateCallActivityByEngagementId(zoomEngagementId, patch);
    if (updated) {
      await linkCallToEngagementCases(zoomEngagementId, updated.id, updated.patientId);
      return Response.json({
        activity: updated,
        updated: true,
        linkedCases: await linkedCaseNumbers(zoomEngagementId),
      });
    }
  }

  const activity = await insertCallActivity({
    patientId,
    direction,
    phoneNumber,
    durationSeconds: body.durationSeconds ?? inferred.durationSeconds,
    disposition: body.disposition ?? inferred.disposition,
    notes: body.notes ?? inferred.notes,
    endedAt: inferred.endedAt,
    startedAt: inferred.startedAt,
    zoomEngagementId,
    rawEvent: body.payload ?? body,
  });
  // A virtual agent / flow may already have opened a case during this
  // engagement (via /api/v1/cases); attach the call record to it.
  if (zoomEngagementId) {
    await linkCallToEngagementCases(zoomEngagementId, activity.id, activity.patientId);
  }
  return Response.json({
    activity,
    inserted: true,
    linkedCases: zoomEngagementId ? await linkedCaseNumbers(zoomEngagementId) : [],
  });
}

async function linkedCaseNumbers(engagementId: string): Promise<string[]> {
  const cases = await listCases({ engagementId, status: "all", limit: 5 });
  return cases.map((c) => c.caseNumber);
}

interface ZccCallLog {
  objectRecord?: {
    callType?: string;
    from?: string;
    to?: string;
    callDuration?: number;
    callStartTime?: number | string;
    callEndTime?: number | string;
    notes?: string;
    dispositionCode?: string;
    dispositionId?: string;
    type?: string;
  };
  engagementId?: string;
  user?: {
    id?: string;
    name?: string;
    phone?: string;
    email?: string;
    entity?: string;
  };
}

function inferFromZoomMessage(body: IncomingPayload): {
  direction: CallDirection;
  phoneNumber: string | null;
  durationSeconds: number | undefined;
  disposition: CallDisposition | undefined;
  notes: string | undefined;
  endedAt: number | undefined;
  startedAt: number | undefined;
  zoomEngagementId: string | undefined;
  patientId: string | undefined;
} {
  const payload = (body.payload ?? {}) as Record<string, unknown> & ZccCallLog;
  const source = body.source ?? "";
  const obj = payload.objectRecord;

  // Direction: prefer the explicit callType inside objectRecord; otherwise
  // infer from the source event name.
  const callType = obj?.callType?.toLowerCase();
  let direction: CallDirection = "outbound";
  if (callType) {
    direction = callType.includes("inbound") ? "inbound" : "outbound";
  } else if (/incoming|ringing|screen-pop/i.test(source)) {
    direction = "inbound";
  }

  // Phone number: use objectRecord.from/to per direction (zcc-phone-call-log
  // shape), falling back to flat keys (other events).
  let phoneNumber: string | null = null;
  if (obj) {
    phoneNumber = direction === "inbound" ? obj.from ?? null : obj.to ?? null;
  }
  if (!phoneNumber) {
    phoneNumber = pickString(payload, [
      "phoneNumber",
      "phone",
      "callerNumber",
      "ani",
      "from",
      "to",
      "incomingPhoneNumber",
    ]) ?? null;
  }

  // Patient id: the embed echoes back the id we previously sent via
  // onclicktoact / contact-search-response under `user.id`. This is the
  // most reliable signal.
  const patientId = payload.user?.id;

  const durationSeconds =
    obj?.callDuration ?? pickNumber(payload, ["duration", "durationSeconds"]);
  const disposition = (obj?.dispositionCode ??
    obj?.dispositionId ??
    pickString(payload, [
      "disposition",
      "outcome",
      "callOutcome",
    ])) as CallDisposition | undefined;
  const notes = obj?.notes ?? pickString(payload, ["notes", "summary", "comments"]);
  const startedAt = toMs(obj?.callStartTime);
  const endedAt =
    toMs(obj?.callEndTime) ?? pickNumber(payload, ["endedAt", "endTime", "completeTs"]);
  const zoomEngagementId = pickString(payload, [
    "engagementId",
    "callId",
    "interactionId",
  ]);

  return {
    direction,
    phoneNumber,
    durationSeconds,
    disposition,
    notes,
    startedAt,
    endedAt,
    zoomEngagementId,
    patientId: typeof patientId === "string" && patientId.length > 0 ? patientId : undefined,
  };
}

function toMs(v: number | string | undefined): number | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
    const parsed = Date.parse(v);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function pickString(
  obj: Record<string, unknown>,
  keys: string[],
): string | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && v.length > 0) return v;
  }
  return undefined;
}

function pickNumber(
  obj: Record<string, unknown>,
  keys: string[],
): number | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return undefined;
}
