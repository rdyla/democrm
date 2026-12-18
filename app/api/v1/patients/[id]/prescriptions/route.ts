import type { NextRequest } from "next/server";
import { ApiError, withApi } from "@/lib/api";
import { isCurrentRx, listPrescriptionsForPatient } from "@/lib/clinical";
import { resolvePatient } from "@/lib/patients";
import { rxView } from "@/lib/apiViews";

export const dynamic = "force-dynamic";

/**
 * Prescriptions for a patient. `?status=current` (default) hides denied and
 * discontinued; `?status=all` returns everything; `?rxNumber=` narrows to one.
 * `summary` is a ready-to-read sentence for a virtual agent.
 */
export const GET = withApi(
  async (req: NextRequest, ctx: RouteContext<"/api/v1/patients/[id]/prescriptions">, log) => {
    const { id } = await ctx.params;
    const patient = await resolvePatient(id);
    if (!patient) throw new ApiError(404, "not_found", `No patient with id or MRN ${id}.`);

    const q = req.nextUrl.searchParams;
    let rxs = await listPrescriptionsForPatient(patient.id);
    if (q.get("status") !== "all") rxs = rxs.filter(isCurrentRx);
    const rxNumber = q.get("rxNumber");
    if (rxNumber) rxs = rxs.filter((r) => r.rxNumber.toLowerCase() === rxNumber.toLowerCase());

    const views = rxs.map(rxView);
    log.summary = `Listed ${views.length} prescription(s) for ${patient.mrn}`;
    return Response.json({
      patientId: patient.id,
      count: views.length,
      pendingReviewCount: rxs.filter((r) => r.status === "pending-review").length,
      inTransitCount: rxs.filter((r) => ["processing", "shipped", "delayed"].includes(r.fulfillmentStatus)).length,
      summary:
        views.length === 0
          ? "There are no current prescriptions on file."
          : views.map((v) => v.statusMessage).join(" "),
      prescriptions: views,
    });
  },
);
