import * as XLSX from "xlsx";
import fs from "node:fs";
import path from "node:path";

const rows = [];

// Valid rows
for (let i = 1; i <= 10; i++) {
  rows.push({
    Date: `${String(i).padStart(2, "0")}/11/2026`,
    "Account Type": i % 2 ? "S" : "C",
    Account: i % 2 ? "HNB Savings" : "HNB Current",
    "Amount In": i % 3 === 0 ? "" : 10000 + i * 100,
    "Amount Out": i % 3 === 0 ? 2500 + i * 10 : "",
    Category: i % 3 === 0 ? "Software" : "Client payment",
    Party: i % 3 === 0 ? "Adobe" : "Acme Corp",
    "Contact Person": "Test",
    Description: `Valid row ${i}`,
    Recurring: i === 1 ? "Yes" : "No",
    "Paid Personally": "No",
  });
}

// 1 Unreadable date
rows.push({
  Date: "not-a-date",
  "Account Type": "S",
  Account: "HNB Savings",
  "Amount In": 1000,
  "Amount Out": "",
  Category: "Client payment",
  Party: "Acme Corp",
  "Contact Person": "",
  Description: "Unreadable date",
  Recurring: "No",
  "Paid Personally": "No",
});

// 2 Unrealistic date
rows.push({
  Date: "01/01/2099",
  "Account Type": "S",
  Account: "HNB Savings",
  "Amount In": 1000,
  "Amount Out": "",
  Category: "Client payment",
  Party: "Acme Corp",
  "Contact Person": "",
  Description: "Unrealistic date",
  Recurring: "No",
  "Paid Personally": "No",
});

// 3 Blank amount
rows.push({
  Date: "12/11/2026",
  "Account Type": "C",
  Account: "HNB Current",
  "Amount In": "",
  "Amount Out": "",
  Category: "Office",
  Party: "Staples",
  "Contact Person": "",
  Description: "Blank amount",
  Recurring: "No",
  "Paid Personally": "No",
});

// 4 Both Amount In and Out
rows.push({
  Date: "13/11/2026",
  "Account Type": "S",
  Account: "HNB Savings",
  "Amount In": 500,
  "Amount Out": 500,
  Category: "Office",
  Party: "Staples",
  "Contact Person": "",
  Description: "Both in and out",
  Recurring: "No",
  "Paid Personally": "No",
});

// 5 Unknown category
rows.push({
  Date: "14/11/2026",
  "Account Type": "S",
  Account: "HNB Savings",
  "Amount In": "",
  "Amount Out": 800,
  Category: "Brand New Category XYZ",
  Party: "Acme Corp",
  "Contact Person": "",
  Description: "Unknown category",
  Recurring: "No",
  "Paid Personally": "No",
});

// 6 Unknown party
rows.push({
  Date: "15/11/2026",
  "Account Type": "BOC",
  Account: "BOC",
  "Amount In": "",
  "Amount Out": 1200,
  Category: "Travel",
  Party: "Mystery Vendor 999",
  "Contact Person": "",
  Description: "Unknown party",
  Recurring: "No",
  "Paid Personally": "Yes",
});

// 7 Missing party
rows.push({
  Date: "16/11/2026",
  "Account Type": "C",
  Account: "HNB Current",
  "Amount In": "",
  "Amount Out": 300,
  Category: "Bank charges",
  Party: "",
  "Contact Person": "",
  Description: "Missing party",
  Recurring: "No",
  "Paid Personally": "No",
});

// Duplicates of a valid row
rows.push({
  Date: "01/11/2026",
  "Account Type": "S",
  Account: "HNB Savings",
  "Amount In": 10100,
  "Amount Out": "",
  Category: "Client payment",
  Party: "Acme Corp",
  "Contact Person": "Test",
  Description: "Valid row 1",
  Recurring: "Yes",
  "Paid Personally": "No",
});
rows.push({
  Date: "01/11/2026",
  "Account Type": "S",
  Account: "HNB Savings",
  "Amount In": 10100,
  "Amount Out": "",
  Category: "Client payment",
  Party: "Acme Corp",
  "Contact Person": "Test",
  Description: "Valid row 1",
  Recurring: "Yes",
  "Paid Personally": "No",
});

// More mixed valid + edge to reach ~40
for (let i = 20; i <= 40; i++) {
  rows.push({
    Date: `${String((i % 28) + 1).padStart(2, "0")}/10/2026`,
    "Account Type": i % 5 === 0 ? "BOC" : i % 2 ? "S" : "C",
    Account: i % 5 === 0 ? "BOC" : i % 2 ? "HNB Savings" : "HNB Current",
    "Amount In": i % 2 ? 4500 + i : "",
    "Amount Out": i % 2 ? "" : 900 + i,
    Category: i % 2 ? "Other income" : "Contractor",
    Party: i % 2 ? "Acme Corp" : "Freelance Dev",
    "Contact Person": "",
    Description: `Bulk fixture row ${i}`,
    Recurring: "No",
    "Paid Personally": i % 7 === 0 ? "Yes" : "No",
  });
}

const outDir = path.resolve("fixtures");
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "finance-import-test-40.xlsx");
const sheet = XLSX.utils.json_to_sheet(rows);
const book = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(book, sheet, "Ledger");
XLSX.writeFile(book, outPath);
console.log(`Wrote ${rows.length} rows to ${outPath}`);
