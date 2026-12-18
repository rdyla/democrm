import type { Patient, PatientInput, Sex } from "./types";
import { db, newId } from "./d1";
import { normalizePhone } from "./phone";
import { normalizeDob, parseJsonArray } from "./format";

interface PatientRow {
  id: string;
  mrn: string;
  first_name: string;
  last_name: string;
  preferred_name: string;
  date_of_birth: string;
  sex: string;
  phone: string;
  email: string;
  address_line: string;
  city: string;
  state: string;
  zip: string;
  preferred_language: string;
  pharmacy: string;
  payment_type: string;
  primary_provider: string;
  allergies: string;
  conditions: string;
  flags: string;
  portal_status: string;
  created_at: number;
  updated_at: number;
}

function rowToPatient(r: PatientRow): Patient {
  return {
    id: r.id,
    mrn: r.mrn,
    firstName: r.first_name,
    lastName: r.last_name,
    preferredName: r.preferred_name,
    dateOfBirth: r.date_of_birth,
    sex: (["F", "M", "X"].includes(r.sex) ? r.sex : "U") as Sex,
    phone: r.phone,
    email: r.email,
    addressLine: r.address_line,
    city: r.city,
    state: r.state,
    zip: r.zip,
    preferredLanguage: r.preferred_language,
    pharmacy: r.pharmacy,
    paymentType: r.payment_type,
    primaryProvider: r.primary_provider,
    allergies: parseJsonArray(r.allergies),
    conditions: parseJsonArray(r.conditions),
    flags: parseJsonArray(r.flags),
    portalStatus: r.portal_status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function fullName(p: Pick<Patient, "firstName" | "lastName">): string {
  return `${p.firstName} ${p.lastName}`;
}

export async function listPatients(): Promise<Patient[]> {
  const rs = await db()
    .prepare("SELECT * FROM patients ORDER BY last_name, first_name")
    .all<PatientRow>();
  return (rs.results ?? []).map(rowToPatient);
}

export async function countPatients(): Promise<number> {
  const row = await db().prepare("SELECT COUNT(*) AS n FROM patients").first<{ n: number }>();
  return row?.n ?? 0;
}

export async function getPatient(id: string): Promise<Patient | null> {
  const row = await db()
    .prepare("SELECT * FROM patients WHERE id = ? LIMIT 1")
    .bind(id)
    .first<PatientRow>();
  return row ? rowToPatient(row) : null;
}

export async function getPatientByMrn(mrn: string): Promise<Patient | null> {
  const row = await db()
    .prepare("SELECT * FROM patients WHERE UPPER(mrn) = UPPER(?) LIMIT 1")
    .bind(mrn.trim())
    .first<PatientRow>();
  return row ? rowToPatient(row) : null;
}

/** Patient id or MRN. */
export async function resolvePatient(idOrMrn: string): Promise<Patient | null> {
  return (await getPatient(idOrMrn)) ?? (await getPatientByMrn(idOrMrn));
}

export async function searchPatients(query: string, limit = 25): Promise<Patient[]> {
  const q = query.trim();
  if (!q) return [];
  const phone = normalizePhone(q);
  const dob = normalizeDob(q);
  const like = `%${q}%`;
  const rs = await db()
    .prepare(
      `SELECT * FROM patients
       WHERE first_name LIKE ?1 OR last_name LIKE ?1 OR preferred_name LIKE ?1
          OR (first_name || ' ' || last_name) LIKE ?1
          OR email LIKE ?1 OR mrn LIKE ?1
          OR (?2 IS NOT NULL AND phone = ?2)
          OR (?3 IS NOT NULL AND date_of_birth = ?3)
       ORDER BY last_name, first_name
       LIMIT ?4`,
    )
    .bind(like, phone && phone.length >= 11 ? phone : null, dob, limit)
    .all<PatientRow>();
  return (rs.results ?? []).map(rowToPatient);
}

/** All patients on a phone number — households commonly share one. */
export async function findPatientsByPhone(phone: string): Promise<Patient[]> {
  const normalized = normalizePhone(phone);
  if (!normalized) return [];
  const rs = await db()
    .prepare("SELECT * FROM patients WHERE phone = ? ORDER BY date_of_birth")
    .bind(normalized)
    .all<PatientRow>();
  return (rs.results ?? []).map(rowToPatient);
}

export async function findPatientsByNameDob(
  lastName: string,
  dob: string,
  firstName?: string,
): Promise<Patient[]> {
  const normalizedDob = normalizeDob(dob);
  if (!normalizedDob) return [];
  const rs = await db()
    .prepare(
      `SELECT * FROM patients
       WHERE LOWER(last_name) = LOWER(?) AND date_of_birth = ?
         AND (? IS NULL OR LOWER(first_name) = LOWER(?) OR LOWER(preferred_name) = LOWER(?))`,
    )
    .bind(lastName.trim(), normalizedDob, firstName ?? null, firstName ?? null, firstName ?? null)
    .all<PatientRow>();
  return (rs.results ?? []).map(rowToPatient);
}

async function nextMrn(): Promise<string> {
  const row = await db()
    .prepare(
      "SELECT MAX(CAST(SUBSTR(mrn, 4) AS INTEGER)) AS n FROM patients WHERE mrn LIKE 'US-%'",
    )
    .first<{ n: number | null }>();
  return `US-${(row?.n ?? 100000) + 1}`;
}

export async function createPatient(input: PatientInput): Promise<Patient> {
  const id = newId("pt");
  const mrn = await nextMrn();
  const now = Date.now();
  await db()
    .prepare(
      `INSERT INTO patients (id, mrn, first_name, last_name, preferred_name, date_of_birth, sex, phone, email,
        address_line, city, state, zip, preferred_language, pharmacy, payment_type, primary_provider,
        allergies, conditions, flags, portal_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(...patientValues(id, mrn, normalizeInput(input), now, now))
    .run();
  return (await getPatient(id))!;
}

export async function updatePatient(
  id: string,
  patch: Partial<PatientInput>,
): Promise<Patient | null> {
  const existing = await getPatient(id);
  if (!existing) return null;
  const merged = normalizeInput({ ...existing, ...stripUndefined(patch) });
  await db()
    .prepare(
      `UPDATE patients SET first_name = ?, last_name = ?, preferred_name = ?, date_of_birth = ?, sex = ?,
        phone = ?, email = ?, address_line = ?, city = ?, state = ?, zip = ?, preferred_language = ?,
        pharmacy = ?, payment_type = ?, primary_provider = ?, allergies = ?, conditions = ?, flags = ?,
        portal_status = ?, updated_at = ?
       WHERE id = ?`,
    )
    .bind(...patientValues(id, existing.mrn, merged, 0, Date.now()).slice(2, 21), Date.now(), id)
    .run();
  return getPatient(id);
}

export async function deletePatient(id: string): Promise<boolean> {
  const r = await db().prepare("DELETE FROM patients WHERE id = ?").bind(id).run();
  return (r.meta.changes ?? 0) > 0;
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

function normalizeInput(input: PatientInput): PatientInput {
  return {
    ...input,
    phone: normalizePhone(input.phone) ?? "",
    dateOfBirth: normalizeDob(input.dateOfBirth) ?? input.dateOfBirth,
    state: input.state.toUpperCase(),
  };
}

function patientValues(id: string, mrn: string, p: PatientInput, createdAt: number, updatedAt: number) {
  return [
    id,
    mrn,
    p.firstName,
    p.lastName,
    p.preferredName,
    p.dateOfBirth,
    p.sex,
    p.phone,
    p.email,
    p.addressLine,
    p.city,
    p.state,
    p.zip,
    p.preferredLanguage,
    p.pharmacy,
    p.paymentType,
    p.primaryProvider,
    JSON.stringify(p.allergies ?? []),
    JSON.stringify(p.conditions ?? []),
    JSON.stringify(p.flags ?? []),
    p.portalStatus,
    createdAt,
    updatedAt,
  ] as const;
}
