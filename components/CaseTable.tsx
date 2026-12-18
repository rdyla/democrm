import Link from "next/link";
import type { Case, Patient } from "@/lib/types";
import { categoryLabel, formatRelative } from "@/lib/format";
import { ChannelTag, EmptyState, PriorityTag, StatusBadge } from "./ui";

export function CaseTable({
  cases,
  patientsById,
  showPatient = true,
  emptyText = "No cases.",
  highlightSinceMs,
}: {
  cases: Case[];
  patientsById?: Map<string, Pick<Patient, "firstName" | "lastName" | "mrn">>;
  showPatient?: boolean;
  emptyText?: string;
  /** Cases created by automation after this time get a "just created" highlight. */
  highlightSinceMs?: number;
}) {
  if (cases.length === 0) {
    return (
      <div className="card">
        <EmptyState>{emptyText}</EmptyState>
      </div>
    );
  }
  return (
    <div className="card overflow-hidden">
      <table className="w-full table-fixed text-sm">
        <colgroup>
          <col />
          {showPatient && <col className="w-40" />}
          <col className="w-24" />
          <col className="w-20" />
          <col className="w-36" />
          <col className="w-20" />
        </colgroup>
        <thead className="border-b border-border bg-background/60 text-left text-[11px] uppercase tracking-wider text-muted">
          <tr>
            <th className="px-4 py-2.5 font-medium">Case</th>
            {showPatient && <th className="px-4 py-2.5 font-medium">Patient</th>}
            <th className="px-4 py-2.5 font-medium">Status</th>
            <th className="px-4 py-2.5 font-medium">Priority</th>
            <th className="px-4 py-2.5 font-medium">Queue</th>
            <th className="px-4 py-2.5 text-right font-medium">Opened</th>
          </tr>
        </thead>
        <tbody>
          {cases.map((c) => {
            const p = c.patientId ? patientsById?.get(c.patientId) : undefined;
            const fresh =
              highlightSinceMs !== undefined &&
              c.createdAt >= highlightSinceMs &&
              (c.channel === "virtual-agent" || c.channel === "ivr");
            return (
              <tr key={c.id} className={`border-t border-border first:border-t-0 hover:bg-background/70 ${fresh ? "bg-violet-50/50" : ""}`}>
                <td className="px-4 py-3">
                  <Link href={`/cases/${c.caseNumber}`} className="group block">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="whitespace-nowrap font-mono text-xs text-muted">{c.caseNumber}</span>
                      <ChannelTag channel={c.channel} />
                      {fresh && (
                        <span className="rounded-md bg-violet-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                          New
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 line-clamp-2 font-medium group-hover:text-accent">{c.subject}</div>
                    <div className="text-xs text-muted">{categoryLabel(c.category)}</div>
                  </Link>
                </td>
                {showPatient && (
                  <td className="px-4 py-3 align-top">
                    {p ? (
                      <Link href={`/patients/${c.patientId}`} className="hover:underline">
                        <div className="truncate font-medium">
                          {p.firstName} {p.lastName}
                        </div>
                        <div className="font-mono text-[11px] text-muted">{p.mrn}</div>
                      </Link>
                    ) : (
                      <div className="text-muted">
                        <div>{c.callerName || "Unknown caller"}</div>
                        <div className="text-[11px]">No chart match</div>
                      </div>
                    )}
                  </td>
                )}
                <td className="px-4 py-3 align-top">
                  <StatusBadge status={c.status} />
                </td>
                <td className="px-4 py-3 align-top">
                  <PriorityTag priority={c.priority} />
                </td>
                <td className="px-4 py-3 align-top text-xs">
                  <div>{c.queue}</div>
                  {c.assignedTo && <div className="text-muted">{c.assignedTo}</div>}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right align-top text-xs text-muted">
                  {formatRelative(c.createdAt)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
