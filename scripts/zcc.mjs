#!/usr/bin/env node
// Minimal Zoom Contact Center API client for managing the demo tenant
// (flows, queues, …) from the command line.
//
// Credentials come ONLY from the environment, normally injected by 1Password:
//   op run --env-file=.env.zoom -- node scripts/zcc.mjs GET /contact_center/queues
// (or: npm run zcc -- GET /contact_center/queues)
//
// Needs: ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET (Server-to-Server OAuth app).
// The access token and secret are never printed.
//
// Usage:
//   node scripts/zcc.mjs <METHOD> <path> [json-body | @file.json]
//   node scripts/zcc.mjs GET  /contact_center/queues?page_size=100
//   node scripts/zcc.mjs PATCH /contact_center/queues/<queueId> '{"queue_description":"…"}'
//   node scripts/zcc.mjs GET  --all /contact_center/flows        # follow next_page_token

import { readFileSync } from "node:fs";

const API = "https://api.zoom.us/v2";

function die(msg, code = 1) {
  console.error(msg);
  process.exit(code);
}

const args = process.argv.slice(2);
const all = args.includes("--all");
const [methodArg, pathArg, bodyArg] = args.filter((a) => a !== "--all");
if (!methodArg || !pathArg) {
  die("usage: zcc.mjs <GET|POST|PATCH|PUT|DELETE> <path> [json | @file] [--all]");
}
const method = methodArg.toUpperCase();
const path = pathArg.startsWith("/") ? pathArg : `/${pathArg}`;

const { ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET } = process.env;
if (!ZOOM_ACCOUNT_ID || !ZOOM_CLIENT_ID || !ZOOM_CLIENT_SECRET) {
  die(
    "Missing ZOOM_ACCOUNT_ID / ZOOM_CLIENT_ID / ZOOM_CLIENT_SECRET.\n" +
      "Run through 1Password: op run --env-file=.env.zoom -- node scripts/zcc.mjs …",
  );
}

let body;
if (bodyArg) {
  const raw = bodyArg.startsWith("@") ? readFileSync(bodyArg.slice(1), "utf8") : bodyArg;
  try {
    body = JSON.stringify(JSON.parse(raw));
  } catch {
    die("Body must be valid JSON (inline or @file.json).");
  }
}

async function token() {
  const basic = Buffer.from(`${ZOOM_CLIENT_ID}:${ZOOM_CLIENT_SECRET}`).toString("base64");
  const r = await fetch(
    `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(ZOOM_ACCOUNT_ID)}`,
    { method: "POST", headers: { authorization: `Basic ${basic}` } },
  );
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    die(`Token request failed (${r.status}): ${j.reason ?? j.error ?? "unknown error"}`);
  }
  return { access: j.access_token, scopes: String(j.scope ?? "").split(" ").filter(Boolean) };
}

async function call(access, url) {
  const r = await fetch(url, {
    method,
    headers: {
      authorization: `Bearer ${access}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body,
  });
  const text = await r.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: r.status, json };
}

const { access, scopes } = await token();

if (path === "/_scopes") {
  // Pseudo-endpoint: list the scopes granted to the S2S app.
  console.log(JSON.stringify({ scopes }, null, 2));
  process.exit(0);
}

let url = `${API}${path}`;
let res = await call(access, url);
if (all && method === "GET" && res.status === 200 && res.json && typeof res.json === "object") {
  // Merge paginated results: concatenate every array field across pages.
  const merged = { ...res.json };
  let next = res.json.next_page_token;
  while (next) {
    const u = new URL(url);
    u.searchParams.set("next_page_token", next);
    const page = await call(access, u.toString());
    if (page.status !== 200) break;
    for (const [k, v] of Object.entries(page.json)) {
      if (Array.isArray(v) && Array.isArray(merged[k])) merged[k] = merged[k].concat(v);
    }
    next = page.json.next_page_token;
  }
  delete merged.next_page_token;
  res = { status: 200, json: merged };
}

console.error(`${method} ${path} → ${res.status}`);
console.log(typeof res.json === "string" ? res.json : JSON.stringify(res.json, null, 2));
process.exit(res.status >= 400 ? 2 : 0);
