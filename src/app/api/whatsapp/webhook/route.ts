import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getWhatsAppDoctorId } from "@/lib/database/auth";
import { getDoctorById } from "@/lib/database/doctors";
import { normalizePhone } from "@/lib/phone";
import { sendText } from "@/lib/whatsapp/client";
import { getWhatsAppConfig } from "@/lib/whatsapp/config";
import {
  autoRepliedRecently,
  doctorForIncoming,
  isDuplicateIncoming,
  logMessage,
  updateMessageStatus,
} from "@/lib/whatsapp/messages";

export const runtime = "nodejs";

/**
 * Meta calls GET once when you save the webhook URL, to check you own it.
 * https://developers.facebook.com/docs/graph-api/webhooks/getting-started
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const { verifyToken } = getWhatsAppConfig();
  if (
    verifyToken &&
    params.get("hub.mode") === "subscribe" &&
    params.get("hub.verify_token") === verifyToken
  ) {
    return new NextResponse(params.get("hub.challenge") ?? "", { status: 200 });
  }
  return NextResponse.json({ error: "Verification failed." }, { status: 403 });
}

function hasValidSignature(rawBody: string, header: string | null, appSecret: string) {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest();
  const received = Buffer.from(header.slice("sha256=".length), "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

type IncomingMessage = {
  from: string;
  id: string;
  type: string;
  text?: { body?: string };
  button?: { text?: string };
};

type StatusUpdate = {
  id: string;
  status: "sent" | "delivered" | "read" | "failed";
  errors?: Array<{ code?: number; title?: string; message?: string; error_data?: { details?: string } }>;
};

type WebhookBody = {
  entry?: Array<{
    changes?: Array<{ value?: { messages?: IncomingMessage[]; statuses?: StatusUpdate[] } }>;
  }>;
};

function messageText(message: IncomingMessage) {
  if (message.type === "text") return message.text?.body ?? "";
  if (message.type === "button") return message.button?.text ?? "";
  return `[${message.type}]`; // image, voice note, location, ...
}

/**
 * Patients cannot book here: this number only sends updates. Anything a
 * patient writes is logged, and they get one polite reply per day pointing
 * them to the clinic's phone.
 */
async function handleIncoming(message: IncomingMessage) {
  const phone = normalizePhone(`+${message.from}`);
  if (!phone || (await isDuplicateIncoming(message.id))) return;

  // The reply goes to the patient's own doctor, so their clinic's phone is given.
  const doctorId = await doctorForIncoming(phone, getWhatsAppDoctorId());
  const doctor = await getDoctorById(doctorId);
  if (!doctor) {
    console.warn(`WhatsApp message from an unknown number skipped: WHATSAPP_DOCTOR_ID "${doctorId}" is not a doctor.`);
    return;
  }

  await logMessage({
    doctorId,
    phone,
    direction: "IN",
    kind: "PATIENT",
    body: messageText(message) || "(empty)",
    status: "RECEIVED",
    providerMessageId: message.id,
  });

  if (await autoRepliedRecently(doctorId, phone)) return;
  const clinic = doctor.clinicName || "the clinic";
  const call = doctor.phone ? ` please call ${doctor.phone}` : " please contact the clinic";
  await sendText(
    phone,
    `Thank you for your message. This number only sends appointment updates from ${clinic} and is not monitored. To book or ask anything,${call}.`,
    { doctorId, kind: "AUTO_REPLY" },
  );
}

const statusMap = { sent: "SENT", delivered: "DELIVERED", read: "READ", failed: "FAILED" } as const;

/** Incoming messages and delivery updates for messages we sent. */
export async function POST(request: NextRequest) {
  const config = getWhatsAppConfig();
  const rawBody = await request.text();

  if (config.appSecret) {
    if (!hasValidSignature(rawBody, request.headers.get("x-hub-signature-256"), config.appSecret)) {
      console.warn("WhatsApp webhook rejected: signature does not match WHATSAPP_APP_SECRET.");
      return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    console.error("WHATSAPP_APP_SECRET is not set; rejecting webhook call.");
    return NextResponse.json({ error: "Webhook not configured." }, { status: 503 });
  }

  let body: WebhookBody;
  try {
    body = JSON.parse(rawBody) as WebhookBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const update of change.value?.statuses ?? []) {
        const status = statusMap[update.status];
        if (!status) continue;
        const error = update.errors?.[0];
        await updateMessageStatus(
          update.id,
          status,
          error ? [error.title ?? error.message, error.error_data?.details].filter(Boolean).join(": ") : null,
        );
      }
      for (const message of change.value?.messages ?? []) {
        await handleIncoming(message);
      }
    }
  }

  // Always 200 for a valid call, or Meta keeps retrying the same delivery.
  return NextResponse.json({ ok: true });
}
