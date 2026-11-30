import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { computeAllAccountBalances, ensureFinanceDefaults } from "@/lib/finance-ledger";
import { colomboYearMonth, money, monthRange, todayColomboDateOnly, toNumber } from "@/lib/finance-format";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  await ensureFinanceDefaults();
  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month") || colomboYearMonth(todayColomboDateOnly());
  const range = monthRange(month);
  if (!range) return NextResponse.json({ error: "Invalid month" }, { status: 400 });

  const entries = await prisma.ledgerEntry.findMany({
    where: {
      voided: false,
      date: { gte: range.start, lte: range.end },
      type: { in: ["income", "expense"] },
    },
    include: {
      category: true,
      account: true,
      invoiceClient: { select: { id: true, companyName: true, clientName: true } },
    },
  });

  let income = 0;
  let expenses = 0;
  let refunds = 0;
  const byCategory = new Map<string, { name: string; kind: string; total: number }>();
  const byAccount = new Map<string, { name: string; income: number; expenses: number }>();
  const byClient = new Map<string, { name: string; total: number }>();

  for (const entry of entries) {
    const amount = toNumber(entry.amount);
    const isTransferCat = entry.category.systemKey === "transfer_in" || entry.category.systemKey === "transfer_out";
    if (isTransferCat) continue;

    const isRefund = entry.category.systemKey === "refund";

    if (entry.type === "income") {
      income += amount;
      if (entry.invoiceClient) {
        const key = entry.invoiceClient.id;
        const cur = byClient.get(key) || {
          name: entry.invoiceClient.companyName || entry.invoiceClient.clientName,
          total: 0,
        };
        cur.total += amount;
        byClient.set(key, cur);
      }
    } else if (entry.type === "expense") {
      if (isRefund) refunds += amount;
      else expenses += amount;
    }

    // Exclude refunds from expense-by-category so the rollup is not inflated
    if (!isRefund) {
      const catKey = entry.categoryId;
      const cat = byCategory.get(catKey) || { name: entry.category.name, kind: entry.category.kind, total: 0 };
      cat.total += amount;
      byCategory.set(catKey, cat);
    }

    const acc = byAccount.get(entry.accountId) || { name: entry.account.name, income: 0, expenses: 0 };
    if (entry.type === "income") acc.income += amount;
    else if (!isRefund) acc.expenses += amount;
    byAccount.set(entry.accountId, acc);
  }

  const balances = await computeAllAccountBalances();
  const owed = await prisma.ledgerEntry.aggregate({
    where: { voided: false, paidPersonally: true, reimbursementStatus: "owed" },
    _sum: { amount: true },
  });

  const outstanding = await prisma.invoice.aggregate({
    where: { status: { in: ["sent", "part_paid"] } },
    _sum: { total: true, amountPaid: true },
  });
  const outstandingTotal = toNumber(outstanding._sum.total) - toNumber(outstanding._sum.amountPaid);

  return NextResponse.json({
    month,
    income: money(income),
    expenses: money(expenses),
    refunds: money(refunds),
    net: money(income - expenses - refunds),
    byCategory: [...byCategory.values()]
      .map((c) => ({ ...c, total: money(c.total) }))
      .sort((a, b) => toNumber(b.total) - toNumber(a.total)),
    byAccount: [...byAccount.values()].map((a) => ({
      name: a.name,
      income: money(a.income),
      expenses: money(a.expenses),
      net: money(a.income - a.expenses),
    })),
    topClients: [...byClient.values()]
      .map((c) => ({ name: c.name, total: money(c.total) }))
      .sort((a, b) => toNumber(b.total) - toNumber(a.total))
      .slice(0, 10),
    cashPosition: balances,
    totalOwed: money(owed._sum.amount),
    outstandingInvoices: money(outstandingTotal),
  });
}
