import type { NextRequest } from "next/server";
import { ApiError, readJson, str, withApi } from "@/lib/api";
import { listCases } from "@/lib/cases";
import { findPatientsByPhone, resolvePatient } from "@/lib/patients";
import { originOf, patientView } from "@/lib/apiViews";
import { normalizeDob } from "@/lib/format";
import type { Patient } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Identity verification: the caller supplies a date of birth (and optionally a
 * last name), and the EHR confirms whether it matches the patient on file — the
 * bot/flow never needs to see the DOB itself.
 *
 * POST { dateOfBirth, patientId? | mrn? | phone?, lastName? }
 * Always 200 when the request is well-formed; branch on `verified`.
 */
export const POST = withApi(async (req: NextRequest, _ctx: unknown, log) => {
  const body = await readJson(req);
  const dob = normalizeDob(str(body.dateOfBirth) ?? str(body.dob));
  if (!dob) throw new ApiError(400, "invalid_request", "dateOfBirth is required (YYYY-MM-DD or MM/DD/YYYY).");

  const patientRef = str(body.patientId) ?? str(body.mrn);
  const phone = str(body.phone);
  let candidates: Patient[] = [];
  if (patientRef) {
    const p = await resolvePatient(patientRef);
    candidates = p ? [p] : [];
  } else if (phone) {
    candidates = await findPatientsByPhone(phone);
  } else {
    throw new ApiError(400, "invalid_request", "Provide patientId, mrn, or phone along with dateOfBirth.");
  }

  const lastName = str(body.lastName)?.trim().toLowerCase();
  const match = candidates.find(
    (p) => p.dateOfBirth === dob && (!lastName || p.lastName.toLowerCase() === lastName),
  );

  if (!match) {
    log.summary =
      candidates.length === 0 ? "Verification failed: no patient on file" : "Verification failed: DOB did not match";
    return Response.json({
      verified: false,
      reason: candidates.length === 0 ? "no_patient" : "dob_mismatch",
      patientId: null,
    });
  }

  const cases = await listCases({ patientId: match.id, status: "open-any" });
  log.summary = `Verified ${match.firstName} ${match.lastName[0]}. (${match.mrn})`;
  return Response.json({ verified: true, ...patientView(match, originOf(req.url), cases) });
});
