import { NextResponse } from "next/server";
import { Prisma } from "../../../../generated/prisma/client";
import { requireFinanceAccess } from "@/lib/finance-access";
import {
  assertMonthEditable,
  buildEntryWhere,
  ensureFinanceDefaults,
  entryInclude,
  normalizeReimbursementFields,
  serializeEntry,
  snapshotEntry,
  validateRefundLink,
  writeEntryHistory,
} from "@/lib/finance-ledger";
import {
  isFutureDateBeyondDays,
  money,
  parseAmountString,
  parseDateOnly,
  toNumber,
  validateAmountPositive,
} from "@/lib/finance-format";
import { prisma } from "@/lib/prisma";

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  await ensureFinanceDefaults();
  const { searchParams } = new URL(request.url);
  const page = Math.max(1, Number(searchParams.get("page") || 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || 25) || 25));
  const sort = searchParams.get("sort") || "date";
  const dir = searchParams.get("dir") === "asc" ? "asc" : "desc";

  const includeVoided = searchParams.get("includeVoided") === "true";
  const where = buildEntryWhere({
    month: searchParams.get("month"),
    accountId: searchParams.get("accountId"),
    categoryId: searchParams.get("categoryId"),
    party: searchParams.get("party"),
    type: searchParams.get("type"),
    recurring: searchParams.get("recurring"),
    reimbursable: searchParams.get("reimbursable"),
    reconciled: searchParams.get("reconciled"),
    q: searchParams.get("q"),
    includeVoided,
  });
  // Totals always exclude voided entries, even when the list includes them for audit.
  const totalsWhere = includeVoided ? { ...where, voided: false } : where;

  const orderBy: Prisma.LedgerEntryOrderByWithRelationInput[] =
    sort === "amount"
      ? [{ amount: dir }, { date: "desc" }]
      : sort === "createdAt"
        ? [{ createdAt: dir }]
        : [{ date: dir }, { createdAt: "desc" }];

  const [total, entries, incomeAgg, expenseAgg, transferAgg, refundCat] = await Promise.all([
    prisma.ledgerEntry.count({ where }),
    prisma.ledgerEntry.findMany({
      where,
      include: entryInclude,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.ledgerEntry.aggregate({
      // Include null systemKey (normal categories); Prisma `not`/`notIn` alone drops NULLs
      where: {
        ...totalsWhere,
        type: "income",
        category: { OR: [{ systemKey: null }, { systemKey: { not: "transfer_in" } }] },
      },
      _sum: { amount: true },
    }),
    prisma.ledgerEntry.aggregate({
      where: {
        ...totalsWhere,
        type: "expense",
        category: {
          OR: [{ systemKey: null }, { systemKey: { notIn: ["transfer_out", "refund"] } }],
        },
      },
      _sum: { amount: true },
    }),
    prisma.ledgerEntry.aggregate({
      where: { ...totalsWhere, type: "transfer" },
      _sum: { amount: true },
    }),
    prisma.ledgerCategory.findFirst({ where: { systemKey: "refund" } }),
  ]);

  // Refunds under expense should not inflate income; track separately
  const refundAgg = refundCat
    ? await prisma.ledgerEntry.aggregate({
        where: { ...totalsWhere, categoryId: refundCat.id },
        _sum: { amount: true },
      })
    : { _sum: { amount: null } };

  const income = toNumber(incomeAgg._sum.amount);
  const expenses = toNumber(expenseAgg._sum.amount);
  const refunds = toNumber(refundAgg._sum.amount);

  return NextResponse.json({
    entries: entries.map(serializeEntry),
    page,
    pageSize,
    total,
    totals: {
      income: money(income),
      expenses: money(expenses),
      refunds: money(refunds),
      net: money(income - expenses - refunds),
      transferVolume: money(transferAgg._sum.amount),
    },
  });
}

export async function POST(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  await ensureFinanceDefaults();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const date = parseDateOnly(String(body.date || ""));
  if (!date) return NextResponse.json({ error: "Date is required" }, { status: 400 });
  if (isFutureDateBeyondDays(date, 30) && body.confirmFutureDate !== true) {
    return NextResponse.json(
      { error: "Date is more than 30 days in the future", code: "FUTURE_DATE_CONFIRM" },
      { status: 400 },
    );
  }

  const amountStr = parseAmountString(body.amount);
  const amountError = validateAmountPositive(amountStr);
  if (amountError || !amountStr) return NextResponse.json({ error: amountError || "Invalid amount" }, { status: 400 });

  const type = String(body.type || "");
  if (!["income", "expense", "transfer"].includes(type)) {
    return NextResponse.json({ error: "Type must be income, expense, or transfer" }, { status: 400 });
  }

  const accountId = text(body.accountId);
  if (!accountId) return NextResponse.json({ error: "Account is required" }, { status: 400 });

  const locked = await assertMonthEditable(date, accountId);
  if (locked) return NextResponse.json({ error: locked }, { status: 423 });

  const partySourceRaw = text(body.partySource);
  const rawInvoiceClientId = text(body.invoiceClientId) || null;
  const rawLedgerPartyId = text(body.ledgerPartyId) || null;
  let partySource: "invoice_client" | "ledger_party" | null = null;
  let invoiceClientId: string | null = null;
  let ledgerPartyId: string | null = null;
  if (partySourceRaw === "invoice_client") {
    if (!rawInvoiceClientId) {
      return NextResponse.json({ error: "Party is required" }, { status: 400 });
    }
    partySource = "invoice_client";
    invoiceClientId = rawInvoiceClientId;
  } else if (partySourceRaw === "ledger_party") {
    if (!rawLedgerPartyId) {
      return NextResponse.json({ error: "Party is required" }, { status: 400 });
    }
    partySource = "ledger_party";
    ledgerPartyId = rawLedgerPartyId;
  } else if (type !== "transfer") {
    return NextResponse.json({ error: "Party is required" }, { status: 400 });
  }

  const paidPersonally = Boolean(body.paidPersonally);
  const recurring = Boolean(body.recurring);
  const description = text(body.description) || null;
  const contactPerson = text(body.contactPerson) || null;
  const projectLabel = text(body.projectLabel) || null;
  const relatedInvoiceClientId = text(body.relatedInvoiceClientId) || null;
  const invoiceId = text(body.invoiceId) || null;
  const refundOfEntryId = text(body.refundOfEntryId) || null;
  const amount = new Prisma.Decimal(amountStr);

  if (type === "transfer") {
    const toAccountId = text(body.toAccountId);
    if (!toAccountId || toAccountId === accountId) {
      return NextResponse.json({ error: "Transfer requires a different destination account" }, { status: 400 });
    }
    const lockedTo = await assertMonthEditable(date, toAccountId);
    if (lockedTo) return NextResponse.json({ error: lockedTo }, { status: 423 });

    const [outCat, inCat] = await Promise.all([
      prisma.ledgerCategory.findFirst({ where: { systemKey: "transfer_out" } }),
      prisma.ledgerCategory.findFirst({ where: { systemKey: "transfer_in" } }),
    ]);
    if (!outCat || !inCat) return NextResponse.json({ error: "Transfer categories missing" }, { status: 500 });

    const groupId = crypto.randomUUID();
    const outId = crypto.randomUUID();
    const inId = crypto.randomUUID();

    const created = await prisma.$transaction(async (tx) => {
      // Create out first without counterpart (inId does not exist yet — FK would fail).
      await tx.ledgerEntry.create({
        data: {
          id: outId,
          date,
          accountId,
          type: "transfer",
          categoryId: outCat.id,
          partySource,
          invoiceClientId,
          ledgerPartyId,
          contactPerson,
          description: description || "Transfer out",
          amount,
          recurring: false,
          paidPersonally: false,
          transferGroupId: groupId,
          relatedInvoiceClientId,
          projectLabel,
          createdById: profile.id,
        },
      });
      const inEntry = await tx.ledgerEntry.create({
        data: {
          id: inId,
          date,
          accountId: toAccountId,
          type: "transfer",
          categoryId: inCat.id,
          partySource,
          invoiceClientId,
          ledgerPartyId,
          contactPerson,
          description: description || "Transfer in",
          amount,
          recurring: false,
          paidPersonally: false,
          transferGroupId: groupId,
          transferCounterpartId: outId,
          relatedInvoiceClientId,
          projectLabel,
          createdById: profile.id,
        },
        include: entryInclude,
      });
      const outEntry = await tx.ledgerEntry.update({
        where: { id: outId },
        data: { transferCounterpartId: inId },
        include: entryInclude,
      });
      await writeEntryHistory(tx, {
        entryId: outId,
        actorId: profile.id,
        action: "create",
        after: snapshotEntry(outEntry),
      });
      await writeEntryHistory(tx, {
        entryId: inId,
        actorId: profile.id,
        action: "create",
        after: snapshotEntry(inEntry),
      });
      return { outEntry, inEntry };
    });

    return NextResponse.json(
      { entry: serializeEntry(created.outEntry), counterpart: serializeEntry(created.inEntry) },
      { status: 201 },
    );
  }

  const categoryId = text(body.categoryId);
  if (!categoryId) return NextResponse.json({ error: "Category is required" }, { status: 400 });
  const category = await prisma.ledgerCategory.findUnique({ where: { id: categoryId } });
  if (!category || !category.isActive) return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  if (category.kind !== type && !(category.systemKey === "refund" && type === "expense")) {
    // income category for income, expense for expense
    if ((type === "income" && category.kind !== "income") || (type === "expense" && category.kind !== "expense")) {
      return NextResponse.json({ error: "Category does not match entry type" }, { status: 400 });
    }
  }
  const refundCheck = await validateRefundLink({
    category,
    refundOfEntryId,
    amount,
  });
  if (!refundCheck.ok) {
    return NextResponse.json({ error: refundCheck.error }, { status: 400 });
  }

  const reimbursement = normalizeReimbursementFields({
    paidPersonally,
    reimbursementStatus: text(body.reimbursementStatus) || null,
    reimbursedAt: body.reimbursedAt != null ? String(body.reimbursedAt) : null,
    fallbackDate: date,
  });

  const entry = await prisma.$transaction(async (tx) => {
    const created = await tx.ledgerEntry.create({
      data: {
        id: crypto.randomUUID(),
        date,
        accountId,
        type: type as "income" | "expense",
        categoryId,
        partySource,
        invoiceClientId,
        ledgerPartyId,
        contactPerson,
        description,
        amount,
        recurring,
        invoiceId,
        relatedInvoiceClientId,
        projectLabel,
        paidPersonally: reimbursement.paidPersonally,
        reimbursementStatus: reimbursement.reimbursementStatus,
        reimbursedAt: reimbursement.reimbursedAt,
        refundOfEntryId: refundCheck.refundOfEntryId,
        createdById: profile.id,
      },
      include: entryInclude,
    });
    await writeEntryHistory(tx, {
      entryId: created.id,
      actorId: profile.id,
      action: "create",
      after: snapshotEntry(created),
    });
    return created;
  });

  return NextResponse.json({ entry: serializeEntry(entry) }, { status: 201 });
}
