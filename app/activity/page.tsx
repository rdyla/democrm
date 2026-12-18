import type { Metadata } from "next";
import { listPatients, fullName } from "@/lib/patients";
import { listRecentActivity } from "@/lib/calls";
import { listCases } from "@/lib/cases";
import { ActivityRow } from "@/components/ActivityRow";
import { AutoRefresh } from "@/components/AutoRefresh";
import { EmptyState, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Call log" };

export default async function ActivityPage() {
  const [patients, activity, cases] = await Promise.all([
    listPatients(),
    listRecentActivity(100),
    listCases({ status: "all", limit: 500 }),
  ]);
  const nameById = Object.fromEntries(patients.map((p) => [p.id, fullName(p)]));
  const caseByCall = new Map(cases.filter((c) => c.callActivityId).map((c) => [c.callActivityId!, c.caseNumber]));

  return (
    <div className="mx-auto max-w-5xl px-8 py-8">
      <AutoRefresh seconds={10} />
      <PageHeader
        title="Call log"
        subtitle="Calls written back from Zoom Contact Center Smart Embed. Link any call to a case with “+ Case”."
      />
      <div className="card overflow-hidden">
        {activity.length === 0 ? (
          <EmptyState>No calls yet. Calls placed or received in the Zoom embed show up here.</EmptyState>
        ) : (
          activity.map((a) => <ActivityRow key={a.id} activity={a} patientNameById={nameById} caseNumber={caseByCall.get(a.id)} />)
        )}
      </div>
    </div>
  );
}
