import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createCase, addCaseNote } from "@/lib/cases";
import { getPatient, listPatients, fullName } from "@/lib/patients";
import { getCallActivity } from "@/lib/calls";
import { isCurrentRx, listPrescriptionsForPatient } from "@/lib/clinical";
import { formatPhone } from "@/lib/phone";
import { categoryLabel, formatDob, formatRelative } from "@/lib/format";
import { CASE_CATEGORIES, CASE_CHANNELS, CASE_PRIORITIES, CASE_QUEUES } from "@/lib/types";
import { PageHeader } from "@/components/ui";
import { channelLabel } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New case" };

const AGENT_NAME = "Demo Agent";

export default async function NewCasePage(props: PageProps<"/cases/new">) {
  const sp = await props.searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");

  const call = param("activityId") ? await getCallActivity(param("activityId")) : null;
  const patientId = param("patientId") || call?.patientId || "";
  const [patient, patients] = await Promise.all([patientId ? getPatient(patientId) : null, listPatients()]);
  const rxs = patient ? (await listPrescriptionsForPatient(patient.id)).filter(isCurrentRx) : [];

  async function action(fd: FormData) {
    "use server";
    const s = (k: string) => String(fd.get(k) ?? "").trim();
    const created = await createCase({
      patientId: s("patientId") || null,
      callerName: s("callerName"),
      callerPhone: s("callerPhone"),
      subject: s("subject"),
      description: s("description"),
      category: s("category"),
      priority: s("priority"),
      queue: s("queue"),
      assignedTo: s("assignedTo"),
      channel: s("channel"),
      sourceSystem: "Agent desktop",
      prescriptionId: s("prescriptionId") || null,
      callActivityId: s("callActivityId") || null,
      zoomEngagementId: s("zoomEngagementId") || null,
      createdBy: AGENT_NAME,
      createdByType: "agent",
    });
    const note = s("note");
    if (note) await addCaseNote(created.id, { author: AGENT_NAME, authorType: "agent", body: note });
    revalidatePath("/cases");
    redirect(`/cases/${created.caseNumber}`);
  }

  return (
    <div className="mx-auto max-w-3xl px-8 py-8">
      <PageHeader
        title="New case"
        subtitle={
          call
            ? `From the ${call.direction} call ${formatRelative(call.startedAt)} with ${formatPhone(call.phoneNumber)}. The call and Zoom engagement are linked automatically.`
            : "Log a patient request and route it to the right team."
        }
      />

      <form action={action} className="space-y-5">
        <input type="hidden" name="callActivityId" value={call?.id ?? ""} />
        <input type="hidden" name="zoomEngagementId" value={call?.zoomEngagementId ?? param("engagementId")} />

        <fieldset className="card space-y-3 p-5">
          <legend className="section-title px-1">Patient</legend>
          <label className="block">
            <span className="label">Patient chart</span>
            <select name="patientId" defaultValue={patient?.id ?? ""} className="input">
              <option value="">— No chart match / unverified caller —</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.lastName}, {p.firstName} · {p.mrn} · DOB {formatDob(p.dateOfBirth)}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className="label">Caller name (if no chart)</span>
              <input name="callerName" className="input" />
            </label>
            <label className="block">
              <span className="label">Callback number</span>
              <input name="callerPhone" defaultValue={call?.phoneNumber ?? patient?.phone ?? param("phone")} className="input font-mono" />
            </label>
          </div>
          {patient && rxs.length > 0 && (
            <label className="block">
              <span className="label">Related prescription</span>
              <select name="prescriptionId" defaultValue="" className="input">
                <option value="">— None —</option>
                {rxs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.medication} {r.strength} · {r.rxNumber} · {r.status}
                  </option>
                ))}
              </select>
            </label>
          )}
          {patient && (
            <p className="text-xs text-muted">
              Creating for <span className="font-medium text-foreground">{fullName(patient)}</span>
              {patient.allergies.length > 0 && <> · Allergies: {patient.allergies.join(", ")}</>}
            </p>
          )}
        </fieldset>

        <fieldset className="card space-y-3 p-5">
          <legend className="section-title px-1">Request</legend>
          <label className="block">
            <span className="label">
              Subject <span className="text-rose-600">*</span>
            </span>
            <input name="subject" required className="input" placeholder="e.g. Refill request — out of medication" />
          </label>
          <div className="grid grid-cols-3 gap-4">
            <Select name="category" label="Category" value="general" options={CASE_CATEGORIES.map((c) => [c, categoryLabel(c)])} />
            <Select name="priority" label="Priority" value="normal" options={CASE_PRIORITIES.map((p) => [p, p[0].toUpperCase() + p.slice(1)])} />
            <Select name="channel" label="Channel" value="phone" options={CASE_CHANNELS.map((c) => [c, channelLabel(c)])} />
          </div>
          <label className="block">
            <span className="label">Description</span>
            <textarea name="description" rows={3} defaultValue={call?.notes ?? ""} className="input" />
          </label>
        </fieldset>

        <fieldset className="card space-y-3 p-5">
          <legend className="section-title px-1">Routing</legend>
          <div className="grid grid-cols-2 gap-4">
            <Select
              name="queue"
              label="Queue"
              value=""
              options={[["", "Auto (based on category)"], ...CASE_QUEUES.map((q): [string, string] => [q, q])]}
            />
            <label className="block">
              <span className="label">Assign to</span>
              <input name="assignedTo" className="input" placeholder="Unassigned" />
            </label>
          </div>
          <label className="block">
            <span className="label">Initial note</span>
            <textarea name="note" rows={2} className="input" placeholder="Optional" />
          </label>
        </fieldset>

        <div className="flex justify-end gap-2">
          <a href={patient ? `/patients/${patient.id}` : "/cases"} className="btn-secondary">
            Cancel
          </a>
          <button type="submit" className="btn-primary">
            Create case
          </button>
        </div>
      </form>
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
