import "server-only";

import { markAppointmentReminded } from "@/lib/database/appointments";
import { query } from "@/lib/database/db";
import { getDoctorById } from "@/lib/database/doctors";
import { markFollowUpReminded } from "@/lib/database/followUps";
import { markPatientWelcomed } from "@/lib/database/patients";
import type { Appointment, FollowUp, Patient } from "@/lib/database/types";
import { addDaysISO, currentTimeHHMM, isPastSlot, todayISO } from "@/lib/dates";
import { sendTemplate } from "./client";
import type { MessageKind } from "./messages";
import type { TemplateName } from "./templates";
import { friendlyDate, friendlyTime } from "./text";

/**
 * Every WhatsApp message the clinic sends to patients. Each one is logged in
 * whatsapp_messages and none of them throws: a failed message never undoes
 * what the doctor saved.
 */

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

async function signature(doctorId: string) {
  const doctor = await getDoctorById(doctorId);
  return doctor ? `${doctor.name}, ${doctor.clinicName}` : "the clinic";
}

/** One visit (appointment or follow-up), whatever the table. */
type Visit = {
  id: string;
  doctorId: string;
  patientName: string;
  phone: string;
  date: string;
  time: string;
  type: "appointment" | "follow-up";
};

const fromAppointment = (a: Appointment): Visit => ({
  id: a.id,
  doctorId: a.doctorId,
  patientName: a.patient.name,
  phone: a.patient.phone,
  date: a.appointmentDate,
  time: a.appointmentTime,
  type: "appointment",
});

const fromFollowUp = (f: FollowUp & { patient: Patient }): Visit => ({
  id: f.id,
  doctorId: f.doctorId,
  patientName: f.patient.name,
  phone: f.patient.phone,
  date: f.followUpDate,
  time: f.followUpTime,
  type: "follow-up",
});

const kinds: Record<Visit["type"], Record<"scheduled" | "rescheduled" | "cancelled" | "reminder", MessageKind>> = {
  appointment: {
    scheduled: "APPOINTMENT_SCHEDULED",
    rescheduled: "APPOINTMENT_RESCHEDULED",
    cancelled: "APPOINTMENT_CANCELLED",
    reminder: "APPOINTMENT_REMINDER",
  },
  "follow-up": {
    scheduled: "FOLLOW_UP_SCHEDULED",
    rescheduled: "FOLLOW_UP_RESCHEDULED",
    cancelled: "FOLLOW_UP_CANCELLED",
    reminder: "FOLLOW_UP_REMINDER",
  },
};

const templates: Record<keyof (typeof kinds)["appointment"], TemplateName> = {
  scheduled: "visit_scheduled",
  rescheduled: "visit_rescheduled",
  cancelled: "visit_cancelled",
  reminder: "visit_reminder",
};

async function sendVisitMessage(visit: Visit, event: keyof typeof templates, by?: string) {
  return sendTemplate(
    visit.phone,
    templates[event],
    [
      firstName(visit.patientName),
      visit.type === "appointment" ? "appointment" : "follow-up visit",
      by ?? (await signature(visit.doctorId)),
      friendlyDate(visit.date),
      friendlyTime(visit.time),
    ],
    {
      doctorId: visit.doctorId,
      kind: kinds[visit.type][event],
      appointmentId: visit.type === "appointment" ? visit.id : null,
      followUpId: visit.type === "follow-up" ? visit.id : null,
    },
  );
}

/**
 * New or moved visit. When it is today or tomorrow this message already does
 * the reminder's job, so the reminder is marked as sent.
 */
async function announce(visit: Visit, event: "scheduled" | "rescheduled") {
  const result = await sendVisitMessage(visit, event);
  if (result.ok && visit.date <= addDaysISO(todayISO(), 1)) {
    await (visit.type === "appointment" ? markAppointmentReminded(visit.id) : markFollowUpReminded(visit.id));
  }
}

// ─── Patients ─────────────────────────────────────────────────────────────────

/** "You are now registered as a patient at <clinic>", once, for a patient the doctor just added. */
export async function notifyWelcome(patient: Patient) {
  const doctor = await getDoctorById(patient.doctorId);
  const result = await sendTemplate(
    patient.phone,
    "patient_registered",
    [firstName(patient.name), doctor?.clinicName ?? "our clinic"],
    { doctorId: patient.doctorId, kind: "WELCOME" },
  );
  if (result.ok) await markPatientWelcomed(patient.doctorId, patient.id);
}

// ─── Appointments ─────────────────────────────────────────────────────────────

export const notifyAppointmentScheduled = (a: Appointment) => announce(fromAppointment(a), "scheduled");
export const notifyAppointmentRescheduled = (a: Appointment) => announce(fromAppointment(a), "rescheduled");

export async function notifyAppointmentCancelled(a: Appointment) {
  if (isPastSlot(a.appointmentDate, a.appointmentTime)) return;
  await sendVisitMessage(fromAppointment(a), "cancelled");
}

// ─── Follow-ups ───────────────────────────────────────────────────────────────

export async function notifyFollowUpScheduled(f: FollowUp) {
  if (f.patient) await announce(fromFollowUp({ ...f, patient: f.patient }), "scheduled");
}

export async function notifyFollowUpRescheduled(f: FollowUp) {
  if (f.patient) await announce(fromFollowUp({ ...f, patient: f.patient }), "rescheduled");
}

export async function notifyFollowUpCancelled(f: FollowUp) {
  if (!f.patient || isPastSlot(f.followUpDate, f.followUpTime)) return;
  await sendVisitMessage(fromFollowUp({ ...f, patient: f.patient }), "cancelled");
}

// ─── Day-before reminders ─────────────────────────────────────────────────────

/** Reminders go out only in daytime, clinic time. */
const REMINDER_HOURS = { from: "08:00", to: "21:00" };

type DueRow = {
  id: string;
  doctorId: string;
  patientName: string;
  phone: string;
  date: string;
  time: string;
};

/**
 * Reminds every patient with a visit tomorrow (confirmed appointments and
 * pending follow-ups) that has not been reminded yet. Safe to call as often
 * as you like, e.g. hourly: each visit is reminded once.
 */
export async function sendDueReminders({ ignoreQuietHours = false } = {}) {
  const now = currentTimeHHMM();
  if (!ignoreQuietHours && (now < REMINDER_HOURS.from || now >= REMINDER_HOURS.to)) {
    return { skipped: "outside reminder hours", sent: 0, failed: 0 };
  }
  const tomorrow = addDaysISO(todayISO(), 1);

  const appointments = await query<DueRow>(
    `SELECT a.id, a.doctor_id AS "doctorId", p.name AS "patientName", p.phone,
       a.appointment_date AS date, a.appointment_time AS time
     FROM appointments a JOIN patients p ON p.id = a.patient_id
     WHERE a.status = 'CONFIRMED' AND a.reminder_sent_at IS NULL AND a.appointment_date = $1`,
    [tomorrow],
  );
  const followUps = await query<DueRow>(
    `SELECT f.id, f.doctor_id AS "doctorId", p.name AS "patientName", p.phone,
       f.follow_up_date AS date, f.follow_up_time AS time
     FROM follow_ups f JOIN patients p ON p.id = f.patient_id
     WHERE f.status = 'PENDING' AND f.reminder_sent_at IS NULL AND f.follow_up_date = $1`,
    [tomorrow],
  );

  let sent = 0;
  let failed = 0;
  const signatures = new Map<string, string>();
  const due = [
    ...appointments.map((row) => ({ ...row, type: "appointment" as const })),
    ...followUps.map((row) => ({ ...row, type: "follow-up" as const })),
  ];
  for (const visit of due) {
    if (!signatures.has(visit.doctorId)) signatures.set(visit.doctorId, await signature(visit.doctorId));
    const result = await sendVisitMessage(visit, "reminder", signatures.get(visit.doctorId));
    if (!result.ok) {
      failed++;
      continue;
    }
    await (visit.type === "appointment" ? markAppointmentReminded(visit.id) : markFollowUpReminded(visit.id));
    sent++;
  }

  return { sent, failed, appointments: appointments.length, followUps: followUps.length };
}
