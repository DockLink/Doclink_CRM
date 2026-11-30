import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { computeAccountBalance, entryInclude, serializeEntry } from "@/lib/finance-ledger";
import { money, monthRange, parseAmountString, toNumber } from "@/lib/finance-format";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const { searchParams } = new URL(request.url);
  const accountId = searchParams.get("accountId");
  const month = searchParams.get("month");
  if (!accountId || !month) {
    return NextResponse.json({ error: "accountId and month are required" }, { status: 400 });
  }
  const range = monthRange(month);
  if (!range) return NextResponse.json({ error: "Invalid month" }, { status: 400 });

  const balance = await computeAccountBalance(accountId);
  if (!balance) return NextResponse.json({ error: "Account not found" }, { status: 404 });

  const unreconciled = await prisma.ledgerEntry.findMany({
    where: {
      accountId,
      voided: false,
      reconciled: false,
      date: { gte: range.start, lte: range.end },
    },
    include: entryInclude,
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  });

  const monthEntries = await prisma.ledgerEntry.findMany({
    where: {
      accountId,
      voided: false,
      date: { lte: range.end },
    },
    select: { type: true, amount: true, category: { select: { systemKey: true } }, date: true },
  });

  // System balance as of month end = opening + all non-void through end of month
  const account = await prisma.ledgerAccount.findUnique({ where: { id: accountId } });
  let systemBalance = toNumber(account?.openingBalance);
  for (const entry of monthEntries) {
    const amount = toNumber(entry.amount);
    if (entry.type === "income") systemBalance += amount;
    else if (entry.type === "expense") systemBalance -= amount;
    else if (entry.category.systemKey === "transfer_in") systemBalance += amount;
    else systemBalance -= amount;
  }

  return NextResponse.json({
    account: balance,
    month,
    systemBalance: money(systemBalance),
    unreconciled: unreconciled.map(serializeEntry),
    unreconciledCount: unreconciled.length,
  });
}

export async function POST(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const body = (await request.json().catch(() => null)) as {
    accountId?: string;
    month?: string;
    statementBalance?: string | number;
  } | null;

  if (!body?.accountId || !body.month) {
    return NextResponse.json({ error: "accountId and month are required" }, { status: 400 });
  }
  const statement = parseAmountString(body.statementBalance);
  if (statement == null) return NextResponse.json({ error: "statementBalance is required" }, { status: 400 });

  const url = new URL(request.url);
  url.searchParams.set("accountId", body.accountId);
  url.searchParams.set("month", body.month);
  const getRes = await GET(new Request(url.toString(), { headers: request.headers }));
  const data = await getRes.json();
  if (!getRes.ok) return NextResponse.json(data, { status: getRes.status });

  const difference = money(toNumber(statement) - toNumber(data.systemBalance));
  return NextResponse.json({
    ...data,
    statementBalance: money(statement),
    difference,
  });
}
