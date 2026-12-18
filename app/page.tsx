import Link from "next/link";
import { caseCounts, listCases } from "@/lib/cases";
import { countCallsInLast24h, listRecentActivity } from "@/lib/calls";
import { countPatients, listPatients, fullName } from "@/lib/patients";
import { countUpcomingVisits } from "@/lib/clinical";
import { listApiRequests } from "@/lib/api";
import { resetDemoDataAction } from "@/lib/actions";
import { formatRelative, requestTime } from "@/lib/format";
import { CASE_QUEUES } from "@/lib/types";
import { ActivityRow } from "@/components/ActivityRow";
import { CaseTable } from "@/components/CaseTable";
import { AutoRefresh } from "@/components/AutoRefresh";
import { PageHeader, SectionHeader, StatCard } from "@/components/ui";
import { BRAND } from "@/lib/brand";

export const dynamic = "force-dynamic";

export default async function Overview() {
  let patientCount: number;
  try {
    patientCount = await countPatients();
  } catch {
    return <SetupNeeded />;
  }
  if (patientCount === 0) return <EmptyDatabase />;

  const [counts, queue, patients, calls, callsToday, upcomingVisits, apiCalls] = await Promise.all([
    caseCounts(),
    listCases({ status: "open-any", limit: 8 }),
    listPatients(),
    listRecentActivity(6),
    countCallsInLast24h(),
    countUpcomingVisits(),
    listApiRequests(6),
  ]);
  const patientsById = new Map(patients.map((p) => [p.id, p]));
  const nameById = Object.fromEntries(patients.map((p) => [p.id, fullName(p)]));
  const maxQueue = Math.max(1, ...Object.values(counts.byQueue));

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <AutoRefresh seconds={15} />
      <PageHeader
        title="Overview"
        subtitle={`${BRAND.tagline} — live view of cases, calls and integration traffic.`}
        actions={
          <Link href="/cases/new" className="btn-primary">
            + New case
          </Link>
        }
      />

      <section className="mb-8 grid grid-cols-4 gap-4">
        <StatCard label="Open cases" value={counts.open} hint={`${counts.escalated} escalated`} href="/cases" />
        <StatCard label="Urgent" value={counts.urgent} tone={counts.urgent ? "rose" : undefined} hint="Needs action now" href="/cases?priority=urgent" />
        <StatCard
          label="Opened by automation"
          value={counts.automatedToday}
          tone="violet"
          hint={`of ${counts.createdToday} new cases · last 24h`}
          href="/cases?channel=automated"
        />
        <StatCard label="Calls · 24h" value={callsToday} hint={`${upcomingVisits} visits upcoming`} href="/activity" />
      </section>

      <div className="mb-8 grid grid-cols-2 gap-6">
          <section>
            <SectionHeader title="Open by queue" />
            <div className="card space-y-3 p-4">
              {CASE_QUEUES.map((q) => {
                const n = counts.byQueue[q] ?? 0;
                return (
                  <Link key={q} href={`/cases?queue=${encodeURIComponent(q)}`} className="block group">
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="group-hover:text-accent">{q}</span>
                      <span className="tabular-nums text-muted">{n}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-background">
                      <div className="h-full rounded-full bg-brand" style={{ width: `${(n / maxQueue) * 100}%` }} />
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          <section>
            <SectionHeader
              title="Integration traffic"
              action={
                <Link href="/integrations" className="text-xs text-accent hover:underline">
                  Details →
                </Link>
              }
            />
            <div className="card overflow-hidden">
              {apiCalls.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-muted">
                  No API calls yet. Point a Zoom flow or Virtual Agent at <span className="font-mono">/api/v1</span>.
                </div>
              ) : (
                <ul>
                  {apiCalls.map((r) => (
                    <li key={r.id} className="border-t border-border px-3 py-2 text-xs first:border-t-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono">
                          <span className={r.status < 400 ? "text-accent" : "text-rose-600"}>{r.method}</span>{" "}
                          {r.path.replace("/api/v1", "")}
                        </span>
                        <span className="shrink-0 text-muted">{formatRelative(r.createdAt)}</span>
                      </div>
                      {r.summary && <div className="truncate text-muted">{r.summary}</div>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
      </div>

      <section>
          <SectionHeader
            title="Priority queue"
            action={
              <Link href="/cases" className="text-xs text-accent hover:underline">
                All cases →
              </Link>
            }
          />
          <CaseTable cases={queue} patientsById={patientsById} highlightSinceMs={requestTime() - 30 * 60_000} emptyText="No open cases." />
      </section>

      <section className="mt-8">
        <SectionHeader
          title="Recent calls"
          action={
            <Link href="/activity" className="text-xs text-accent hover:underline">
              Call log →
            </Link>
          }
        />
        <div className="card overflow-hidden">
          {calls.map((a) => (
            <ActivityRow key={a.id} activity={a} patientNameById={nameById} />
          ))}
        </div>
      </section>
    </div>
  );
}

function EmptyDatabase() {
  return (
    <div className="mx-auto max-w-xl px-8 py-24 text-center">
      <h1 className="text-xl font-semibold">No patient data yet</h1>
      <p className="mt-2 text-sm text-muted">
        Load the fictional {BRAND.name} demo data set: 16 patients with prescriptions, telehealth visits, cases and call
        history.
      </p>
      <form action={resetDemoDataAction} className="mt-6">
        <button type="submit" className="btn-primary">
          Load demo data
        </button>
      </form>
    </div>
  );
}

function SetupNeeded() {
  return (
    <div className="mx-auto max-w-xl px-8 py-24">
      <h1 className="text-xl font-semibold">Database not initialized</h1>
      <p className="mt-2 text-sm text-muted">Apply the D1 migrations, then reload:</p>
      <pre className="mt-4 rounded-lg bg-brand-dark p-4 font-mono text-xs text-emerald-100">npm run d1:migrate:local</pre>
    </div>
  );
}
