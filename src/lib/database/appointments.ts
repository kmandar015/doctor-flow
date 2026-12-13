import "server-only";

import { randomUUID } from "node:crypto";
import { isPastSlot } from "@/lib/dates";
import { query, queryOne, transaction, type Queryable } from "./db";
import { PATIENT_COLUMNS, createPatient, getPatientByPhone, patientFromRow, type PrefixedPatient } from "./patients";
import type { Appointment, AppointmentStatus, Patient } from "./types";

type AppointmentRow = Omit<Appointment, "patient"> & PrefixedPatient;

const selectAppointment = `SELECT a.id, a.doctor_id AS "doctorId", a.patient_id AS "patientId",
  a.appointment_date AS "appointmentDate", a.appointment_time AS "appointmentTime",
  a.reason, a.notes, a.status, a.created_at AS "createdAt", a.updated_at AS "updatedAt",
  ${PATIENT_COLUMNS}
  FROM appointments a JOIN patients p ON p.id = a.patient_id`;

function toAppointment(row: AppointmentRow): Appointment {
  return {
    id: row.id,
    doctorId: row.doctorId,
    patientId: row.patientId,
    appointmentDate: row.appointmentDate,
    appointmentTime: row.appointmentTime,
    reason: row.reason,
    notes: row.notes,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    patient: patientFromRow(row),
  };
}

export async function listAppointments(
  doctorId: string,
  filters: { status?: AppointmentStatus; date?: string; from?: string; to?: string } = {},
) {
  const clauses = ["a.doctor_id = $1"];
  const values: unknown[] = [doctorId];
  const add = (sql: string, value: unknown) => {
    values.push(value);
    clauses.push(sql.replace("?", `$${values.length}`));
  };
  if (filters.status) add("a.status = ?", filters.status);
  if (filters.date) add("a.appointment_date = ?", filters.date);
  if (filters.from) add("a.appointment_date >= ?", filters.from);
  if (filters.to) add("a.appointment_date <= ?", filters.to);
  const rows = await query<AppointmentRow>(
    `${selectAppointment} WHERE ${clauses.join(" AND ")} ORDER BY a.appointment_date, a.appointment_time`,
    values,
  );
  return rows.map(toAppointment);
}

export async function getAppointment(doctorId: string, id: string, db: Queryable = { query }) {
  const [row] = await db.query<AppointmentRow>(`${selectAppointment} WHERE a.doctor_id = $1 AND a.id = $2`, [
    doctorId,
    id,
  ]);
  return row ? toAppointment(row) : null;
}

/** True when another active visit is booked at exactly this date and time. */
async function hasConflict(db: Queryable, doctorId: string, date: string, time: string, excludeId?: string) {
  const rows = await db.query(
    `SELECT 1 FROM appointments
     WHERE doctor_id = $1 AND appointment_date = $2 AND appointment_time = $3
       AND status = 'CONFIRMED' AND id <> $4 LIMIT 1`,
    [doctorId, date, time, excludeId ?? ""],
  );
  return rows.length > 0;
}

type CreateAppointmentInput = {
  patient: {
    name: string;
    phone: string;
    email?: string;
    dateOfBirth?: string;
    gender?: string;
  };
  appointmentDate: string;
  appointmentTime: string;
  reason?: string;
  notes?: string;
  /** A patient at the clinic right now: no past-time or double-booking check. */
  walkIn?: boolean;
};

/**
 * Books a visit, creating the patient first when the phone number is new.
 * Throws Error("PAST") or Error("CONFLICT").
 */
export async function createAppointment(
  doctorId: string,
  input: CreateAppointmentInput,
): Promise<{ appointment: Appointment; newPatient: Patient | null }> {
  const { appointmentDate: date, appointmentTime: time } = input;
  if (!input.walkIn && isPastSlot(date, time)) throw new Error("PAST");

  return transaction(async (tx) => {
    if (!input.walkIn && (await hasConflict(tx, doctorId, date, time))) {
      throw new Error("CONFLICT");
    }

    let patient = await getPatientByPhone(doctorId, input.patient.phone, tx);
    let newPatient: Patient | null = null;
    if (patient) {
      // Fill in details the record is missing; never overwrite what is there.
      await tx.query(
        `UPDATE patients SET email = COALESCE(email, $1), date_of_birth = COALESCE(date_of_birth, $2),
           gender = COALESCE(gender, $3), updated_at = now()
         WHERE id = $4 AND doctor_id = $5`,
        [input.patient.email ?? null, input.patient.dateOfBirth ?? null, input.patient.gender ?? null, patient.id, doctorId],
      );
    } else {
      patient = newPatient = await createPatient(doctorId, input.patient, tx);
    }

    const id = randomUUID();
    await tx.query(
      `INSERT INTO appointments (id, doctor_id, patient_id, appointment_date, appointment_time, reason, notes, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'CONFIRMED')`,
      [id, doctorId, patient.id, date, time, input.reason ?? null, input.notes ?? null],
    );
    return { appointment: (await getAppointment(doctorId, id, tx))!, newPatient };
  });
}

const validTransitions: Record<AppointmentStatus, AppointmentStatus[]> = {
  CONFIRMED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export async function updateAppointmentStatus(doctorId: string, id: string, nextStatus: AppointmentStatus) {
  const appointment = await getAppointment(doctorId, id);
  if (!appointment) return { kind: "not-found" as const };
  if (!validTransitions[appointment.status].includes(nextStatus)) {
    return { kind: "invalid-transition" as const, currentStatus: appointment.status };
  }
  await query("UPDATE appointments SET status = $1, updated_at = now() WHERE id = $2 AND doctor_id = $3", [
    nextStatus,
    id,
    doctorId,
  ]);
  return { kind: "updated" as const, appointment: (await getAppointment(doctorId, id))! };
}

export async function rescheduleAppointment(doctorId: string, id: string, date: string, time: string) {
  const appointment = await getAppointment(doctorId, id);
  if (!appointment) return { kind: "not-found" as const };
  if (appointment.status !== "CONFIRMED") return { kind: "not-active" as const };
  if (isPastSlot(date, time)) return { kind: "past" as const };
  if (await hasConflict({ query }, doctorId, date, time, id)) return { kind: "conflict" as const };

  await query(
    `UPDATE appointments SET appointment_date = $1, appointment_time = $2, reminder_sent_at = NULL, updated_at = now()
     WHERE id = $3 AND doctor_id = $4`,
    [date, time, id, doctorId],
  );
  return { kind: "updated" as const, appointment: (await getAppointment(doctorId, id))! };
}

export async function markAppointmentReminded(id: string) {
  await query("UPDATE appointments SET reminder_sent_at = now() WHERE id = $1", [id]);
}

export async function countAppointments(doctorId: string, status: AppointmentStatus) {
  const row = await queryOne<{ count: number }>(
    "SELECT COUNT(*) AS count FROM appointments WHERE doctor_id = $1 AND status = $2",
    [doctorId, status],
  );
  return row?.count ?? 0;
}
