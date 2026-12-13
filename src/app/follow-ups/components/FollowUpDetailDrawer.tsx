"use client";

import { useEffect, useState } from "react";
import { isPastSlot, todayISO } from "@/lib/dates";
import { Ban, Calendar, CalendarClock, CheckCircle, Clock, ExternalLink, FileText, X } from "lucide-react";
import Link from "next/link";
import type { FollowUp } from "@/lib/database/types";
import { formatDate, formatTime } from "@/lib/appointments/view-models";
import { useToast } from "@/app/components/ToastContext";
import { Modal } from "@/app/components/Modal";

type Mode = "view" | "reschedule" | "cancel";

/** One follow-up: see it, move it, complete it or cancel it. */
export function FollowUpDetailDrawer({
  followUpId,
  onClose,
  onChanged,
}: {
  followUpId: string;
  onClose: () => void;
  /** Runs after the follow-up was changed, to refresh the list behind. */
  onChanged?: () => void;
}) {
  const { showToast } = useToast();
  const [followUp, setFollowUp] = useState<FollowUp | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [mode, setMode] = useState<Mode>("view");
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");

  const loading = !followUp && !error;

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/follow-ups/${followUpId}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load follow-up");
        return res.json() as Promise<{ followUp: FollowUp }>;
      })
      .then((data) => {
        if (cancelled) return;
        setFollowUp(data.followUp);
        setNewDate(data.followUp.followUpDate);
        setNewTime(data.followUp.followUpTime);
      })
      .catch(() => {
        if (!cancelled) setError("Unable to load follow-up.");
      });
    return () => {
      cancelled = true;
    };
  }, [followUpId]);

  const update = async (body: Record<string, string>, success: string) => {
    setIsUpdating(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/follow-ups/${followUpId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as { followUp?: FollowUp; error?: string } | null;
      if (!res.ok || !data?.followUp) throw new Error(data?.error ?? "Unable to update follow-up.");
      setFollowUp(data.followUp);
      setMode("view");
      showToast(success);
      onChanged?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to update follow-up.";
      setActionError(message);
      showToast(message, "error");
    } finally {
      setIsUpdating(false);
    }
  };

  const overdue =
    followUp?.status === "PENDING" && isPastSlot(followUp.followUpDate, followUp.followUpTime);

  return (
    <Modal label="Follow-up details" onClose={onClose}>
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
        <h2 className="font-bold text-slate-800">
          {mode === "cancel"
            ? "Cancel Follow-up"
            : mode === "reschedule"
              ? "Change Date & Time"
              : "Follow-up Details"}
        </h2>
        <button
          onClick={onClose}
          aria-label="Close"
          className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
        >
          <X size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        {loading && <p className="py-16 text-center text-sm text-slate-400">Loading…</p>}
        {error && <p className="py-16 text-center text-sm text-rose-500">{error}</p>}

        {followUp && (
          <div className="mb-6">
            <p className="text-xl font-bold text-slate-800">{followUp.patient?.name}</p>
            <Link
              href={`/patients/${followUp.patientId}`}
              onClick={onClose}
              className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
            >
              <ExternalLink size={13} /> View full patient record
            </Link>
          </div>
        )}

        {followUp && mode === "view" && (
          <section className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
            <dl className="space-y-3">
              <DetailRow icon={<Calendar size={14} />} label="Date">
                {formatDate(followUp.followUpDate)}
              </DetailRow>
              <DetailRow icon={<Clock size={14} />} label="Time">
                {formatTime(followUp.followUpTime)}
              </DetailRow>
              <DetailRow label="Status">
                <span
                  className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ${
                    followUp.status === "COMPLETED"
                      ? "bg-green-50 text-green-700"
                      : followUp.status === "CANCELLED"
                        ? "bg-rose-50 text-rose-700"
                        : overdue
                          ? "bg-orange-50 text-orange-700"
                          : "bg-blue-50 text-blue-700"
                  }`}
                >
                  {overdue ? "OVERDUE" : followUp.status}
                </span>
              </DetailRow>
              {followUp.reason && (
                <DetailRow icon={<FileText size={14} />} label="Reason">
                  {followUp.reason}
                </DetailRow>
              )}
              {followUp.notes && <DetailRow label="Notes">{followUp.notes}</DetailRow>}
            </dl>
          </section>
        )}

        {followUp && mode === "reschedule" && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="followup-new-date" className="text-sm font-semibold text-slate-700">
                New Date
              </label>
              <input
                id="followup-new-date"
                type="date"
                min={todayISO()}
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none focus:border-brand focus:bg-white focus:ring-4 focus:ring-brand/10"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="followup-new-time" className="text-sm font-semibold text-slate-700">
                New Time
              </label>
              <input
                id="followup-new-time"
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none focus:border-brand focus:bg-white focus:ring-4 focus:ring-brand/10"
                required
              />
            </div>
            <p className="text-xs text-slate-400">The patient gets a WhatsApp message with the new date and time.</p>
          </div>
        )}

        {mode === "cancel" && (
          <div className="rounded-xl border border-rose-100 bg-rose-50 p-4">
            <p className="text-sm font-medium text-rose-800">Are you sure you want to cancel this follow-up?</p>
            <p className="mt-1 text-xs text-rose-600">The patient gets a WhatsApp message that it is cancelled.</p>
          </div>
        )}

        {actionError && (
          <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-600">
            {actionError}
          </p>
        )}
      </div>

      {followUp && followUp.status === "PENDING" && (
        <div className="border-t border-slate-100 p-6">
          {mode === "cancel" ? (
            <div className="flex gap-3">
              <button
                disabled={isUpdating}
                onClick={() => setMode("view")}
                className="flex-1 rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-200 disabled:opacity-60"
              >
                Keep Follow-up
              </button>
              <button
                disabled={isUpdating}
                onClick={() => update({ status: "CANCELLED" }, "Follow-up cancelled.")}
                className="flex-1 rounded-xl bg-rose-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-rose-700 disabled:opacity-60"
              >
                {isUpdating ? "Cancelling…" : "Confirm Cancel"}
              </button>
            </div>
          ) : mode === "reschedule" ? (
            <div className="flex gap-3">
              <button
                disabled={isUpdating}
                onClick={() => setMode("view")}
                className="flex-1 rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-200 disabled:opacity-60"
              >
                Back
              </button>
              <button
                disabled={isUpdating || !newDate || !newTime}
                onClick={() =>
                  update({ followUpDate: newDate, followUpTime: newTime }, "Follow-up moved. The patient was told on WhatsApp.")
                }
                className="flex-1 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white transition hover:bg-teal-800 disabled:opacity-60"
              >
                {isUpdating ? "Saving…" : "Save"}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <button
                onClick={() => setMode("reschedule")}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white transition hover:bg-teal-800"
              >
                <CalendarClock size={16} /> Change date &amp; time
              </button>
              <div className="flex gap-3">
                <button
                  disabled={isUpdating}
                  onClick={() => update({ status: "COMPLETED" }, "Follow-up marked as completed.")}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-green-50 px-4 py-3 text-sm font-bold text-green-700 transition hover:bg-green-100 disabled:opacity-60"
                >
                  <CheckCircle size={16} /> Complete
                </button>
                <button
                  onClick={() => setMode("cancel")}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-rose-200 px-4 py-3 text-sm font-bold text-rose-600 transition hover:bg-rose-50"
                >
                  <Ban size={16} /> Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function DetailRow({
  icon,
  label,
  children,
}: {
  icon?: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-2">
      <dt className="flex w-24 shrink-0 items-center gap-1.5 text-xs font-semibold text-slate-500">
        {icon} {label}
      </dt>
      <dd className="min-w-0 break-words text-sm text-slate-700">{children}</dd>
    </div>
  );
}
