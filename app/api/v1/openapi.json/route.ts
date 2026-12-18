import type { NextRequest } from "next/server";
import { BRAND } from "@/lib/brand";
import { CASE_CATEGORIES, CASE_CHANNELS, CASE_PRIORITIES, CASE_QUEUES, CASE_STATUSES } from "@/lib/types";

export const dynamic = "force-dynamic";

/** OpenAPI 3.0 description of /api/v1 — import into Postman or a Zoom Virtual Agent tool. Public. */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  const idParam = (desc: string) => ({
    name: "id",
    in: "path",
    required: true,
    schema: { type: "string" },
    description: desc,
  });
  const json = (schema: object, example?: object) => ({
    content: { "application/json": { schema, ...(example ? { example } : {}) } },
  });
  const errors = {
    "400": { description: "Invalid request", ...json(ref("Error")) },
    "401": { description: "Missing or invalid API key", ...json(ref("Error")) },
    "404": { description: "Not found", ...json(ref("Error")) },
  };

  const spec = {
    openapi: "3.0.3",
    info: {
      title: `${BRAND.name} EHR API (demo)`,
      version: "1.0.0",
      description:
        "Patient lookup, identity verification, prescription status and case management for Zoom Contact Center flows and Zoom Virtual Agent. All data is fictional.",
    },
    servers: [{ url: `${origin}/api/v1` }],
    security: [{ ApiKey: [] }],
    tags: [{ name: "Patients" }, { name: "Cases" }],
    paths: {
      "/patients/lookup": {
        get: {
          tags: ["Patients"],
          operationId: "lookupPatient",
          summary: "Find a patient by caller phone, MRN, or last name + DOB",
          description:
            "Returns identity-only fields (no DOB or clinical data). Top-level patientId is set only for a single unambiguous match; when multiple patients share a phone number, multipleMatches=true and you should collect DOB and call /patients/verify.",
          parameters: [
            { name: "phone", in: "query", schema: { type: "string" }, example: "+14045550172" },
            { name: "mrn", in: "query", schema: { type: "string" }, example: "US-100418" },
            { name: "lastName", in: "query", schema: { type: "string" } },
            { name: "dateOfBirth", in: "query", schema: { type: "string" }, description: "YYYY-MM-DD or MM/DD/YYYY" },
          ],
          responses: { "200": { description: "Lookup result", ...json(ref("LookupResult")) }, ...errors },
        },
      },
      "/patients/verify": {
        post: {
          tags: ["Patients"],
          operationId: "verifyPatient",
          summary: "Verify caller identity by date of birth",
          description:
            "Confirms the supplied DOB matches the patient on file without exposing the DOB to the caller-facing system. Always 200; branch on `verified`.",
          requestBody: {
            required: true,
            ...json(ref("VerifyRequest"), { phone: "+15125550134", dateOfBirth: "11/02/1981" }),
          },
          responses: { "200": { description: "Verification result", ...json(ref("VerifyResult")) }, ...errors },
        },
      },
      "/patients/{id}": {
        get: {
          tags: ["Patients"],
          operationId: "getPatient",
          summary: "Full patient record with current prescriptions, open cases and upcoming visits",
          parameters: [idParam("Patient id (pt_1003) or MRN (US-100418)")],
          responses: { "200": { description: "Patient", ...json(ref("PatientDetail")) }, ...errors },
        },
      },
      "/patients/{id}/prescriptions": {
        get: {
          tags: ["Patients"],
          operationId: "listPrescriptions",
          summary: "Prescription and order status, with a read-back summary",
          parameters: [
            idParam("Patient id or MRN"),
            { name: "status", in: "query", schema: { type: "string", enum: ["current", "all"], default: "current" } },
            { name: "rxNumber", in: "query", schema: { type: "string" } },
          ],
          responses: { "200": { description: "Prescriptions", ...json(ref("PrescriptionList")) }, ...errors },
        },
      },
      "/cases": {
        get: {
          tags: ["Cases"],
          operationId: "listCases",
          summary: "List cases for a patient, phone number, or engagement",
          parameters: [
            { name: "patientId", in: "query", schema: { type: "string" }, description: "Patient id or MRN" },
            { name: "phone", in: "query", schema: { type: "string" } },
            { name: "engagementId", in: "query", schema: { type: "string" } },
            { name: "category", in: "query", schema: { type: "string", enum: [...CASE_CATEGORIES] } },
            {
              name: "status",
              in: "query",
              schema: { type: "string", enum: ["open", "all", ...CASE_STATUSES], default: "open" },
            },
            { name: "limit", in: "query", schema: { type: "integer", default: 25 } },
          ],
          responses: { "200": { description: "Cases", ...json(ref("CaseList")) }, ...errors },
        },
        post: {
          tags: ["Cases"],
          operationId: "createCase",
          summary: "Create a case",
          description:
            "Identify the patient by patientId, mrn, or phone (+ dateOfBirth for shared numbers). Unmatched callers still get a case against callerName/callerPhone. Queue defaults from category. The response includes a `message` a virtual agent can read to the caller.",
          requestBody: {
            required: true,
            ...json(ref("CreateCaseRequest"), {
              patientId: "pt_1003",
              category: "prescription-status",
              subject: "Caller asking about semaglutide approval",
              description: "Intake submitted 2 days ago; caller wants timing.",
              channel: "virtual-agent",
              engagementId: "zcc-engagement-id",
              rxNumber: "RX-4410418",
            }),
          },
          responses: { "201": { description: "Created", ...json(ref("CaseCreated")) }, ...errors },
        },
      },
      "/cases/{id}": {
        get: {
          tags: ["Cases"],
          operationId: "getCase",
          summary: "Case detail with notes timeline",
          parameters: [idParam("Case number (CS-10421 or 10421) or case id")],
          responses: { "200": { description: "Case", ...json(ref("Case")) }, ...errors },
        },
        patch: {
          tags: ["Cases"],
          operationId: "updateCase",
          summary: "Update status, priority, queue or assignment; optionally add a note",
          parameters: [idParam("Case number or id")],
          requestBody: { required: true, ...json(ref("UpdateCaseRequest"), { status: "resolved", note: "Caller confirmed delivery." }) },
          responses: { "200": { description: "Updated case", ...json(ref("Case")) }, ...errors },
        },
      },
      "/cases/{id}/notes": {
        get: {
          tags: ["Cases"],
          operationId: "listCaseNotes",
          summary: "Case notes",
          parameters: [idParam("Case number or id")],
          responses: { "200": { description: "Notes", ...json({ type: "object" }) }, ...errors },
        },
        post: {
          tags: ["Cases"],
          operationId: "addCaseNote",
          summary: "Append a note to a case",
          parameters: [idParam("Case number or id")],
          requestBody: {
            required: true,
            ...json(
              {
                type: "object",
                required: ["body"],
                properties: {
                  body: { type: "string" },
                  author: { type: "string" },
                  authorType: { type: "string", enum: ["agent", "virtual-agent", "integration", "clinician"] },
                },
              },
              { body: "Virtual agent transcript summary…", author: "Zoom Virtual Agent", authorType: "virtual-agent" },
            ),
          },
          responses: { "201": { description: "Note added", ...json({ type: "object" }) }, ...errors },
        },
      },
    },
    components: {
      securitySchemes: {
        ApiKey: { type: "apiKey", in: "header", name: "x-api-key" },
      },
      schemas: {
        Error: {
          type: "object",
          properties: { error: { type: "string" }, message: { type: "string" } },
        },
        PatientMatch: {
          type: "object",
          properties: {
            patientId: { type: "string" },
            mrn: { type: "string" },
            firstName: { type: "string" },
            lastInitial: { type: "string" },
            preferredLanguage: { type: "string" },
            chartUrl: { type: "string" },
          },
        },
        LookupResult: {
          type: "object",
          properties: {
            found: { type: "boolean" },
            matchCount: { type: "integer" },
            multipleMatches: { type: "boolean" },
            matchedBy: { type: "string" },
            patientId: { type: "string", nullable: true },
            mrn: { type: "string", nullable: true },
            firstName: { type: "string", nullable: true },
            preferredLanguage: { type: "string", nullable: true },
            openCaseCount: { type: "integer", nullable: true },
            latestOpenCaseNumber: { type: "string", nullable: true },
            chartUrl: { type: "string", nullable: true },
            matches: { type: "array", items: ref("PatientMatch") },
          },
        },
        VerifyRequest: {
          type: "object",
          required: ["dateOfBirth"],
          properties: {
            dateOfBirth: { type: "string" },
            patientId: { type: "string" },
            mrn: { type: "string" },
            phone: { type: "string" },
            lastName: { type: "string" },
          },
        },
        VerifyResult: {
          type: "object",
          properties: {
            verified: { type: "boolean" },
            reason: { type: "string", enum: ["no_patient", "dob_mismatch"] },
            patientId: { type: "string", nullable: true },
            fullName: { type: "string" },
            openCaseCount: { type: "integer" },
            latestOpenCaseNumber: { type: "string", nullable: true },
          },
        },
        PatientDetail: { type: "object", description: "Patient demographics plus prescriptions, openCases, upcomingVisits." },
        Prescription: {
          type: "object",
          properties: {
            rxNumber: { type: "string" },
            displayName: { type: "string" },
            status: { type: "string" },
            fulfillmentStatus: { type: "string" },
            carrier: { type: "string", nullable: true },
            trackingNumber: { type: "string", nullable: true },
            refillsRemaining: { type: "integer" },
            statusMessage: { type: "string" },
          },
        },
        PrescriptionList: {
          type: "object",
          properties: {
            count: { type: "integer" },
            pendingReviewCount: { type: "integer" },
            inTransitCount: { type: "integer" },
            summary: { type: "string" },
            prescriptions: { type: "array", items: ref("Prescription") },
          },
        },
        Case: {
          type: "object",
          properties: {
            caseId: { type: "string" },
            caseNumber: { type: "string" },
            patientId: { type: "string", nullable: true },
            subject: { type: "string" },
            category: { type: "string", enum: [...CASE_CATEGORIES] },
            priority: { type: "string", enum: [...CASE_PRIORITIES] },
            status: { type: "string", enum: [...CASE_STATUSES] },
            isOpen: { type: "boolean" },
            queue: { type: "string" },
            channel: { type: "string" },
            caseUrl: { type: "string" },
          },
        },
        CaseList: {
          type: "object",
          properties: {
            count: { type: "integer" },
            latestCaseNumber: { type: "string", nullable: true },
            cases: { type: "array", items: ref("Case") },
          },
        },
        CaseCreated: {
          allOf: [
            ref("Case"),
            {
              type: "object",
              properties: { patientMatched: { type: "boolean" }, message: { type: "string" } },
            },
          ],
        },
        CreateCaseRequest: {
          type: "object",
          properties: {
            patientId: { type: "string" },
            mrn: { type: "string" },
            phone: { type: "string" },
            dateOfBirth: { type: "string" },
            callerName: { type: "string" },
            subject: { type: "string" },
            description: { type: "string" },
            category: { type: "string", enum: [...CASE_CATEGORIES] },
            priority: { type: "string", enum: [...CASE_PRIORITIES] },
            queue: { type: "string", enum: [...CASE_QUEUES] },
            assignedTo: { type: "string" },
            channel: { type: "string", enum: [...CASE_CHANNELS], default: "virtual-agent" },
            sourceSystem: { type: "string" },
            rxNumber: { type: "string" },
            engagementId: { type: "string", description: "Zoom Contact Center engagement id" },
            note: { type: "string", description: "Initial note, e.g. a transcript summary" },
          },
        },
        UpdateCaseRequest: {
          type: "object",
          properties: {
            status: { type: "string", enum: [...CASE_STATUSES] },
            priority: { type: "string", enum: [...CASE_PRIORITIES] },
            queue: { type: "string" },
            assignedTo: { type: "string" },
            category: { type: "string", enum: [...CASE_CATEGORIES] },
            note: { type: "string" },
            author: { type: "string" },
          },
        },
      },
    },
  };

  return Response.json(spec, { headers: { "access-control-allow-origin": "*" } });
}
