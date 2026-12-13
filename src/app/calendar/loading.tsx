import {
  CardSkeleton,
  LoadingRegion,
  PersonListSkeleton,
  Skeleton,
} from "../components/Skeleton";

/** Shown while the month's appointments and follow-ups are read. */
export default function CalendarLoading() {
  return (
    <main className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8 lg:px-10">
      <div className="pt-8 md:pt-0">
        <p className="text-sm font-medium text-brand">Schedule</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-800">Calendar</h1>
        <p className="mt-2 text-sm text-slate-400">See your appointments and follow-ups by day.</p>
      </div>

      <LoadingRegion
        label="Loading calendar"
        className="mt-7 grid gap-6 xl:grid-cols-[1.55fr_0.8fr]"
      >
        {/* Month grid */}
        <CardSkeleton>
          <div className="mb-7 flex items-center justify-between">
            <Skeleton className="h-9 w-9" />
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-9 w-9" />
          </div>
          <div className="grid grid-cols-7 pb-4">
            {Array.from({ length: 7 }, (_, day) => (
              <Skeleton key={day} className="mx-auto h-3 w-8" />
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-2">
            {Array.from({ length: 35 }, (_, day) => (
              <Skeleton key={day} className="mx-auto h-10 w-10 rounded-xl" />
            ))}
          </div>
        </CardSkeleton>

        {/* Selected day */}
        <aside className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mt-3 h-6 w-48" />
          <div className="mt-6">
            <PersonListSkeleton rows={3} />
          </div>
          <Skeleton className="mt-6 h-11 w-full rounded-xl" />
        </aside>
      </LoadingRegion>
    </main>
  );
}
