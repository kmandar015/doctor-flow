import "server-only";

import { randomUUID } from "node:crypto";
import { todayISO } from "@/lib/dates";
import { query, queryOne, type Queryable } from "./db";
import type { Appointment, Patient } from "./types";

// ─── Shared columns ───────────────────────────────────────────────────────────

/** Patient columns for a query that joins patients as `p`, prefixed `p_`. */
export const PATIENT_COLUMNS = `p.id AS "p_id", p.doctor_id AS "p_doctorId", p.name AS "p_name",
  p.phone AS "p_phone", p.email AS "p_email", p.date_of_birth AS "p_dateOfBirth",
  p.gender AS "p_gender", p.address AS "p_address", p.notes AS "p_notes",
  p.created_at AS "p_createdAt", p.updated_at AS "p_updatedAt"`;

export type PrefixedPatient = {
  p_id: string;
  p_doctorId: string;
  p_name: string;
  p_phone: string;
  p_email: string | null;
  p_dateOfBirth: string | null;
  p_gender: string | null;
  p_address: string | null;
  p_notes: string | null;
  p_createdAt: string;
  p_updatedAt: string;
};

export function patientFromRow(row: PrefixedPatient): Patient {
  return {
    id: row.p_id,
    doctorId: row.p_doctorId,
    name: row.p_name,
    phone: row.p_phone,
    email: row.p_email,
    dateOfBirth: row.p_dateOfBirth,
    gender: row.p_gender,
    address: row.p_address,
    notes: row.p_notes,
    createdAt: row.p_createdAt,
    updatedAt: row.p_updatedAt,
  };
}

/** Postgres error code for a broken unique constraint. */
export const isUniqueViolation = (error: unknown) =>
  typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";

export type PatientWithStats = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  address: string | null;
  notes: string | null;
  totalAppointments: number;
  lastAppointment: string | null;
  nextAppointment: string | null;
  createdAt: string;
  updatedAt: string;
};

// ─── Queries ──────────────────────────────────────────────────────────────────

/** ILIKE pattern; phone-looking searches drop spaces and dashes to match E.164. */
function searchPattern(search: string) {
  const term = search.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
  return /^[-+0-9 ()]+$/.test(term) ? `%${term.replace(/[^0-9]/g, "")}%` : `%${term}%`;
}

export async function getPatientById(doctorId: string, id: string) {
  const row = await queryOne<PrefixedPatient>(
    `SELECT ${PATIENT_COLUMNS} FROM patients p WHERE p.id = $1 AND p.doctor_id = $2`,
    [id, doctorId],
  );
  return row ? patientFromRow(row) : null;
}

export async function getPatientByPhone(doctorId: string, phone: string, db: Queryable = { query }) {
  const [row] = await db.query<PrefixedPatient>(
    `SELECT ${PATIENT_COLUMNS} FROM patients p WHERE p.phone = $1 AND p.doctor_id = $2`,
    [phone, doctorId],
  );
  return row ? patientFromRow(row) : null;
}

// ─── Create / update ──────────────────────────────────────────────────────────

export type CreatePatientInput = {
  name: string;
  phone: string;
  email?: string;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  notes?: string;
};

/** Throws Error("DUPLICATE_PHONE") when this doctor already has the number. */
export async function createPatient(
  doctorId: string,
  input: CreatePatientInput,
  db: Queryable = { query },
): Promise<Patient> {
  const id = randomUUID();
  try {
    await db.query(
      `INSERT INTO patients (id, doctor_id, name, phone, email, date_of_birth, gender, address, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        id,
        doctorId,
        input.name,
        input.phone,
        input.email ?? null,
        input.dateOfBirth ?? null,
        input.gender ?? null,
        input.address ?? null,
        input.notes ?? null,
      ],
    );
  } catch (error) {
    if (isUniqueViolation(error)) throw new Error("DUPLICATE_PHONE");
    throw error;
  }
  return (await getPatientByPhone(doctorId, input.phone, db))!;
}

export type UpdatePatientInput = {
  name?: string;
  email?: string;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  notes?: string;
};

const updatableColumns: Record<keyof UpdatePatientInput, string> = {
  name: "name",
  email: "email",
  dateOfBirth: "date_of_birth",
  gender: "gender",
  address: "address",
  notes: "notes",
};

/** Updates only the fields given; an empty string clears an optional field. */
export async function updatePatient(doctorId: string, id: string, input: UpdatePatientInput) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(updatableColumns) as Array<[keyof UpdatePatientInput, string]>) {
    const value = input[key];
    if (value === undefined) continue;
    if (key === "name" && !value) continue; // a patient always keeps a name
    values.push(value === "" ? null : value);
    sets.push(`${column} = $${values.length}`);
  }
  values.push(id, doctorId);
  const rows = await query(
    `UPDATE patients SET ${[...sets, "updated_at = now()"].join(", ")}
     WHERE id = $${values.length - 1} AND doctor_id = $${values.length} RETURNING id`,
    values,
  );
  return rows.length ? getPatientById(doctorId, id) : null;
}

/** Records that the welcome message went out, so it is sent only once. */
export async function markPatientWelcomed(doctorId: string, id: string) {
  await query("UPDATE patients SET welcomed_at = now() WHERE id = $1 AND doctor_id = $2", [id, doctorId]);
}

// ─── Patient appointments ─────────────────────────────────────────────────────

export async function getPatientAppointments(doctorId: string, patientId: string): Promise<Appointment[]> {
  const patient = await getPatientById(doctorId, patientId);
  if (!patient) return [];
  const rows = await query<Omit<Appointment, "patient">>(
    `SELECT id, doctor_id AS "doctorId", patient_id AS "patientId",
       appointment_date AS "appointmentDate", appointment_time AS "appointmentTime",
       reason, notes, status, created_at AS "createdAt", updated_at AS "updatedAt"
     FROM appointments
     WHERE doctor_id = $1 AND patient_id = $2
     ORDER BY appointment_date DESC, appointment_time DESC`,
    [doctorId, patientId],
  );
  return rows.map((row) => ({ ...row, patient }));
}

// ─── Patients with stats ──────────────────────────────────────────────────────

const statsQuery = `SELECT p.id, p.name, p.phone, p.email, p.date_of_birth AS "dateOfBirth",
    p.gender, p.address, p.notes, p.created_at AS "createdAt", p.updated_at AS "updatedAt",
    COUNT(a.id) AS "totalAppointments",
    MAX(a.appointment_date) FILTER (WHERE a.appointment_date <= $2 AND a.status <> 'CANCELLED') AS "lastAppointment",
    MIN(a.appointment_date) FILTER (WHERE a.appointment_date > $2 AND a.status = 'CONFIRMED') AS "nextAppointment"
  FROM patients p
  LEFT JOIN appointments a ON a.patient_id = p.id AND a.doctor_id = p.doctor_id
  WHERE p.doctor_id = $1`;

export async function listPatientsWithStats(doctorId: string, search?: string) {
  const params: unknown[] = [doctorId, todayISO()];
  let filter = "";
  if (search?.trim()) {
    params.push(searchPattern(search));
    filter = " AND (p.name ILIKE $3 OR p.phone LIKE $3)";
  }
  return query<PatientWithStats>(`${statsQuery}${filter} GROUP BY p.id ORDER BY p.name`, params);
}

export async function getPatientWithStats(doctorId: string, id: string) {
  return queryOne<PatientWithStats>(`${statsQuery} AND p.id = $3 GROUP BY p.id`, [doctorId, todayISO(), id]);
}

export async function countPatients(doctorId: string) {
  const row = await queryOne<{ count: number }>(
    "SELECT COUNT(*) AS count FROM patients WHERE doctor_id = $1",
    [doctorId],
  );
  return row?.count ?? 0;
}
