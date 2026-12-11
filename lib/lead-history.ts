import type { FollowUpKind, Prisma } from "../generated/prisma/client";

type Tx = Prisma.TransactionClient;

/** Combine YYYY-MM-DD + HH:MM as Asia/Colombo wall time → UTC Date. */
export function colomboDateTimeToUtc(dateStr: string, timeStr: string): Date | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(timeStr.trim());
  if (!dateMatch || !timeMatch) return null;
  const y = Number(dateMatch[1]);
  const m = Number(dateMatch[2]);
  const d = Number(dateMatch[3]);
  const hh = Number(timeMatch[1]);
  const mm = Number(timeMatch[2]);
  if (m < 1 || m > 12 || d < 1 || d > 31 || hh > 23 || mm > 59) return null;
  // Asia/Colombo is UTC+5:30 year-round (no DST).
  const asUtcMs = Date.UTC(y, m - 1, d, hh, mm) - (5 * 60 + 30) * 60 * 1000;
  return new Date(asUtcMs);
}

export function dateTimePartsFromUtcDateAndTime(date: Date | null, time: Date | null): {
  dateStr: string;
  timeStr: string;
} | null {
  if (!date || !time) return null;
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(time.getUTCHours()).padStart(2, "0");
  const mm = String(time.getUTCMinutes()).padStart(2, "0");
  return { dateStr: `${y}-${m}-${d}`, timeStr: `${hh}:${mm}` };
}

export async function recordStageChange(
  tx: Tx,
  input: {
    leadId: string;
    fromStageId: string | null;
    toStageId: string;
    changedBy: string;
    changedAt?: Date;
  },
) {
  if (input.fromStageId === input.toStageId) return null;
  return tx.leadStageHistory.create({
    data: {
      leadId: input.leadId,
      fromStageId: input.fromStageId,
      toStageId: input.toStageId,
      changedBy: input.changedBy,
      changedAt: input.changedAt ?? new Date(),
    },
  });
}

export async function recordStageChanges(
  tx: Tx,
  rows: Array<{
    leadId: string;
    fromStageId: string | null;
    toStageId: string;
    changedBy: string;
    changedAt?: Date;
  }>,
) {
  const data = rows
    .filter((row) => row.fromStageId !== row.toStageId)
    .map((row) => ({
      leadId: row.leadId,
      fromStageId: row.fromStageId,
      toStageId: row.toStageId,
      changedBy: row.changedBy,
      changedAt: row.changedAt ?? new Date(),
    }));
  if (data.length === 0) return { count: 0 };
  return tx.leadStageHistory.createMany({ data });
}

/** Mark open follow-ups of a kind as completed (used when clearing or rescheduling). */
export async function completeOpenFollowUps(
  tx: Tx,
  input: { leadId: string; kind: FollowUpKind; completedAt?: Date },
) {
  return tx.leadFollowUp.updateMany({
    where: {
      leadId: input.leadId,
      kind: input.kind,
      completedAt: null,
    },
    data: { completedAt: input.completedAt ?? new Date() },
  });
}

export async function scheduleFollowUp(
  tx: Tx,
  input: {
    leadId: string;
    kind: FollowUpKind;
    dateStr: string;
    timeStr: string;
    createdBy: string;
    /** When true, complete any previously open follow-ups of this kind first. */
    replaceOpen?: boolean;
  },
) {
  const scheduledFor = colomboDateTimeToUtc(input.dateStr, input.timeStr);
  if (!scheduledFor) return null;
  if (input.replaceOpen !== false) {
    await completeOpenFollowUps(tx, {
      leadId: input.leadId,
      kind: input.kind,
      completedAt: new Date(),
    });
  }
  return tx.leadFollowUp.create({
    data: {
      leadId: input.leadId,
      kind: input.kind,
      scheduledFor,
      createdBy: input.createdBy,
    },
  });
}
