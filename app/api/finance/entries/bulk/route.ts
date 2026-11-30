import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import {
  assertMonthEditable,
  entryInclude,
  serializeEntry,
  snapshotEntry,
  writeEntryHistory,
} from "@/lib/finance-ledger";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const body = (await request.json().catch(() => null)) as {
    ids?: string[];
    action?: "category" | "party" | "account" | "reconcile";
    categoryId?: string;
    accountId?: string;
    partySource?: "invoice_client" | "ledger_party";
    invoiceClientId?: string;
    ledgerPartyId?: string;
    reconciled?: boolean;
  } | null;

  const ids = body?.ids?.filter(Boolean) ?? [];
  if (!ids.length) return NextResponse.json({ error: "No entries selected" }, { status: 400 });
  if (!body?.action) return NextResponse.json({ error: "action is required" }, { status: 400 });

  if (body.action === "category" && !body.categoryId) {
    return NextResponse.json({ error: "categoryId required" }, { status: 400 });
  }
  if (body.action === "category" && body.categoryId) {
    const category = await prisma.ledgerCategory.findUnique({ where: { id: body.categoryId } });
    if (!category) return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    if (category.systemKey === "refund") {
      return NextResponse.json(
        { error: "Cannot bulk-reclassify to Refund; link each refund to an original entry individually" },
        { status: 400 },
      );
    }
  }
  if (body.action === "account" && !body.accountId) {
    return NextResponse.json({ error: "accountId required" }, { status: 400 });
  }
  if (body.action === "party") {
    const ok =
      (body.partySource === "invoice_client" && body.invoiceClientId) ||
      (body.partySource === "ledger_party" && body.ledgerPartyId);
    if (!ok) return NextResponse.json({ error: "party fields required" }, { status: 400 });
  }

  const entries = await prisma.ledgerEntry.findMany({ where: { id: { in: ids }, voided: false } });
  if (!entries.length) return NextResponse.json({ error: "No editable entries found" }, { status: 400 });

  for (const entry of entries) {
    const locked = await assertMonthEditable(entry.date, entry.accountId);
    if (locked) return NextResponse.json({ error: locked }, { status: 423 });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const results = [];
    for (const entry of entries) {
      const before = snapshotEntry(entry);
      let data: Record<string, unknown> = {};
      if (body.action === "category") data = { categoryId: body.categoryId };
      else if (body.action === "account") data = { accountId: body.accountId };
      else if (body.action === "party" && body.partySource === "invoice_client") {
        data = { partySource: "invoice_client", invoiceClientId: body.invoiceClientId, ledgerPartyId: null };
      } else if (body.action === "party" && body.partySource === "ledger_party") {
        data = { partySource: "ledger_party", ledgerPartyId: body.ledgerPartyId, invoiceClientId: null };
      } else if (body.action === "reconcile") {
        data = { reconciled: body.reconciled !== false };
      }

      const next = await tx.ledgerEntry.update({
        where: { id: entry.id },
        data,
        include: entryInclude,
      });
      await writeEntryHistory(tx, {
        entryId: entry.id,
        actorId: profile.id,
        action: body.action === "reconcile" ? (body.reconciled === false ? "unreconcile" : "reconcile") : "bulk_update",
        before,
        after: snapshotEntry(next),
      });
      results.push(next);
    }
    return results;
  });

  return NextResponse.json({ entries: updated.map(serializeEntry) });
}
