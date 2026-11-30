import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { money } from "@/lib/finance-format";
import { aggregateClientCosts, ensureFinanceDefaults } from "@/lib/finance-ledger";

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  await ensureFinanceDefaults();
  const { searchParams } = new URL(request.url);
  const monthParam = searchParams.get("month");
  const month = monthParam && monthParam.trim() ? monthParam.trim() : null;

  try {
    const result = await aggregateClientCosts(month);
    return NextResponse.json({
      month: result.month,
      summary: {
        revenue: money(result.summary.revenue),
        infrastructureCosts: money(result.summary.infrastructureCosts),
        costPerClient: money(result.summary.costPerClient),
        clientCount: result.summary.clientCount,
      },
      clients: result.clients.map((client) => ({
        id: client.id,
        company: client.company,
        clientName: client.clientName,
        incomeEntryCount: client.incomeEntryCount,
        expenseEntryCount: client.expenseEntryCount,
        revenue: money(client.revenue),
        infrastructureCosts: money(client.infrastructureCosts),
        costPerClient: money(client.costPerClient),
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load client costs";
    if (message === "Invalid month") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
