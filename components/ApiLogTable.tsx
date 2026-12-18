import type { ApiRequestLogEntry } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { EmptyState } from "./ui";

export function ApiLogTable({ entries }: { entries: ApiRequestLogEntry[] }) {
  if (entries.length === 0) {
    return (
      <div className="card">
        <EmptyState>No API requests yet. They appear here within seconds of a Zoom flow or Virtual Agent calling the API.</EmptyState>
      </div>
    );
  }
  return (
    <div className="card overflow-hidden">
      <table className="w-full text-xs">
        <thead className="border-b border-border bg-background/60 text-left text-[11px] uppercase tracking-wider text-muted">
          <tr>
            <th className="px-3 py-2 font-medium">Time</th>
            <th className="px-3 py-2 font-medium">Request</th>
            <th className="px-3 py-2 font-medium">Caller</th>
            <th className="px-3 py-2 font-medium">Result</th>
            <th className="px-3 py-2 text-right font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id} className="border-t border-border first:border-t-0 align-top">
              <td className="whitespace-nowrap px-3 py-2 text-muted">{formatDateTime(e.createdAt)}</td>
              <td className="max-w-[280px] px-3 py-2 font-mono">
                <span className="font-semibold">{e.method}</span> <span className="break-all">{e.path.replace("/api/v1", "")}</span>
                {e.query && <span className="break-all text-muted">{decodeURIComponent(e.query)}</span>}
              </td>
              <td className="px-3 py-2 text-muted">{e.caller}</td>
              <td className="px-3 py-2">{e.summary}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right font-mono">
                <span className={e.status < 300 ? "text-accent" : e.status < 500 ? "text-amber-700" : "text-rose-700"}>{e.status}</span>
                <span className="ml-1.5 text-muted">{e.durationMs}ms</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
