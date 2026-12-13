import { NextRequest, NextResponse } from "next/server";
import { getCurrentDoctorId } from "@/lib/database/auth";
import { createAppointment, listAppointments } from "@/lib/database/appointments";
import { appointmentStatuses, type AppointmentStatus } from "@/lib/database/types";
import { currentTimeHHMM, todayISO } from "@/lib/dates";
import { normalizePhone } from "@/lib/phone";
import { notifyAppointmentScheduled, notifyWelcome } from "@/lib/whatsapp/notify";

export const runtime = "nodejs";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const genders = ["Male", "Female", "Other"];

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const status = searchParams.get("status");
  const date = searchParams.get("date");
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  if (
    (status && !appointmentStatuses.includes(status as AppointmentStatus)) ||
    [date, from, to].some((value) => value && !datePattern.test(value))
  ) {
    return NextResponse.json({ error: "Invalid appointment filter." }, { status: 400 });
  }
  return NextResponse.json({
    appointments: await listAppointments(await getCurrentDoctorId(), {
      status: (status as AppointmentStatus | null) ?? undefined,
      date: date ?? undefined,
      from: from ?? undefined,
      to: to ?? undefined,
    }),
  });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid appointment request." }, { status: 400 });
  }
  const input = body as {
    patient?: { name?: unknown; phone?: unknown; email?: unknown; dateOfBirth?: unknown; gender?: unknown };
    appointmentDate?: unknown;
    appointmentTime?: unknown;
    reason?: unknown;
    notes?: unknown;
    walkIn?: unknown;
  };
  const patient = input.patient;
  // A walk-in is booked at the clinic's current date and time.
  const walkIn = input.walkIn === true;
  const date = walkIn ? todayISO() : input.appointmentDate;
  const time = walkIn ? currentTimeHHMM() : input.appointmentTime;
  const text = (value: unknown, max = 500) =>
    typeof value === "string" ? value.trim().slice(0, max) || undefined : undefined;

  if (
    !patient ||
    typeof patient.name !== "string" ||
    !patient.name.trim() ||
    typeof patient.phone !== "string" ||
    !normalizePhone(patient.phone) ||
    typeof date !== "string" ||
    !datePattern.test(date) ||
    typeof time !== "string" ||
    !timePattern.test(time)
  ) {
    return NextResponse.json(
      { error: "Patient name, a valid phone number, a valid date, and a valid time are required." },
      { status: 400 },
    );
  }
  const dateOfBirth = text(patient.dateOfBirth);
  const gender = text(patient.gender);
  if (dateOfBirth && (!datePattern.test(dateOfBirth) || dateOfBirth > todayISO())) {
    return NextResponse.json({ error: "Enter a valid date of birth that is not in the future." }, { status: 400 });
  }
  if (gender && !genders.includes(gender)) {
    return NextResponse.json({ error: "Invalid gender." }, { status: 400 });
  }

  try {
    const doctorId = await getCurrentDoctorId();
    const { appointment, newPatient } = await createAppointment(doctorId, {
      patient: {
        name: patient.name.trim().slice(0, 200),
        phone: normalizePhone(patient.phone)!,
        email: text(patient.email, 200),
        dateOfBirth,
        gender,
      },
      appointmentDate: date,
      appointmentTime: time,
      reason: text(input.reason),
      notes: text(input.notes, 1000),
      walkIn,
    });
    if (newPatient) await notifyWelcome(newPatient);
    // A walk-in is already at the clinic: no booking message needed.
    if (!walkIn) await notifyAppointmentScheduled(appointment);
    return NextResponse.json({ appointment, newPatient: !!newPatient }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "CONFLICT") {
      return NextResponse.json(
        { error: "Another patient is already booked at this time. Please choose another time." },
        { status: 409 },
      );
    }
    if (error instanceof Error && error.message === "PAST") {
      return NextResponse.json({ error: "This time has already passed. Pick a later time." }, { status: 400 });
    }
    console.error("Create appointment failed:", error);
    return NextResponse.json({ error: "An unexpected error occurred." }, { status: 500 });
  }
}
