import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireFinanceAccess } from "@/lib/finance-access";

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const rows = [
    {
      Date: "01/11/2026",
      "Account Type": "S",
      Account: "HNB Savings",
      "Amount In": 50000,
      "Amount Out": "",
      Category: "Client payment",
      Party: "Acme Corp",
      "Contact Person": "Jane",
      Description: "November retainer",
      Recurring: "Yes",
      "Paid Personally": "No",
      "Reimbursement Status": "",
      "Reimbursed At": "",
      "Refund Of Entry Id": "",
    },
    {
      Date: "05/11/2026",
      "Account Type": "C",
      Account: "HNB Current",
      "Amount In": "",
      "Amount Out": 2500,
      Category: "Software",
      Party: "Adobe",
      "Contact Person": "",
      Description: "Creative Cloud",
      Recurring: "Yes",
      "Paid Personally": "Yes",
      "Reimbursement Status": "owed",
      "Reimbursed At": "",
      "Refund Of Entry Id": "",
    },
  ];

  const sheet = XLSX.utils.json_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Ledger");
  const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="finance-ledger-import-template.xlsx"',
    },
  });
}
