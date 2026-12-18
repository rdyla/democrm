import {
  CASE_CATEGORIES,
  CASE_CHANNELS,
  CASE_PRIORITIES,
  CASE_STATUSES,
  OPEN_CASE_STATUSES,
  type Case,
  type CaseNote,
  type CasePriority,
  type CaseStatus,
  type NoteAuthorType,
} from "./types";
import { db, newId } from "./d1";
import { normalizePhone } from "./phone";
import { categoryLabel } from "./format";

const FIRST_CASE_SEQ = 10400;

interface CaseRow {
  id: string;
  seq: number;
  patient_id: string | null;
  caller_name: string;
  caller_phone: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  queue: string;
  assigned_to: string;
  channel: string;
  source_system: string;
  prescription_id: string | null;
  call_activity_id: string | null;
  zoom_engagement_id: string | null;
  created_at: number;
  updated_at: number;
  resolved_at: number | null;
}

function rowToCase(r: CaseRow): Case {
  return {
    id: r.id,
    caseNumber: `CS-${r.seq}`,
    patientId: r.patient_id,
    callerName: r.caller_name,
    callerPhone: r.caller_phone,
    subject: r.subject,
    description: r.description,
    category: r.category,
    priority: r.priority as CasePriority,
    status: r.status as CaseStatus,
    queue: r.queue,
    assignedTo: r.assigned_to,
    channel: r.channel,
    sourceSystem: r.source_system,
    prescriptionId: r.prescription_id,
    callActivityId: r.call_activity_id,
    zoomEngagementId: r.zoom_engagement_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    resolvedAt: r.resolved_at,
  };
}

const OPEN_SQL = `status IN (${OPEN_CASE_STATUSES.map((s) => `'${s}'`).join(",")})`;
const ORDER_SQL = `CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END, created_at DESC`;

export function isOpen(c: Pick<Case, "status">): boolean {
  return OPEN_CASE_STATUSES.includes(c.status);
}

/** Accepts the internal id, "CS-10421", or a bare "10421". */
export async function getCase(ref: string): Promise<Case | null> {
  const m = /^(?:cs-?)?(\d+)$/i.exec(ref.trim());
  const row = m
    ? await db().prepare("SELECT * FROM cases WHERE seq = ? LIMIT 1").bind(Number(m[1])).first<CaseRow>()
    : await db().prepare("SELECT * FROM cases WHERE id = ? LIMIT 1").bind(ref).first<CaseRow>();
  return row ? rowToCase(row) : null;
}

export interface CaseFilter {
  patientId?: string;
  phone?: string;
  status?: CaseStatus | "open-any" | "all";
  queue?: string;
  category?: string;
  engagementId?: string;
  priority?: string;
  /** Only cases opened by the virtual agent or IVR flows. */
  automated?: boolean;
  query?: string;
  limit?: number;
}

export async function listCases(filter: CaseFilter = {}): Promise<Case[]> {
  const where: string[] = [];
  const binds: (string | number)[] = [];
  if (filter.patientId) {
    where.push("patient_id = ?");
    binds.push(filter.patientId);
  }
  if (filter.phone) {
    const p = normalizePhone(filter.phone);
    if (p) {
      where.push("(caller_phone = ? OR patient_id IN (SELECT id FROM patients WHERE phone = ?))");
      binds.push(p, p);
    }
  }
  if (filter.status === "open-any" || filter.status === undefined) {
    if (filter.status === "open-any") where.push(OPEN_SQL);
  } else if (filter.status !== "all") {
    where.push("status = ?");
    binds.push(filter.status);
  }
  if (filter.queue) {
    where.push("queue = ?");
    binds.push(filter.queue);
  }
  if (filter.category) {
    where.push("category = ?");
    binds.push(filter.category);
  }
  if (filter.priority) {
    where.push("priority = ?");
    binds.push(filter.priority);
  }
  if (filter.automated) where.push("channel IN ('virtual-agent','ivr')");
  if (filter.engagementId) {
    where.push("zoom_engagement_id = ?");
    binds.push(filter.engagementId);
  }
  if (filter.query) {
    const m = /^(?:cs-?)?(\d+)$/i.exec(filter.query.trim());
    if (m) {
      where.push("seq = ?");
      binds.push(Number(m[1]));
    } else {
      where.push(
        "(subject LIKE ? OR description LIKE ? OR caller_name LIKE ? OR patient_id IN (SELECT id FROM patients WHERE (first_name || ' ' || last_name) LIKE ? OR mrn LIKE ?))",
      );
      const like = `%${filter.query.trim()}%`;
      binds.push(like, like, like, like, like);
    }
  }
  const limit = Math.min(Math.max(filter.limit ?? 100, 1), 500);
  const sql = `SELECT * FROM cases ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY ${filter.status === "open-any" ? ORDER_SQL : "created_at DESC"} LIMIT ${limit}`;
  const rs = await db().prepare(sql).bind(...binds).all<CaseRow>();
  return (rs.results ?? []).map(rowToCase);
}

export interface CaseCounts {
  open: number;
  urgent: number;
  escalated: number;
  createdToday: number;
  automatedToday: number;
  byQueue: Record<string, number>;
}

export async function caseCounts(): Promise<CaseCounts> {
  const since = Date.now() - 24 * 3600 * 1000;
  const [totals, queues] = await db().batch<Record<string, number | string>>([
    db()
      .prepare(
        `SELECT
          SUM(CASE WHEN ${OPEN_SQL} THEN 1 ELSE 0 END) AS open,
          SUM(CASE WHEN ${OPEN_SQL} AND priority = 'urgent' THEN 1 ELSE 0 END) AS urgent,
          SUM(CASE WHEN status = 'escalated' THEN 1 ELSE 0 END) AS escalated,
          SUM(CASE WHEN created_at >= ?1 THEN 1 ELSE 0 END) AS createdToday,
          SUM(CASE WHEN created_at >= ?1 AND channel IN ('virtual-agent','ivr') THEN 1 ELSE 0 END) AS automatedToday
         FROM cases`,
      )
      .bind(since),
    db().prepare(`SELECT queue, COUNT(*) AS n FROM cases WHERE ${OPEN_SQL} GROUP BY queue`),
  ]);
  const t = (totals.results?.[0] ?? {}) as Record<string, number | null>;
  const byQueue: Record<string, number> = {};
  for (const r of queues.results ?? []) byQueue[String(r.queue)] = Number(r.n);
  return {
    open: t.open ?? 0,
    urgent: t.urgent ?? 0,
    escalated: t.escalated ?? 0,
    createdToday: t.createdToday ?? 0,
    automatedToday: t.automatedToday ?? 0,
    byQueue,
  };
}

// ---------- Create / update ----------

export interface CreateCaseInput {
  patientId?: string | null;
  callerName?: string;
  callerPhone?: string;
  subject: string;
  description?: string;
  category?: string;
  priority?: string;
  status?: string;
  queue?: string;
  assignedTo?: string;
  channel?: string;
  sourceSystem?: string;
  prescriptionId?: string | null;
  callActivityId?: string | null;
  zoomEngagementId?: string | null;
  createdBy?: string;
  createdByType?: NoteAuthorType;
  createdAt?: number;
}

export class CaseValidationError extends Error {}

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], field: string, fallback: T): T {
  if (value === undefined || value === "") return fallback;
  const v = value.toLowerCase() as T;
  if (!allowed.includes(v)) {
    throw new CaseValidationError(`${field} must be one of: ${allowed.join(", ")}`);
  }
  return v;
}

/** Default routing when the caller doesn't specify a queue. */
export function defaultQueueFor(category: string): string {
  switch (category) {
    case "prescription-status":
    case "refill-request":
    case "order-shipping":
      return "Pharmacy";
    case "side-effects":
      return "Clinical Review";
    case "billing":
    case "cancellation":
      return "Billing";
    default:
      return "Patient Support";
  }
}

export async function createCase(input: CreateCaseInput): Promise<Case> {
  const subject = input.subject?.trim();
  if (!subject) throw new CaseValidationError("subject is required");
  const category = oneOf(input.category, CASE_CATEGORIES, "category", "general");
  let priority = oneOf(input.priority, CASE_PRIORITIES, "priority", "normal");
  if (category === "side-effects" && priority === "normal") priority = "high";
  const status = oneOf(input.status, CASE_STATUSES, "status", "new");
  const channel = oneOf(input.channel, CASE_CHANNELS, "channel", "phone");

  const id = newId("case");
  const now = input.createdAt ?? Date.now();
  const callerPhone = normalizePhone(input.callerPhone) ?? "";
  await db()
    .prepare(
      `INSERT INTO cases (id, seq, patient_id, caller_name, caller_phone, subject, description, category, priority,
        status, queue, assigned_to, channel, source_system, prescription_id, call_activity_id, zoom_engagement_id,
        created_at, updated_at, resolved_at)
       VALUES (?, (SELECT COALESCE(MAX(seq), ${FIRST_CASE_SEQ}) + 1 FROM cases), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.patientId || null,
      input.callerName?.trim() ?? "",
      callerPhone,
      subject,
      input.description?.trim() ?? "",
      category,
      priority,
      status,
      input.queue?.trim() || defaultQueueFor(category),
      input.assignedTo?.trim() ?? "",
      channel,
      input.sourceSystem?.trim() || "EHR",
      input.prescriptionId || null,
      input.callActivityId || null,
      input.zoomEngagementId || null,
      now,
      now,
      status === "resolved" || status === "closed" ? now : null,
    )
    .run();

  const created = (await getCase(id))!;
  await addCaseNote(created.id, {
    author: input.createdBy || input.sourceSystem || "EHR",
    authorType: input.createdByType ?? "system",
    body: `Case ${created.caseNumber} opened via ${input.sourceSystem || "EHR"} — ${categoryLabel(category)}, ${priority} priority, routed to ${created.queue}.`,
    createdAt: now,
  });
  return created;
}

export interface UpdateCaseInput {
  status?: string;
  priority?: string;
  queue?: string;
  assignedTo?: string;
  subject?: string;
  description?: string;
  category?: string;
  patientId?: string | null;
  callActivityId?: string | null;
  zoomEngagementId?: string | null;
}

export async function updateCase(
  ref: string,
  patch: UpdateCaseInput,
  actor: { name: string; type: NoteAuthorType } = { name: "EHR", type: "system" },
): Promise<Case | null> {
  const existing = await getCase(ref);
  if (!existing) return null;

  const next = { ...existing };
  const changes: string[] = [];
  if (patch.status !== undefined && patch.status !== "") {
    const s = oneOf(patch.status, CASE_STATUSES, "status", existing.status);
    if (s !== existing.status) changes.push(`status ${existing.status} → ${s}`);
    next.status = s;
  }
  if (patch.priority !== undefined && patch.priority !== "") {
    const p = oneOf(patch.priority, CASE_PRIORITIES, "priority", existing.priority);
    if (p !== existing.priority) changes.push(`priority ${existing.priority} → ${p}`);
    next.priority = p;
  }
  if (patch.category !== undefined && patch.category !== "") {
    const c = oneOf(patch.category, CASE_CATEGORIES, "category", "general");
    if (c !== existing.category) changes.push(`category → ${categoryLabel(c)}`);
    next.category = c;
  }
  if (patch.queue !== undefined && patch.queue.trim() && patch.queue.trim() !== existing.queue) {
    changes.push(`queue ${existing.queue} → ${patch.queue.trim()}`);
    next.queue = patch.queue.trim();
  }
  if (patch.assignedTo !== undefined && patch.assignedTo.trim() !== existing.assignedTo) {
    changes.push(patch.assignedTo.trim() ? `assigned to ${patch.assignedTo.trim()}` : "unassigned");
    next.assignedTo = patch.assignedTo.trim();
  }
  if (patch.subject !== undefined && patch.subject.trim()) next.subject = patch.subject.trim();
  if (patch.description !== undefined) next.description = patch.description.trim();
  if (patch.patientId !== undefined && patch.patientId !== existing.patientId) {
    changes.push(patch.patientId ? "linked to patient" : "patient unlinked");
    next.patientId = patch.patientId;
  }
  if (patch.callActivityId !== undefined) next.callActivityId = patch.callActivityId;
  if (patch.zoomEngagementId !== undefined) next.zoomEngagementId = patch.zoomEngagementId;

  const now = Date.now();
  const closing = !isOpen(next) && isOpen(existing);
  const reopening = isOpen(next) && !isOpen(existing);
  next.resolvedAt = closing ? now : reopening ? null : existing.resolvedAt;

  await db()
    .prepare(
      `UPDATE cases SET status = ?, priority = ?, category = ?, queue = ?, assigned_to = ?, subject = ?,
        description = ?, patient_id = ?, call_activity_id = ?, zoom_engagement_id = ?, resolved_at = ?, updated_at = ?
       WHERE id = ?`,
    )
    .bind(
      next.status,
      next.priority,
      next.category,
      next.queue,
      next.assignedTo,
      next.subject,
      next.description,
      next.patientId,
      next.callActivityId,
      next.zoomEngagementId,
      next.resolvedAt,
      now,
      existing.id,
    )
    .run();

  if (changes.length) {
    await addCaseNote(existing.id, {
      author: actor.name,
      authorType: actor.type,
      body: `Updated: ${changes.join("; ")}.`,
    });
  }
  return getCase(existing.id);
}

/** When the call log for an engagement lands, attach it to any case opened during that engagement. */
export async function linkCallToEngagementCases(
  zoomEngagementId: string,
  callActivityId: string,
  patientId: string | null,
): Promise<number> {
  const r = await db()
    .prepare(
      `UPDATE cases SET call_activity_id = COALESCE(call_activity_id, ?),
         patient_id = COALESCE(patient_id, ?), updated_at = ?
       WHERE zoom_engagement_id = ?`,
    )
    .bind(callActivityId, patientId, Date.now(), zoomEngagementId)
    .run();
  return r.meta.changes ?? 0;
}

// ---------- Notes ----------

interface NoteRow {
  id: string;
  case_id: string;
  author: string;
  author_type: string;
  body: string;
  created_at: number;
}

function rowToNote(r: NoteRow): CaseNote {
  return {
    id: r.id,
    caseId: r.case_id,
    author: r.author,
    authorType: r.author_type as NoteAuthorType,
    body: r.body,
    createdAt: r.created_at,
  };
}

const NOTE_AUTHOR_TYPES: readonly NoteAuthorType[] = [
  "agent",
  "system",
  "virtual-agent",
  "integration",
  "clinician",
];

export async function addCaseNote(
  caseId: string,
  note: { author: string; authorType?: string; body: string; createdAt?: number },
): Promise<CaseNote> {
  const body = note.body.trim();
  if (!body) throw new CaseValidationError("note body is required");
  const authorType = (NOTE_AUTHOR_TYPES as readonly string[]).includes(note.authorType ?? "")
    ? (note.authorType as NoteAuthorType)
    : "agent";
  const id = newId("note");
  const createdAt = note.createdAt ?? Date.now();
  await db()
    .prepare(
      "INSERT INTO case_notes (id, case_id, author, author_type, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(id, caseId, note.author || "Unknown", authorType, body, createdAt)
    .run();
  await db().prepare("UPDATE cases SET updated_at = ? WHERE id = ?").bind(createdAt, caseId).run();
  return { id, caseId, author: note.author, authorType, body, createdAt };
}

export async function listCaseNotes(caseId: string): Promise<CaseNote[]> {
  const rs = await db()
    .prepare("SELECT * FROM case_notes WHERE case_id = ? ORDER BY created_at ASC")
    .bind(caseId)
    .all<NoteRow>();
  return (rs.results ?? []).map(rowToNote);
}
