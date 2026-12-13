import { NextRequest, NextResponse } from "next/server";
import { getCurrentDoctorId } from "@/lib/database/auth";
import { createFollowUp, listFollowUps, type FollowUpFilter } from "@/lib/database/followUps";
import { followUpStatuses, type FollowUpStatus } from "@/lib/database/types";
import { isPastSlot } from "@/lib/dates";
import { notifyFollowUpScheduled } from "@/lib/whatsapp/notify";

export const runtime = "nodejs";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const filters: FollowUpFilter[] = ["today", "upcoming", "overdue", "completed", "all"];

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const status = searchParams.get("status");
  const filter = searchParams.get("filter");
  if (status && !followUpStatuses.includes(status as FollowUpStatus)) {
    return NextResponse.json({ error: "Invalid status filter." }, { status: 400 });
  }
  if (filter && !filters.includes(filter as FollowUpFilter)) {
    return NextResponse.json({ error: "Invalid filter." }, { status: 400 });
  }
  return NextResponse.json({
    followUps: await listFollowUps(await getCurrentDoctorId(), {
      status: (status as FollowUpStatus | null) ?? undefined,
      filter: (filter as FollowUpFilter | null) ?? undefined,
    }),
  });
}

/** The doctor sets a follow-up; the patient gets a WhatsApp message. */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const input = body as {
    patientId?: unknown;
    appointmentId?: unknown;
    followUpDate?: unknown;
    followUpTime?: unknown;
    reason?: unknown;
    notes?: unknown;
  };
  if (
    typeof input.patientId !== "string" ||
    !input.patientId.trim() ||
    typeof input.followUpDate !== "string" ||
    !datePattern.test(input.followUpDate) ||
    typeof input.followUpTime !== "string" ||
    !timePattern.test(input.followUpTime)
  ) {
    return NextResponse.json(
      { error: "Patient, a valid follow-up date and a valid time are required." },
      { status: 400 },
    );
  }
  if (isPastSlot(input.followUpDate, input.followUpTime)) {
    return NextResponse.json({ error: "This time has already passed. Pick a later time." }, { status: 400 });
  }

  const text = (value: unknown, max = 500) =>
    typeof value === "string" ? value.trim().slice(0, max) || undefined : undefined;

  try {
    const followUp = await createFollowUp(await getCurrentDoctorId(), {
      patientId: input.patientId.trim(),
      appointmentId: text(input.appointmentId),
      followUpDate: input.followUpDate,
      followUpTime: input.followUpTime,
      reason: text(input.reason),
      notes: text(input.notes, 1000),
    });
    await notifyFollowUpScheduled(followUp);
    return NextResponse.json({ followUp }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "PATIENT_NOT_FOUND") {
      return NextResponse.json({ error: "Patient not found." }, { status: 404 });
    }
    if (error instanceof Error && error.message === "APPOINTMENT_NOT_FOUND") {
      return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
    }
    console.error("Create follow-up failed:", error);
    return NextResponse.json({ error: "An unexpected error occurred." }, { status: 500 });
  }
}
