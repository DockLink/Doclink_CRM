import { NextResponse } from "next/server";
import { Prisma } from "../../../../../generated/prisma/client";
import { requireFinanceAccess } from "@/lib/finance-access";
import {
  assertMonthEditable,
  entryInclude,
  serializeEntry,
  snapshotEntry,
  validateRefundLink,
  writeEntryHistory,
} from "@/lib/finance-ledger";
import {
  isFutureDateBeyondDays,
  parseAmountString,
  parseDateOnly,
  toNumber,
  validateAmountPositive,
} from "@/lib/finance-format";
import { prisma } from "@/lib/prisma";

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;
  const { id } = await params;

  const entry = await prisma.ledgerEntry.findUnique({
    where: { id },
    include: {
      ...entryInclude,
      history: {
        orderBy: { changedAt: "desc" },
        include: { actor: { select: { id: true, name: true } } },
        take: 100,
      },
    },
  });
  if (!entry) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json({
    entry: serializeEntry(entry),
    history: entry.history.map((h) => ({
      id: h.id,
      action: h.action,
      before: h.before,
      after: h.after,
      changedAt: h.changedAt.toISOString(),
      actor: h.actor,
    })),
  });
}

export async function PATCH(request: Request, { params }: Params) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;
  const { id } = await params;

  const existing = await prisma.ledgerEntry.findUnique({ where: { id }, include: entryInclude });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (existing.voided) return NextResponse.json({ error: "Voided entries cannot be edited" }, { status: 400 });

  const locked = await assertMonthEditable(existing.date, existing.accountId);
  if (locked) return NextResponse.json({ error: locked }, { status: 423 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const data: Prisma.LedgerEntryUpdateInput = {};

  if (body.date != null) {
    const date = parseDateOnly(String(body.date));
    if (!date) return NextResponse.json({ error: "Invalid date" }, { status: 400 });
    if (isFutureDateBeyondDays(date, 30) && body.confirmFutureDate !== true) {
      return NextResponse.json({ error: "Date is more than 30 days in the future", code: "FUTURE_DATE_CONFIRM" }, { status: 400 });
    }
    const lockNew = await assertMonthEditable(date, existing.accountId);
    if (lockNew) return NextResponse.json({ error: lockNew }, { status: 423 });
    data.date = date;
  }

  if (body.amount != null) {
    const amountStr = parseAmountString(body.amount);
    const err = validateAmountPositive(amountStr);
    if (err || !amountStr) return NextResponse.json({ error: err || "Invalid amount" }, { status: 400 });
    data.amount = new Prisma.Decimal(amountStr);
  }

  if (body.accountId != null) {
    const accountId = text(body.accountId);
    if (!accountId) return NextResponse.json({ error: "Account is required" }, { status: 400 });
    data.account = { connect: { id: accountId } };
  }
  if (body.categoryId != null) {
    const categoryId = text(body.categoryId);
    if (!categoryId) return NextResponse.json({ error: "Category is required" }, { status: 400 });
    data.category = { connect: { id: categoryId } };
  }
  if (body.description !== undefined) data.description = text(body.description) || null;
  if (body.contactPerson !== undefined) data.contactPerson = text(body.contactPerson) || null;
  if (body.projectLabel !== undefined) data.projectLabel = text(body.projectLabel) || null;
  if (body.recurring !== undefined) data.recurring = Boolean(body.recurring);
  if (body.reconciled !== undefined) data.reconciled = Boolean(body.reconciled);
  if (body.paidPersonally !== undefined) {
    data.paidPersonally = Boolean(body.paidPersonally);
    if (body.paidPersonally) {
      data.reimbursementStatus = existing.reimbursementStatus ?? "owed";
    } else {
      data.reimbursementStatus = null;
      data.reimbursedAt = null;
    }
  }
  if (body.reimbursementStatus === "owed" || body.reimbursementStatus === "reimbursed") {
    data.reimbursementStatus = body.reimbursementStatus;
    if (body.reimbursementStatus === "reimbursed") {
      const reimbursedAt = body.reimbursedAt ? parseDateOnly(String(body.reimbursedAt)) : parseDateOnly(new Date());
      data.reimbursedAt = reimbursedAt;
    } else {
      data.reimbursedAt = null;
    }
  } else if (body.reimbursedAt !== undefined && existing.reimbursementStatus === "reimbursed") {
    const reimbursedAt = body.reimbursedAt ? parseDateOnly(String(body.reimbursedAt)) : null;
    if (body.reimbursedAt && !reimbursedAt) {
      return NextResponse.json({ error: "Invalid reimbursed date" }, { status: 400 });
    }
    data.reimbursedAt = reimbursedAt;
  }
  if (body.partySource === "invoice_client" || body.partySource === "ledger_party") {
    data.partySource = body.partySource;
    if (body.partySource === "invoice_client") {
      const invoiceClientId = text(body.invoiceClientId);
      if (!invoiceClientId) return NextResponse.json({ error: "Party is required" }, { status: 400 });
      data.invoiceClient = { connect: { id: invoiceClientId } };
      data.ledgerParty = { disconnect: true };
    } else {
      const ledgerPartyId = text(body.ledgerPartyId);
      if (!ledgerPartyId) return NextResponse.json({ error: "Party is required" }, { status: 400 });
      data.ledgerParty = { connect: { id: ledgerPartyId } };
      data.invoiceClient = { disconnect: true };
    }
  } else if (body.partySource !== undefined) {
    // Transfers may clear party; income/expense still require one.
    if (existing.type !== "transfer") {
      return NextResponse.json({ error: "Party is required" }, { status: 400 });
    }
    data.partySource = null;
    data.invoiceClient = { disconnect: true };
    data.ledgerParty = { disconnect: true };
  }
  if (body.relatedInvoiceClientId !== undefined) {
    const related = text(body.relatedInvoiceClientId);
    data.relatedInvoiceClient = related ? { connect: { id: related } } : { disconnect: true };
  }
  if (body.invoiceId !== undefined) {
    const invoiceId = text(body.invoiceId);
    data.invoice = invoiceId ? { connect: { id: invoiceId } } : { disconnect: true };
  }

  const nextCategoryId =
    body.categoryId != null ? text(body.categoryId) : existing.categoryId;
  const nextCategory = await prisma.ledgerCategory.findUnique({ where: { id: nextCategoryId } });
  if (!nextCategory || !nextCategory.isActive) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }

  const nextAmount =
    body.amount != null
      ? new Prisma.Decimal(parseAmountString(body.amount) || toNumber(existing.amount))
      : existing.amount;
  const nextRefundOf =
    body.refundOfEntryId !== undefined
      ? text(body.refundOfEntryId) || null
      : existing.refundOfEntryId;

  const refundCheck = await validateRefundLink({
    category: nextCategory,
    refundOfEntryId: nextRefundOf,
    amount: nextAmount,
    excludeEntryId: id,
  });
  if (!refundCheck.ok) {
    return NextResponse.json({ error: refundCheck.error }, { status: 400 });
  }
  if (refundCheck.refundOfEntryId) {
    data.refundOf = { connect: { id: refundCheck.refundOfEntryId } };
  } else if (existing.refundOfEntryId) {
    data.refundOf = { disconnect: true };
  }

  const before = snapshotEntry(existing);
  const action =
    body.reconciled !== undefined && Object.keys(body).length === 1
      ? body.reconciled
        ? "reconcile"
        : "unreconcile"
      : "update";

  const updated = await prisma.$transaction(async (tx) => {
    const entry = await tx.ledgerEntry.update({
      where: { id },
      data,
      include: entryInclude,
    });
    await writeEntryHistory(tx, {
      entryId: id,
      actorId: profile.id,
      action,
      before,
      after: snapshotEntry(entry),
    });
    return entry;
  });

  return NextResponse.json({ entry: serializeEntry(updated) });
}

export async function DELETE(request: Request, { params }: Params) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;
  const { id } = await params;

  const existing = await prisma.ledgerEntry.findUnique({ where: { id }, include: entryInclude });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (existing.voided) return NextResponse.json({ error: "Already voided" }, { status: 400 });

  const locked = await assertMonthEditable(existing.date, existing.accountId);
  if (locked) return NextResponse.json({ error: locked }, { status: 423 });

  const before = snapshotEntry(existing);
  const voided = await prisma.$transaction(async (tx) => {
    const entry = await tx.ledgerEntry.update({
      where: { id },
      data: {
        voided: true,
        voidedAt: new Date(),
        voidedById: profile.id,
      },
      include: entryInclude,
    });
    await writeEntryHistory(tx, {
      entryId: id,
      actorId: profile.id,
      action: "void",
      before,
      after: snapshotEntry(entry),
    });

    if (existing.transferCounterpartId) {
      const counterpart = await tx.ledgerEntry.findUnique({ where: { id: existing.transferCounterpartId } });
      if (counterpart && !counterpart.voided) {
        const cBefore = snapshotEntry(counterpart);
        const cAfter = await tx.ledgerEntry.update({
          where: { id: counterpart.id },
          data: { voided: true, voidedAt: new Date(), voidedById: profile.id },
        });
        await writeEntryHistory(tx, {
          entryId: counterpart.id,
          actorId: profile.id,
          action: "void",
          before: cBefore,
          after: snapshotEntry(cAfter),
        });
      }
    }
    return entry;
  });

  return NextResponse.json({ entry: serializeEntry(voided) });
}
