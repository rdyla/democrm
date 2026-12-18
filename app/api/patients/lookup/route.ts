import type { NextRequest } from "next/server";
import { findPatientsByPhone, fullName } from "@/lib/patients";
import { listCases } from "@/lib/cases";

export const dynamic = "force-dynamic";

/**
 * Same-origin lookup used by the Smart Embed dock (agent's browser) to resolve
 * caller ID → patient(s). Returns every patient on the number so the embed can
 * offer a multi-match pick list (shared household phones).
 */
export async function GET(request: NextRequest) {
  const phone = request.nextUrl.searchParams.get("phone");
  if (!phone) return Response.json({ error: "missing phone" }, { status: 400 });
  const patients = await findPatientsByPhone(phone);
  const matches = await Promise.all(
    patients.map(async (p) => {
      const open = await listCases({ patientId: p.id, status: "open-any", limit: 5 });
      return {
        patientId: p.id,
        name: fullName(p),
        mrn: p.mrn,
        phone: p.phone,
        email: p.email,
        dateOfBirth: p.dateOfBirth,
        openCaseCount: open.length,
      };
    }),
  );
  return Response.json({ matches });
}
