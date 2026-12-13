"use client";

import { useEffect, useState } from "react";
import { formatPhone } from "@/lib/phone";
import { Search, UserPlus, MoreHorizontal } from "lucide-react";
import { AppointmentAvatar } from "@/app/dashboard/components/AppointmentAvatar";
import { TableRowsSkeleton } from "@/app/components/Skeleton";
import { useGetPatientsQuery } from "@/lib/store/api";
import {
  deriveAge,
  deriveColor,
  deriveInitials,
  formatDate,
} from "@/lib/appointments/view-models";
import { RegisterPatientDrawer } from "./RegisterPatientDrawer";
import { PatientDetailDrawer } from "./PatientDetailDrawer";

const COLUMNS = "lg:grid-cols-[1.45fr_1fr_1.2fr_0.8fr_36px]";

// ─── Component ────────────────────────────────────────────────────────────────

export function PatientsClient() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [registerOpen, setRegisterOpen] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    null,
  );

  // Search once typing pauses.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const {
    currentData: patients,
    isFetching,
    isError,
  } = useGetPatientsQuery(search);
  // A skeleton only when there is nothing yet to show for this search.
  const isLoading = isFetching && !patients;
  const error = !isFetching && isError ? "Unable to load patients. Please try again." : null;

  return (
    <>
      {/* Toolbar */}
      <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-slate-400 shadow-sm sm:w-80">
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-transparent text-sm text-slate-700 outline-none"
            placeholder="Search by patient name..."
          />
        </label>
        <button
          onClick={() => setRegisterOpen(true)}
          className="inline-flex w-fit items-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-teal-800"
        >
          <UserPlus size={18} />
          Add patient
        </button>
      </div>

      {/* Table */}
      <section className="mt-5 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card">
        {/* Header row (desktop) */}
        <div className="hidden grid-cols-[1.45fr_1fr_1.2fr_0.8fr_36px] gap-4 border-b border-slate-100 px-6 py-4 text-xs font-bold uppercase tracking-wide text-slate-400 lg:grid">
          <span>Patient</span>
          <span>Contact</span>
          <span>Last visit</span>
          <span>Visits</span>
          <span />
        </div>

        {/* States */}
        {isLoading && <TableRowsSkeleton columns={COLUMNS} avatar />}

        {!isLoading && error && (
          <p className="py-16 text-center text-sm text-rose-500">{error}</p>
        )}

        {!isLoading && !error && patients?.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <p className="text-sm font-semibold text-slate-600">
              No patients found
            </p>
            <p className="text-xs text-slate-400">
              {query
                ? "Try a different search term."
                : "Register your first patient to get started."}
            </p>
          </div>
        )}

        {/* Rows */}
        {!isLoading && !error && patients && patients.length > 0 && (
          <div className="divide-y divide-slate-100">
            {patients.map((patient) => {
              const initials = deriveInitials(patient.name);
              const color = deriveColor(patient.name);
              return (
                <article
                  key={patient.id}
                  className="grid cursor-pointer gap-3 px-5 py-4 transition hover:bg-slate-50 lg:grid-cols-[1.45fr_1fr_1.2fr_0.8fr_36px] lg:items-center lg:gap-4 lg:px-6"
                  onClick={() => setSelectedPatientId(patient.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ")
                      setSelectedPatientId(patient.id);
                  }}
                >
                  {/* Name + avatar */}
                  <div className="flex items-center gap-3">
                    <AppointmentAvatar
                      initials={initials}
                      color={color}
                      size="sm"
                    />
                    <div>
                      <p className="text-sm font-semibold text-slate-700">
                        {patient.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {patient.gender ?? "—"}
                        {patient.dateOfBirth
                          ? ` · ${deriveAge(patient.dateOfBirth)} yrs`
                          : ""}
                      </p>
                    </div>
                  </div>

                  {/* Phone */}
                  <p className="text-sm text-slate-500">{formatPhone(patient.phone)}</p>

                  {/* Last appointment */}
                  <p className="text-sm text-slate-500">
                    {patient.lastAppointment
                      ? formatDate(patient.lastAppointment)
                      : "—"}
                  </p>

                  {/* Count */}
                  <span className="text-sm font-semibold text-slate-600">
                    {patient.totalAppointments}{" "}
                    {patient.totalAppointments === 1 ? "visit" : "visits"}
                  </span>

                  {/* Arrow */}
                  <span className="text-slate-300">
                    <MoreHorizontal size={20} />
                  </span>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Drawers */}
      <RegisterPatientDrawer
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onSuccess={() => setRegisterOpen(false)}
      />

      {selectedPatientId && (
        <PatientDetailDrawer
          patientId={selectedPatientId}
          onClose={() => setSelectedPatientId(null)}
        />
      )}
    </>
  );
}
