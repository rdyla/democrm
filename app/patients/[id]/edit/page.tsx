import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getPatient, updatePatient } from "@/lib/patients";
import { PatientForm, parsePatientForm } from "@/components/PatientForm";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Edit patient" };

export default async function EditPatientPage(props: PageProps<"/patients/[id]/edit">) {
  const { id } = await props.params;
  const patient = await getPatient(id);
  if (!patient) notFound();

  async function action(fd: FormData) {
    "use server";
    await updatePatient(id, parsePatientForm(fd));
    revalidatePath(`/patients/${id}`);
    revalidatePath("/patients");
    redirect(`/patients/${id}`);
  }

  return (
    <div className="mx-auto max-w-3xl px-8 py-8">
      <PageHeader
        title={`Edit ${patient.firstName} ${patient.lastName}`}
        eyebrow={<span className="font-mono">{patient.mrn}</span>}
        subtitle="Tip: before a live demo, set the phone number to the one you'll call from so screen pop matches."
      />
      <PatientForm action={action} initial={patient} submitLabel="Save changes" cancelHref={`/patients/${id}`} />
    </div>
  );
}
