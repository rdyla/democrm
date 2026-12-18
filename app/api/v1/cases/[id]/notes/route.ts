import type { NextRequest } from "next/server";
import { ApiError, readJson, str, withApi } from "@/lib/api";
import { addCaseNote, getCase, listCaseNotes } from "@/lib/cases";
import { noteView } from "@/lib/apiViews";

export const dynamic = "force-dynamic";

export const GET = withApi(async (_req: NextRequest, ctx: RouteContext<"/api/v1/cases/[id]/notes">, log) => {
  const { id } = await ctx.params;
  const c = await getCase(id);
  if (!c) throw new ApiError(404, "not_found", `No case ${id}.`);
  const notes = await listCaseNotes(c.id);
  log.summary = `Listed ${notes.length} note(s) on ${c.caseNumber}`;
  return Response.json({ caseNumber: c.caseNumber, count: notes.length, notes: notes.map(noteView) });
});

/** Append a note: { body, author?, authorType? (agent|virtual-agent|integration|clinician) } */
export const POST = withApi(async (req: NextRequest, ctx: RouteContext<"/api/v1/cases/[id]/notes">, log) => {
  const { id } = await ctx.params;
  const c = await getCase(id);
  if (!c) throw new ApiError(404, "not_found", `No case ${id}.`);
  const body = await readJson(req);
  const text = str(body.body) || str(body.note);
  if (!text) throw new ApiError(400, "invalid_request", "body is required.");
  const note = await addCaseNote(c.id, {
    author: str(body.author) || req.headers.get("x-client-name") || "External API",
    authorType: str(body.authorType) || "integration",
    body: text,
  });
  log.summary = `Added note to ${c.caseNumber}`;
  return Response.json({ caseNumber: c.caseNumber, ...noteView(note) }, { status: 201 });
});
