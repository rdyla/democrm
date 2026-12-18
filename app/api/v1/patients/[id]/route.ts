import type { NextRequest } from "next/server";
import { ApiError, withApi } from "@/lib/api";
import { listCases } from "@/lib/cases";
import { isCurrentRx, listPrescriptionsForPatient, listVisitsForPatient } from "@/lib/clinical";
import { resolvePatient } from "@/lib/patients";
import { caseView, originOf, patientView, rxView, visitView } from "@/lib/apiViews";

export const dynamic = "force-dynamic";

/** Full patient record (by patient id or MRN) with current prescriptions, open cases and upcoming visits. */
export const GET = withApi(async (req: NextRequest, ctx: RouteContext<"/api/v1/patients/[id]">, log) => {
  const { id } = await ctx.params;
  const patient = await resolvePatient(id);
  if (!patient) throw new ApiError(404, "not_found", `No patient with id or MRN ${id}.`);

  const origin = originOf(req.url);
  const [cases, rxs, visits] = await Promise.all([
    listCases({ patientId: patient.id, status: "open-any" }),
    listPrescriptionsForPatient(patient.id),
    listVisitsForPatient(patient.id),
  ]);
  log.summary = `Fetched chart ${patient.mrn}`;
  return Response.json({
    ...patientView(patient, origin, cases),
    prescriptions: rxs.filter(isCurrentRx).map(rxView),
    openCases: cases.map((c) => caseView(c, origin)),
    upcomingVisits: visits
      .filter((v) => ["requested", "scheduled", "in-review"].includes(v.status))
      .map(visitView),
  });
});
