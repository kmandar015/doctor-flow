import "server-only";

import { randomUUID } from "node:crypto";
import { query, queryOne } from "@/lib/database/db";

export type MessageDirection = "IN" | "OUT";
export type MessageStatus = "RECEIVED" | "SENT" | "DELIVERED" | "READ" | "FAILED" | "SIMULATED";

/** What a message was about; shown as a label on the patient's page. */
export type MessageKind =
  | "WELCOME"
  | "APPOINTMENT_SCHEDULED"
  | "APPOINTMENT_RESCHEDULED"
  | "APPOINTMENT_CANCELLED"
  | "APPOINTMENT_REMINDER"
  | "FOLLOW_UP_SCHEDULED"
  | "FOLLOW_UP_RESCHEDULED"
  | "FOLLOW_UP_CANCELLED"
  | "FOLLOW_UP_REMINDER"
  | "PATIENT"
  | "AUTO_REPLY";

export type WhatsAppMessage = {
  id: string;
  direction: MessageDirection;
  kind: MessageKind;
  body: string;
  status: MessageStatus;
  error: string | null;
  createdAt: string;
};

export async function logMessage(input: {
  doctorId: string;
  phone: string;
  direction: MessageDirection;
  kind: MessageKind;
  body: string;
  status: MessageStatus;
  providerMessageId?: string | null;
  error?: string | null;
  appointmentId?: string | null;
  followUpId?: string | null;
}) {
  const id = randomUUID();
  await query(
    `INSERT INTO whatsapp_messages (id, doctor_id, patient_id, phone, direction, kind, body, status,
       provider_message_id, error, appointment_id, follow_up_id)
     VALUES ($1, $2, (SELECT id FROM patients WHERE doctor_id = $2 AND phone = $3), $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (provider_message_id) WHERE provider_message_id IS NOT NULL DO NOTHING`,
    [
      id,
      input.doctorId,
      input.phone,
      input.direction,
      input.kind,
      input.body,
      input.status,
      input.providerMessageId ?? null,
      input.error ?? null,
      input.appointmentId ?? null,
      input.followUpId ?? null,
    ],
  );
  return id;
}

/**
 * Which doctor an incoming WhatsApp message belongs to. All doctors share one
 * number, so the sender's phone decides: the doctor who last messaged that
 * number, else the doctor who most recently registered it, else the fallback.
 */
export async function doctorForIncoming(phone: string, fallbackDoctorId: string) {
  const row = await queryOne<{ doctorId: string }>(
    `SELECT doctor_id AS "doctorId" FROM (
       (SELECT doctor_id, 1 AS source, created_at FROM whatsapp_messages
        WHERE phone = $1 AND direction = 'OUT' ORDER BY created_at DESC LIMIT 1)
       UNION ALL
       (SELECT doctor_id, 2 AS source, created_at FROM patients
        WHERE phone = $1 ORDER BY created_at DESC LIMIT 1)
     ) AS candidates
     ORDER BY source LIMIT 1`,
    [phone],
  );
  return row?.doctorId ?? fallbackDoctorId;
}

/** True when Meta already delivered this incoming message to us (webhooks retry). */
export async function isDuplicateIncoming(providerMessageId: string) {
  return !!(await queryOne("SELECT 1 FROM whatsapp_messages WHERE provider_message_id = $1", [providerMessageId]));
}

/** True when the clinic auto-replied to this number in the last 24 hours. */
export async function autoRepliedRecently(doctorId: string, phone: string) {
  return !!(await queryOne(
    `SELECT 1 FROM whatsapp_messages
     WHERE doctor_id = $1 AND phone = $2 AND kind = 'AUTO_REPLY' AND created_at > now() - interval '24 hours'
     LIMIT 1`,
    [doctorId, phone],
  ));
}

const statusRank = { SENT: 1, DELIVERED: 2, READ: 3 } as const;

/**
 * Applies a delivery update from Meta (sent → delivered → read, or failed).
 * Updates arrive out of order, so a status never moves backwards.
 */
export async function updateMessageStatus(
  providerMessageId: string,
  status: "SENT" | "DELIVERED" | "READ" | "FAILED",
  error?: string | null,
) {
  if (status === "FAILED") {
    await query(
      "UPDATE whatsapp_messages SET status = 'FAILED', error = $2 WHERE provider_message_id = $1 AND direction = 'OUT'",
      [providerMessageId, error ?? "Not delivered"],
    );
    return;
  }
  await query(
    `UPDATE whatsapp_messages SET status = $2
     WHERE provider_message_id = $1 AND direction = 'OUT'
       AND (CASE status WHEN 'SENT' THEN 1 WHEN 'DELIVERED' THEN 2 WHEN 'READ' THEN 3 ELSE 99 END) < $3`,
    [providerMessageId, status, statusRank[status]],
  );
}

export async function listMessagesForPatient(doctorId: string, patientId: string) {
  return query<WhatsAppMessage>(
    `SELECT id, direction, kind, body, status, error, created_at AS "createdAt"
     FROM whatsapp_messages WHERE doctor_id = $1 AND patient_id = $2
     ORDER BY created_at, id`,
    [doctorId, patientId],
  );
}
