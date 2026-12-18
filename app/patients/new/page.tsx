import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createPatient } from "@/lib/patients";
import { PatientForm, parsePatientForm } from "@/components/PatientForm";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "New patient" };

export default function NewPatientPage() {
  async function action(fd: FormData) {
    "use server";
    const p = await createPatient(parsePatientForm(fd));
    revalidatePath("/patients");
    redirect(`/patients/${p.id}`);
  }
  return (
    <div className="mx-auto max-w-3xl px-8 py-8">
      <PageHeader title="New patient" subtitle="An MRN is assigned automatically. Inbound calls from this number will screen-pop the chart." />
      <PatientForm action={action} submitLabel="Create patient" cancelHref="/patients" />
    </div>
  );
}
