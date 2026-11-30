import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { mapImportRows, suggestMapping } from "@/lib/finance-import";
import { prisma } from "@/lib/prisma";
import { ensureFinanceDefaults } from "@/lib/finance-ledger";

export async function POST(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  await ensureFinanceDefaults();
  const body = (await request.json().catch(() => null)) as {
    headers?: string[];
    rows?: Record<string, unknown>[];
    mapping?: Record<string, string>;
  } | null;

  if (!body?.rows || !Array.isArray(body.rows)) {
    return NextResponse.json({ error: "rows are required" }, { status: 400 });
  }

  const headers = body.headers?.length
    ? body.headers
    : body.rows[0]
      ? Object.keys(body.rows[0])
      : [];

  const saved = await prisma.ledgerImportMapping.findUnique({ where: { ownerId: profile.id } });
  const mapping = body.mapping && Object.keys(body.mapping).length
    ? body.mapping
    : (saved?.mapping as Record<string, string> | null) || suggestMapping(headers);

  const existing = await prisma.ledgerEntry.findMany({
    where: { voided: false },
    select: { date: true, amount: true, description: true },
    take: 20000,
  });
  const existingKeys = new Set(
    existing.map((e) => `${e.date.toISOString().slice(0, 10)}|${e.amount.toFixed(2)}|${e.description || ""}`),
  );

  const mapped = mapImportRows(body.rows, mapping, existingKeys);

  const categories = await prisma.ledgerCategory.findMany({ where: { isActive: true } });
  const parties = await prisma.ledgerParty.findMany({ where: { isActive: true } });
  const clients = await prisma.invoiceClient.findMany({
    select: { id: true, clientName: true, companyName: true },
  });
  const accounts = await prisma.ledgerAccount.findMany({ where: { isActive: true } });

  const categoryNames = new Map(categories.map((c) => [c.name.toLowerCase(), c]));
  const partyNames = new Map(parties.map((p) => [p.name.toLowerCase(), p]));
  const clientNames = new Map<string, { id: string; name: string }>();
  for (const c of clients) {
    clientNames.set(c.companyName.toLowerCase(), { id: c.id, name: c.companyName });
    clientNames.set(c.clientName.toLowerCase(), { id: c.id, name: c.clientName });
  }

  const enriched = mapped.map((row) => {
    const flags = [...row.flags];
    let categoryId: string | null = null;
    let partyMatch: { source: string; id: string; name: string } | null = null;
    let accountId: string | null = null;

    if (row.categoryName) {
      const cat = categoryNames.get(row.categoryName.toLowerCase());
      if (cat) categoryId = cat.id;
      else flags.push({ code: "UNKNOWN_CATEGORY", message: `Unknown category: ${row.categoryName}` });
    }

    if (row.partyName) {
      const client = clientNames.get(row.partyName.toLowerCase());
      const party = partyNames.get(row.partyName.toLowerCase());
      if (client) partyMatch = { source: "invoice_client", id: client.id, name: client.name };
      else if (party) partyMatch = { source: "ledger_party", id: party.id, name: party.name };
      else flags.push({ code: "UNKNOWN_PARTY", message: `Unknown party: ${row.partyName}` });
    }

    if (row.accountCode) {
      const account = accounts.find((a) => a.code === row.accountCode);
      if (account) accountId = account.id;
      else flags.push({ code: "UNKNOWN_ACCOUNT", message: `Unknown account code: ${row.accountCode}` });
    }

    // Deduplicate flag codes
    const seen = new Set<string>();
    const uniqueFlags = flags.filter((f) => {
      const key = `${f.code}:${f.message}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const valid =
      uniqueFlags.filter((f) => f.code !== "DUPLICATE").length === 0 &&
      !row.isDuplicate &&
      Boolean(row.date && row.amount && row.type && categoryId && partyMatch && accountId);

    return {
      ...row,
      flags: uniqueFlags,
      categoryId,
      partyMatch,
      accountId,
      valid,
    };
  });

  return NextResponse.json({
    mapping,
    headers,
    rows: enriched,
    summary: {
      total: enriched.length,
      valid: enriched.filter((r) => r.valid).length,
      flagged: enriched.filter((r) => !r.valid).length,
      duplicates: enriched.filter((r) => r.isDuplicate).length,
    },
  });
}
