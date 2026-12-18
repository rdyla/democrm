import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPatient, fullName } from "@/lib/patients";
import { isOpen, listCases } from "@/lib/cases";
import { listActivityForPatient } from "@/lib/calls";
import { listPrescriptionsForPatient, listVisitsForPatient } from "@/lib/clinical";
import { formatPhone } from "@/lib/phone";
import { ageFromDob, formatDate, formatDateTime, formatDob, formatRelative, requestTime, titleCase } from "@/lib/format";
import { CallButton } from "@/components/CallButton";
import { ActivityRow } from "@/components/ActivityRow";
import { CaseTable } from "@/components/CaseTable";
import { ScreenPopBanner } from "@/components/ScreenPopBanner";
import { Avatar, EmptyState, Pill, SectionHeader, fulfillmentTone, rxStatusTone } from "@/components/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/patients/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const p = await getPatient(id);
  return { title: p ? fullName(p) : "Patient" };
}

const SEX_LABEL = { F: "Female", M: "Male", X: "X", U: "Unknown" } as const;

export default async function PatientChart(props: PageProps<"/patients/[id]">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const patient = await getPatient(id);
  if (!patient) notFound();

  const [cases, rxs, visits, calls] = await Promise.all([
    listCases({ patientId: patient.id, status: "all" }),
    listPrescriptionsForPatient(patient.id),
    listVisitsForPatient(patient.id),
    listActivityForPatient(patient.id, 20),
  ]);
  const now = requestTime();
  const openCases = cases.filter(isOpen);
  const closedCases = cases.filter((c) => !isOpen(c));
  const caseByCall = new Map(cases.filter((c) => c.callActivityId).map((c) => [c.callActivityId!, c.caseNumber]));
  const recentAutomated = openCases.find(
    (c) => (c.channel === "virtual-agent" || c.channel === "ivr") && now - c.createdAt < 60 * 60_000,
  );
  const name = fullName(patient);

  return (
    <div className="mx-auto max-w-6xl px-8 py-6">
      {sp.via === "screenpop" && <ScreenPopBanner recentAutomatedCase={recentAutomated} />}

      <div className="mb-4 flex items-center justify-between">
        <Link href="/patients" className="text-xs text-muted hover:underline">
          ← Patients
        </Link>
        <div className="flex gap-2">
          <Link href={`/patients/${patient.id}/edit`} className="btn-secondary">
            Edit
          </Link>
          <Link href={`/cases/new?patientId=${patient.id}`} className="btn-primary">
            + New case
          </Link>
        </div>
      </div>

      {/* Patient banner */}
      <section className="card mb-6 overflow-hidden">
        <div className="flex items-start gap-4 p-5">
          <Avatar id={patient.id} first={patient.firstName} last={patient.lastName} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-semibold tracking-tight">
              {name}
              {patient.preferredName && <span className="ml-2 text-base font-normal text-muted">“{patient.preferredName}”</span>}
            </h1>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
              <span>
                {SEX_LABEL[patient.sex]} · {ageFromDob(patient.dateOfBirth)} yrs
              </span>
              <span>
                DOB <span className="tabular-nums text-foreground">{formatDob(patient.dateOfBirth)}</span>
              </span>
              <span>
                MRN <span className="font-mono text-foreground">{patient.mrn}</span>
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {patient.preferredLanguage !== "English" && <Pill tone="sky">Language: {patient.preferredLanguage}</Pill>}
              <Pill>{titleCase(patient.paymentType)}</Pill>
              <Pill tone={patient.portalStatus === "active" ? "green" : "amber"}>Portal: {patient.portalStatus}</Pill>
              {patient.flags
                .filter((f) => !f.startsWith("Interpreter"))
                .map((f) => (
                  <Pill key={f} tone="amber">
                    {f}
                  </Pill>
                ))}
            </div>
          </div>
          <div className="text-right text-xs text-muted">
            <div>Patient since {formatDate(patient.createdAt)}</div>
            <div className="mt-1">
              <span className="font-semibold text-foreground">{openCases.length}</span> open case{openCases.length === 1 ? "" : "s"}
            </div>
          </div>
        </div>
        <div
          className={`flex items-center gap-2 border-t px-5 py-2 text-sm ${
            patient.allergies.length ? "border-rose-200 bg-rose-50 text-rose-800" : "border-border bg-background text-muted"
          }`}
        >
          <span className="font-semibold">Allergies:</span>
          <span>{patient.allergies.length ? patient.allergies.join(", ") : "No known drug allergies"}</span>
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)_280px] gap-6">
        <div className="min-w-0 space-y-7">
          <section>
            <SectionHeader title={`Open cases (${openCases.length})`} />
            <CaseTable cases={openCases} showPatient={false} emptyText="No open cases." highlightSinceMs={now - 60 * 60_000} />
            {closedCases.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs text-muted hover:text-foreground">
                  {closedCases.length} resolved / closed case{closedCases.length === 1 ? "" : "s"}
                </summary>
                <div className="mt-2">
                  <CaseTable cases={closedCases} showPatient={false} />
                </div>
              </details>
            )}
          </section>

          <section>
            <SectionHeader title={`Prescriptions (${rxs.length})`} />
            <div className="card overflow-hidden">
              {rxs.length === 0 ? (
                <EmptyState>No prescriptions.</EmptyState>
              ) : (
                rxs.map((rx) => (
                  <div key={rx.id} className="flex items-start gap-4 border-t border-border px-4 py-3 first:border-t-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">
                          {rx.medication} <span className="font-normal text-muted">{rx.strength}</span>
                        </span>
                        <Pill tone={rxStatusTone(rx.status)}>{titleCase(rx.status)}</Pill>
                      </div>
                      <div className="mt-0.5 text-xs text-muted">{rx.sig}</div>
                      <div className="mt-1 text-[11px] text-muted">
                        <span className="font-mono">{rx.rxNumber}</span> · {rx.treatmentCategory} · {rx.prescriber} · Qty {rx.quantity} ·{" "}
                        {rx.refillsRemaining} refill{rx.refillsRemaining === 1 ? "" : "s"} left
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-xs">
                      {rx.fulfillmentStatus !== "none" && (
                        <Pill tone={fulfillmentTone(rx.fulfillmentStatus)}>{titleCase(rx.fulfillmentStatus)}</Pill>
                      )}
                      {rx.trackingNumber && (
                        <div className="mt-1 font-mono text-[11px] text-muted">
                          {rx.carrier} {rx.trackingNumber}
                        </div>
                      )}
                      {rx.nextRefillAt && (
                        <div className={`mt-1 text-[11px] ${rx.nextRefillAt < now ? "text-amber-700" : "text-muted"}`}>
                          Refill due {formatRelative(rx.nextRefillAt)}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section>
            <SectionHeader title={`Telehealth visits (${visits.length})`} />
            <div className="card overflow-hidden">
              {visits.length === 0 ? (
                <EmptyState>No visits.</EmptyState>
              ) : (
                visits.map((v) => (
                  <div key={v.id} className="flex items-start gap-4 border-t border-border px-4 py-3 text-sm first:border-t-0">
                    <div className="w-28 shrink-0 text-xs text-muted">{formatDateTime(v.scheduledAt)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{v.reason}</div>
                      <div className="text-xs text-muted">
                        {titleCase(v.visitType)} visit · {v.provider}
                      </div>
                      {v.outcome && <div className="mt-0.5 text-xs">{v.outcome}</div>}
                    </div>
                    <Pill tone={v.status === "completed" ? "slate" : v.status === "cancelled" ? "rose" : "sky"}>{titleCase(v.status)}</Pill>
                  </div>
                ))
              )}
            </div>
          </section>

          <section>
            <SectionHeader title={`Call history (${calls.length})`} />
            <div className="card overflow-hidden">
              {calls.length === 0 ? (
                <EmptyState>No calls logged yet. Calls through the Zoom embed are logged here automatically.</EmptyState>
              ) : (
                calls.map((a) => (
                  <ActivityRow key={a.id} activity={a} patientNameById={{ [patient.id]: name }} caseNumber={caseByCall.get(a.id)} />
                ))
              )}
            </div>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="card p-4">
            <h2 className="section-title mb-3">Contact</h2>
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-muted">Mobile</div>
                <div className="font-mono text-sm">{formatPhone(patient.phone)}</div>
              </div>
              <CallButton phoneNumber={patient.phone} patientId={patient.id} name={name} email={patient.email} compact />
            </div>
            <dl className="mt-3 space-y-2 text-sm">
              <div>
                <dt className="text-[11px] text-muted">Email</dt>
                <dd className="truncate">{patient.email || "—"}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted">Address</dt>
                <dd>
                  {patient.addressLine}
                  <br />
                  {patient.city}, {patient.state} {patient.zip}
                </dd>
              </div>
            </dl>
          </section>

          <section className="card p-4">
            <h2 className="section-title mb-3">Care team</h2>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-[11px] text-muted">Primary provider</dt>
                <dd>{patient.primaryProvider || "—"}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted">Pharmacy</dt>
                <dd>{patient.pharmacy || "—"}</dd>
              </div>
            </dl>
          </section>

          <section className="card p-4">
            <h2 className="section-title mb-3">Problem list</h2>
            {patient.conditions.length ? (
              <ul className="space-y-1 text-sm">
                {patient.conditions.map((c) => (
                  <li key={c} className="flex gap-2">
                    <span className="text-brand" aria-hidden>
                      •
                    </span>
                    {c}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-sm text-muted">None recorded.</div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
