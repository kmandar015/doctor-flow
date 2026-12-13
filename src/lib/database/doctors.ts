import "server-only";

import { query, queryOne } from "./db";
import type { Doctor } from "./types";

const doctorColumns = `id, name, email, phone, specialization, clinic_name AS "clinicName"`;

export async function getDoctorById(id: string) {
  return queryOne<Doctor>(`SELECT ${doctorColumns} FROM doctors WHERE id = $1`, [id]);
}

/** For sign-in only: includes the password hash. */
export async function getDoctorCredentialsByEmail(email: string) {
  const row = await queryOne<Doctor & { passwordHash: string | null }>(
    `SELECT ${doctorColumns}, password_hash AS "passwordHash" FROM doctors WHERE lower(email) = lower($1)`,
    [email],
  );
  if (!row) return null;
  const { passwordHash, ...doctor } = row;
  return { doctor, passwordHash };
}

export type UpdateDoctorInput = {
  name: string;
  phone: string;
  specialization: string;
  clinicName: string;
};

export async function updateDoctorProfile(id: string, input: UpdateDoctorInput) {
  await query(
    `UPDATE doctors SET name = $1, phone = $2, specialization = $3, clinic_name = $4, updated_at = now()
     WHERE id = $5`,
    [input.name, input.phone, input.specialization, input.clinicName, id],
  );
  return getDoctorById(id);
}

/** "Dr. Meera Shah" -> "MS" (skips the "Dr." title). */
export function doctorInitials(name: string) {
  return name
    .replace(/^dr\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
