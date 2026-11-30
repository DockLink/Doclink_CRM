import { NextResponse } from "next/server";
import { Prisma } from "../../../../../generated/prisma/client";
import { requireFinanceAccess } from "@/lib/finance-access";
import {
  ensureFinanceDefaults,
  entryInclude,
  normalizeReimbursementFields,
  snapshotEntry,
  validateRefundLink,
  writeEntryHistory,
} from "@/lib/finance-ledger";
import { parseDateOnly } from "@/lib/finance-format";
import { prisma } from "@/lib/prisma";

type CommitRow = {
  date: string;
  accountId: string;
  type: "income" | "expense";
  categoryId?: string;
  categoryName?: string;
  createCategory?: boolean;
  partyMatch?: { source: "invoice_client" | "ledger_party"; id: string };
  partyName?: string;
  createParty?: { kind: "employee" | "contractor" | "vendor" };
  contactPerson?: string | null;
  description?: string | null;
  amount: string;
  recurring?: boolean;
  paidPersonally?: boolean;
  reimbursementStatus?: "owed" | "reimbursed" | null;
  reimbursedAt?: string | null;
  refundOfEntryId?: string | null;
};

export async function POST(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  await ensureFinanceDefaults();
  const body = (await request.json().catch(() => null)) as {
    filename?: string;
    mapping?: Record<string, string>;
    rows?: CommitRow[];
  } | null;

  const rows = body?.rows ?? [];
  if (!rows.length) return NextResponse.json({ error: "No rows to import" }, { status: 400 });

  const batchId = crypto.randomUUID();
  const imported: string[] = [];
  const skipped: Array<{ reason: string; row?: CommitRow }> = [];

  await prisma.ledgerImportBatch.create({
    data: {
      id: batchId,
      filename: body?.filename || "import.xlsx",
      mapping: body?.mapping || {},
      createdById: profile.id,
    },
  });

  if (body?.mapping) {
    await prisma.ledgerImportMapping.upsert({
      where: { ownerId: profile.id },
      update: { mapping: body.mapping },
      create: { id: crypto.randomUUID(), ownerId: profile.id, mapping: body.mapping },
    });
  }

  for (const row of rows) {
    try {
      const date = parseDateOnly(row.date);
      if (!date || !row.accountId || !row.amount || !row.type) {
        skipped.push({ reason: "Invalid required fields", row });
        continue;
      }

      let categoryId = row.categoryId;
      if (!categoryId && row.categoryName && row.createCategory) {
        const kind = row.type === "income" ? "income" : "expense";
        const created = await prisma.ledgerCategory.create({
          data: { id: crypto.randomUUID(), name: row.categoryName, kind },
        });
        categoryId = created.id;
      }
      if (!categoryId) {
        skipped.push({ reason: "Missing category", row });
        continue;
      }

      let partySource = row.partyMatch?.source;
      let invoiceClientId: string | null = row.partyMatch?.source === "invoice_client" ? row.partyMatch.id : null;
      let ledgerPartyId: string | null = row.partyMatch?.source === "ledger_party" ? row.partyMatch.id : null;

      if (!partySource && row.partyName && row.createParty) {
        const party = await prisma.ledgerParty.create({
          data: {
            id: crypto.randomUUID(),
            name: row.partyName,
            kind: row.createParty.kind,
            createdById: profile.id,
          },
        });
        partySource = "ledger_party";
        ledgerPartyId = party.id;
      }
      if (!partySource) {
        skipped.push({ reason: "Missing party", row });
        continue;
      }

      const category = await prisma.ledgerCategory.findUnique({ where: { id: categoryId } });
      if (!category) {
        skipped.push({ reason: "Invalid category", row });
        continue;
      }

      const amount = new Prisma.Decimal(row.amount);
      const refundCheck = await validateRefundLink({
        category,
        refundOfEntryId: row.refundOfEntryId || null,
        amount,
      });
      if (!refundCheck.ok) {
        skipped.push({ reason: refundCheck.error, row });
        continue;
      }

      const reimbursement = normalizeReimbursementFields({
        paidPersonally: Boolean(row.paidPersonally),
        reimbursementStatus: row.reimbursementStatus ?? null,
        reimbursedAt: row.reimbursedAt ?? null,
        fallbackDate: date,
      });

      const entry = await prisma.$transaction(async (tx) => {
        const created = await tx.ledgerEntry.create({
          data: {
            id: crypto.randomUUID(),
            date,
            accountId: row.accountId,
            type: row.type,
            categoryId,
            partySource,
            invoiceClientId,
            ledgerPartyId,
            contactPerson: row.contactPerson || null,
            description: row.description || null,
            amount,
            recurring: Boolean(row.recurring),
            paidPersonally: reimbursement.paidPersonally,
            reimbursementStatus: reimbursement.reimbursementStatus,
            reimbursedAt: reimbursement.reimbursedAt,
            refundOfEntryId: refundCheck.refundOfEntryId,
            importBatchId: batchId,
            createdById: profile.id,
          },
          include: entryInclude,
        });
        await writeEntryHistory(tx, {
          entryId: created.id,
          actorId: profile.id,
          action: "import",
          after: snapshotEntry(created),
        });
        return created;
      });
      imported.push(entry.id);
    } catch (error) {
      skipped.push({ reason: error instanceof Error ? error.message : "Import failed", row });
    }
  }

  const summary = {
    imported: imported.length,
    skipped: skipped.length,
    importedIds: imported,
    skippedDetails: skipped.map((s) => ({ reason: s.reason })),
  };

  await prisma.ledgerImportBatch.update({
    where: { id: batchId },
    data: { summary },
  });

  return NextResponse.json({ batchId, summary });
}
