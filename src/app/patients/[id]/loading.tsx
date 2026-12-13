import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LoadingRegion, Skeleton } from "@/app/components/Skeleton";

/** A white panel as the patient record draws them. */
function Panel({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
      {children}
    </section>
  );
}

/** Shown while one patient's record, visits and messages are read. */
export default function PatientRecordLoading() {
  return (
    <main className="mx-auto max-w-[900px] px-5 py-8 sm:px-8 lg:px-10">
      <Link
        href="/patients"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft size={16} />
        Patients
      </Link>

      <LoadingRegion label="Loading patient record">
        {/* Patient header */}
        <div className="mt-6 flex items-center gap-5">
          <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-56" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-6">
            {/* Contact & info */}
            <Panel>
              <Skeleton className="mb-4 h-3 w-28" />
              <div className="grid gap-3 xl:grid-cols-2">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="flex gap-2">
                    <Skeleton className="h-4 w-20 shrink-0" />
                    <Skeleton className="h-4 flex-1" />
                  </div>
                ))}
              </div>
            </Panel>

            {/* Clinical notes */}
            <Panel>
              <Skeleton className="mb-3 h-3 w-28" />
              <Skeleton className="h-28 w-full rounded-xl" />
              <Skeleton className="mt-3 h-10 w-28 rounded-xl" />
            </Panel>

            {/* Appointment history */}
            <Panel>
              <Skeleton className="mb-4 h-3 w-36" />
              <div className="divide-y divide-slate-100">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="flex items-center justify-between gap-4 py-3">
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-40" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                    <Skeleton className="h-6 w-20 rounded-full" />
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          <div className="space-y-4">
            {/* Summary */}
            <Panel>
              <Skeleton className="mb-4 h-3 w-20" />
              <div className="grid grid-cols-2 gap-3">
                {[0, 1, 2, 3].map((stat) => (
                  <div key={stat} className="space-y-2 rounded-xl bg-slate-50 p-3">
                    <Skeleton onGrey className="mx-auto h-6 w-8" />
                    <Skeleton onGrey className="mx-auto h-3 w-14" />
                  </div>
                ))}
              </div>
            </Panel>

            {/* WhatsApp */}
            <Panel>
              <Skeleton className="mb-4 h-3 w-24" />
              <Skeleton className="h-32 w-full rounded-xl" />
            </Panel>
          </div>
        </div>
      </LoadingRegion>
    </main>
  );
}
