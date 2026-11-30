import { Prisma } from "../generated/prisma/client";
import { ensureFinanceDefaults, snapshotEntry, writeEntryHistory } from "@/lib/finance-ledger";
import { prisma } from "@/lib/prisma";

/** Create an income ledger entry for an invoice payment (idempotent on invoicePaymentId). */
export async function createLedgerEntryForInvoicePayment(args: {
  paymentId: string;
  invoiceId: string;
  invoiceClientId: string;
  amount: number | string;
  lateFeeAmount?: number | string;
  paymentDate: Date;
  createdById: string;
  notes?: string | null;
  accountCode?: "hnb_savings" | "hnb_current" | "boc";
}) {
  await ensureFinanceDefaults();

  const existing = await prisma.ledgerEntry.findUnique({ where: { invoicePaymentId: args.paymentId } });
  if (existing) return existing;

  const amount = Number(args.amount);
  const lateFeeAmount = Math.max(0, Math.min(amount, Number(args.lateFeeAmount ?? 0)));
  const baseAmount = Math.round((amount - lateFeeAmount) * 100) / 100;

  const [account, category, party, invoice] = await Promise.all([
    prisma.ledgerAccount.findUnique({
      where: { code: args.accountCode || "hnb_savings" },
    }),
    prisma.ledgerCategory.findFirst({
      where: { kind: "income", name: "Client payment", isActive: true },
    }),
    prisma.invoiceClient.findUnique({ where: { id: args.invoiceClientId } }),
    prisma.invoice.findUnique({
      where: { id: args.invoiceId },
      select: { invoiceType: true, invoiceNumber: true },
    }),
  ]);
  if (!account) throw new Error("Default ledger account missing");
  if (!category) throw new Error("Income category missing");

  const isRetainer =
    invoice?.invoiceType === "monthly_retainer" || invoice?.invoiceType === "both";

  // Keep payment notes as the ledger description (e.g. "partial payment", "Marked paid").
  const description =
    args.notes?.trim() ||
    (invoice?.invoiceNumber ? `Invoice payment ${invoice.invoiceNumber}` : "Invoice payment");

  return prisma.$transaction(async (tx) => {
    const created = await tx.ledgerEntry.create({
      data: {
        id: crypto.randomUUID(),
        date: args.paymentDate,
        accountId: account.id,
        type: "income",
        categoryId: category.id,
        partySource: "invoice_client",
        invoiceClientId: args.invoiceClientId,
        contactPerson: party?.contactPerson ?? null,
        description,
        amount: new Prisma.Decimal(amount.toFixed(2)),
        lateFeeAmount: new Prisma.Decimal(lateFeeAmount.toFixed(2)),
        recurring: isRetainer && baseAmount > 0,
        invoiceId: args.invoiceId,
        invoicePaymentId: args.paymentId,
        relatedInvoiceClientId: args.invoiceClientId,
        createdById: args.createdById,
      },
    });
    await writeEntryHistory(tx, {
      entryId: created.id,
      actorId: args.createdById,
      action: "create",
      after: snapshotEntry(created),
    });
    return created;
  });
}
