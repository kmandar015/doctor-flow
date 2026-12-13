import { LoadingRegion, Skeleton } from "../components/Skeleton";

/** Shown while the doctor's profile is read. */
export default function AccountLoading() {
  return (
    <main className="mx-auto max-w-[1100px] px-5 py-8 sm:px-8 lg:px-10">
      <div className="pt-8 md:pt-0">
        <p className="text-sm font-medium text-brand">Settings</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-800">
          My account
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Manage your professional profile and preferences.
        </p>
      </div>

      <LoadingRegion
        label="Loading your account"
        className="mt-7 grid gap-6 lg:grid-cols-[0.85fr_1.45fr]"
      >
        {/* Profile card */}
        <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-card">
          <Skeleton className="mx-auto h-20 w-20 rounded-full" />
          <Skeleton className="mx-auto mt-4 h-5 w-40" />
          <Skeleton className="mx-auto mt-2 h-4 w-28" />
          <div className="mt-6 space-y-2 rounded-xl bg-teal-50 p-4">
            <Skeleton onGrey className="h-3 w-28" />
            <Skeleton onGrey className="h-4 w-44" />
            <Skeleton onGrey className="h-3 w-36" />
          </div>
        </section>

        <div className="space-y-6">
          {/* Profile form */}
          <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-xl" />
              <div className="space-y-2">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-4 w-52" />
              </div>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[0, 1, 2, 3, 4].map((field) => (
                <div key={field} className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-12 w-full rounded-xl" />
                </div>
              ))}
            </div>
            <Skeleton className="mt-6 h-12 w-32 rounded-xl" />
          </section>

          {/* WhatsApp card */}
          <section className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
            <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          </section>
        </div>
      </LoadingRegion>
    </main>
  );
}
