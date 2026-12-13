import {
  CardSkeleton,
  LoadingRegion,
  PageHeaderSkeleton,
  PersonListSkeleton,
  Skeleton,
} from "../components/Skeleton";

/** Shown while the dashboard's figures and lists are read. */
export default function DashboardLoading() {
  return (
    <main className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8 lg:px-10">
      <LoadingRegion label="Loading dashboard">
        <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <PageHeaderSkeleton />
          <div className="flex flex-wrap gap-3">
            <Skeleton className="h-12 w-40 rounded-xl" />
            <Skeleton className="h-12 w-36 rounded-xl" />
          </div>
        </div>

        {/* Stat cards */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((card) => (
            <article
              key={card}
              className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card"
            >
              <div className="flex items-start justify-between">
                <Skeleton className="h-11 w-11 rounded-xl" />
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <Skeleton className="mt-5 h-7 w-14" />
              <Skeleton className="mt-2 h-4 w-36" />
              <Skeleton className="mt-3 h-3 w-28" />
            </article>
          ))}
        </section>

        {/* Follow-ups summary */}
        <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-5 shadow-card">
          <div className="mb-4 flex items-center justify-between">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-4 w-16" />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((tile) => (
              <div key={tile} className="rounded-xl bg-slate-50 p-4">
                <div className="flex items-center gap-2">
                  <Skeleton onGrey className="h-8 w-8" />
                  <Skeleton onGrey className="h-4 w-20" />
                </div>
                <Skeleton onGrey className="mt-3 h-7 w-10" />
              </div>
            ))}
          </div>
        </section>

        {/* Today's and upcoming appointments */}
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          {[0, 1].map((list) => (
            <CardSkeleton key={list}>
              <div className="mb-5 flex items-center justify-between">
                <div className="space-y-2">
                  <Skeleton className="h-5 w-44" />
                  <Skeleton className="h-4 w-32" />
                </div>
                <Skeleton className="h-4 w-16" />
              </div>
              <PersonListSkeleton />
            </CardSkeleton>
          ))}
        </div>
      </LoadingRegion>
    </main>
  );
}
