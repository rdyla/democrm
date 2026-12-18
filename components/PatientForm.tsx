import type { Patient, PatientInput, Sex } from "@/lib/types";

const splitList = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

export function parsePatientForm(fd: FormData): PatientInput {
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  const sex = s("sex");
  return {
    firstName: s("firstName"),
    lastName: s("lastName"),
    preferredName: s("preferredName"),
    dateOfBirth: s("dateOfBirth"),
    sex: (["F", "M", "X"].includes(sex) ? sex : "U") as Sex,
    phone: s("phone"),
    email: s("email"),
    addressLine: s("addressLine"),
    city: s("city"),
    state: s("state"),
    zip: s("zip"),
    preferredLanguage: s("preferredLanguage") || "English",
    pharmacy: s("pharmacy"),
    paymentType: s("paymentType") || "self-pay",
    primaryProvider: s("primaryProvider"),
    allergies: splitList(fd.get("allergies")),
    conditions: splitList(fd.get("conditions")),
    flags: splitList(fd.get("flags")),
    portalStatus: s("portalStatus") || "active",
  };
}

export function PatientForm({
  action,
  initial,
  submitLabel,
  cancelHref,
}: {
  action: (fd: FormData) => Promise<void>;
  initial?: Partial<Patient>;
  submitLabel: string;
  cancelHref: string;
}) {
  return (
    <form action={action} className="space-y-5">
      <Group title="Demographics">
        <div className="grid grid-cols-3 gap-4">
          <Field name="firstName" label="First name" defaultValue={initial?.firstName} required />
          <Field name="lastName" label="Last name" defaultValue={initial?.lastName} required />
          <Field name="preferredName" label="Preferred name" defaultValue={initial?.preferredName} />
        </div>
        <div className="grid grid-cols-3 gap-4">
          <Field name="dateOfBirth" label="Date of birth" type="date" defaultValue={initial?.dateOfBirth} required />
          <Select name="sex" label="Sex" defaultValue={initial?.sex ?? "U"} options={[["F", "Female"], ["M", "Male"], ["X", "X"], ["U", "Unknown"]]} />
          <Field name="preferredLanguage" label="Preferred language" defaultValue={initial?.preferredLanguage ?? "English"} />
        </div>
      </Group>

      <Group title="Contact" hint="The phone number drives Zoom screen pop and is the click-to-dial target. Use E.164 (+15125550134) or any US format.">
        <div className="grid grid-cols-2 gap-4">
          <Field name="phone" label="Mobile phone" defaultValue={initial?.phone} placeholder="+15125550134" mono required />
          <Field name="email" label="Email" type="email" defaultValue={initial?.email} />
        </div>
        <Field name="addressLine" label="Street address" defaultValue={initial?.addressLine} />
        <div className="grid grid-cols-3 gap-4">
          <Field name="city" label="City" defaultValue={initial?.city} />
          <Field name="state" label="State" defaultValue={initial?.state} />
          <Field name="zip" label="ZIP" defaultValue={initial?.zip} />
        </div>
      </Group>

      <Group title="Care & coverage">
        <div className="grid grid-cols-2 gap-4">
          <Field name="primaryProvider" label="Primary provider" defaultValue={initial?.primaryProvider} />
          <Field name="pharmacy" label="Pharmacy" defaultValue={initial?.pharmacy ?? "UpScript Mail Pharmacy"} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Select name="paymentType" label="Payment" defaultValue={initial?.paymentType ?? "self-pay"} options={[["self-pay", "Self-pay"], ["insurance", "Insurance"], ["hsa-fsa", "HSA / FSA"]]} />
          <Select name="portalStatus" label="Portal account" defaultValue={initial?.portalStatus ?? "active"} options={[["active", "Active"], ["invited", "Invited"], ["locked", "Locked"]]} />
        </div>
      </Group>

      <Group title="Clinical" hint="Comma-separated.">
        <Field name="allergies" label="Allergies" defaultValue={initial?.allergies?.join(", ")} placeholder="Penicillin, Latex" />
        <Field name="conditions" label="Problem list" defaultValue={initial?.conditions?.join(", ")} />
        <Field name="flags" label="Chart flags" defaultValue={initial?.flags?.join(", ")} placeholder="Interpreter: Spanish" />
      </Group>

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <a href={cancelHref} className="btn-secondary">
          Cancel
        </a>
        <button type="submit" className="btn-primary">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="card p-5">
      <legend className="section-title px-1">{title}</legend>
      {hint && <p className="mb-3 text-xs text-muted">{hint}</p>}
      <div className="space-y-3">{children}</div>
    </fieldset>
  );
}

function Field({
  name,
  label,
  defaultValue,
  placeholder,
  type = "text",
  required,
  mono,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
  type?: string;
  required?: boolean;
  mono?: boolean;
}) {
  return (
    <label className="block">
      <span className="label">
        {label}
        {required && <span className="text-rose-600"> *</span>}
      </span>
      <input name={name} type={type} defaultValue={defaultValue} placeholder={placeholder} required={required} className={`input ${mono ? "font-mono" : ""}`} />
    </label>
  );
}

function Select({ name, label, defaultValue, options }: { name: string; label: string; defaultValue: string; options: [string, string][] }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <select name={name} defaultValue={defaultValue} className="input">
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
