import type { NextRequest } from "next/server";
import { findPatientsByPhone, fullName, listPatients, resolvePatient, searchPatients } from "@/lib/patients";
import { addCaseNote, createCase, getCase, listCaseNotes, listCases, updateCase } from "@/lib/cases";
import { listPrescriptionsForPatient, listVisitsForPatient } from "@/lib/clinical";
import { appendNoteToActivity, listActivityForPatient, listRecentActivity } from "@/lib/calls";
import { formatPhone } from "@/lib/phone";
import { originOf, validateAccessToken } from "@/lib/oauth";
import {
  CASE_CATEGORIES,
  CASE_PRIORITIES,
  CASE_QUEUES,
  CASE_STATUSES,
  type CaseStatus,
  type Patient,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const SERVER_INFO = { name: "upscript-ehr-mcp", version: "0.2.0" } as const;
const DEFAULT_PROTOCOL_VERSION = "2025-06-18";
const SUPPORTED_PROTOCOL_VERSIONS = new Set([
  "2024-11-05",
  "2025-03-26",
  "2025-06-18",
]);

// ---------- JSON-RPC ----------

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: unknown;
}

interface JsonRpcSuccess {
  jsonrpc: "2.0";
  id: string | number | null;
  result: unknown;
}

interface JsonRpcError {
  jsonrpc: "2.0";
  id: string | number | null;
  error: { code: number; message: string; data?: unknown };
}

type JsonRpcResponse = JsonRpcSuccess | JsonRpcError;

function ok(id: string | number | null, result: unknown): JsonRpcSuccess {
  return { jsonrpc: "2.0", id, result };
}
function rpcErr(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcError {
  return { jsonrpc: "2.0", id, error: { code, message, data } };
}

// ---------- Tools ----------

interface ToolDef {
  description: string;
  inputSchema: Record<string, unknown>;
  handler: (args: Record<string, unknown>) => Promise<unknown>;
}

const MCP_ACTOR = { name: "AI Companion (MCP)", type: "integration" as const };

function s(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

function clampLimit(v: unknown, def: number, max: number): number {
  return typeof v === "number" ? Math.min(Math.max(Math.floor(v), 1), max) : def;
}

function patientSummary(p: Patient) {
  return {
    patientId: p.id,
    mrn: p.mrn,
    name: fullName(p),
    dateOfBirth: p.dateOfBirth,
    phone: p.phone,
    primaryProvider: p.primaryProvider,
  };
}

const TOOLS: Record<string, ToolDef> = {
  search_patients: {
    description:
      "Search patients by name, MRN, email, phone, or date of birth. Returns summaries; use get_patient for the full chart.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Name, MRN (US-100231), phone, email, or DOB." },
        limit: { type: "number", minimum: 1, maximum: 100 },
      },
      required: ["query"],
    },
    handler: async (args) => {
      const query = s(args.query) ?? "";
      if (!query) return { count: 0, patients: [] };
      const results = await searchPatients(query, clampLimit(args.limit, 20, 100));
      return { count: results.length, patients: results.map(patientSummary) };
    },
  },

  get_patient: {
    description:
      "Full patient chart by patient id or MRN: demographics, allergies, current prescriptions, open cases, and visits.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "Patient id (pt_1003) or MRN (US-100418)." } },
      required: ["id"],
    },
    handler: async (args) => {
      const id = s(args.id) ?? "";
      const patient = await resolvePatient(id);
      if (!patient) return { error: "not_found", id };
      const [rxs, cases, visits] = await Promise.all([
        listPrescriptionsForPatient(patient.id),
        listCases({ patientId: patient.id, status: "open-any" }),
        listVisitsForPatient(patient.id),
      ]);
      return { ...patient, prescriptions: rxs, openCases: cases, visits };
    },
  },

  find_patients_by_phone: {
    description:
      "Look up patients by phone number (any format; normalised to E.164). May return several patients when a household shares a number.",
    inputSchema: {
      type: "object",
      properties: { phone: { type: "string", description: "e.g. 512-555-0134 or +15125550134" } },
      required: ["phone"],
    },
    handler: async (args) => {
      const matches = await findPatientsByPhone(s(args.phone) ?? "");
      return { count: matches.length, patients: matches.map(patientSummary) };
    },
  },

  list_cases: {
    description: "List cases, newest first. Filter by patient (id or MRN) and status (open, all, or a specific status).",
    inputSchema: {
      type: "object",
      properties: {
        patientId: { type: "string" },
        status: { type: "string", enum: ["open", "all", ...CASE_STATUSES] },
        limit: { type: "number", minimum: 1, maximum: 200 },
      },
    },
    handler: async (args) => {
      let patientId: string | undefined;
      if (s(args.patientId)) {
        const p = await resolvePatient(s(args.patientId)!);
        if (!p) return { error: "patient_not_found", patientId: args.patientId };
        patientId = p.id;
      }
      const status = s(args.status) ?? "open";
      const cases = await listCases({
        patientId,
        status: status === "open" ? "open-any" : status === "all" ? "all" : (status as CaseStatus),
        limit: clampLimit(args.limit, 25, 200),
      });
      return { count: cases.length, cases };
    },
  },

  get_case: {
    description: "Case detail with notes, by case number (CS-10421) or id.",
    inputSchema: {
      type: "object",
      properties: { caseNumber: { type: "string" } },
      required: ["caseNumber"],
    },
    handler: async (args) => {
      const c = await getCase(s(args.caseNumber) ?? "");
      if (!c) return { error: "not_found", caseNumber: args.caseNumber };
      return { ...c, notes: await listCaseNotes(c.id) };
    },
  },

  create_case: {
    description: "Open a case for a patient. The queue is chosen from the category unless given.",
    inputSchema: {
      type: "object",
      properties: {
        patientId: { type: "string", description: "Patient id or MRN" },
        subject: { type: "string" },
        description: { type: "string" },
        category: { type: "string", enum: [...CASE_CATEGORIES] },
        priority: { type: "string", enum: [...CASE_PRIORITIES] },
        queue: { type: "string", enum: [...CASE_QUEUES] },
      },
      required: ["patientId", "subject"],
    },
    handler: async (args) => {
      const p = await resolvePatient(s(args.patientId) ?? "");
      if (!p) return { error: "patient_not_found", patientId: args.patientId };
      return await createCase({
        patientId: p.id,
        subject: s(args.subject) ?? "",
        description: s(args.description),
        category: s(args.category),
        priority: s(args.priority),
        queue: s(args.queue),
        channel: "chat",
        sourceSystem: MCP_ACTOR.name,
        createdBy: MCP_ACTOR.name,
        createdByType: "integration",
      });
    },
  },

  update_case: {
    description: "Update a case's status, priority, queue, or assignee, and optionally add a note.",
    inputSchema: {
      type: "object",
      properties: {
        caseNumber: { type: "string" },
        status: { type: "string", enum: [...CASE_STATUSES] },
        priority: { type: "string", enum: [...CASE_PRIORITIES] },
        queue: { type: "string" },
        assignedTo: { type: "string" },
        note: { type: "string" },
      },
      required: ["caseNumber"],
    },
    handler: async (args) => {
      const updated = await updateCase(
        s(args.caseNumber) ?? "",
        { status: s(args.status), priority: s(args.priority), queue: s(args.queue), assignedTo: s(args.assignedTo) },
        MCP_ACTOR,
      );
      if (!updated) return { error: "not_found", caseNumber: args.caseNumber };
      if (s(args.note)) await addCaseNote(updated.id, { author: MCP_ACTOR.name, authorType: MCP_ACTOR.type, body: s(args.note)! });
      return updated;
    },
  },

  list_recent_activity: {
    description: "Recent Zoom Contact Center call activity, newest first. Optionally filter by patientId.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", minimum: 1, maximum: 200 },
        patientId: { type: "string" },
      },
    },
    handler: async (args) => {
      const limit = clampLimit(args.limit, 25, 200);
      const patientId = s(args.patientId);
      const activity = patientId ? await listActivityForPatient(patientId, limit) : await listRecentActivity(limit);
      return { count: activity.length, activity };
    },
  },

  log_call_note: {
    description: "Append a note to a logged call (by call activity id).",
    inputSchema: {
      type: "object",
      properties: { activityId: { type: "string" }, note: { type: "string" } },
      required: ["activityId", "note"],
    },
    handler: async (args) => {
      const updated = await appendNoteToActivity(s(args.activityId) ?? "", s(args.note) ?? "");
      if (!updated) return { error: "not_found", activityId: args.activityId };
      return updated;
    },
  },
};

// ---------- Resources ----------

async function listResources() {
  const all = await listPatients();
  return [
    {
      uri: "ehr://patients",
      name: "All patients",
      description: "Patient roster (summaries) as JSON.",
      mimeType: "application/json",
    },
    ...all.map((p) => ({
      uri: `ehr://patient/${p.id}`,
      name: `${fullName(p)} — ${p.mrn}`,
      description: `DOB ${p.dateOfBirth} · ${formatPhone(p.phone)}`,
      mimeType: "application/json",
    })),
  ];
}

async function readResource(uri: string) {
  if (uri === "ehr://patients") {
    const all = await listPatients();
    return {
      contents: [{ uri, mimeType: "application/json", text: JSON.stringify(all.map(patientSummary), null, 2) }],
    };
  }
  const m = /^ehr:\/\/patient\/(.+)$/.exec(uri);
  if (m) {
    const p = await resolvePatient(m[1]);
    if (!p) throw new Error(`resource not found: ${uri}`);
    return { contents: [{ uri, mimeType: "application/json", text: JSON.stringify(p, null, 2) }] };
  }
  throw new Error(`unknown resource: ${uri}`);
}

// ---------- Dispatch ----------

async function dispatch(req: JsonRpcRequest): Promise<JsonRpcResponse | null> {
  const id = req.id ?? null;
  const isNotification = req.id === undefined;

  try {
    switch (req.method) {
      case "initialize": {
        const requested = (req.params as { protocolVersion?: string } | undefined)
          ?.protocolVersion;
        const protocolVersion =
          requested && SUPPORTED_PROTOCOL_VERSIONS.has(requested)
            ? requested
            : DEFAULT_PROTOCOL_VERSION;
        return ok(id, {
          protocolVersion,
          serverInfo: SERVER_INFO,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
            prompts: { listChanged: false },
          },
          instructions:
            "UpScript EHR (demo, fictional data) exposed over MCP. Use search_patients / find_patients_by_phone to locate a patient, get_patient for the chart, list_cases / get_case / create_case / update_case for case management, and list_recent_activity for Zoom Contact Center calls. ehr:// resources attach patient records as context.",
        });
      }

      case "notifications/initialized":
      case "notifications/cancelled":
      case "notifications/roots/list_changed":
        return null;

      case "ping":
        return ok(id, {});

      case "tools/list":
        return ok(id, {
          tools: Object.entries(TOOLS).map(([name, def]) => ({
            name,
            description: def.description,
            inputSchema: def.inputSchema,
          })),
        });

      case "tools/call": {
        const params = req.params as
          | { name?: string; arguments?: Record<string, unknown> }
          | undefined;
        const name = params?.name ?? "";
        const tool = TOOLS[name];
        if (!tool) {
          return ok(id, {
            content: [{ type: "text", text: `unknown tool: ${name}` }],
            isError: true,
          });
        }
        try {
          const result = await tool.handler(params?.arguments ?? {});
          return ok(id, {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          });
        } catch (e) {
          return ok(id, {
            content: [
              {
                type: "text",
                text: `error: ${e instanceof Error ? e.message : String(e)}`,
              },
            ],
            isError: true,
          });
        }
      }

      case "resources/list":
        return ok(id, { resources: await listResources() });

      case "resources/templates/list":
        return ok(id, {
          resourceTemplates: [
            {
              uriTemplate: "ehr://patient/{id}",
              name: "Patient",
              description: "A single patient record by id or MRN.",
              mimeType: "application/json",
            },
          ],
        });

      case "resources/read": {
        const params = req.params as { uri?: string } | undefined;
        const uri = params?.uri ?? "";
        return ok(id, await readResource(uri));
      }

      case "prompts/list":
        return ok(id, { prompts: [] });

      default:
        if (isNotification) return null;
        return rpcErr(id, -32601, `method not found: ${req.method}`);
    }
  } catch (e) {
    if (isNotification) return null;
    return rpcErr(id, -32603, e instanceof Error ? e.message : "internal error");
  }
}

// ---------- HTTP plumbing ----------

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS, DELETE",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Mcp-Session-Id, MCP-Protocol-Version",
  "Access-Control-Max-Age": "86400",
};

function unauthorized(request: NextRequest, description: string): Response {
  const origin = originOf(request);
  const params = [
    `realm="democrm-mcp"`,
    `resource_metadata="${origin}/.well-known/oauth-protected-resource"`,
    `error="invalid_token"`,
    `error_description="${description.replace(/"/g, "'")}"`,
  ].join(", ");
  const wwwAuth = `Bearer ${params}`;
  return Response.json(rpcErr(null, -32001, "unauthorized"), {
    status: 401,
    headers: { ...CORS_HEADERS, "WWW-Authenticate": wwwAuth },
  });
}

async function checkAuth(request: NextRequest): Promise<Response | null> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    return unauthorized(request, "missing bearer token");
  }
  const info = await validateAccessToken(match[1]);
  if (!info) {
    return unauthorized(request, "access token invalid or expired");
  }
  return null;
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  const denied = await checkAuth(request);
  if (denied) return denied;
  return new Response(
    "Method Not Allowed: this server does not push server-initiated messages.",
    { status: 405, headers: { ...CORS_HEADERS, Allow: "POST, OPTIONS" } },
  );
}

export async function POST(request: NextRequest) {
  const denied = await checkAuth(request);
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(rpcErr(null, -32700, "parse error"), {
      status: 400,
      headers: CORS_HEADERS,
    });
  }

  const isBatch = Array.isArray(body);
  const messages = isBatch ? (body as unknown[]) : [body];

  const responses: JsonRpcResponse[] = [];
  for (const m of messages) {
    if (!m || typeof m !== "object" || (m as { jsonrpc?: unknown }).jsonrpc !== "2.0") {
      responses.push(rpcErr(null, -32600, "invalid request"));
      continue;
    }
    const r = await dispatch(m as JsonRpcRequest);
    if (r) responses.push(r);
  }

  if (responses.length === 0) {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }

  return Response.json(isBatch ? responses : responses[0], {
    status: 200,
    headers: CORS_HEADERS,
  });
}
