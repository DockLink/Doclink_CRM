import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import {
  colomboYearMonth,
  money,
  monthRange,
  todayColomboDateOnly,
  toDateInput,
  toNumber,
} from "@/lib/finance-format";
import { effectiveDisplayStatus } from "@/lib/invoice-format";
import { prisma } from "@/lib/prisma";

type ExpectedSource = "overdue_unpaid" | "due_soon" | "draft" | "scheduled";

type ExpectedRow = {
  source: ExpectedSource;
  dueDate: string;
  month: string;
  status: string;
  template: {
    id: string;
    type: "income";
    amount: string;
    partyName: string | null;
    description: string | null;
    category: { name: string };
    account: null;
    invoiceClientId: string;
    invoiceId?: string | null;
    invoiceNumber?: string | null;
  };
};

function retainerAmount(config: {
  monthlyAmount: { toString(): string } | number;
  monthlyItems: unknown;
  lastInvoiceTotal?: { toString(): string } | number | null;
}) {
  const items = Array.isArray(config.monthlyItems)
    ? (config.monthlyItems as Array<{ qty?: number; unitPrice?: number }>)
    : [];
  const fromItems = items.reduce((sum, item) => {
    const qty = Math.max(1, Number(item.qty) || 1);
    return sum + qty * toNumber(item.unitPrice);
  }, 0);
  if (fromItems > 0) return fromItems;

  const configured = toNumber(config.monthlyAmount);
  if (configured > 0) return configured;

  return toNumber(config.lastInvoiceTotal);
}

function inSelectedMonth(date: Date, range: { start: Date; end: Date }) {
  return date >= range.start && date <= range.end;
}

/**
 * Expected recurring from Invoices → Recurring:
 * - Overdue unpaid retainers
 * - Due soon retainers for the selected month
 * - Saved drafts for the selected month
 * - Active retainers scheduled to generate (no invoice yet)
 */
export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month") || colomboYearMonth(todayColomboDateOnly());
  const range = monthRange(month);
  if (!range) return NextResponse.json({ error: "Invalid month" }, { status: 400 });

  const today = todayColomboDateOnly();
  const currentMonth = colomboYearMonth(today);
  const expected: ExpectedRow[] = [];
  const seenInvoiceIds = new Set<string>();
  const clientsWithMonthInvoice = new Set<string>();

  const retainerInvoices = await prisma.invoice.findMany({
    where: {
      status: { in: ["sent", "part_paid", "draft"] },
      invoiceType: { in: ["monthly_retainer", "both"] },
    },
    include: {
      invoiceClient: { select: { id: true, companyName: true, clientName: true } },
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
  });

  for (const invoice of retainerInvoices) {
    const client = invoice.invoiceClient;
    const dueInMonth = inSelectedMonth(invoice.dueDate, range);
    const billedInMonth = inSelectedMonth(invoice.billingMonth, range);
    const issuedInMonth = inSelectedMonth(invoice.invoiceDate, range);

    if (billedInMonth || dueInMonth || issuedInMonth) {
      clientsWithMonthInvoice.add(client.id);
    }

    // Saved drafts for the selected month
    if (invoice.status === "draft") {
      if (!billedInMonth && !dueInMonth && !issuedInMonth) continue;
      if (seenInvoiceIds.has(invoice.id)) continue;
      seenInvoiceIds.add(invoice.id);
      expected.push({
        source: "draft",
        dueDate: toDateInput(invoice.dueDate),
        month,
        status: "draft",
        template: {
          id: invoice.id,
          type: "income",
          amount: money(invoice.total),
          partyName: client.companyName || client.clientName || null,
          description: invoice.invoiceNumber
            ? `Saved draft ${invoice.invoiceNumber}`
            : "Saved draft",
          category: { name: "Client payment" },
          account: null,
          invoiceClientId: client.id,
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
        },
      });
      continue;
    }

    const outstanding = Math.max(0, toNumber(invoice.total) - toNumber(invoice.amountPaid));
    if (outstanding <= 0) continue;

    const display = effectiveDisplayStatus(invoice.status, invoice.dueDate, today);

    if (display === "overdue") {
      const carryIntoCurrent = month === currentMonth && invoice.dueDate < range.start;
      if (!dueInMonth && !billedInMonth && !carryIntoCurrent) continue;
      if (seenInvoiceIds.has(invoice.id)) continue;
      seenInvoiceIds.add(invoice.id);
      expected.push({
        source: "overdue_unpaid",
        dueDate: toDateInput(invoice.dueDate),
        month,
        status: "overdue",
        template: {
          id: invoice.id,
          type: "income",
          amount: money(outstanding),
          partyName: client.companyName || client.clientName || null,
          description: invoice.invoiceNumber
            ? `Retainer ${invoice.invoiceNumber} — unpaid`
            : "Retainer — unpaid",
          category: { name: "Client payment" },
          account: null,
          invoiceClientId: client.id,
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
        },
      });
      continue;
    }

    // Due soon for the selected month
    if (display === "due_soon") {
      if (!dueInMonth && !billedInMonth) continue;
      if (seenInvoiceIds.has(invoice.id)) continue;
      seenInvoiceIds.add(invoice.id);
      expected.push({
        source: "due_soon",
        dueDate: toDateInput(invoice.dueDate),
        month,
        status: "due_soon",
        template: {
          id: invoice.id,
          type: "income",
          amount: money(outstanding),
          partyName: client.companyName || client.clientName || null,
          description: invoice.invoiceNumber
            ? `Retainer ${invoice.invoiceNumber} — due soon`
            : "Retainer — due soon",
          category: { name: "Client payment" },
          account: null,
          invoiceClientId: client.id,
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
        },
      });
    }
  }

  // Scheduled to generate — current/future months only (never past months)
  if (month >= currentMonth) {
    const configs = await prisma.recurringInvoiceConfig.findMany({
      where: { status: "active" },
      include: {
        invoiceClient: {
          select: {
            id: true,
            clientName: true,
            companyName: true,
            invoices: {
              where: { status: { not: "void" } },
              orderBy: { invoiceDate: "desc" },
              take: 1,
              select: { total: true },
            },
          },
        },
      },
    });

    for (const config of configs) {
      const client = config.invoiceClient;
      if (clientsWithMonthInvoice.has(client.id)) continue;

      const dueDay = Math.min(Math.max(config.billingDay || 1, 1), range.end.getUTCDate());
      const dueDate = new Date(Date.UTC(range.start.getUTCFullYear(), range.start.getUTCMonth(), dueDay));

      const monthInvoice = await prisma.invoice.findFirst({
        where: {
          invoiceClientId: client.id,
          billingMonth: range.start,
          status: { not: "void" },
        },
        select: { id: true },
      });
      if (monthInvoice) continue;

      const amount = retainerAmount({
        monthlyAmount: config.monthlyAmount,
        monthlyItems: config.monthlyItems,
        lastInvoiceTotal: client.invoices[0]?.total ?? null,
      });
      if (amount <= 0) continue;

      expected.push({
        source: "scheduled",
        dueDate: toDateInput(dueDate),
        month,
        status: "scheduled",
        template: {
          id: config.id,
          type: "income",
          amount: money(amount),
          partyName: client.companyName || client.clientName || null,
          description: "Monthly retainer — scheduled to generate",
          category: { name: "Client payment" },
          account: null,
          invoiceClientId: client.id,
          invoiceId: null,
          invoiceNumber: null,
        },
      });
    }
  }

  const sourceOrder: Record<ExpectedSource, number> = {
    overdue_unpaid: 0,
    due_soon: 1,
    draft: 2,
    scheduled: 3,
  };

  expected.sort(
    (a, b) =>
      sourceOrder[a.source] - sourceOrder[b.source] ||
      a.dueDate.localeCompare(b.dueDate) ||
      (a.template.partyName || "").localeCompare(b.template.partyName || ""),
  );

  return NextResponse.json({ month, expected });
}
