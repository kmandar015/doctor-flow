import { NextRequest, NextResponse } from "next/server";
import { getCurrentDoctorId } from "@/lib/database/auth";
import { cancelFollowUp, completeFollowUp, getFollowUpById, updateFollowUp } from "@/lib/database/followUps";
import { isPastSlot } from "@/lib/dates";
import { notifyFollowUpCancelled, notifyFollowUpRescheduled } from "@/lib/whatsapp/notify";

export const runtime = "nodejs";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const followUp = await getFollowUpById(await getCurrentDoctorId(), (await params).id);
  return followUp
    ? NextResponse.json({ followUp })
    : NextResponse.json({ error: "Follow-up not found." }, { status: 404 });
}

/**
 * Either { status: "COMPLETED" | "CANCELLED" }, or new values for
 * followUpDate / followUpTime / reason / notes.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const input = body as {
    status?: unknown;
    followUpDate?: unknown;
    followUpTime?: unknown;
    reason?: unknown;
    notes?: unknown;
  };
  const doctorId = await getCurrentDoctorId();
  const id = (await params).id;
  const optionalText = (value: unknown, max: number) =>
    typeof value === "string" ? value.trim().slice(0, max) : undefined;

  try {
    let result;
    if (input.status !== undefined) {
      if (input.status === "COMPLETED") result = await completeFollowUp(doctorId, id);
      else if (input.status === "CANCELLED") result = await cancelFollowUp(doctorId, id);
      else return NextResponse.json({ error: "Invalid status update." }, { status: 400 });
    } else {
      const { followUpDate, followUpTime } = input;
      if (
        (followUpDate !== undefined && (typeof followUpDate !== "string" || !datePattern.test(followUpDate))) ||
        (followUpTime !== undefined && (typeof followUpTime !== "string" || !timePattern.test(followUpTime)))
      ) {
        return NextResponse.json({ error: "Invalid follow-up date or time." }, { status: 400 });
      }
      const current = await getFollowUpById(doctorId, id);
      if (
        current &&
        (followUpDate || followUpTime) &&
        isPastSlot(
          (followUpDate as string | undefined) ?? current.followUpDate,
          (followUpTime as string | undefined) ?? current.followUpTime,
        )
      ) {
        return NextResponse.json({ error: "This time has already passed. Pick a later time." }, { status: 400 });
      }
      result = await updateFollowUp(doctorId, id, {
        followUpDate: followUpDate as string | undefined,
        followUpTime: followUpTime as string | undefined,
        reason: optionalText(input.reason, 500),
        notes: optionalText(input.notes, 1000),
      });
      if (result.kind === "updated" && result.rescheduled) await notifyFollowUpRescheduled(result.followUp);
    }

    if (result.kind === "not-found") {
      return NextResponse.json({ error: "Follow-up not found." }, { status: 404 });
    }
    if (result.kind === "invalid-transition") {
      return NextResponse.json(
        { error: "This follow-up is already closed.", currentStatus: result.currentStatus },
        { status: 409 },
      );
    }
    if (result.followUp.status === "CANCELLED") await notifyFollowUpCancelled(result.followUp);
    return NextResponse.json({ followUp: result.followUp });
  } catch (error) {
    console.error("Update follow-up failed:", error);
    return NextResponse.json({ error: "An unexpected error occurred." }, { status: 500 });
  }
}
