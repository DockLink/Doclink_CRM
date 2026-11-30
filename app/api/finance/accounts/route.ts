import { NextResponse } from "next/server";
import { Prisma } from "../../../../generated/prisma/client";
import { requireFinanceAccess } from "@/lib/finance-access";
import { computeAllAccountBalances, ensureFinanceDefaults } from "@/lib/finance-ledger";
import { parseDateOnly, parseAmountString } from "@/lib/finance-format";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  await ensureFinanceDefaults();
  const balances = await computeAllAccountBalances();
  return NextResponse.json(balances);
}

export async function PATCH(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    openingBalance?: string | number;
    openingDate?: string;
    name?: string;
    isActive?: boolean;
  } | null;

  if (!body?.id) return NextResponse.json({ error: "Account id is required" }, { status: 400 });

  const data: Prisma.LedgerAccountUpdateInput = {};
  if (body.openingBalance != null) {
    const amount = parseAmountString(body.openingBalance);
    if (amount == null || Number(amount) < 0) {
      return NextResponse.json({ error: "Invalid opening balance" }, { status: 400 });
    }
    data.openingBalance = new Prisma.Decimal(amount);
  }
  if (body.openingDate) {
    const date = parseDateOnly(body.openingDate);
    if (!date) return NextResponse.json({ error: "Invalid opening date" }, { status: 400 });
    data.openingDate = date;
  }
  if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
  if (typeof body.isActive === "boolean") data.isActive = body.isActive;

  const updated = await prisma.ledgerAccount.update({ where: { id: body.id }, data });
  const balances = await computeAllAccountBalances();
  return NextResponse.json({
    account: {
      id: updated.id,
      code: updated.code,
      name: updated.name,
      openingBalance: updated.openingBalance.toFixed(2),
      openingDate: updated.openingDate.toISOString().slice(0, 10),
      currency: updated.currency,
      isActive: updated.isActive,
    },
    ...balances,
  });
}
