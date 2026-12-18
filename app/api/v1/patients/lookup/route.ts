import type { NextRequest } from "next/server";
import { ApiError, readJson, str, withApi } from "@/lib/api";
import { listCases } from "@/lib/cases";
import { findPatientsByNameDob, findPatientsByPhone, resolvePatient } from "@/lib/patients";
import { originOf, patientMatchView } from "@/lib/apiViews";
import { normalizePhone } from "@/lib/phone";
import type { Patient } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Find a patient by phone (caller ID), MRN, or last name + date of birth.
 * Returns identity-only fields: confirm identity with POST /patients/verify
 * before disclosing anything clinical to the caller.
 *
 * GET  ?phone=&mrn=&lastName=&dateOfBirth=
 * POST { phone, mrn, lastName, firstName, dateOfBirth }
 */
async function lookup(req: NextRequest, params: Record<string, string | undefined>, log: { summary: string }) {
  const { phone, mrn, lastName, firstName } = params;
  const dob = params.dateOfBirth ?? params.dob;
  let matches: Patient[] = [];
  let by: string;
  if (mrn) {
    by = "mrn";
    const p = await resolvePatient(mrn);
    matches = p ? [p] : [];
  } else if (phone) {
    by = "phone";
    matches = await findPatientsByPhone(phone);
  } else if (lastName && dob) {
    by = "name+dob";
    matches = await findPatientsByNameDob(lastName, dob, firstName);
  } else {
    throw new ApiError(400, "invalid_request", "Provide phone, mrn, or lastName + dateOfBirth.");
  }

  const origin = originOf(req.url);
  const single = matches.length === 1 ? matches[0] : null;
  const openCases = single ? await listCases({ patientId: single.id, status: "open-any" }) : [];

  log.summary =
    matches.length === 0
      ? `No patient found by ${by}`
      : single
        ? `Matched ${single.firstName} ${single.lastName[0]}. (${single.mrn}) by ${by}`
        : `${matches.length} patients share this ${by} — DOB needed to disambiguate`;

  return Response.json({
    found: matches.length > 0,
    matchCount: matches.length,
    multipleMatches: matches.length > 1,
    matchedBy: by,
    normalizedPhone: phone ? normalizePhone(phone) : undefined,
    // Top-level fields are populated only for an unambiguous single match,
    // so a flow can branch on `patientId` being non-null.
    patientId: single?.id ?? null,
    mrn: single?.mrn ?? null,
    firstName: single ? single.preferredName || single.firstName : null,
    preferredLanguage: single?.preferredLanguage ?? null,
    openCaseCount: single ? openCases.length : null,
    latestOpenCaseNumber: openCases[0]?.caseNumber ?? null,
    chartUrl: single ? `${origin}/patients/${single.id}` : null,
    matches: matches.map((p) => patientMatchView(p, origin)),
  });
}

export const GET = withApi(async (req: NextRequest, _ctx: unknown, log) => {
  const q = req.nextUrl.searchParams;
  const params: Record<string, string | undefined> = {};
  for (const k of ["phone", "mrn", "lastName", "firstName", "dateOfBirth", "dob"]) {
    params[k] = q.get(k) ?? undefined;
  }
  return lookup(req, params, log);
});

export const POST = withApi(async (req: NextRequest, _ctx: unknown, log) => {
  const body = await readJson(req);
  const params: Record<string, string | undefined> = {};
  for (const k of ["phone", "mrn", "lastName", "firstName", "dateOfBirth", "dob"]) {
    params[k] = str(body[k]) || undefined;
  }
  return lookup(req, params, log);
});
