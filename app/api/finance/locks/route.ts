import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { checkRateLimit } from "@/lib/api-auth";
import { verifyCurrentPassword } from "@/lib/verify-password";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const locks = await prisma.ledgerMonthLock.findMany({
    orderBy: [{ unlockedAt: "desc" }, { yearMonth: "desc" }, { lockedAt: "desc" }],
    include: {
      lockedBy: { select: { id: true, name: true } },
      unlockedBy: { select: { id: true, name: true } },
      account: { select: { id: true, name: true, code: true } },
    },
  });

  const serialize = (l: (typeof locks)[number]) => ({
    id: l.id,
    yearMonth: l.yearMonth,
    accountId: l.accountId,
    account: l.account,
    lockedAt: l.lockedAt.toISOString(),
    lockedBy: l.lockedBy,
    unlockedAt: l.unlockedAt?.toISOString() ?? null,
    unlockedBy: l.unlockedBy,
    unlockReason: l.unlockReason,
  });

  return NextResponse.json({
    locks: locks.filter((l) => !l.unlockedAt).map(serialize),
    unlockHistory: locks.filter((l) => l.unlockedAt).map(serialize),
  });
}

export async function POST(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const body = (await request.json().catch(() => null)) as {
    yearMonth?: string;
    accountId?: string | null;
  } | null;
  const yearMonth = body?.yearMonth?.trim();
  if (!yearMonth || !/^\d{4}-\d{2}$/.test(yearMonth)) {
    return NextResponse.json({ error: "yearMonth (YYYY-MM) is required" }, { status: 400 });
  }

  const existing = await prisma.ledgerMonthLock.findFirst({
    where: {
      yearMonth,
      accountId: body?.accountId ?? null,
      unlockedAt: null,
    },
  });
  if (existing) return NextResponse.json({ error: "Month already locked" }, { status: 409 });

  const lock = await prisma.ledgerMonthLock.create({
    data: {
      id: crypto.randomUUID(),
      yearMonth,
      accountId: body?.accountId || null,
      lockedById: profile.id,
    },
  });
  return NextResponse.json({ lock }, { status: 201 });
}

export async function DELETE(request: Request) {
  const limited = checkRateLimit(request, "finance-unlock", 5);
  if (limited) return limited;

  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    password?: string;
    reason?: string;
  } | null;

  if (!body?.id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  if (!body.reason?.trim()) return NextResponse.json({ error: "Unlock reason is required" }, { status: 400 });

  const verified = await verifyCurrentPassword(body.password ?? "");
  if (!verified.ok) return NextResponse.json({ error: verified.error }, { status: verified.status });

  const lock = await prisma.ledgerMonthLock.findUnique({ where: { id: body.id } });
  if (!lock || lock.unlockedAt) return NextResponse.json({ error: "Lock not found" }, { status: 404 });

  const updated = await prisma.ledgerMonthLock.update({
    where: { id: body.id },
    data: {
      unlockedAt: new Date(),
      unlockedById: profile.id,
      unlockReason: body.reason.trim(),
    },
  });
  return NextResponse.json({ lock: updated });
}
