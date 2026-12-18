import type { NextRequest } from "next/server";
import { ApiError, readJson, str, withApi } from "@/lib/api";
import { addCaseNote, getCase, listCaseNotes, updateCase } from "@/lib/cases";
import { getPrescription } from "@/lib/clinical";
import { getPatient } from "@/lib/patients";
import { caseView, noteView, originOf, patientMatchView, rxView } from "@/lib/apiViews";
import type { NoteAuthorType } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Case by case number (CS-10421 / 10421) or internal id, with notes timeline. */
export const GET = withApi(async (req: NextRequest, ctx: RouteContext<"/api/v1/cases/[id]">, log) => {
  const { id } = await ctx.params;
  const c = await getCase(id);
  if (!c) throw new ApiError(404, "not_found", `No case ${id}.`);
  const origin = originOf(req.url);
  const [notes, patient, rx] = await Promise.all([
    listCaseNotes(c.id),
    c.patientId ? getPatient(c.patientId) : null,
    c.prescriptionId ? getPrescription(c.prescriptionId) : null,
  ]);
  log.summary = `Fetched ${c.caseNumber} (${c.status})`;
  return Response.json({
    ...caseView(c, origin),
    patient: patient ? patientMatchView(patient, origin) : null,
    prescription: rx ? rxView(rx) : null,
    notes: notes.map(noteView),
  });
});

/**
 * Update status / priority / queue / assignment, optionally adding a note in
 * the same call. { status, priority, queue, assignedTo, category, note, author }
 */
export const PATCH = withApi(async (req: NextRequest, ctx: RouteContext<"/api/v1/cases/[id]">, log) => {
  const { id } = await ctx.params;
  const body = await readJson(req);
  const author = str(body.author) || req.headers.get("x-client-name") || "External API";
  const authorType: NoteAuthorType = "integration";

  const updated = await updateCase(
    id,
    {
      status: str(body.status),
      priority: str(body.priority),
      queue: str(body.queue),
      assignedTo: str(body.assignedTo),
      category: str(body.category),
      subject: str(body.subject),
      description: str(body.description),
      zoomEngagementId: str(body.engagementId),
    },
    { name: author, type: authorType },
  );
  if (!updated) throw new ApiError(404, "not_found", `No case ${id}.`);

  const note = str(body.note);
  if (note) await addCaseNote(updated.id, { author, authorType, body: note });

  log.summary = `Updated ${updated.caseNumber} → ${updated.status}${note ? " + note" : ""}`;
  return Response.json(caseView((await getCase(updated.id))!, originOf(req.url)));
});
