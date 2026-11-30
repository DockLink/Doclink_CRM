import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { checkRateLimit } from "@/lib/api-auth";
import { verifyCurrentPassword } from "@/lib/verify-password";
import { snapshotEntry, writeEntryHistory } from "@/lib/finance-ledger";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "finance-import-undo", 5);
  if (limited) return limited;

  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const body = (await request.json().catch(() => null)) as {
    batchId?: string;
    password?: string;
  } | null;

  if (!body?.batchId) return NextResponse.json({ error: "batchId is required" }, { status: 400 });
  const verified = await verifyCurrentPassword(body.password ?? "");
  if (!verified.ok) return NextResponse.json({ error: verified.error }, { status: verified.status });

  const batch = await prisma.ledgerImportBatch.findUnique({ where: { id: body.batchId } });
  if (!batch) return NextResponse.json({ error: "Batch not found" }, { status: 404 });
  if (batch.undoneAt) return NextResponse.json({ error: "Batch already undone" }, { status: 400 });

  const entries = await prisma.ledgerEntry.findMany({
    where: { importBatchId: body.batchId, voided: false },
  });

  await prisma.$transaction(async (tx) => {
    for (const entry of entries) {
      const before = snapshotEntry(entry);
      const after = await tx.ledgerEntry.update({
        where: { id: entry.id },
        data: { voided: true, voidedAt: new Date(), voidedById: profile.id },
      });
      await writeEntryHistory(tx, {
        entryId: entry.id,
        actorId: profile.id,
        action: "import_undo",
        before,
        after: snapshotEntry(after),
      });
    }
    await tx.ledgerImportBatch.update({
      where: { id: body.batchId! },
      data: { undoneAt: new Date() },
    });
  });

  return NextResponse.json({ ok: true, voided: entries.length });
}
