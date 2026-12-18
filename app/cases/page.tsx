import Link from "next/link";
import type { Metadata } from "next";
import { listCases, type CaseFilter } from "@/lib/cases";
import { listPatients } from "@/lib/patients";
import { CASE_CATEGORIES, CASE_PRIORITIES, CASE_QUEUES, CASE_STATUSES, type CaseStatus } from "@/lib/types";
import { categoryLabel, requestTime } from "@/lib/format";
import { CaseTable } from "@/components/CaseTable";
import { AutoRefresh } from "@/components/AutoRefresh";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cases" };

const VIEWS = [
  { key: "open", label: "Open" },
  { key: "escalated", label: "Escalated" },
  { key: "resolved", label: "Resolved" },
  { key: "all", label: "All" },
] as const;

export default async function CasesPage(props: PageProps<"/cases">) {
  const sp = await props.searchParams;
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const view = get("view") || "open";
  const filter: CaseFilter = {
    status:
      view === "open" ? "open-any" : view === "all" ? "all" : (CASE_STATUSES as readonly string[]).includes(view) ? (view as CaseStatus) : "open-any",
    queue: get("queue") || undefined,
    priority: get("priority") || undefined,
    category: get("category") || undefined,
    automated: get("channel") === "automated",
    query: get("q") || undefined,
    limit: 200,
  };
  const [cases, patients] = await Promise.all([listCases(filter), listPatients()]);
  const patientsById = new Map(patients.map((p) => [p.id, p]));

  const tabHref = (key: string) => {
    const params = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string"));
    params.set("view", key);
    return `/cases?${params}`;
  };
  const anyFilter = filter.queue || filter.priority || filter.category || filter.automated || filter.query;

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <AutoRefresh seconds={15} />
      <PageHeader
        title="Cases"
        subtitle={`${cases.length} case${cases.length === 1 ? "" : "s"}`}
        actions={
          <Link href="/cases/new" className="btn-primary">
            + New case
          </Link>
        }
      />

      <nav className="mb-4 flex gap-1 border-b border-border" aria-label="Case views">
        {VIEWS.map((v) => (
          <Link
            key={v.key}
            href={tabHref(v.key)}
            aria-current={view === v.key ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              view === v.key ? "border-brand font-medium text-brand-dark" : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            {v.label}
          </Link>
        ))}
      </nav>

      <form className="mb-4 flex flex-wrap items-end gap-2" role="search">
        <input type="hidden" name="view" value={view} />
        <input name="q" defaultValue={get("q")} placeholder="Case #, subject, patient or MRN…" className="input w-64" aria-label="Search cases" />
        <FilterSelect name="queue" value={get("queue")} label="All queues" options={CASE_QUEUES.map((q) => [q, q])} />
        <FilterSelect name="priority" value={get("priority")} label="Any priority" options={CASE_PRIORITIES.map((p) => [p, p[0].toUpperCase() + p.slice(1)])} />
        <FilterSelect name="category" value={get("category")} label="Any category" options={CASE_CATEGORIES.map((c) => [c, categoryLabel(c)])} />
        <FilterSelect name="channel" value={get("channel")} label="Any channel" options={[["automated", "Automation (VA / IVR)"]]} />
        <button className="btn-secondary" type="submit">
          Apply
        </button>
        {anyFilter && (
          <Link href={`/cases?view=${view}`} className="px-2 py-2 text-xs text-muted hover:underline">
            Clear
          </Link>
        )}
      </form>

      <CaseTable cases={cases} patientsById={patientsById} highlightSinceMs={requestTime() - 30 * 60_000} emptyText="No cases match these filters." />
    </div>
  );
}

function FilterSelect({ name, value, label, options }: { name: string; value: string; label: string; options: [string, string][] }) {
  return (
    <select name={name} defaultValue={value} className="input w-auto" aria-label={label}>
      <option value="">{label}</option>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}
