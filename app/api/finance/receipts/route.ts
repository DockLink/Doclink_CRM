import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { entryInclude, serializeEntry, snapshotEntry, writeEntryHistory } from "@/lib/finance-ledger";
import { prisma } from "@/lib/prisma";

const BUCKET = "finance-receipts";

async function ensureBucket(admin: ReturnType<typeof createAdminClient>) {
  const { data: buckets } = await admin.storage.listBuckets();
  if (!buckets?.some((b) => b.name === BUCKET)) {
    await admin.storage.createBucket(BUCKET, { public: false, fileSizeLimit: 10 * 1024 * 1024 });
  }
}

export async function POST(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });

  const entryId = String(form.get("entryId") || "");
  const file = form.get("file");
  if (!entryId || !(file instanceof File)) {
    return NextResponse.json({ error: "entryId and file are required" }, { status: 400 });
  }

  const entry = await prisma.ledgerEntry.findUnique({ where: { id: entryId } });
  if (!entry || entry.voided) return NextResponse.json({ error: "Entry not found" }, { status: 404 });

  const admin = createAdminClient();
  await ensureBucket(admin);

  const ext = file.name.split(".").pop()?.toLowerCase() || "bin";
  const path = `${entryId}/${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const { error } = await admin.storage.from(BUCKET).upload(path, buffer, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const before = snapshotEntry(entry);
  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.ledgerEntry.update({
      where: { id: entryId },
      data: { receiptPath: path },
      include: entryInclude,
    });
    await writeEntryHistory(tx, {
      entryId,
      actorId: profile.id,
      action: "update",
      before,
      after: snapshotEntry(next),
    });
    return next;
  });

  return NextResponse.json({ entry: serializeEntry(updated), path });
}

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const { searchParams } = new URL(request.url);
  const entryId = searchParams.get("entryId");
  if (!entryId) return NextResponse.json({ error: "entryId is required" }, { status: 400 });

  const entry = await prisma.ledgerEntry.findUnique({ where: { id: entryId } });
  if (!entry?.receiptPath) return NextResponse.json({ error: "No receipt" }, { status: 404 });

  const admin = createAdminClient();
  const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(entry.receiptPath, 60 * 10);
  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: error?.message || "Unable to sign URL" }, { status: 500 });
  }
  return NextResponse.json({ url: data.signedUrl, path: entry.receiptPath });
}
