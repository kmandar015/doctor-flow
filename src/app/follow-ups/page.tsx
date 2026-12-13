import { FollowUpsClient } from "./components/FollowUpsClient";
import { getCurrentDoctorId } from "@/lib/database/auth";
import { listFollowUps, type FollowUpFilter } from "@/lib/database/followUps";

const filters: FollowUpFilter[] = ["today", "upcoming", "overdue", "completed", "all"];

export const dynamic = "force-dynamic";

export default async function FollowUpsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const requested = (await searchParams).filter as FollowUpFilter | undefined;
  const filter = requested && filters.includes(requested) ? requested : "today";
  const followUps = await listFollowUps(await getCurrentDoctorId(), { filter });

  return (
    <main className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8 lg:px-10">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-slate-800 sm:text-3xl">
          Follow-ups
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Manage your pending and upcoming patient follow-ups.
        </p>
      </div>
      <FollowUpsClient initialFollowUps={followUps} initialFilter={filter} />
    </main>
  );
}
