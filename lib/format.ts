import type { CaseCategory, CasePriority, CaseStatus } from "./types";

export function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function ageFromDob(dob: string, now = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age--;
  return age;
}

/** Accepts YYYY-MM-DD, MM/DD/YYYY, M/D/YYYY, MMDDYYYY. Returns YYYY-MM-DD or null. */
export function normalizeDob(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = input.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return iso(m[1], m[2], m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return iso(m[3], m[1], m[2]);
  m = /^(\d{2})(\d{2})(\d{4})$/.exec(s);
  if (m) return iso(m[3], m[1], m[2]);
  return null;
}

function iso(y: string, m: string, d: string): string | null {
  const mm = Number(m);
  const dd = Number(d);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  return `${y}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

export function formatDob(dob: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  return m ? `${m[2]}/${m[3]}/${m[1]}` : dob;
}

export function formatRelative(ms: number | null | undefined): string {
  if (ms == null) return "—";
  const diff = Date.now() - ms;
  const future = diff < 0;
  const abs = Math.abs(diff);
  const min = Math.floor(abs / 60000);
  let s: string;
  if (min < 1) return future ? "in a moment" : "just now";
  if (min < 60) s = `${min}m`;
  else if (min < 60 * 24) s = `${Math.floor(min / 60)}h`;
  else if (min < 60 * 24 * 14) s = `${Math.floor(min / 1440)}d`;
  else return formatDate(ms);
  return future ? `in ${s}` : `${s} ago`;
}

export function formatDate(ms: number | null | undefined): string {
  if (ms == null) return "—";
  return new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(ms: number | null | undefined): string {
  if (ms == null) return "—";
  return new Date(ms).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function titleCase(slug: string): string {
  return slug
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

export const CATEGORY_LABELS: Record<CaseCategory, string> = {
  "prescription-status": "Prescription status",
  "refill-request": "Refill request",
  "order-shipping": "Order & shipping",
  "visit-scheduling": "Visit scheduling",
  "side-effects": "Side effects / clinical",
  billing: "Billing & payments",
  "account-access": "Account access",
  cancellation: "Cancellation",
  general: "General inquiry",
};

export function categoryLabel(c: string): string {
  return (CATEGORY_LABELS as Record<string, string>)[c] ?? titleCase(c);
}

export const STATUS_STYLES: Record<CaseStatus, string> = {
  new: "bg-sky-50 text-sky-700 ring-sky-200",
  open: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  pending: "bg-amber-50 text-amber-800 ring-amber-200",
  escalated: "bg-rose-50 text-rose-700 ring-rose-200",
  resolved: "bg-slate-100 text-slate-600 ring-slate-200",
  closed: "bg-slate-100 text-slate-500 ring-slate-200",
};

export const PRIORITY_STYLES: Record<CasePriority, string> = {
  low: "text-slate-500",
  normal: "text-slate-700",
  high: "text-amber-700",
  urgent: "text-rose-700 font-semibold",
};

export const CHANNEL_LABELS: Record<string, string> = {
  phone: "Phone",
  "virtual-agent": "Virtual Agent",
  ivr: "IVR",
  chat: "Chat",
  sms: "SMS",
  email: "Email",
  portal: "Patient portal",
};

export function channelLabel(c: string): string {
  return CHANNEL_LABELS[c] ?? titleCase(c);
}

export function initials(first: string, last: string): string {
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

export function avatarColor(id: string): string {
  const palette = [
    "bg-emerald-600",
    "bg-teal-600",
    "bg-sky-600",
    "bg-indigo-500",
    "bg-violet-500",
    "bg-rose-500",
    "bg-amber-600",
    "bg-cyan-700",
  ];
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return palette[hash % palette.length];
}

/**
 * Request-time clock for server components. Pages are force-dynamic, so this
 * is read once per request; using one value keeps a page's "since" cut-offs
 * consistent.
 */
export function requestTime(): number {
  return Date.now();
}
