import { accountCodeFromSC, parseAmountString, parseDateOnly, toNumber } from "@/lib/finance-format";

export const FINANCE_IMPORT_FIELDS = [
  "date",
  "account",
  "accountType",
  "amountIn",
  "amountOut",
  "amount",
  "type",
  "category",
  "party",
  "contactPerson",
  "description",
  "recurring",
  "paidPersonally",
  "reimbursementStatus",
  "reimbursedAt",
  "refundOf",
] as const;

export type FinanceImportField = (typeof FINANCE_IMPORT_FIELDS)[number];

export type MappedRow = {
  rowIndex: number;
  raw: Record<string, string>;
  date: string | null;
  accountCode: string | null;
  type: "income" | "expense" | null;
  amount: string | null;
  categoryName: string | null;
  partyName: string | null;
  contactPerson: string | null;
  description: string | null;
  recurring: boolean;
  paidPersonally: boolean;
  reimbursementStatus: "owed" | "reimbursed" | null;
  reimbursedAt: string | null;
  refundOfEntryId: string | null;
  flags: Array<{ code: string; message: string }>;
  isDuplicate: boolean;
};

function cell(row: Record<string, unknown>, key: string | undefined) {
  if (!key) return "";
  const v = row[key];
  if (v == null) return "";
  return String(v).trim();
}

export function normalizeHeader(value: string) {
  return value.trim().toLowerCase().replace(/[\s_]+/g, " ");
}

export function suggestMapping(headers: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  const normalized = headers.map((h) => ({ raw: h, n: normalizeHeader(h) }));
  const find = (...candidates: string[]) =>
    normalized.find((h) => candidates.some((c) => h.n === c || h.n.includes(c)))?.raw;

  const date = find("date", "txn date", "transaction date");
  const account = find("account", "bank account");
  const accountType = find("account type", "s/c", "type s/c");
  const amountIn = find("amount in", "credit", "in");
  const amountOut = find("amount out", "debit", "out");
  const amount = find("amount");
  const type = find("type", "txn type");
  const category = find("category");
  const party = find("party", "payee", "payer", "client", "vendor");
  const contact = find("contact", "contact person");
  const description = find("description", "narration", "particulars", "memo");
  const recurring = find("recurring");
  const paid = find("paid personally", "reimbursable");
  const reimbursementStatus = find("reimbursement status", "reimb status", "reimbursement");
  const reimbursedAt = find("reimbursed at", "reimbursed date", "reimbursement date");
  const refundOf = find("refund of entry id", "refund of", "refund of entry");

  if (date) map.date = date;
  if (account) map.account = account;
  if (accountType) map.accountType = accountType;
  if (amountIn) map.amountIn = amountIn;
  if (amountOut) map.amountOut = amountOut;
  if (amount) map.amount = amount;
  if (type) map.type = type;
  if (category) map.category = category;
  if (party) map.party = party;
  if (contact) map.contactPerson = contact;
  if (description) map.description = description;
  if (recurring) map.recurring = recurring;
  if (paid) map.paidPersonally = paid;
  if (reimbursementStatus) map.reimbursementStatus = reimbursementStatus;
  if (reimbursedAt) map.reimbursedAt = reimbursedAt;
  if (refundOf) map.refundOf = refundOf;
  return map;
}

function parseReimbursementStatus(value: string): "owed" | "reimbursed" | null {
  const v = value.trim().toLowerCase();
  if (!v) return null;
  if (v === "owed" || v === "due") return "owed";
  if (v === "reimbursed" || v === "paid" || v === "settled") return "reimbursed";
  return null;
}

function parseYesNo(value: string) {
  const v = value.trim().toLowerCase();
  return v === "yes" || v === "y" || v === "true" || v === "1";
}

export function mapImportRows(
  rows: Record<string, unknown>[],
  mapping: Record<string, string>,
  existingKeys: Set<string>,
): MappedRow[] {
  const today = new Date();
  const maxYear = today.getUTCFullYear() + 1;

  return rows.map((rawRow, index) => {
    const raw: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawRow)) raw[k] = v == null ? "" : String(v);

    const flags: MappedRow["flags"] = [];
    const dateRaw = cell(rawRow, mapping.date);
    let date: string | null = null;
    if (!dateRaw) {
      flags.push({ code: "UNREADABLE_DATE", message: "Missing date" });
    } else {
      const parsed = parseDateOnly(dateRaw);
      if (!parsed) {
        flags.push({ code: "UNREADABLE_DATE", message: `Unreadable date: ${dateRaw}` });
      } else if (parsed.getUTCFullYear() > maxYear || parsed.getUTCFullYear() < 1990) {
        flags.push({ code: "UNREALISTIC_DATE", message: `Unrealistic date: ${dateRaw}` });
        date = parsed.toISOString().slice(0, 10);
      } else {
        date = parsed.toISOString().slice(0, 10);
      }
    }

    const amountInRaw = cell(rawRow, mapping.amountIn);
    const amountOutRaw = cell(rawRow, mapping.amountOut);
    const amountRaw = cell(rawRow, mapping.amount);
    const amountIn = amountInRaw ? parseAmountString(amountInRaw) : null;
    const amountOut = amountOutRaw ? parseAmountString(amountOutRaw) : null;
    let amount: string | null = null;
    let type: "income" | "expense" | null = null;

    if (amountIn && amountOut && toNumber(amountIn) > 0 && toNumber(amountOut) > 0) {
      flags.push({ code: "BOTH_IN_OUT", message: "Both Amount In and Amount Out filled" });
    } else if (amountIn && toNumber(amountIn) > 0) {
      amount = amountIn;
      type = "income";
    } else if (amountOut && toNumber(amountOut) > 0) {
      amount = amountOut;
      type = "expense";
    } else if (amountRaw) {
      amount = parseAmountString(amountRaw);
      const typeRaw = cell(rawRow, mapping.type).toLowerCase();
      if (typeRaw.includes("income") || typeRaw === "in" || typeRaw === "credit") type = "income";
      else if (typeRaw.includes("expense") || typeRaw === "out" || typeRaw === "debit") type = "expense";
      else if (amount && toNumber(amount) < 0) {
        amount = Math.abs(toNumber(amount)).toFixed(2);
        type = "expense";
      }
    }

    if (!amount || toNumber(amount) <= 0) {
      flags.push({ code: "BLANK_AMOUNT", message: "Blank or invalid amount" });
      amount = null;
    }

    const accountRaw = cell(rawRow, mapping.account);
    const accountTypeRaw = cell(rawRow, mapping.accountType);
    let accountCode =
      accountCodeFromSC(accountTypeRaw) ||
      accountCodeFromSC(accountRaw) ||
      null;
    if (!accountCode && accountRaw) {
      const lower = accountRaw.toLowerCase();
      if (lower.includes("savings")) accountCode = "hnb_savings";
      else if (lower.includes("current")) accountCode = "hnb_current";
      else if (lower.includes("boc")) accountCode = "boc";
    }
    if (!accountCode) flags.push({ code: "UNKNOWN_ACCOUNT", message: "Unknown account" });

    const categoryName = cell(rawRow, mapping.category) || null;
    if (!categoryName) flags.push({ code: "UNKNOWN_CATEGORY", message: "Missing category" });

    const partyName = cell(rawRow, mapping.party) || null;
    if (!partyName) flags.push({ code: "MISSING_PARTY", message: "Missing party" });

    const description = cell(rawRow, mapping.description) || null;
    const contactPerson = cell(rawRow, mapping.contactPerson) || null;
    const recurring = parseYesNo(cell(rawRow, mapping.recurring));
    const paidPersonally = parseYesNo(cell(rawRow, mapping.paidPersonally));

    const statusRaw = cell(rawRow, mapping.reimbursementStatus);
    let reimbursementStatus = parseReimbursementStatus(statusRaw);
    if (statusRaw && !reimbursementStatus) {
      flags.push({ code: "INVALID_REIMBURSEMENT_STATUS", message: `Invalid reimbursement status: ${statusRaw}` });
    }
    if (paidPersonally && !reimbursementStatus) reimbursementStatus = "owed";
    if (!paidPersonally) reimbursementStatus = null;

    const reimbursedAtRaw = cell(rawRow, mapping.reimbursedAt);
    let reimbursedAt: string | null = null;
    if (reimbursedAtRaw) {
      const parsed = parseDateOnly(reimbursedAtRaw);
      if (!parsed) flags.push({ code: "INVALID_REIMBURSED_AT", message: `Invalid reimbursed date: ${reimbursedAtRaw}` });
      else reimbursedAt = parsed.toISOString().slice(0, 10);
    }
    if (reimbursementStatus === "reimbursed" && !reimbursedAt && date) {
      reimbursedAt = date;
    }
    if (reimbursementStatus !== "reimbursed") reimbursedAt = null;

    const refundOfEntryId = cell(rawRow, mapping.refundOf) || null;
    const isRefundCategory = (categoryName || "").trim().toLowerCase() === "refund";
    if (isRefundCategory && !refundOfEntryId) {
      flags.push({ code: "REFUND_MISSING_LINK", message: "Refunds must include Refund Of Entry Id" });
    }

    const dupKey = `${date || ""}|${amount || ""}|${description || ""}`;
    const isDuplicate = Boolean(date && amount && existingKeys.has(dupKey));
    if (isDuplicate) flags.push({ code: "DUPLICATE", message: "Duplicate of existing entry (date+amount+description)" });

    return {
      rowIndex: index + 1,
      raw,
      date,
      accountCode,
      type,
      amount,
      categoryName,
      partyName,
      contactPerson,
      description,
      recurring,
      paidPersonally,
      reimbursementStatus,
      reimbursedAt,
      refundOfEntryId,
      flags,
      isDuplicate,
    };
  });
}
