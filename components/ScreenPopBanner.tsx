import Link from "next/link";
import type { Case } from "@/lib/types";
import { channelLabel, formatRelative } from "@/lib/format";

/** Shown when the chart was opened by a Zoom screen pop. Surfaces any case automation just opened. */
export function ScreenPopBanner({ recentAutomatedCase }: { recentAutomatedCase?: Case }) {
  return (
    <div className="mb-5 overflow-hidden rounded-xl border border-emerald-200 bg-brand-tint">
      <div className="flex items-center gap-3 px-4 py-3 text-sm text-brand-dark">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-60" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand" />
        </span>
        <span>
          <strong>Screen pop</strong> — inbound Zoom Contact Center call matched to this patient.
        </span>
      </div>
      {recentAutomatedCase && (
        <Link
          href={`/cases/${recentAutomatedCase.caseNumber}`}
          className="flex items-center justify-between gap-3 border-t border-emerald-200 bg-white/70 px-4 py-2.5 text-sm hover:bg-white"
        >
          <span>
            <span className="font-medium text-violet-700">✦ {channelLabel(recentAutomatedCase.channel)}</span> opened{" "}
            <span className="font-mono">{recentAutomatedCase.caseNumber}</span> {formatRelative(recentAutomatedCase.createdAt)}:{" "}
            <span className="font-medium">{recentAutomatedCase.subject}</span>
          </span>
          <span className="shrink-0 text-xs text-accent">Open case →</span>
        </Link>
      )}
    </div>
  );
}
