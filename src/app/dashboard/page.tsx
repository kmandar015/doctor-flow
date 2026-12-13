import { CalendarDays, ChevronRight } from "lucide-react";
import Link from "next/link";
import { CLINIC_TIME_ZONE, currentTimeHHMM, todayISO } from "@/lib/dates";
import { countAppointments, listAppointments } from "@/lib/database/appointments";
import { getCurrentDoctorId } from "@/lib/database/auth";
import { getDoctorById } from "@/lib/database/doctors";
import { listFollowUps } from "@/lib/database/followUps";
import { countPatients } from "@/lib/database/patients";
import { toUiAppointment } from "@/lib/appointments/view-models";
import { NewBookingButton } from "../components/NewBookingLauncher";
import { DashboardAppointmentsSection } from "./components/DashboardAppointmentsSection";
import { FollowUpSummary } from "./components/FollowUpSummary";
import { StatsCards } from "./components/StatsCards";
import type { Stat } from "./types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const doctorId = await getCurrentDoctorId();
  const today = todayISO();
  const [doctor, appointments, followUps, patientsCount, completedCount] = await Promise.all([
    getDoctorById(doctorId),
    listAppointments(doctorId, { from: today, status: "CONFIRMED" }),
    listFollowUps(doctorId, { status: "PENDING" }),
    countPatients(doctorId),
    countAppointments(doctorId, "COMPLETED"),
  ]);

  const todaysAppointments = appointments
    .filter((a) => a.appointmentDate === today)
    .map(toUiAppointment);
  const upcomingAppointments = appointments
    .filter((a) => a.appointmentDate > today)
    .map(toUiAppointment);
  const followUpsToday = followUps.filter((f) => f.followUpDate === today).length;

  const statCards: Stat[] = [
    {
      label: "Today's Appointments",
      value: String(todaysAppointments.length).padStart(2, "0"),
      detail: "Scheduled for today",
      trend: todaysAppointments.length > 0 ? `${todaysAppointments.length} today` : "None today",
      icon: "calendar",
      tone: "teal",
    },
    {
      label: "Follow-ups Today",
      value: String(followUpsToday).padStart(2, "0"),
      detail: "Patients due back today",
      trend: followUpsToday > 0 ? `${followUpsToday} due` : "None today",
      icon: "clock",
      tone: "amber",
    },
    {
      label: "Completed",
      value: String(completedCount).padStart(2, "0"),
      detail: "Total completed appointments",
      trend: `${completedCount} done`,
      icon: "check",
      tone: "violet",
    },
    {
      label: "Total Patients",
      value: String(patientsCount),
      detail: "Active patient records",
      trend: `${patientsCount} total`,
      icon: "users",
      tone: "blue",
    },
  ];

  const todayFormatted = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: CLINIC_TIME_ZONE,
  }).format(new Date());

  const hour = Number(currentTimeHHMM().slice(0, 2));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <main className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8 lg:px-10">
      <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="pt-8 md:pt-0">
          <p className="mb-2 text-sm font-medium text-brand">{todayFormatted}</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-800 sm:text-3xl">
            {greeting}, {doctor?.name ?? "Doctor"} <span aria-hidden>👋</span>
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Here&apos;s a quick overview of your practice today.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/calendar"
            className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            <CalendarDays size={18} />
            View calendar
            <ChevronRight size={16} />
          </Link>
          <NewBookingButton />
        </div>
      </div>

      <StatsCards stats={statCards} />

      <FollowUpSummary followUps={followUps} />

      <DashboardAppointmentsSection
        todaysAppointments={todaysAppointments}
        upcomingAppointments={upcomingAppointments}
      />
    </main>
  );
}
