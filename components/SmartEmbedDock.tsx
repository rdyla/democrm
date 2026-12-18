"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const ZOOM_EMBED_BASE = process.env.NEXT_PUBLIC_ZOOM_EMBED_URL ?? "https://zoom.us/cci/callbar/crm/";
const ZOOM_ORIGIN = "https://zoom.us";
// Entity name echoed back by the embed on write-back (objectRecord / user.entity).
const ENTITY_TYPE = "Contact";

interface ZoomMessage {
  type: string;
  data?: unknown;
}

interface LogEntry {
  ts: number;
  type: string;
  data: unknown;
  direction: "in" | "out";
}

interface DialDetail {
  phoneNumber: string;
  patientId: string;
  name?: string;
  email?: string;
}

interface PatientMatch {
  patientId: string;
  name: string;
  mrn: string;
  phone: string;
  email: string;
  dateOfBirth: string;
  openCaseCount: number;
}

interface WrapUp {
  activityId: string;
  patientId: string | null;
  phone: string;
  linkedCases: string[];
}

declare global {
  interface WindowEventMap {
    "ehr:dial": CustomEvent<DialDetail>;
  }
}

interface Ctx {
  router: ReturnType<typeof useRouter>;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  onWrapUp: (w: WrapUp) => void;
  logOut: (m: ZoomMessage) => void;
}

export function SmartEmbedDock() {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const router = useRouter();
  const [debugOpen, setDebugOpen] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [src, setSrc] = useState<string | null>(null);
  const [wrapUp, setWrapUp] = useState<WrapUp | null>(null);

  useEffect(() => {
    // Derive ?origin= from the parent's actual location (client-only) so the
    // same code works on localhost, workers.dev, and a custom domain.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSrc(`${ZOOM_EMBED_BASE}?origin=${encodeURIComponent(window.location.origin)}`);
  }, []);

  useEffect(() => {
    const push = (entry: LogEntry) => setLog((prev) => [entry, ...prev].slice(0, 80));
    const ctx: Ctx = {
      router,
      iframeRef,
      onWrapUp: (w) => setWrapUp((prev) => (prev?.activityId === w.activityId && w.linkedCases.length === 0 ? prev : w)),
      logOut: (m) => push({ ts: Date.now(), type: m.type, data: m.data, direction: "out" }),
    };

    function onMessage(e: MessageEvent) {
      // Never trust a postMessage from anything other than the Zoom embed.
      if (e.origin !== ZOOM_ORIGIN) return;
      const msg = e.data as ZoomMessage | undefined;
      if (!msg || typeof msg.type !== "string") return;
      push({ ts: Date.now(), type: msg.type, data: msg.data, direction: "in" });
      handleEmbedMessage(msg, ctx);
    }

    function onDial(e: Event) {
      const detail = (e as CustomEvent<DialDetail>).detail;
      if (!detail?.phoneNumber) return;
      // Host-initiated click-to-dial: the wire name is exactly `onclicktoact`.
      const message: ZoomMessage = {
        type: "onclicktoact",
        data: {
          id: detail.patientId,
          name: detail.name ?? "",
          phone: detail.phoneNumber,
          email: detail.email ?? "",
          userEntity: ENTITY_TYPE,
        },
      };
      postToEmbed(iframeRef.current, message);
      ctx.logOut(message);
    }

    window.addEventListener("message", onMessage);
    window.addEventListener("ehr:dial", onDial);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("ehr:dial", onDial);
    };
  }, [router]);

  return (
    <aside className="flex h-screen flex-col border-l border-border bg-surface">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2 w-2 rounded-full bg-brand" />
          <span className="text-sm font-semibold">Zoom Contact Center</span>
        </div>
        <button
          type="button"
          onClick={() => setDebugOpen((v) => !v)}
          className="rounded-md border border-border px-2 py-1 text-[10px] uppercase tracking-wider text-muted hover:bg-background"
        >
          {debugOpen ? "Hide log" : "Event log"}
        </button>
      </div>

      {wrapUp && <WrapUpCard wrapUp={wrapUp} onDismiss={() => setWrapUp(null)} />}

      <div className="relative flex-1 overflow-hidden bg-slate-950">
        {src && (
          <iframe
            ref={iframeRef}
            id="zoom-embeddable-phone-iframe"
            src={src}
            title="Zoom Contact Center Smart Embed"
            onLoad={() => setReady(true)}
            sandbox="allow-forms allow-popups allow-popups-to-escape-sandbox allow-scripts allow-same-origin allow-downloads"
            allow=";autoplay;microphone;camera;display-capture;midi;encrypted-media;clipboard-write;"
            className="h-full w-full border-0"
          />
        )}
        {!ready && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-900/80 text-xs text-slate-300">
            Loading Zoom Contact Center…
          </div>
        )}
      </div>

      {debugOpen && (
        <div className="max-h-80 overflow-y-auto border-t border-border bg-slate-950 p-3 font-mono text-[10px] text-slate-200">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-slate-400">postMessage log (origin {ZOOM_ORIGIN})</span>
            <button
              type="button"
              onClick={() => setLog([])}
              className="rounded border border-slate-700 px-2 py-0.5 text-slate-300 hover:bg-slate-800"
            >
              clear
            </button>
          </div>
          {log.length === 0 ? (
            <div className="text-slate-500">No events yet. Sign in to the embed, then place a call.</div>
          ) : (
            log.map((entry, i) => (
              <div key={i} className="mb-1 break-all">
                <span className={entry.direction === "in" ? "text-emerald-400" : "text-amber-400"}>
                  {entry.direction === "in" ? "←" : "→"} {entry.type}
                </span>{" "}
                <span className="text-slate-500">{new Date(entry.ts).toLocaleTimeString()}</span>
                <pre className="mt-0.5 whitespace-pre-wrap text-slate-300">{safeStringify(entry.data)}</pre>
              </div>
            ))
          )}
        </div>
      )}
    </aside>
  );
}

function WrapUpCard({ wrapUp, onDismiss }: { wrapUp: WrapUp; onDismiss: () => void }) {
  const newCaseHref = `/cases/new?${new URLSearchParams({
    activityId: wrapUp.activityId,
    ...(wrapUp.patientId ? { patientId: wrapUp.patientId } : {}),
  })}`;
  return (
    <div className="border-b border-emerald-200 bg-brand-tint px-4 py-3">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-brand-dark">Call wrap-up</div>
          <div className="text-[11px] text-muted">Call logged to the chart{wrapUp.phone ? ` · ${wrapUp.phone}` : ""}.</div>
        </div>
        <button type="button" onClick={onDismiss} className="text-xs text-muted hover:text-foreground" aria-label="Dismiss wrap-up">
          ✕
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {wrapUp.linkedCases.map((n) => (
          <Link key={n} href={`/cases/${n}`} className="btn-secondary px-2.5 py-1 text-xs">
            Open {n}
          </Link>
        ))}
        <Link href={newCaseHref} className="btn-primary px-2.5 py-1 text-xs">
          + Create case from call
        </Link>
      </div>
    </div>
  );
}

function postToEmbed(iframe: HTMLIFrameElement | null, message: ZoomMessage) {
  if (!iframe?.contentWindow) return;
  iframe.contentWindow.postMessage(message, ZOOM_ORIGIN);
}

function reply(ctx: Ctx, message: ZoomMessage) {
  postToEmbed(ctx.iframeRef.current, message);
  ctx.logOut(message);
}

function safeStringify(v: unknown): string {
  try {
    return JSON.stringify(v, null, 2);
  } catch {
    return String(v);
  }
}

function handleEmbedMessage(msg: ZoomMessage, ctx: Ctx) {
  switch (msg.type) {
    case "zcc-init-config-request":
      reply(ctx, { type: "zcc-init-config-response", data: { phone: { screenPopEvent: "RINGING" } } });
      return;

    case "zcc-contact-search-event": {
      // Agent typed in the embed's search box: reply with a single best match (or {}).
      const query = extractQuery(msg.data);
      if (query) void respondContactSearch(query, ctx);
      return;
    }

    case "zcc-incomingPhone-request": {
      // Inbound engagement: reply with an ARRAY of matches. Households often
      // share a number, so the agent may get a pick list; their choice comes
      // back as `zcc-screen-pop`.
      const phone = extractIncomingPhone(msg.data);
      if (phone) void respondIncomingPhone(phone, ctx);
      return;
    }

    case "zcc-screen-pop": {
      const id = extractId(msg.data);
      if (id) ctx.router.push(`/patients/${id}?via=screenpop`);
      return;
    }

    case "zcc-call-ringing":
    case "zcc-call-connected": {
      const phone = extractPhone(msg.data);
      if (phone) void phoneScreenPop(phone, ctx);
      return;
    }

    case "zcc-call-ended":
    case "zcc-phone-call-log":
    case "zcc-call-recording":
    case "zcc-engagement-log-url":
      void writeBackActivity(msg, ctx);
      return;
  }
}

function asRecord(data: unknown): Record<string, unknown> | null {
  return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
}

function extractQuery(data: unknown): string | null {
  const q = asRecord(data)?.query;
  return typeof q === "string" && q.length > 0 ? q : extractPhone(data);
}

function extractId(data: unknown): string | null {
  const v = asRecord(data)?.id;
  return typeof v === "string" && v.length > 0 ? v : null;
}

function extractIncomingPhone(data: unknown): string | null {
  const v = asRecord(data)?.incomingPhoneNumber;
  return typeof v === "string" && v.length > 0 ? v : extractPhone(data);
}

function extractPhone(data: unknown): string | null {
  const d = asRecord(data);
  if (!d) return null;
  for (const key of ["from", "phoneNumber", "phone", "to", "callerNumber", "number"]) {
    const v = d[key];
    if (typeof v === "string" && v.length > 0) return v;
  }
  return null;
}

async function lookupPatients(phone: string): Promise<PatientMatch[]> {
  try {
    const r = await fetch(`/api/patients/lookup?phone=${encodeURIComponent(phone)}`);
    if (!r.ok) return [];
    const body = (await r.json()) as { matches?: PatientMatch[] };
    return body.matches ?? [];
  } catch {
    return [];
  }
}

function toEmbedRecord(m: PatientMatch, fallbackPhone: string) {
  return {
    id: m.patientId,
    name: `${m.name} · ${m.mrn}`,
    phone: m.phone || fallbackPhone,
    email: m.email,
    entity: ENTITY_TYPE,
  };
}

async function respondContactSearch(query: string, ctx: Ctx) {
  const matches = await lookupPatients(query);
  reply(ctx, {
    type: "zcc-contact-search-response",
    data: matches[0] ? toEmbedRecord(matches[0], query) : {},
  });
}

async function respondIncomingPhone(phone: string, ctx: Ctx) {
  const matches = await lookupPatients(phone);
  reply(ctx, {
    type: "zcc-incomingPhone-response",
    data: matches.map((m) => toEmbedRecord(m, phone)),
  });
}

async function phoneScreenPop(phone: string, ctx: Ctx) {
  const matches = await lookupPatients(phone);
  if (matches.length === 1) {
    ctx.router.push(`/patients/${matches[0].patientId}?via=screenpop`);
  } else if (matches.length > 1) {
    // Shared number: show every patient on it so the agent can verify DOB.
    ctx.router.push(`/patients?q=${encodeURIComponent(phone)}`);
  }
}

async function writeBackActivity(msg: ZoomMessage, ctx: Ctx) {
  try {
    const r = await fetch("/api/activity", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ source: msg.type, payload: msg.data }),
    });
    if (!r.ok) return;
    const body = (await r.json()) as {
      activity?: { id: string; patientId: string | null; phoneNumber: string };
      linkedCases?: string[];
    };
    if (body.activity && (msg.type === "zcc-call-ended" || msg.type === "zcc-phone-call-log")) {
      ctx.onWrapUp({
        activityId: body.activity.id,
        patientId: body.activity.patientId,
        phone: body.activity.phoneNumber === "unknown" ? "" : body.activity.phoneNumber,
        linkedCases: body.linkedCases ?? [],
      });
    }
    ctx.router.refresh();
  } catch {
    // ignore — UI continues
  }
}
