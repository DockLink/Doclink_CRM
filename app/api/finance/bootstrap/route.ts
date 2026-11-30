import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { ensureFinanceDefaults, computeAllAccountBalances } from "@/lib/finance-ledger";
import { prisma } from "@/lib/prisma";
import { money } from "@/lib/finance-format";

export async function POST(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  await ensureFinanceDefaults();
  const [categories, parties, balances, owed] = await Promise.all([
    prisma.ledgerCategory.findMany({ where: { isActive: true }, orderBy: [{ kind: "asc" }, { name: "asc" }] }),
    prisma.ledgerParty.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    computeAllAccountBalances(),
    prisma.ledgerEntry.aggregate({
      where: { voided: false, paidPersonally: true, reimbursementStatus: "owed" },
      _sum: { amount: true },
    }),
  ]);

  return NextResponse.json({
    accounts: balances.accounts,
    totalBalance: balances.total,
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      isSystem: c.isSystem,
      systemKey: c.systemKey,
    })),
    parties: parties.map((p) => ({ id: p.id, name: p.name, kind: p.kind })),
    totalOwed: money(owed._sum.amount),
  });
}
