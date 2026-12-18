import Link from "next/link";
import type { CallActivity } from "@/lib/types";
import { formatPhone } from "@/lib/phone";
import { formatDuration, formatRelative } from "@/lib/format";

export function ActivityRow({
  activity,
  patientNameById,
  caseNumber,
}: {
  activity: CallActivity;
  patientNameById: Record<string, string>;
  /** Case linked to this call, if any. */
  caseNumber?: string;
}) {
  const name = activity.patientId ? patientNameById[activity.patientId] : undefined;
  const inbound = activity.direction === "inbound";
  const newCaseHref = `/cases/new?${new URLSearchParams({
    ...(activity.patientId ? { patientId: activity.patientId } : {}),
    activityId: activity.id,
  })}`;

  return (
    <div className="flex items-center gap-4 border-t border-border px-4 py-3 first:border-t-0">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm ${
          inbound ? "bg-brand-tint text-accent" : "bg-sky-50 text-sky-700"
        }`}
        title={activity.direction}
        aria-label={activity.direction}
      >
        {inbound ? "↙" : "↗"}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">
          {name ? (
            <Link href={`/patients/${activity.patientId}`} className="hover:underline">
              {name}
            </Link>
          ) : (
            <span className="text-muted">Unmatched caller</span>
          )}{" "}
          <span className="font-mono text-xs font-normal text-muted">{formatPhone(activity.phoneNumber)}</span>
        </div>
        {activity.notes && <div className="mt-0.5 truncate text-xs text-muted">{activity.notes}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {caseNumber ? (
          <Link href={`/cases/${caseNumber}`} className="font-mono text-xs text-accent hover:underline">
            {caseNumber}
          </Link>
        ) : (
          <Link href={newCaseHref} className="text-xs text-muted hover:text-accent hover:underline">
            + Case
          </Link>
        )}
        <div className="flex w-28 flex-col items-end text-xs text-muted">
          <div>{formatRelative(activity.startedAt)}</div>
          <div className="flex items-center gap-2">
            {activity.durationSeconds != null && activity.durationSeconds > 0 && (
              <span className="tabular-nums">{formatDuration(activity.durationSeconds)}</span>
            )}
            {activity.disposition && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-600">
                {activity.disposition}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
