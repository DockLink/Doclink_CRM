import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, leadAccessWhere, requireProfile } from "@/lib/api-auth";
import { CLOSED_LOST_OUTCOME } from "@/lib/lost-reasons";
import {
  completeOpenFollowUps,
  dateTimePartsFromUtcDateAndTime,
  scheduleFollowUp,
} from "@/lib/lead-history";

export async function GET(request: Request) {
  const limited = checkRateLimit(request, "activities");
  if (limited) return limited;
  const { profile, response } = await requireProfile(request);
  if (response) return response;

  const leadId = new URL(request.url).searchParams.get("leadId");
  const activities = await prisma.activity.findMany({
    where: {
      lead: leadAccessWhere(profile),
      ...(leadId ? { leadId } : {}),
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      leadId: true,
      outcome: true,
      notes: true,
      createdAt: true,
      logger: { select: { name: true } },
    },
  });
  return NextResponse.json({ activities: activities.map((activity) => ({
    id: activity.id,
    leadId: activity.leadId,
    outcome: activity.outcome,
    notes: activity.notes ?? "",
    loggedBy: activity.logger.name,
    createdAt: activity.createdAt.toISOString(),
  })) });
}

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "activities", 60);
  if (limited) return limited;
  const { profile, response } = await requireProfile(request);
  if (response) return response;

  const body = await request.json() as {
    leadId?: string;
    outcome?: string;
    notes?: string;
    followUpDate?: string;
    followUpTime?: string;
    completeFollowUp?: boolean;
  };
  const leadId = body.leadId?.trim() ?? "";
  const outcome = body.outcome?.trim() ?? "";
  if (!leadId || !outcome) return NextResponse.json({ error: "Lead and outcome are required" }, { status: 400 });

  const followUpDate = body.followUpDate?.trim() ? dateOnly(body.followUpDate.trim()) : undefined;
  const followUpTime = body.followUpTime?.trim() ? timeOnly(body.followUpTime.trim()) : undefined;
  if (body.followUpDate?.trim() && !followUpDate) return NextResponse.json({ error: "Follow-up date must be YYYY-MM-DD" }, { status: 400 });
  if (body.followUpTime?.trim() && !followUpTime) return NextResponse.json({ error: "Follow-up time must be HH:MM" }, { status: 400 });
  const clearFollowUp = body.completeFollowUp === true && !followUpDate && !followUpTime;

  const saved = await prisma.$transaction(async (transaction) => {
    const lead = await transaction.lead.findFirst({
      where: { id: leadId, ...leadAccessWhere(profile) },
      select: { id: true, followUpDate: true, followUpTime: true },
    });
    if (!lead) return null;
    const created = await transaction.activity.create({
      data: { leadId, outcome, notes: body.notes?.trim() || undefined, loggedBy: profile.id },
    });
    const now = new Date();
    const touchingFollowUp = Boolean(followUpDate || followUpTime || clearFollowUp);
    await transaction.lead.update({
      where: { id: leadId },
      data: {
        lastActivityAt: now,
        ...(followUpDate ? { followUpDate } : {}),
        ...(followUpTime ? { followUpTime } : {}),
        ...(clearFollowUp ? { followUpDate: null, followUpTime: null } : {}),
        ...(touchingFollowUp ? { followUpUpdatedAt: now } : {}),
      },
    });

    if (clearFollowUp || body.completeFollowUp === true) {
      await completeOpenFollowUps(transaction, { leadId, kind: "general", completedAt: now });
    }
    if (followUpDate || followUpTime) {
      const nextDate = followUpDate ?? lead.followUpDate;
      const nextTime = followUpTime ?? lead.followUpTime;
      const parts = dateTimePartsFromUtcDateAndTime(nextDate ?? null, nextTime ?? null);
      if (parts) {
        await scheduleFollowUp(transaction, {
          leadId,
          kind: "general",
          dateStr: parts.dateStr,
          timeStr: parts.timeStr,
          createdBy: profile.id,
        });
      }
    }

    const calls = await transaction.activity.count({ where: { leadId, outcome: { not: CLOSED_LOST_OUTCOME } } });
    return { created, calls };
  });
  if (!saved) return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  return NextResponse.json({
    id: saved.created.id,
    outcome,
    notes: body.notes?.trim() ?? "",
    loggedBy: profile.name,
    createdAt: saved.created.createdAt.toISOString(),
    calls: saved.calls,
  }, { status: 201 });
}

export async function PATCH(request: Request) {
  const limited = checkRateLimit(request, "activities", 60);
  if (limited) return limited;
  const { profile, response } = await requireProfile(request);
  if (response) return response;

  const body = await request.json() as {
    id?: string;
    outcome?: string;
    notes?: string;
    followUpDate?: string;
    followUpTime?: string;
  };
  const id = body.id?.trim() ?? "";
  if (!id) return NextResponse.json({ error: "Activity id is required" }, { status: 400 });

  const outcome = body.outcome !== undefined ? body.outcome.trim() : undefined;
  if (outcome !== undefined && !outcome) {
    return NextResponse.json({ error: "Outcome is required" }, { status: 400 });
  }

  const followUpDate = body.followUpDate?.trim() ? dateOnly(body.followUpDate.trim()) : undefined;
  const followUpTime = body.followUpTime?.trim() ? timeOnly(body.followUpTime.trim()) : undefined;
  if (body.followUpDate?.trim() && !followUpDate) {
    return NextResponse.json({ error: "Follow-up date must be YYYY-MM-DD" }, { status: 400 });
  }
  if (body.followUpTime?.trim() && !followUpTime) {
    return NextResponse.json({ error: "Follow-up time must be HH:MM" }, { status: 400 });
  }
  const clearFollowUp = body.followUpDate === "" && body.followUpTime === "";
  const touchingFollowUp = Boolean(followUpDate || followUpTime || clearFollowUp);

  const saved = await prisma.$transaction(async (transaction) => {
    const existing = await transaction.activity.findFirst({
      where: { id, lead: leadAccessWhere(profile) },
      select: {
        id: true,
        leadId: true,
        outcome: true,
        notes: true,
        createdAt: true,
        logger: { select: { name: true } },
      },
    });
    if (!existing) return null;

    const updated = await transaction.activity.update({
      where: { id: existing.id },
      data: {
        ...(outcome !== undefined ? { outcome } : {}),
        ...(body.notes !== undefined ? { notes: body.notes.trim() || null } : {}),
      },
      select: {
        id: true,
        outcome: true,
        notes: true,
        createdAt: true,
        logger: { select: { name: true } },
      },
    });

    if (touchingFollowUp) {
      const now = new Date();
      const lead = await transaction.lead.findFirst({
        where: { id: existing.leadId },
        select: { followUpDate: true, followUpTime: true },
      });
      await transaction.lead.update({
        where: { id: existing.leadId },
        data: {
          ...(followUpDate ? { followUpDate } : {}),
          ...(followUpTime ? { followUpTime } : {}),
          ...(clearFollowUp ? { followUpDate: null, followUpTime: null } : {}),
          followUpUpdatedAt: now,
          lastActivityAt: now,
        },
      });
      if (clearFollowUp) {
        await completeOpenFollowUps(transaction, {
          leadId: existing.leadId,
          kind: "general",
          completedAt: now,
        });
      } else {
        const nextDate = followUpDate ?? lead?.followUpDate ?? null;
        const nextTime = followUpTime ?? lead?.followUpTime ?? null;
        const parts = dateTimePartsFromUtcDateAndTime(nextDate, nextTime);
        if (parts) {
          await scheduleFollowUp(transaction, {
            leadId: existing.leadId,
            kind: "general",
            dateStr: parts.dateStr,
            timeStr: parts.timeStr,
            createdBy: profile.id,
          });
        }
      }
    }

    return updated;
  });

  if (!saved) return NextResponse.json({ error: "Activity not found" }, { status: 404 });
  return NextResponse.json({
    id: saved.id,
    outcome: saved.outcome,
    notes: saved.notes ?? "",
    loggedBy: saved.logger.name,
    createdAt: saved.createdAt.toISOString(),
  });
}

function dateOnly(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function timeOnly(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  return new Date(Date.UTC(1970, 0, 1, Number(match[1]), Number(match[2])));
}