"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Clock3 } from "lucide-react";
import Link from "next/link";
import { AppointmentAvatar } from "../../dashboard/components/AppointmentAvatar";
import { AppointmentDetail } from "../../components/AppointmentDetail";
import { FollowUpDetailDrawer } from "../../follow-ups/components/FollowUpDetailDrawer";
import { formatTime } from "@/lib/appointments/view-models";

// ─── Types ────────────────────────────────────────────────────────────────────

/** An appointment or a follow-up, as one row of the day's schedule. */
export type CalendarEntry = {
  id: string;
  type: "appointment" | "follow-up";
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  patient: string;
  initials: string;
  color: "blue" | "violet" | "green" | "peach";
  reason: string;
};

// ─── Constants ────────────────────────────────────────────────────────────────

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const DAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Pads a number to 2 digits. */
const pad = (n: number) => String(n).padStart(2, "0");

/** Returns YYYY-MM-DD for (year, month 0-indexed, day). */
const toDateStr = (year: number, month: number, day: number) =>
  `${year}-${pad(month + 1)}-${pad(day)}`;

/** Number of blank cells before the 1st of the month (Monday-first grid). */
const firstDayOffset = (year: number, month: number) =>
  (new Date(year, month, 1).getDay() + 6) % 7;

/** Number of days in a given month. */
const daysInMonth = (year: number, month: number) =>
  new Date(year, month + 1, 0).getDate();

// ─── Component ────────────────────────────────────────────────────────────────

import { todayISO } from "@/lib/dates";

export function CalendarClient({ entries }: { entries: CalendarEntry[] }) {
  const router = useRouter();
  const todayStr = todayISO();
  const [todayYear, todayMonth, todayDay] = todayStr.split("-").map(Number);

  const [year, setYear] = useState(todayYear);
  const [month, setMonth] = useState(todayMonth - 1); // 0-indexed
  const [selectedDay, setSelectedDay] = useState(todayDay);
  const [selected, setSelected] = useState<Pick<CalendarEntry, "id" | "type"> | null>(null);

  // ── Month navigation ──
  function prevMonth() {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
    setSelectedDay(1);
  }
  function nextMonth() {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
    setSelectedDay(1);
  }

  // ── Derived values ──
  const totalDays = daysInMonth(year, month);
  const blanks = firstDayOffset(year, month);
  const selectedDateStr = toDateStr(year, month, selectedDay);

  // Dates in the current month that have at least one visit
  const appointmentDates = new Set(
    entries
      .filter((a) => {
        const [y, m] = a.date.split("-").map(Number);
        return y === year && m === month + 1;
      })
      .map((a) => a.date),
  );

  // Visits on the selected day, by time
  const dayEntries = entries
    .filter((e) => e.date === selectedDateStr)
    .sort((a, b) => a.time.localeCompare(b.time));

  const selectedDateLabel = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(year, month, selectedDay));

  const isToday = selectedDateStr === todayStr;

  return (
    <>
      <div className="mt-7 grid gap-6 xl:grid-cols-[1.55fr_0.8fr]">
        {/* ── Calendar grid ── */}
        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
          {/* Month navigation */}
          <div className="mb-7 flex items-center justify-between">
            <button
              aria-label="Previous month"
              onClick={prevMonth}
              className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
            >
              <ChevronLeft size={18} />
            </button>
            <h2 className="font-bold text-slate-800">
              {MONTH_NAMES[month]} {year}
            </h2>
            <button
              aria-label="Next month"
              onClick={nextMonth}
              className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          {/* Day-of-week headers */}
          <div className="grid grid-cols-7 text-center text-xs font-bold uppercase tracking-wide text-slate-400">
            {DAY_HEADERS.map((day) => (
              <span key={day} className="pb-4">
                {day}
              </span>
            ))}
          </div>

          {/* Date cells */}
          <div className="grid grid-cols-7 gap-y-2">
            {/* Blank padding cells */}
            {Array.from({ length: blanks }, (_, i) => (
              <span key={`blank-${i}`} />
            ))}

            {/* Day buttons */}
            {Array.from({ length: totalDays }, (_, i) => {
              const day = i + 1;
              const dateStr = toDateStr(year, month, day);
              const hasAppt = appointmentDates.has(dateStr);
              const active = day === selectedDay;
              const isCurrentDay = dateStr === todayStr;

              return (
                <button
                  key={day}
                  onClick={() => setSelectedDay(day)}
                  className="mx-auto flex h-10 w-10 flex-col items-center justify-center rounded-xl text-sm font-semibold text-slate-600 transition hover:bg-teal-50"
                >
                  <span
                    className={`grid h-8 w-8 place-items-center rounded-lg ${
                      active
                        ? "bg-brand text-white shadow-md shadow-teal-900/15"
                        : isCurrentDay
                          ? "ring-2 ring-brand ring-offset-1"
                          : ""
                    }`}
                  >
                    {day}
                  </span>
                  {hasAppt && (
                    <i
                      className={`h-1 w-1 rounded-full ${active ? "bg-white" : "bg-brand"}`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* ── Day schedule ── */}
        <aside className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
          <p className="text-sm font-medium text-brand">{selectedDateLabel}</p>
          <h2 className="mt-2 text-xl font-bold text-slate-800">
            {isToday
              ? "Today's schedule"
              : `Schedule · ${selectedDay} ${MONTH_NAMES[month]}`}
          </h2>

          <div className="mt-6 space-y-4">
            {dayEntries.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                No visits on this day.
              </p>
            ) : (
              dayEntries.map((entry) => (
                <div key={`${entry.type}-${entry.id}`} className="flex w-full gap-3 text-left">
                  <p className="w-14 pt-1 text-xs font-bold text-slate-500">
                    {formatTime(entry.time)}
                  </p>
                  <button
                    onClick={() => setSelected({ id: entry.id, type: entry.type })}
                    className={`flex min-w-0 flex-1 items-center gap-2 border-l-2 pl-3 transition hover:opacity-70 ${
                      entry.type === "follow-up" ? "border-blue-400" : "border-brand"
                    }`}
                  >
                    <AppointmentAvatar initials={entry.initials} color={entry.color} size="sm" />
                    <div className="min-w-0 text-left">
                      <p className="truncate text-sm font-semibold text-slate-700">
                        {entry.patient}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-400">
                        {entry.type === "follow-up" ? `Follow-up · ${entry.reason}` : entry.reason}
                      </p>
                    </div>
                  </button>
                </div>
              ))
            )}
          </div>

          <Link
            href="/follow-ups?filter=upcoming"
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-50 py-3 text-sm font-bold text-brand hover:bg-teal-100"
          >
            <Clock3 size={16} />
            View upcoming follow-ups
          </Link>
        </aside>
      </div>

      {/* Detail drawers */}
      <AppointmentDetail
        appointmentId={selected?.type === "appointment" ? selected.id : null}
        onClose={() => setSelected(null)}
      />
      {selected?.type === "follow-up" && (
        <FollowUpDetailDrawer
          followUpId={selected.id}
          onClose={() => setSelected(null)}
          onChanged={() => router.refresh()}
        />
      )}
    </>
  );
}
