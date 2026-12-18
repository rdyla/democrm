import Link from "next/link";
import type { Metadata } from "next";
import { listPatients, searchPatients } from "@/lib/patients";
import { listCases } from "@/lib/cases";
import { formatPhone } from "@/lib/phone";
import { ageFromDob, formatDob } from "@/lib/format";
import { Avatar, EmptyState, PageHeader, Pill } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Patients" };

export default async function PatientsPage(props: PageProps<"/patients">) {
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const [patients, openCases] = await Promise.all([
    q ? searchPatients(q, 100) : listPatients(),
    listCases({ status: "open-any", limit: 500 }),
  ]);
  const openByPatient = new Map<string, number>();
  for (const c of openCases) if (c.patientId) openByPatient.set(c.patientId, (openByPatient.get(c.patientId) ?? 0) + 1);

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        title="Patients"
        subtitle={q ? `${patients.length} match${patients.length === 1 ? "" : "es"} for “${q}”` : `${patients.length} patients`}
        actions={
          <Link href="/patients/new" className="btn-primary">
            + New patient
          </Link>
        }
      />

      <form className="mb-4" role="search">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search by name, MRN, phone, email or DOB (MM/DD/YYYY)…"
          className="input max-w-lg"
          aria-label="Search patients"
        />
      </form>

      <div className="card overflow-hidden">
        {patients.length === 0 ? (
          <EmptyState>No patients match.</EmptyState>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-background/60 text-left text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Patient</th>
                <th className="px-4 py-2.5 font-medium">DOB</th>
                <th className="px-4 py-2.5 font-medium">Phone</th>
                <th className="px-4 py-2.5 font-medium">Provider</th>
                <th className="px-4 py-2.5 text-right font-medium">Open cases</th>
              </tr>
            </thead>
            <tbody>
              {patients.map((p) => {
                const open = openByPatient.get(p.id) ?? 0;
                return (
                  <tr key={p.id} className="border-t border-border first:border-t-0 hover:bg-background/70">
                    <td className="px-4 py-2.5">
                      <Link href={`/patients/${p.id}`} className="flex items-center gap-3">
                        <Avatar id={p.id} first={p.firstName} last={p.lastName} size="sm" />
                        <div>
                          <div className="font-medium">
                            {p.lastName}, {p.firstName}
                            {p.preferredName && <span className="font-normal text-muted"> “{p.preferredName}”</span>}
                          </div>
                          <div className="font-mono text-[11px] text-muted">{p.mrn}</div>
                        </div>
                        {p.preferredLanguage !== "English" && <Pill tone="sky">{p.preferredLanguage}</Pill>}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 tabular-nums">
                      {formatDob(p.dateOfBirth)} <span className="text-xs text-muted">({ageFromDob(p.dateOfBirth)})</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs">{formatPhone(p.phone)}</td>
                    <td className="px-4 py-2.5 text-xs text-muted">{p.primaryProvider}</td>
                    <td className="px-4 py-2.5 text-right">
                      {open > 0 ? <Pill tone="amber">{open} open</Pill> : <span className="text-xs text-muted">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
