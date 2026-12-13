import { addDaysISO, todayISO } from "@/lib/dates";
import type { Queryable } from "./db";

/**
 * Demo data for development (and demo deployments with SEED_DEMO_DATA=true).
 * Runs only while the database has no doctors. Seeded rows are marked as
 * already welcomed and reminded, so the demo never messages these numbers.
 */

const DOCTOR = "doctor-meera-shah";
const day = (offset: number) => addDaysISO(todayISO(), offset);

// [id, name, phone, email, date_of_birth, gender, address, notes]
const patients: Array<[string, string, string, string | null, string, string, string | null, string | null]> = [
  ["patient-aarav-mehta", "Aarav Mehta", "+919876542618", "aarav.mehta@example.test", "1984-04-12", "Male", null, null],
  ["patient-neha-kulkarni", "Neha Kulkarni", "+919822418490", "neha.kulkarni@example.test", "1995-08-21", "Female", null, null],
  ["patient-vikram-singh", "Vikram Singh", "+919811184731", null, "1973-10-03", "Male", null, null],
  ["patient-priya-patil", "Priya Patil", "+919764299103", "priya.patil@example.test", "1997-02-15", "Female", null, null],
  ["patient-rahul-sharma", "Rahul Sharma", "+919981232167", null, "1992-11-09", "Male", null, null],
  ["patient-sunita-desai", "Sunita Desai", "+919654321987", null, "1961-03-28", "Female", "42 Shivaji Nagar, Pune", "Diabetic, regular checkups needed"],
];

// [id, patient_id, date, time, reason, status]
const appointments: Array<[string, string, string, string, string, string]> = [
  ["appointment-aarav-today", "patient-aarav-mehta", day(0), "10:00", "Routine health checkup", "CONFIRMED"],
  ["appointment-neha-today", "patient-neha-kulkarni", day(0), "11:30", "Skin consultation", "CONFIRMED"],
  ["appointment-rahul-today", "patient-rahul-sharma", day(0), "18:00", "General consultation", "CONFIRMED"],
  ["appointment-priya-upcoming", "patient-priya-patil", day(2), "17:30", "Review after treatment", "CONFIRMED"],
  ["appointment-vikram-completed", "patient-vikram-singh", day(-1), "14:00", "Blood pressure review", "COMPLETED"],
  ["appointment-neha-cancelled", "patient-neha-kulkarni", day(2), "10:30", "Follow-up consultation", "CANCELLED"],
  ["appointment-aarav-past", "patient-aarav-mehta", day(-7), "10:00", "Blood test review", "COMPLETED"],
  ["appointment-sunita-past", "patient-sunita-desai", day(-3), "09:30", "Diabetes review", "COMPLETED"],
];

// [id, patient_id, appointment_id, date, time, reason, notes, status]
const followUps: Array<[string, string, string | null, string, string, string, string | null, string]> = [
  ["followup-vikram-today", "patient-vikram-singh", "appointment-vikram-completed", day(0), "16:00", "Check BP after new medication", null, "PENDING"],
  ["followup-aarav-upcoming", "patient-aarav-mehta", "appointment-aarav-past", day(5), "15:30", "Routine 5-day check", "Patient prefers afternoons", "PENDING"],
  ["followup-sunita-overdue", "patient-sunita-desai", null, day(-2), "11:00", "Monthly diabetes review", null, "PENDING"],
  ["followup-neha-completed", "patient-neha-kulkarni", null, day(-5), "12:00", "Skin reaction check", null, "COMPLETED"],
];

export async function seedDevelopmentDatabase(db: Queryable) {
  const [{ count }] = await db.query<{ count: number }>("SELECT COUNT(*) AS count FROM doctors");
  if (count > 0) return;

  await db.query(
    `INSERT INTO doctors (id, name, email, phone, specialization, clinic_name)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [DOCTOR, "Dr. Meera Shah", "meera.shah@doctorflow.test", "+91 98765 21098", "General Physician", "Meera Care Clinic"],
  );

  for (const [id, name, phone, email, dob, gender, address, notes] of patients) {
    await db.query(
      `INSERT INTO patients (id, doctor_id, name, phone, email, date_of_birth, gender, address, notes, welcomed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())`,
      [id, DOCTOR, name, phone, email, dob, gender, address, notes],
    );
  }

  for (const [id, patientId, date, time, reason, status] of appointments) {
    await db.query(
      `INSERT INTO appointments (id, doctor_id, patient_id, appointment_date, appointment_time, reason, status, reminder_sent_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now())`,
      [id, DOCTOR, patientId, date, time, reason, status],
    );
  }

  for (const [id, patientId, appointmentId, date, time, reason, notes, status] of followUps) {
    await db.query(
      `INSERT INTO follow_ups (id, doctor_id, patient_id, appointment_id, follow_up_date, follow_up_time,
         reason, notes, status, completed_at, reminder_sent_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())`,
      [id, DOCTOR, patientId, appointmentId, date, time, reason, notes, status, status === "COMPLETED" ? new Date().toISOString() : null],
    );
  }
}
