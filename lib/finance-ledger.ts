import { Prisma } from "../generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { colomboYearMonth, money, monthRange, parseDateOnly, toNumber } from "@/lib/finance-format";

export const entryInclude = {
  account: true,
  category: true,
  invoiceClient: { select: { id: true, clientName: true, companyName: true } },
  ledgerParty: { select: { id: true, name: true, kind: true } },
  relatedInvoiceClient: { select: { id: true, clientName: true, companyName: true } },
  invoice: { select: { id: true, invoiceNumber: true, status: true } },
  createdBy: { select: { id: true, name: true } },
  voidedBy: { select: { id: true, name: true } },
  refundOf: {
    select: {
      id: true,
      date: true,
      amount: true,
      description: true,
      type: true,
      currency: true,
      category: { select: { id: true, name: true, systemKey: true } },
    },
  },
} as const;

export type RefundValidationResult =
  | { ok: true; refundOfEntryId: string | null }
  | { ok: false; error: string };

/**
 * Validate refund linkage for create/update/import.
 * Refund category requires a link to a non-voided income original; amount cannot exceed remaining refundable.
 * Non-refund categories must not carry a refundOfEntryId.
 */
export async function validateRefundLink(args: {
  category: { id: string; systemKey: string | null };
  refundOfEntryId: string | null;
  amount: Prisma.Decimal | number | string;
  excludeEntryId?: string | null;
  db?: Prisma.TransactionClient | typeof prisma;
}): Promise<RefundValidationResult> {
  const db = args.db ?? prisma;
  const isRefund = args.category.systemKey === "refund";
  const refundOfEntryId = args.refundOfEntryId?.trim() || null;

  if (!isRefund) {
    if (refundOfEntryId) {
      return { ok: false, error: "Only refund entries can link to an original transaction" };
    }
    return { ok: true, refundOfEntryId: null };
  }

  if (!refundOfEntryId) {
    return { ok: false, error: "Refunds must link to the original entry" };
  }

  const original = await db.ledgerEntry.findUnique({
    where: { id: refundOfEntryId },
    include: { category: { select: { systemKey: true } } },
  });
  if (!original) {
    return { ok: false, error: "Original entry not found" };
  }
  if (original.voided) {
    return { ok: false, error: "Cannot refund a voided entry" };
  }
  if (original.type !== "income") {
    return { ok: false, error: "Refunds must link to an income entry" };
  }
  if (original.category.systemKey === "refund") {
    return { ok: false, error: "Cannot refund a refund entry" };
  }

  const priorRefunds = await db.ledgerEntry.aggregate({
    where: {
      refundOfEntryId,
      voided: false,
      ...(args.excludeEntryId ? { id: { not: args.excludeEntryId } } : {}),
    },
    _sum: { amount: true },
  });
  const alreadyRefunded = toNumber(priorRefunds._sum.amount);
  const originalAmount = toNumber(original.amount);
  const thisAmount = toNumber(args.amount);
  const remaining = originalAmount - alreadyRefunded;
  if (thisAmount > remaining + 0.001) {
    return {
      ok: false,
      error: `Refund amount exceeds remaining refundable (${money(Math.max(0, remaining))})`,
    };
  }

  return { ok: true, refundOfEntryId };
}

export function normalizeReimbursementFields(args: {
  paidPersonally: boolean;
  reimbursementStatus?: string | null;
  reimbursedAt?: string | Date | null;
  fallbackDate?: Date | null;
}): {
  paidPersonally: boolean;
  reimbursementStatus: "owed" | "reimbursed" | null;
  reimbursedAt: Date | null;
} {
  if (!args.paidPersonally) {
    return { paidPersonally: false, reimbursementStatus: null, reimbursedAt: null };
  }
  const status =
    args.reimbursementStatus === "reimbursed" ? "reimbursed" : "owed";
  if (status === "reimbursed") {
    const reimbursedAt =
      (args.reimbursedAt ? parseDateOnly(String(args.reimbursedAt)) : null) ||
      args.fallbackDate ||
      parseDateOnly(new Date());
    return { paidPersonally: true, reimbursementStatus: "reimbursed", reimbursedAt };
  }
  return { paidPersonally: true, reimbursementStatus: "owed", reimbursedAt: null };
}

export type EntrySnapshot = Record<string, unknown>;

export function snapshotEntry(entry: {
  id: string;
  date: Date;
  accountId: string;
  type: string;
  categoryId: string;
  partySource: string | null;
  invoiceClientId: string | null;
  ledgerPartyId: string | null;
  contactPerson: string | null;
  description: string | null;
  amount: Prisma.Decimal | number | string;
  lateFeeAmount?: Prisma.Decimal | number | string | null;
  currency: string;
  recurring: boolean;
  invoiceId: string | null;
  invoicePaymentId: string | null;
  relatedInvoiceClientId: string | null;
  projectLabel: string | null;
  receiptPath: string | null;
  paidPersonally: boolean;
  reimbursementStatus: string | null;
  reimbursedAt: Date | null;
  reconciled: boolean;
  voided: boolean;
  transferGroupId: string | null;
  transferCounterpartId: string | null;
  refundOfEntryId: string | null;
  importBatchId: string | null;
}): EntrySnapshot {
  return {
    id: entry.id,
    date: entry.date.toISOString().slice(0, 10),
    accountId: entry.accountId,
    type: entry.type,
    categoryId: entry.categoryId,
    partySource: entry.partySource,
    invoiceClientId: entry.invoiceClientId,
    ledgerPartyId: entry.ledgerPartyId,
    contactPerson: entry.contactPerson,
    description: entry.description,
    amount: money(entry.amount),
    lateFeeAmount: money(entry.lateFeeAmount ?? 0),
    currency: entry.currency,
    recurring: entry.recurring,
    invoiceId: entry.invoiceId,
    invoicePaymentId: entry.invoicePaymentId,
    relatedInvoiceClientId: entry.relatedInvoiceClientId,
    projectLabel: entry.projectLabel,
    receiptPath: entry.receiptPath,
    paidPersonally: entry.paidPersonally,
    reimbursementStatus: entry.reimbursementStatus,
    reimbursedAt: entry.reimbursedAt ? entry.reimbursedAt.toISOString().slice(0, 10) : null,
    reconciled: entry.reconciled,
    voided: entry.voided,
    transferGroupId: entry.transferGroupId,
    transferCounterpartId: entry.transferCounterpartId,
    refundOfEntryId: entry.refundOfEntryId,
    importBatchId: entry.importBatchId,
  };
}

export function serializeEntry(entry: {
  id: string;
  date: Date;
  accountId: string;
  type: string;
  categoryId: string;
  partySource: string | null;
  invoiceClientId: string | null;
  ledgerPartyId: string | null;
  contactPerson: string | null;
  description: string | null;
  amount: Prisma.Decimal | number | string;
  lateFeeAmount?: Prisma.Decimal | number | string | null;
  currency: string;
  recurring: boolean;
  invoiceId: string | null;
  invoicePaymentId: string | null;
  relatedInvoiceClientId: string | null;
  projectLabel: string | null;
  receiptPath: string | null;
  paidPersonally: boolean;
  reimbursementStatus: string | null;
  reimbursedAt: Date | null;
  reconciled: boolean;
  voided: boolean;
  voidedAt: Date | null;
  voidedById: string | null;
  transferGroupId: string | null;
  transferCounterpartId: string | null;
  refundOfEntryId: string | null;
  importBatchId: string | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
  account?: { id: string; code: string; name: string } | null;
  category?: { id: string; name: string; kind: string; systemKey: string | null } | null;
  invoiceClient?: { id: string; clientName: string; companyName: string } | null;
  ledgerParty?: { id: string; name: string; kind: string } | null;
  relatedInvoiceClient?: { id: string; clientName: string; companyName: string } | null;
  invoice?: { id: string; invoiceNumber: string | null; status: string } | null;
  createdBy?: { id: string; name: string } | null;
  voidedBy?: { id: string; name: string } | null;
  refundOf?: {
    id: string;
    date: Date;
    amount: Prisma.Decimal | number | string;
    description: string | null;
    type: string;
    currency: string;
    category?: { id: string; name: string; systemKey: string | null } | null;
  } | null;
}) {
  const partyName =
    entry.partySource === "invoice_client"
      ? entry.invoiceClient?.companyName || entry.invoiceClient?.clientName || null
      : entry.ledgerParty?.name || null;

  return {
    id: entry.id,
    date: entry.date.toISOString().slice(0, 10),
    accountId: entry.accountId,
    account: entry.account ?? null,
    type: entry.type,
    categoryId: entry.categoryId,
    category: entry.category ?? null,
    partySource: entry.partySource,
    invoiceClientId: entry.invoiceClientId,
    ledgerPartyId: entry.ledgerPartyId,
    partyName,
    invoiceClient: entry.invoiceClient ?? null,
    ledgerParty: entry.ledgerParty ?? null,
    contactPerson: entry.contactPerson,
    description: entry.description,
    amount: money(entry.amount),
    lateFeeAmount: money(entry.lateFeeAmount ?? 0),
    currency: entry.currency,
    recurring: entry.recurring,
    invoiceId: entry.invoiceId,
    invoice: entry.invoice ?? null,
    invoicePaymentId: entry.invoicePaymentId,
    relatedInvoiceClientId: entry.relatedInvoiceClientId,
    relatedInvoiceClient: entry.relatedInvoiceClient ?? null,
    projectLabel: entry.projectLabel,
    receiptPath: entry.receiptPath,
    paidPersonally: entry.paidPersonally,
    reimbursementStatus: entry.reimbursementStatus,
    reimbursedAt: entry.reimbursedAt ? entry.reimbursedAt.toISOString().slice(0, 10) : null,
    reconciled: entry.reconciled,
    voided: entry.voided,
    voidedAt: entry.voidedAt?.toISOString() ?? null,
    voidedBy: entry.voidedBy ?? null,
    transferGroupId: entry.transferGroupId,
    transferCounterpartId: entry.transferCounterpartId,
    refundOfEntryId: entry.refundOfEntryId,
    refundOf: entry.refundOf
      ? {
          id: entry.refundOf.id,
          date: entry.refundOf.date.toISOString().slice(0, 10),
          amount: money(entry.refundOf.amount),
          description: entry.refundOf.description,
          type: entry.refundOf.type,
          currency: entry.refundOf.currency,
          category: entry.refundOf.category ?? null,
        }
      : null,
    importBatchId: entry.importBatchId,
    createdBy: entry.createdBy ?? null,
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
  };
}

export async function writeEntryHistory(
  tx: Prisma.TransactionClient | typeof prisma,
  args: {
    entryId: string;
    actorId: string;
    action: "create" | "update" | "void" | "bulk_update" | "import" | "import_undo" | "reconcile" | "unreconcile";
    before?: EntrySnapshot | null;
    after?: EntrySnapshot | null;
  },
) {
  await tx.ledgerEntryHistory.create({
    data: {
      id: crypto.randomUUID(),
      entryId: args.entryId,
      actorId: args.actorId,
      action: args.action,
      before: (args.before ?? Prisma.JsonNull) as Prisma.InputJsonValue | typeof Prisma.JsonNull,
      after: (args.after ?? Prisma.JsonNull) as Prisma.InputJsonValue | typeof Prisma.JsonNull,
    },
  });
}

export async function isMonthLocked(date: Date, accountId?: string | null) {
  const yearMonth = colomboYearMonth(date);
  const locks = await prisma.ledgerMonthLock.findMany({
    where: {
      yearMonth,
      unlockedAt: null,
      OR: [{ accountId: null }, ...(accountId ? [{ accountId }] : [])],
    },
  });
  return locks.length > 0;
}

export async function assertMonthEditable(date: Date, accountId?: string | null) {
  if (await isMonthLocked(date, accountId)) {
    return `Month ${colomboYearMonth(date)} is locked`;
  }
  return null;
}

export async function computeAccountBalance(accountId: string) {
  const account = await prisma.ledgerAccount.findUnique({ where: { id: accountId } });
  if (!account) return null;

  const entries = await prisma.ledgerEntry.findMany({
    where: { accountId, voided: false },
    select: { type: true, amount: true, transferGroupId: true, id: true, transferCounterpartId: true, category: { select: { systemKey: true } } },
  });

  let balance = toNumber(account.openingBalance);
  for (const entry of entries) {
    const amount = toNumber(entry.amount);
    if (entry.type === "income") balance += amount;
    else if (entry.type === "expense") balance -= amount;
    else if (entry.type === "transfer") {
      // transfer_out reduces, transfer_in increases
      if (entry.category.systemKey === "transfer_in") balance += amount;
      else balance -= amount;
    }
  }
  return {
    accountId,
    code: account.code,
    name: account.name,
    openingBalance: money(account.openingBalance),
    openingDate: account.openingDate.toISOString().slice(0, 10),
    currency: account.currency,
    balance: money(balance),
  };
}

export async function computeAllAccountBalances() {
  const accounts = await prisma.ledgerAccount.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  const rows = [];
  let total = 0;
  for (const account of accounts) {
    const row = await computeAccountBalance(account.id);
    if (row) {
      rows.push(row);
      total += toNumber(row.balance);
    }
  }
  return { accounts: rows, total: money(total) };
}

export async function ensureFinanceDefaults() {
  const openingDate = parseDateOnly("2024-01-01")!;
  const accounts = [
    { code: "hnb_savings", name: "HNB Savings" },
    { code: "hnb_current", name: "HNB Current" },
    { code: "boc", name: "BOC" },
  ];
  for (const account of accounts) {
    await prisma.ledgerAccount.upsert({
      where: { code: account.code },
      update: { name: account.name, isActive: true },
      create: {
        id: crypto.randomUUID(),
        code: account.code,
        name: account.name,
        openingBalance: new Prisma.Decimal("0.00"),
        openingDate,
        currency: "LKR",
      },
    });
  }

  const categories: Array<{ name: string; kind: "income" | "expense"; systemKey?: string }> = [
    { name: "Client payment", kind: "income" },
    { name: "Other income", kind: "income" },
    { name: "Late fee", kind: "income", systemKey: "late_fee" },
    { name: "Refund", kind: "expense", systemKey: "refund" },
    { name: "Office", kind: "expense" },
    { name: "Software", kind: "expense" },
    { name: "Travel", kind: "expense" },
    { name: "Contractor", kind: "expense" },
    { name: "Bank charges", kind: "expense" },
    { name: "Transfer out", kind: "expense", systemKey: "transfer_out" },
    { name: "Transfer in", kind: "income", systemKey: "transfer_in" },
  ];

  for (const cat of categories) {
    if (cat.systemKey) {
      await prisma.ledgerCategory.upsert({
        where: { systemKey: cat.systemKey },
        update: { name: cat.name, kind: cat.kind, isSystem: true, isActive: true },
        create: {
          id: crypto.randomUUID(),
          name: cat.name,
          kind: cat.kind,
          isSystem: true,
          systemKey: cat.systemKey,
        },
      });
    } else {
      const existing = await prisma.ledgerCategory.findFirst({ where: { kind: cat.kind, name: cat.name } });
      if (!existing) {
        await prisma.ledgerCategory.create({
          data: {
            id: crypto.randomUUID(),
            name: cat.name,
            kind: cat.kind,
            isSystem: false,
          },
        });
      }
    }
  }
}

export function buildEntryWhere(filters: {
  month?: string | null;
  accountId?: string | null;
  categoryId?: string | null;
  party?: string | null;
  type?: string | null;
  recurring?: string | null;
  reimbursable?: string | null;
  reconciled?: string | null;
  q?: string | null;
  includeVoided?: boolean;
  importBatchId?: string | null;
}) {
  const where: Prisma.LedgerEntryWhereInput = {};
  if (!filters.includeVoided) where.voided = false;

  if (filters.month) {
    const match = /^(\d{4})-(\d{2})$/.exec(filters.month);
    if (match) {
      const y = Number(match[1]);
      const m = Number(match[2]);
      where.date = {
        gte: new Date(Date.UTC(y, m - 1, 1)),
        lte: new Date(Date.UTC(y, m, 0)),
      };
    }
  }
  if (filters.accountId) where.accountId = filters.accountId;
  if (filters.categoryId) where.categoryId = filters.categoryId;
  if (filters.type && ["income", "expense", "transfer"].includes(filters.type)) {
    where.type = filters.type as "income" | "expense" | "transfer";
  }
  if (filters.recurring === "true") where.recurring = true;
  if (filters.recurring === "false") where.recurring = false;
  if (filters.reimbursable === "true") where.paidPersonally = true;
  if (filters.reimbursable === "false") where.paidPersonally = false;
  if (filters.reconciled === "true") where.reconciled = true;
  if (filters.reconciled === "false") where.reconciled = false;
  if (filters.importBatchId) where.importBatchId = filters.importBatchId;

  const andClauses: Prisma.LedgerEntryWhereInput[] = [];

  if (filters.party) {
    const party = filters.party.trim().toLowerCase();
    if (party === "customer" || party === "client") {
      where.partySource = "invoice_client";
    } else if (party === "employee" || party === "contractor") {
      where.partySource = "ledger_party";
      where.ledgerParty = { kind: party };
    } else if (party === "supplier" || party === "vendor") {
      where.partySource = "ledger_party";
      where.ledgerParty = { kind: "vendor" };
    } else {
      // Back-compat for saved filters that stored a specific party id.
      // For a specific invoice client, include party and related-client links
      // so ledger drill-down matches cost-per-client attribution.
      const [source, id] = filters.party.split(":");
      if (source === "invoice_client" && id) {
        andClauses.push({
          OR: [{ invoiceClientId: id }, { relatedInvoiceClientId: id }],
        });
      } else if (source === "ledger_party" && id) {
        where.partySource = "ledger_party";
        where.ledgerPartyId = id;
      }
    }
  }

  if (filters.q?.trim()) {
    const q = filters.q.trim();
    andClauses.push({
      OR: [
        { description: { contains: q, mode: "insensitive" } },
        { contactPerson: { contains: q, mode: "insensitive" } },
        { projectLabel: { contains: q, mode: "insensitive" } },
        { invoiceClient: { companyName: { contains: q, mode: "insensitive" } } },
        { invoiceClient: { clientName: { contains: q, mode: "insensitive" } } },
        { ledgerParty: { name: { contains: q, mode: "insensitive" } } },
      ],
    });
  }

  if (andClauses.length === 1) {
    Object.assign(where, andClauses[0]);
  } else if (andClauses.length > 1) {
    where.AND = andClauses;
  }

  return where;
}

export type ClientCostRow = {
  id: string;
  company: string;
  clientName: string;
  incomeEntryCount: number;
  expenseEntryCount: number;
  revenue: number;
  infrastructureCosts: number;
  costPerClient: number;
};

export type ClientCostAggregate = {
  month: string | null;
  summary: {
    revenue: number;
    infrastructureCosts: number;
    costPerClient: number;
    clientCount: number;
  };
  clients: ClientCostRow[];
};

/**
 * Cost per client = total infrastructure costs for that client.
 * Revenue: non-void income where the client is the party.
 * Infrastructure / cost per client: non-void expenses (excl. refunds/transfers)
 * where the client is the party and/or related client. Same client on both links
 * is counted once; different clients A (party) and B (related) each receive the
 * full amount.
 */
export async function aggregateClientCosts(month?: string | null): Promise<ClientCostAggregate> {
  const normalizedMonth = month?.trim() || null;
  const range = normalizedMonth ? monthRange(normalizedMonth) : null;
  if (normalizedMonth && !range) {
    throw new Error("Invalid month");
  }

  const entries = await prisma.ledgerEntry.findMany({
    where: {
      voided: false,
      type: { in: ["income", "expense"] },
      ...(range ? { date: { gte: range.start, lte: range.end } } : {}),
    },
    select: {
      type: true,
      amount: true,
      invoiceClientId: true,
      relatedInvoiceClientId: true,
      category: { select: { systemKey: true } },
      invoiceClient: { select: { id: true, companyName: true, clientName: true } },
      relatedInvoiceClient: { select: { id: true, companyName: true, clientName: true } },
    },
  });

  type Acc = {
    id: string;
    company: string;
    clientName: string;
    incomeEntryCount: number;
    expenseEntryCount: number;
    revenue: number;
    infrastructureCosts: number;
  };
  const byClient = new Map<string, Acc>();
  let totalRevenue = 0;
  let totalInfrastructure = 0;

  const ensure = (client: { id: string; companyName: string; clientName: string }) => {
    let row = byClient.get(client.id);
    if (!row) {
      row = {
        id: client.id,
        company: client.companyName || client.clientName,
        clientName: client.clientName,
        incomeEntryCount: 0,
        expenseEntryCount: 0,
        revenue: 0,
        infrastructureCosts: 0,
      };
      byClient.set(client.id, row);
    }
    return row;
  };

  for (const entry of entries) {
    const systemKey = entry.category.systemKey;
    if (systemKey === "transfer_in" || systemKey === "transfer_out") continue;

    const amount = toNumber(entry.amount);
    const isRefund = systemKey === "refund";

    if (entry.type === "income") {
      if (!entry.invoiceClientId || !entry.invoiceClient) continue;
      const row = ensure(entry.invoiceClient);
      row.revenue += amount;
      row.incomeEntryCount += 1;
      totalRevenue += amount;
      continue;
    }

    // expense
    if (isRefund) continue;

    const partyClient = entry.invoiceClientId && entry.invoiceClient ? entry.invoiceClient : null;
    const relatedClient =
      entry.relatedInvoiceClientId && entry.relatedInvoiceClient ? entry.relatedInvoiceClient : null;
    if (!partyClient && !relatedClient) continue;

    // Attribute once per distinct client id (party + related may be the same).
    const targets = new Map<string, { id: string; companyName: string; clientName: string }>();
    if (partyClient) targets.set(partyClient.id, partyClient);
    if (relatedClient) targets.set(relatedClient.id, relatedClient);

    totalInfrastructure += amount;
    for (const client of targets.values()) {
      const row = ensure(client);
      row.infrastructureCosts += amount;
      row.expenseEntryCount += 1;
    }
  }

  const clients = [...byClient.values()]
    .map((row) => ({
      ...row,
      costPerClient: row.infrastructureCosts,
    }))
    .sort((a, b) => b.costPerClient - a.costPerClient || a.company.localeCompare(b.company));

  return {
    month: normalizedMonth,
    summary: {
      revenue: totalRevenue,
      infrastructureCosts: totalInfrastructure,
      costPerClient: totalInfrastructure,
      clientCount: clients.length,
    },
    clients,
  };
}

export type ClientCostDetailMonth = {
  month: string;
  revenue: number;
  infrastructureCosts: number;
  /** Monthly income − monthly costs (cost per client). */
  fixedMonthlyAmount: number;
  costPerClient: number;
  incomeEntryCount: number;
  expenseEntryCount: number;
};

export type ClientCostDetail = {
  client: {
    id: string;
    company: string;
    clientName: string;
    contactPerson: string | null;
    billingType: string;
  };
  /** Overall income − overall costs (same formula as monthly fixed amount). */
  fixedMonthlyAmount: number;
  summary: {
    revenue: number;
    infrastructureCosts: number;
    costPerClient: number;
    entryCount: number;
  };
  months: ClientCostDetailMonth[];
  entries: ReturnType<typeof serializeEntry>[];
};

export async function getClientCostDetail(clientId: string): Promise<ClientCostDetail | null> {
  const client = await prisma.invoiceClient.findUnique({
    where: { id: clientId },
    select: {
      id: true,
      companyName: true,
      clientName: true,
      contactPerson: true,
      billingType: true,
    },
  });
  if (!client) return null;

  const entries = await prisma.ledgerEntry.findMany({
    where: {
      voided: false,
      type: { in: ["income", "expense"] },
      OR: [{ invoiceClientId: clientId }, { relatedInvoiceClientId: clientId }],
    },
    include: entryInclude,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });

  type MonthAcc = {
    month: string;
    revenue: number;
    infrastructureCosts: number;
    incomeEntryCount: number;
    expenseEntryCount: number;
  };
  const byMonth = new Map<string, MonthAcc>();
  let revenue = 0;
  let infrastructureCosts = 0;

  const ensureMonth = (month: string) => {
    let row = byMonth.get(month);
    if (!row) {
      row = { month, revenue: 0, infrastructureCosts: 0, incomeEntryCount: 0, expenseEntryCount: 0 };
      byMonth.set(month, row);
    }
    return row;
  };

  for (const entry of entries) {
    const systemKey = entry.category?.systemKey ?? null;
    if (systemKey === "transfer_in" || systemKey === "transfer_out") continue;

    const amount = toNumber(entry.amount);
    const month = colomboYearMonth(entry.date);
    const isRefund = systemKey === "refund";

    if (entry.type === "income") {
      // Revenue only when this client is the party (matches list aggregation).
      if (entry.invoiceClientId !== clientId) continue;
      const row = ensureMonth(month);
      row.revenue += amount;
      row.incomeEntryCount += 1;
      revenue += amount;
      continue;
    }

    if (isRefund) continue;

    // Expense attributed when party or related client matches.
    const row = ensureMonth(month);
    row.infrastructureCosts += amount;
    row.expenseEntryCount += 1;
    infrastructureCosts += amount;
  }

  const months = [...byMonth.values()]
    .map((row) => {
      const costPerClient = row.infrastructureCosts;
      return {
        ...row,
        costPerClient,
        // Fixed monthly amount = monthly income − monthly costs.
        fixedMonthlyAmount: row.revenue - costPerClient,
      };
    })
    .sort((a, b) => b.month.localeCompare(a.month));

  const costPerClient = infrastructureCosts;
  const fixedMonthlyAmount = revenue - costPerClient;

  return {
    client: {
      id: client.id,
      company: client.companyName || client.clientName,
      clientName: client.clientName,
      contactPerson: client.contactPerson,
      billingType: client.billingType,
    },
    fixedMonthlyAmount,
    summary: {
      revenue,
      infrastructureCosts,
      costPerClient,
      entryCount: entries.filter((e) => {
        const key = e.category?.systemKey ?? null;
        if (key === "transfer_in" || key === "transfer_out" || key === "refund") return false;
        if (e.type === "income") return e.invoiceClientId === clientId;
        return true;
      }).length,
    },
    months,
    entries: entries.map(serializeEntry),
  };
}
