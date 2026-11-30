import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireFinanceAccess } from "@/lib/finance-access";
import { buildEntryWhere, entryInclude, serializeEntry } from "@/lib/finance-ledger";
import { formatFinanceDate } from "@/lib/finance-format";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const { searchParams } = new URL(request.url);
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
    includeVoided: searchParams.get("includeVoided") === "true",
  });

  const entries = await prisma.ledgerEntry.findMany({
    where,
    include: entryInclude,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 10000,
  });

  const rows = entries.map((e) => {
    const s = serializeEntry(e);
    return {
      Date: formatFinanceDate(s.date),
      Account: s.account?.name ?? "",
      Type: s.type,
      Category: s.category?.name ?? "",
      Party: s.partyName ?? "",
      "Contact Person": s.contactPerson ?? "",
      Description: s.description ?? "",
      Amount: s.amount,
      Currency: s.currency,
      Recurring: s.recurring ? "Yes" : "No",
      Reimbursable: s.paidPersonally ? "Yes" : "No",
      "Reimbursement Status": s.reimbursementStatus ?? "",
      "Reimbursed At": s.reimbursedAt ? formatFinanceDate(s.reimbursedAt) : "",
      "Refund Of Entry Id": s.refundOfEntryId ?? "",
      Reconciled: s.reconciled ? "Yes" : "No",
      Voided: s.voided ? "Yes" : "No",
      Project: s.projectLabel ?? "",
    };
  });

  const sheet = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Date: "" }]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Ledger");
  const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="finance-ledger-export.xlsx"',
    },
  });
}
