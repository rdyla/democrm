import type { NextRequest } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { db, newId } from "./d1";
import { CaseValidationError } from "./cases";
import type { ApiRequestLogEntry } from "./types";

/**
 * External REST API plumbing for /api/v1/*: API-key auth, uniform JSON errors,
 * and a request log that the Integrations page renders live during demos.
 *
 * Auth: `x-api-key: <key>` or `Authorization: Bearer <key>`. The key is the
 * EHR_API_KEY Worker secret (`.dev.vars` locally,
 * `wrangler secret put EHR_API_KEY` in prod).
 */

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface ApiCallContext {
  /** One-line, human-readable description of what happened; shown in the integration log. */
  summary: string;
}

type Handler<C> = (req: NextRequest, ctx: C, log: ApiCallContext) => Promise<Response>;

export function withApi<C>(handler: Handler<C>): (req: NextRequest, ctx: C) => Promise<Response> {
  return async (req, ctx) => {
    const started = Date.now();
    const log: ApiCallContext = { summary: "" };
    let res: Response;
    try {
      authenticate(req);
      res = await handler(req, ctx, log);
    } catch (e) {
      res = errorResponse(e);
      if (!log.summary) log.summary = e instanceof Error ? e.message : "error";
    }
    await recordRequest(req, res.status, Date.now() - started, log.summary).catch(() => {});
    return res;
  };
}

function authenticate(req: NextRequest) {
  const expected = getCloudflareContext().env.EHR_API_KEY;
  if (!expected) {
    throw new ApiError(503, "not_configured", "EHR_API_KEY is not configured on the server.");
  }
  const auth = req.headers.get("authorization");
  const provided =
    req.headers.get("x-api-key") ??
    (auth?.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : null);
  if (!provided) throw new ApiError(401, "unauthorized", "Missing API key (x-api-key header).");
  if (!timingSafeEqual(provided, expected)) {
    throw new ApiError(401, "unauthorized", "Invalid API key.");
  }
}

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

function errorResponse(e: unknown): Response {
  if (e instanceof ApiError) {
    return Response.json({ error: e.code, message: e.message }, { status: e.status });
  }
  if (e instanceof CaseValidationError) {
    return Response.json({ error: "invalid_request", message: e.message }, { status: 400 });
  }
  console.error("api error", e);
  return Response.json({ error: "server_error", message: "Unexpected server error." }, { status: 500 });
}

export async function readJson(req: NextRequest): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (!text.trim()) return {};
  try {
    const v = JSON.parse(text) as unknown;
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    // fall through
  }
  throw new ApiError(400, "invalid_json", "Request body must be a JSON object.");
}

export function str(v: unknown): string | undefined {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return undefined;
}

// ---------- Request log ----------

function callerOf(req: NextRequest): string {
  const explicit = req.headers.get("x-client-name");
  if (explicit) return explicit.slice(0, 80);
  const ua = req.headers.get("user-agent") ?? "";
  if (/zoom/i.test(ua)) return "Zoom";
  if (/postman/i.test(ua)) return "Postman";
  if (/curl/i.test(ua)) return "curl";
  return ua.slice(0, 60) || "unknown";
}

async function recordRequest(req: NextRequest, status: number, durationMs: number, summary: string) {
  const url = req.nextUrl;
  await db()
    .prepare(
      `INSERT INTO api_request_log (id, method, path, query, status, caller, duration_ms, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      newId("req"),
      req.method,
      url.pathname,
      url.search.slice(0, 300),
      status,
      callerOf(req),
      durationMs,
      summary.slice(0, 300),
      Date.now(),
    )
    .run();
}

interface LogRow {
  id: string;
  method: string;
  path: string;
  query: string;
  status: number;
  caller: string;
  duration_ms: number;
  summary: string;
  created_at: number;
}

export async function listApiRequests(limit = 50): Promise<ApiRequestLogEntry[]> {
  const rs = await db()
    .prepare("SELECT * FROM api_request_log ORDER BY created_at DESC LIMIT ?")
    .bind(limit)
    .all<LogRow>();
  return (rs.results ?? []).map((r) => ({
    id: r.id,
    method: r.method,
    path: r.path,
    query: r.query,
    status: r.status,
    caller: r.caller,
    durationMs: r.duration_ms,
    summary: r.summary,
    createdAt: r.created_at,
  }));
}
