import { listAppointments } from "@/lib/database/appointments";
import { getCurrentDoctorId } from "@/lib/database/auth";
import { listFollowUps } from "@/lib/database/followUps";
import { deriveColor, deriveInitials } from "@/lib/appointments/view-models";
import { CalendarClient, type CalendarEntry } from "./components/CalendarClient";

export const dynamic = "force-dynamic";

export default async function CalendarPage() {
  const doctorId = await getCurrentDoctorId();
  const [appointments, followUps] = await Promise.all([
    listAppointments(doctorId, { status: "CONFIRMED" }),
    listFollowUps(doctorId, { status: "PENDING" }),
  ]);

  // Pass only what CalendarClient needs: active visits of both kinds.
  const entries: CalendarEntry[] = [
    ...appointments.map((a) => ({
      id: a.id,
      type: "appointment" as const,
      date: a.appointmentDate,
      time: a.appointmentTime,
      patient: a.patient.name,
      initials: deriveInitials(a.patient.name),
      color: deriveColor(a.patient.name),
      reason: a.reason ?? "General consultation",
    })),
    ...followUps.map((f) => ({
      id: f.id,
      type: "follow-up" as const,
      date: f.followUpDate,
      time: f.followUpTime,
      patient: f.patient?.name ?? "Patient",
      initials: deriveInitials(f.patient?.name ?? "Patient"),
      color: deriveColor(f.patient?.name ?? "Patient"),
      reason: f.reason ?? "Check-up",
    })),
  ];

  return (
    <main className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8 lg:px-10">
      <div className="pt-8 md:pt-0">
        <p className="text-sm font-medium text-brand">Schedule</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-800">Calendar</h1>
        <p className="mt-2 text-sm text-slate-400">See your appointments and follow-ups by day.</p>
      </div>
      <CalendarClient entries={entries} />
    </main>
  );
}
