import { NextResponse } from "next/server";
import { getCurrentDoctorId } from "@/lib/database/auth";
import { getAppointment, rescheduleAppointment } from "@/lib/database/appointments";
import { notifyAppointmentRescheduled } from "@/lib/whatsapp/notify";

export const runtime = "nodejs";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const appointment = await getAppointment(await getCurrentDoctorId(), (await params).id);
  return appointment
    ? NextResponse.json({ appointment })
    : NextResponse.json({ error: "Appointment not found." }, { status: 404 });
}

/** Reschedules: { appointmentDate, appointmentTime }. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let body: { appointmentDate?: unknown; appointmentTime?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const { appointmentDate, appointmentTime } = body;
  if (
    typeof appointmentDate !== "string" ||
    !datePattern.test(appointmentDate) ||
    typeof appointmentTime !== "string" ||
    !timePattern.test(appointmentTime)
  ) {
    return NextResponse.json(
      { error: "Valid appointmentDate and appointmentTime are required." },
      { status: 400 },
    );
  }

  const result = await rescheduleAppointment(
    await getCurrentDoctorId(),
    (await params).id,
    appointmentDate,
    appointmentTime,
  );

  switch (result.kind) {
    case "not-found":
      return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
    case "not-active":
      return NextResponse.json({ error: "Only a confirmed appointment can be moved." }, { status: 409 });
    case "past":
      return NextResponse.json({ error: "This time has already passed. Pick a later time." }, { status: 400 });
    case "conflict":
      return NextResponse.json(
        { error: "Another patient is already booked at this time. Please choose another time." },
        { status: 409 },
      );
    case "updated":
      await notifyAppointmentRescheduled(result.appointment);
      return NextResponse.json({ appointment: result.appointment });
  }
}
