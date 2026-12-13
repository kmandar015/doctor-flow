import "server-only";

import { randomUUID } from "node:crypto";
import { todayISO } from "@/lib/dates";
import { query } from "./db";
import { PATIENT_COLUMNS, patientFromRow, type PrefixedPatient } from "./patients";
import type { FollowUp, FollowUpStatus } from "./types";

type FollowUpRow = Omit<FollowUp, "patient"> & PrefixedPatient;

const selectFollowUp = `SELECT f.id, f.doctor_id AS "doctorId", f.patient_id AS "patientId",
  f.appointment_id AS "appointmentId", f.follow_up_date AS "followUpDate", f.follow_up_time AS "followUpTime",
  f.reason, f.notes, f.status, f.completed_at AS "completedAt",
  f.created_at AS "createdAt", f.updated_at AS "updatedAt",
  ${PATIENT_COLUMNS}
  FROM follow_ups f JOIN patients p ON p.id = f.patient_id`;

function toFollowUp(row: FollowUpRow): FollowUp {
  return {
    id: row.id,
    doctorId: row.doctorId,
    patientId: row.patientId,
    appointmentId: row.appointmentId,
    followUpDate: row.followUpDate,
    followUpTime: row.followUpTime,
    reason: row.reason,
    notes: row.notes,
    status: row.status,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    patient: patientFromRow(row),
  };
}

export type FollowUpFilter = "today" | "upcoming" | "overdue" | "completed" | "all";

export async function listFollowUps(
  doctorId: string,
  filters: { status?: FollowUpStatus; filter?: FollowUpFilter } = {},
) {
  const clauses = ["f.doctor_id = $1"];
  const values: unknown[] = [doctorId];
  if (filters.status) {
    values.push(filters.status);
    clauses.push(`f.status = $${values.length}`);
  }
  const filter = filters.filter ?? "all";
  if (filter === "completed") clauses.push("f.status = 'COMPLETED'");
  if (filter === "today" || filter === "upcoming" || filter === "overdue") {
    values.push(todayISO());
    const op = { today: "=", upcoming: ">", overdue: "<" }[filter];
    clauses.push(`f.follow_up_date ${op} $${values.length}`);
    if (filter !== "today") clauses.push("f.status = 'PENDING'");
  }
  const rows = await query<FollowUpRow>(
    `${selectFollowUp} WHERE ${clauses.join(" AND ")} ORDER BY f.follow_up_date, f.follow_up_time`,
    values,
  );
  return rows.map(toFollowUp);
}

export async function getFollowUpById(doctorId: string, id: string) {
  const [row] = await query<FollowUpRow>(`${selectFollowUp} WHERE f.doctor_id = $1 AND f.id = $2`, [doctorId, id]);
  return row ? toFollowUp(row) : null;
}

export async function getPatientFollowUps(doctorId: string, patientId: string) {
  const rows = await query<FollowUpRow>(
    `${selectFollowUp} WHERE f.doctor_id = $1 AND f.patient_id = $2 ORDER BY f.follow_up_date DESC, f.follow_up_time DESC`,
    [doctorId, patientId],
  );
  return rows.map(toFollowUp);
}

type CreateFollowUpInput = {
  patientId: string;
  appointmentId?: string;
  followUpDate: string;
  followUpTime: string;
  reason?: string;
  notes?: string;
};

/** Throws Error("PATIENT_NOT_FOUND") or Error("APPOINTMENT_NOT_FOUND"). */
export async function createFollowUp(doctorId: string, input: CreateFollowUpInput) {
  const patient = await query("SELECT 1 FROM patients WHERE id = $1 AND doctor_id = $2", [input.patientId, doctorId]);
  if (!patient.length) throw new Error("PATIENT_NOT_FOUND");

  if (input.appointmentId) {
    const appointment = await query(
      "SELECT 1 FROM appointments WHERE id = $1 AND patient_id = $2 AND doctor_id = $3",
      [input.appointmentId, input.patientId, doctorId],
    );
    if (!appointment.length) throw new Error("APPOINTMENT_NOT_FOUND");
  }

  const id = randomUUID();
  await query(
    `INSERT INTO follow_ups (id, doctor_id, patient_id, appointment_id, follow_up_date, follow_up_time, reason, notes, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PENDING')`,
    [
      id,
      doctorId,
      input.patientId,
      input.appointmentId ?? null,
      input.followUpDate,
      input.followUpTime,
      input.reason ?? null,
      input.notes ?? null,
    ],
  );
  return (await getFollowUpById(doctorId, id))!;
}

async function setStatus(doctorId: string, id: string, status: "COMPLETED" | "CANCELLED") {
  const followUp = await getFollowUpById(doctorId, id);
  if (!followUp) return { kind: "not-found" as const };
  if (followUp.status !== "PENDING") {
    return { kind: "invalid-transition" as const, currentStatus: followUp.status };
  }
  await query(
    `UPDATE follow_ups SET status = $1, completed_at = CASE WHEN $1 = 'COMPLETED' THEN now() END, updated_at = now()
     WHERE id = $2 AND doctor_id = $3`,
    [status, id, doctorId],
  );
  return { kind: "updated" as const, followUp: (await getFollowUpById(doctorId, id))! };
}

export const completeFollowUp = (doctorId: string, id: string) => setStatus(doctorId, id, "COMPLETED");
export const cancelFollowUp = (doctorId: string, id: string) => setStatus(doctorId, id, "CANCELLED");

/**
 * Changes the date, time, reason or notes of a pending follow-up. A new date
 * or time resets the reminder. `rescheduled` says whether the patient needs
 * to hear about it.
 */
export async function updateFollowUp(
  doctorId: string,
  id: string,
  data: { followUpDate?: string; followUpTime?: string; reason?: string; notes?: string },
) {
  const followUp = await getFollowUpById(doctorId, id);
  if (!followUp) return { kind: "not-found" as const };
  if (followUp.status !== "PENDING") {
    return { kind: "invalid-transition" as const, currentStatus: followUp.status };
  }

  const date = data.followUpDate ?? followUp.followUpDate;
  const time = data.followUpTime ?? followUp.followUpTime;
  const rescheduled = date !== followUp.followUpDate || time !== followUp.followUpTime;
  await query(
    `UPDATE follow_ups SET follow_up_date = $1, follow_up_time = $2, reason = $3, notes = $4,
       reminder_sent_at = CASE WHEN $5 THEN NULL ELSE reminder_sent_at END, updated_at = now()
     WHERE id = $6 AND doctor_id = $7`,
    [
      date,
      time,
      data.reason !== undefined ? data.reason || null : followUp.reason,
      data.notes !== undefined ? data.notes || null : followUp.notes,
      rescheduled,
      id,
      doctorId,
    ],
  );
  return { kind: "updated" as const, followUp: (await getFollowUpById(doctorId, id))!, rescheduled };
}

export async function markFollowUpReminded(id: string) {
  await query("UPDATE follow_ups SET reminder_sent_at = now() WHERE id = $1", [id]);
}
