"use client";

import { useState } from "react";
import { todayISO } from "@/lib/dates";
import { formatDate, formatTime } from "@/lib/appointments/view-models";
import { MoreHorizontal } from "lucide-react";
import { TableRowsSkeleton } from "@/app/components/Skeleton";
import { useGetFollowUpsQuery, type FollowUpFilter } from "@/lib/store/api";
import { FollowUpDetailDrawer } from "./FollowUpDetailDrawer";

type Filter = FollowUpFilter;

const COLUMNS = "lg:grid-cols-[1.5fr_1fr_1.5fr_1fr_36px]";

export function FollowUpsClient({
  initialFilter = "today",
}: {
  initialFilter?: Filter;
}) {
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const {
    currentData: followUps,
    isFetching,
    isError,
  } = useGetFollowUpsQuery(filter);
  // A skeleton only when there is nothing yet to show for this tab.
  const isLoading = isFetching && !followUps;
  const error = !isFetching && isError ? "Unable to load follow-ups. Please try again." : null;

  const handleFilterChange = (newFilter: Filter) => setFilter(newFilter);

  return (
    <>
      {/* Tabs */}
      <div className="mt-7 flex gap-2 border-b border-slate-200 overflow-x-auto pb-px">
        {["today", "upcoming", "overdue", "completed", "all"].map((f) => (
          <button
            key={f}
            onClick={() => handleFilterChange(f as typeof filter)}
            className={`px-4 py-2 text-sm font-medium capitalize transition-colors ${
              filter === f
                ? "border-b-2 border-brand text-brand"
                : "border-b-2 border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <section className="mt-5 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card">
        <div className="hidden grid-cols-[1.5fr_1fr_1.5fr_1fr_36px] gap-4 border-b border-slate-100 px-6 py-4 text-xs font-bold uppercase tracking-wide text-slate-400 lg:grid">
          <span>Patient</span>
          <span>Date &amp; time</span>
          <span>Reason</span>
          <span>Status</span>
          <span />
        </div>

        {isLoading && <TableRowsSkeleton columns={COLUMNS} />}
        {!isLoading && error && (
          <p className="py-16 text-center text-sm text-rose-500">{error}</p>
        )}
        {!isLoading && !error && followUps?.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <p className="text-sm font-semibold text-slate-600">
              {filter === "today"
                ? "No follow-ups for today."
                : filter === "upcoming"
                  ? "No upcoming follow-ups scheduled."
                  : filter === "overdue"
                    ? "No overdue follow-ups."
                    : filter === "completed"
                      ? "No completed follow-ups."
                      : "No follow-ups found."}
            </p>
          </div>
        )}

        {!isLoading && !error && followUps && followUps.length > 0 && (
          <div className="divide-y divide-slate-100">
            {followUps.map((followUp) => (
              <article
                key={followUp.id}
                className="grid cursor-pointer gap-3 px-5 py-4 transition hover:bg-slate-50 lg:grid-cols-[1.5fr_1fr_1.5fr_1fr_36px] lg:items-center lg:gap-4 lg:px-6"
                onClick={() => setSelectedId(followUp.id)}
              >
                <div>
                  <p className="text-sm font-semibold text-slate-700">
                    {followUp.patient?.name}
                  </p>
                </div>
                <p className="text-sm text-slate-500">
                  {formatDate(followUp.followUpDate)} · {formatTime(followUp.followUpTime)}
                </p>
                <p className="text-sm text-slate-500 truncate">
                  {followUp.reason || "—"}
                </p>
                <div>
                  <span
                    className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ${
                      followUp.status === "COMPLETED"
                        ? "bg-green-50 text-green-700 ring-1 ring-inset ring-green-600/20"
                        : followUp.status === "CANCELLED"
                          ? "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20"
                          : followUp.followUpDate <
                              todayISO()
                            ? "bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-600/20" // Overdue
                            : "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-700/10"
                    }`}
                  >
                    {followUp.status === "PENDING" &&
                    followUp.followUpDate <
                      todayISO()
                      ? "OVERDUE"
                      : followUp.status}
                  </span>
                </div>
                <span className="text-slate-300">
                  <MoreHorizontal size={20} />
                </span>
              </article>
            ))}
          </div>
        )}
      </section>

      {selectedId && (
        <FollowUpDetailDrawer
          followUpId={selectedId}
          onClose={() => setSelectedId(null)}
        />
      )}
    </>
  );
}
