import Link from "next/link";
import type { CasePriority, CaseStatus } from "@/lib/types";
import {
  PRIORITY_STYLES,
  STATUS_STYLES,
  avatarColor,
  channelLabel,
  initials,
  titleCase,
} from "@/lib/format";

export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex items-start justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs text-muted">{eyebrow}</div>}
        <h1 className="text-[22px] font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export function StatusBadge({ status }: { status: CaseStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ring-1 ring-inset ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

export function PriorityTag({ priority }: { priority: CasePriority }) {
  const dot: Record<CasePriority, string> = {
    low: "bg-slate-300",
    normal: "bg-slate-400",
    high: "bg-amber-500",
    urgent: "bg-rose-600",
  };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs capitalize ${PRIORITY_STYLES[priority]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot[priority]}`} aria-hidden />
      {priority}
    </span>
  );
}

export function ChannelTag({ channel }: { channel: string }) {
  const automated = channel === "virtual-agent" || channel === "ivr";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
        automated ? "bg-violet-50 text-violet-700" : "bg-slate-100 text-slate-600"
      }`}
    >
      {automated && <span aria-hidden>✦</span>}
      {channelLabel(channel)}
    </span>
  );
}

export function Pill({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "green" | "amber" | "rose" | "sky" | "violet" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-brand-tint text-brand-dark ring-1 ring-inset ring-emerald-200",
    amber: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200",
    rose: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200",
    sky: "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200",
    violet: "bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200",
  };
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>{children}</span>;
}

export function StatCard({
  label,
  value,
  hint,
  tone,
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "rose" | "violet";
  href?: string;
}) {
  const body = (
    <>
      <div className="section-title">{label}</div>
      <div
        className={`mt-1.5 text-[26px] font-semibold tabular-nums tracking-tight ${
          tone === "rose" ? "text-rose-700" : tone === "violet" ? "text-violet-700" : ""
        }`}
      >
        {value}
      </div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </>
  );
  return href ? (
    <Link href={href} className="card block p-4 transition-colors hover:border-accent/40">
      {body}
    </Link>
  ) : (
    <div className="card p-4">{body}</div>
  );
}

export function Avatar({ id, first, last, size = "md" }: { id: string; first: string; last: string; size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "h-8 w-8 text-[11px]", md: "h-9 w-9 text-xs", lg: "h-14 w-14 text-lg" };
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${sizes[size]} ${avatarColor(id)}`}
      aria-hidden
    >
      {initials(first, last)}
    </div>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-10 text-center text-sm text-muted">{children}</div>;
}

export function SectionHeader({ title, action }: { title: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between">
      <h2 className="section-title">{title}</h2>
      {action}
    </div>
  );
}

export function rxStatusTone(status: string): "slate" | "green" | "amber" | "rose" | "sky" {
  switch (status) {
    case "active":
    case "approved":
      return "green";
    case "pending-review":
      return "sky";
    case "on-hold":
      return "amber";
    case "denied":
      return "rose";
    default:
      return "slate";
  }
}

export function fulfillmentTone(status: string): "slate" | "green" | "amber" | "rose" | "sky" {
  switch (status) {
    case "delivered":
    case "picked-up":
      return "green";
    case "shipped":
    case "processing":
    case "ready-for-pickup":
      return "sky";
    case "delayed":
      return "rose";
    default:
      return "slate";
  }
}

export { titleCase };
