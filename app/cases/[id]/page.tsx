import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { addCaseNote, getCase, isOpen, listCaseNotes, updateCase } from "@/lib/cases";
import { getPatient, fullName } from "@/lib/patients";
import { getPrescription } from "@/lib/clinical";
import { getCallActivity } from "@/lib/calls";
import { formatPhone } from "@/lib/phone";
import {
  ageFromDob,
  categoryLabel,
  channelLabel,
  formatDateTime,
  formatDob,
  formatDuration,
  formatRelative,
  titleCase,
} from "@/lib/format";
import { CASE_CATEGORIES, CASE_PRIORITIES, CASE_QUEUES, CASE_STATUSES, type NoteAuthorType } from "@/lib/types";
import { CallButton } from "@/components/CallButton";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Avatar, ChannelTag, Pill, PriorityTag, StatusBadge, fulfillmentTone, rxStatusTone } from "@/components/ui";

export const dynamic = "force-dynamic";

// The demo has no login, so agent actions are attributed to a fixed demo user.
const AGENT_NAME = "Demo Agent";

export async function generateMetadata(props: PageProps<"/cases/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const c = await getCase(id);
  return { title: c ? `${c.caseNumber} · ${c.subject}` : "Case" };
}

export default async function CaseDetail(props: PageProps<"/cases/[id]">) {
  const { id } = await props.params;
  const c = await getCase(id);
  if (!c) notFound();

  const [notes, patient, rx, call] = await Promise.all([
    listCaseNotes(c.id),
    c.patientId ? getPatient(c.patientId) : null,
    c.prescriptionId ? getPrescription(c.prescriptionId) : null,
    c.callActivityId ? getCallActivity(c.callActivityId) : null,
  ]);

  const caseId = c.id;
  const caseNumber = c.caseNumber;

  async function updateAction(fd: FormData) {
    "use server";
    const s = (k: string) => String(fd.get(k) ?? "");
    await updateCase(
      caseId,
      { status: s("status"), priority: s("priority"), queue: s("queue"), assignedTo: s("assignedTo"), category: s("category") },
      { name: AGENT_NAME, type: "agent" },
    );
    revalidatePath(`/cases/${caseNumber}`);
    redirect(`/cases/${caseNumber}`);
  }

  async function noteAction(fd: FormData) {
    "use server";
    const body = String(fd.get("body") ?? "").trim();
    if (body) await addCaseNote(caseId, { author: AGENT_NAME, authorType: "agent", body });
    const resolve = fd.get("resolve") === "1";
    if (resolve) await updateCase(caseId, { status: "resolved" }, { name: AGENT_NAME, type: "agent" });
    revalidatePath(`/cases/${caseNumber}`);
    redirect(`/cases/${caseNumber}`);
  }

  const open = isOpen(c);

  return (
    <div className="mx-auto max-w-6xl px-8 py-6">
      <AutoRefresh seconds={20} />
      <div className="mb-4">
        <Link href="/cases" className="text-xs text-muted hover:underline">
          ← Cases
        </Link>
      </div>

      <header className="mb-6">
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm text-muted">{c.caseNumber}</span>
          <StatusBadge status={c.status} />
          <PriorityTag priority={c.priority} />
          <ChannelTag channel={c.channel} />
        </div>
        <h1 className="text-[22px] font-semibold tracking-tight">{c.subject}</h1>
        <p className="mt-0.5 text-sm text-muted">
          {categoryLabel(c.category)} · {c.queue}
          {c.assignedTo && <> · {c.assignedTo}</>} · opened {formatRelative(c.createdAt)} via {c.sourceSystem}
        </p>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)_300px] gap-6">
        <div className="min-w-0 space-y-6">
          {c.description && (
            <section className="card p-5">
              <h2 className="section-title mb-2">Description</h2>
              <p className="whitespace-pre-wrap text-sm leading-relaxed">{c.description}</p>
            </section>
          )}

          <section>
            <h2 className="section-title mb-3">Activity</h2>
            <ol className="relative space-y-4 border-l border-border pl-6">
              {notes.map((n) => (
                <li key={n.id} className="relative">
                  <span className={`absolute -left-[31px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ring-4 ring-background ${NOTE_DOT[n.authorType]}`} aria-hidden />
                  <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
                    <span className="font-medium text-foreground">{n.author}</span>
                    <span className="text-muted">{NOTE_LABEL[n.authorType]}</span>
                    <span className="text-muted">· {formatDateTime(n.createdAt)}</span>
                  </div>
                  <div className={`mt-1 whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${n.authorType === "system" ? "text-muted" : "card"}`}>{n.body}</div>
                </li>
              ))}
            </ol>
          </section>

          <section className="card p-4">
            <form action={noteAction} className="space-y-3">
              <label className="block">
                <span className="label">Add a note</span>
                <textarea name="body" rows={3} className="input" placeholder="What happened on this call, next steps…" />
              </label>
              <div className="flex justify-end gap-2">
                {open && (
                  <button type="submit" name="resolve" value="1" className="btn-secondary">
                    Add note &amp; resolve
                  </button>
                )}
                <button type="submit" className="btn-primary">
                  Add note
                </button>
              </div>
            </form>
          </section>
        </div>

        <aside className="space-y-5">
          {patient ? (
            <section className="card p-4">
              <h2 className="section-title mb-3">Patient</h2>
              <Link href={`/patients/${patient.id}`} className="flex items-center gap-3 hover:text-accent">
                <Avatar id={patient.id} first={patient.firstName} last={patient.lastName} size="sm" />
                <div>
                  <div className="font-medium">{fullName(patient)}</div>
                  <div className="text-xs text-muted">
                    <span className="font-mono">{patient.mrn}</span> · DOB {formatDob(patient.dateOfBirth)} ({ageFromDob(patient.dateOfBirth)})
                  </div>
                </div>
              </Link>
              {patient.allergies.length > 0 && (
                <div className="mt-3 rounded-md bg-rose-50 px-2.5 py-1.5 text-xs text-rose-800">
                  <span className="font-semibold">Allergies:</span> {patient.allergies.join(", ")}
                </div>
              )}
              <div className="mt-3 flex items-center justify-between">
                <span className="font-mono text-sm">{formatPhone(patient.phone)}</span>
                <CallButton phoneNumber={patient.phone} patientId={patient.id} name={fullName(patient)} email={patient.email} compact />
              </div>
            </section>
          ) : (
            <section className="card p-4">
              <h2 className="section-title mb-2">Caller</h2>
              <div className="text-sm font-medium">{c.callerName || "Unknown caller"}</div>
              {c.callerPhone && <div className="font-mono text-sm text-muted">{formatPhone(c.callerPhone)}</div>}
              <p className="mt-2 text-xs text-muted">Not linked to a chart. Verify identity, then link from the patient record.</p>
            </section>
          )}

          <section className="card p-4">
            <h2 className="section-title mb-3">Update case</h2>
            <form action={updateAction} className="space-y-3">
              <Select name="status" label="Status" value={c.status} options={CASE_STATUSES.map((s) => [s, titleCase(s)])} />
              <Select name="priority" label="Priority" value={c.priority} options={CASE_PRIORITIES.map((s) => [s, titleCase(s)])} />
              <Select name="category" label="Category" value={c.category} options={CASE_CATEGORIES.map((s) => [s, categoryLabel(s)])} />
              <Select name="queue" label="Queue" value={c.queue} options={CASE_QUEUES.map((q) => [q, q])} />
              <label className="block">
                <span className="label">Assigned to</span>
                <input name="assignedTo" defaultValue={c.assignedTo} className="input" placeholder="Unassigned" />
              </label>
              <button type="submit" className="btn-primary w-full">
                Save
              </button>
            </form>
          </section>

          {rx && (
            <section className="card p-4">
              <h2 className="section-title mb-2">Prescription</h2>
              <div className="text-sm font-medium">
                {rx.medication} <span className="font-normal text-muted">{rx.strength}</span>
              </div>
              <div className="font-mono text-[11px] text-muted">{rx.rxNumber}</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Pill tone={rxStatusTone(rx.status)}>{titleCase(rx.status)}</Pill>
                {rx.fulfillmentStatus !== "none" && <Pill tone={fulfillmentTone(rx.fulfillmentStatus)}>{titleCase(rx.fulfillmentStatus)}</Pill>}
              </div>
              {rx.trackingNumber && (
                <div className="mt-2 font-mono text-[11px] text-muted">
                  {rx.carrier} {rx.trackingNumber}
                </div>
              )}
            </section>
          )}

          <section className="card p-4">
            <h2 className="section-title mb-3">Contact center</h2>
            <dl className="space-y-2 text-sm">
              <Row label="Channel" value={channelLabel(c.channel)} />
              <Row label="Source" value={c.sourceSystem} />
              <Row label="Zoom engagement" value={c.zoomEngagementId ? <span className="break-all font-mono text-xs">{c.zoomEngagementId}</span> : "—"} />
              <Row
                label="Linked call"
                value={
                  call ? (
                    <span>
                      {call.direction === "inbound" ? "Inbound" : "Outbound"} · {formatRelative(call.startedAt)}
                      {call.durationSeconds ? ` · ${formatDuration(call.durationSeconds)}` : ""}
                    </span>
                  ) : (
                    "—"
                  )
                }
              />
              <Row label="Last updated" value={formatRelative(c.updatedAt)} />
              {c.resolvedAt && <Row label="Resolved" value={formatDateTime(c.resolvedAt)} />}
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}

const NOTE_DOT: Record<NoteAuthorType, string> = {
  agent: "bg-sky-500",
  system: "bg-slate-300",
  "virtual-agent": "bg-violet-500",
  integration: "bg-amber-500",
  clinician: "bg-brand",
};

const NOTE_LABEL: Record<NoteAuthorType, string> = {
  agent: "Agent",
  system: "System",
  "virtual-agent": "✦ Virtual agent",
  integration: "Integration",
  clinician: "Clinician",
};

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="shrink-0 text-xs text-muted">{label}</dt>
      <dd className="text-right text-xs">{value}</dd>
    </div>
  );
}

function Select({ name, label, value, options }: { name: string; label: string; value: string; options: [string, string][] }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <select name={name} defaultValue={value} className="input">
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
