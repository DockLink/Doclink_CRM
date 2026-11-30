import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { money } from "@/lib/finance-format";
import { ensureFinanceDefaults, getClientCostDetail } from "@/lib/finance-ledger";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  await ensureFinanceDefaults();
  const { id } = await context.params;
  if (!id) return NextResponse.json({ error: "Client id required" }, { status: 400 });

  const detail = await getClientCostDetail(id);
  if (!detail) return NextResponse.json({ error: "Client not found" }, { status: 404 });

  return NextResponse.json({
    client: detail.client,
    fixedMonthlyAmount: money(detail.fixedMonthlyAmount),
    summary: {
      revenue: money(detail.summary.revenue),
      infrastructureCosts: money(detail.summary.infrastructureCosts),
      costPerClient: money(detail.summary.costPerClient),
      entryCount: detail.summary.entryCount,
    },
    months: detail.months.map((row) => ({
      month: row.month,
      revenue: money(row.revenue),
      infrastructureCosts: money(row.infrastructureCosts),
      fixedMonthlyAmount: money(row.fixedMonthlyAmount),
      costPerClient: money(row.costPerClient),
      incomeEntryCount: row.incomeEntryCount,
      expenseEntryCount: row.expenseEntryCount,
    })),
    entries: detail.entries,
  });
}
