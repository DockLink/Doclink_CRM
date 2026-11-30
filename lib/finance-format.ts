/** Client-safe finance helpers — no Prisma / Node-only imports. */

export type Decimalish = { toString(): string } | number | string | null | undefined;

export const FINANCE_TZ = "Asia/Colombo";

export function toNumber(value: Decimalish) {
  if (value == null) return 0;
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value) || 0;
  return Number(value.toString()) || 0;
}

export function money(value: Decimalish) {
  return toNumber(value).toFixed(2);
}

export function formatMoney(value: Decimalish, currency = "LKR") {
  const amount = toNumber(value);
  return `${amount.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

/** Parse YYYY-MM-DD or Date into UTC date-only. */
export function parseDateOnly(value: string | Date) {
  if (value instanceof Date) {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (iso) return new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (dmy) return new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])));
  return null;
}

export function toDateInput(value: Date | string | null | undefined) {
  if (!value) return "";
  const date = typeof value === "string" ? parseDateOnly(value) : parseDateOnly(value);
  if (!date) return "";
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Display DD/MM/YYYY in Asia/Colombo for a date-only value. */
export function formatFinanceDate(value: Date | string | null | undefined) {
  if (!value) return "";
  const date = typeof value === "string" ? parseDateOnly(value) : parseDateOnly(value);
  if (!date) return "";
  const d = String(date.getUTCDate()).padStart(2, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const y = date.getUTCFullYear();
  return `${d}/${m}/${y}`;
}

export function todayColomboDateOnly() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: FINANCE_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return parseDateOnly(`${y}-${m}-${d}`)!;
}

export function colomboYearMonth(date = todayColomboDateOnly()) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthRange(yearMonth: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 0));
  return { start, end };
}

export function daysFromToday(date: Date, today = todayColomboDateOnly()) {
  return Math.round((date.getTime() - today.getTime()) / 86_400_000);
}

export function isFutureDateBeyondDays(date: Date, days = 30) {
  return daysFromToday(date) > days;
}

export function parseAmountString(raw: unknown) {
  if (raw == null || raw === "") return null;
  const cleaned = String(raw).replace(/,/g, "").trim();
  if (!cleaned) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned) && !/^\d+(\.\d+)?$/.test(cleaned)) {
    const n = Number(cleaned);
    if (!Number.isFinite(n)) return null;
    return (Math.round(n * 100) / 100).toFixed(2);
  }
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return (Math.round(n * 100) / 100).toFixed(2);
}

export function validateAmountPositive(amountStr: string | null) {
  if (!amountStr) return "Amount is required";
  const n = Number(amountStr);
  if (!Number.isFinite(n) || n <= 0) return "Amount must be greater than 0";
  return null;
}

export const ACCOUNT_CODES = {
  hnb_savings: "hnb_savings",
  hnb_current: "hnb_current",
  boc: "boc",
} as const;

export type AccountCode = (typeof ACCOUNT_CODES)[keyof typeof ACCOUNT_CODES];

export function accountCodeFromSC(value: string | null | undefined): AccountCode | null {
  const v = (value ?? "").trim().toUpperCase();
  if (v === "S" || v === "SAVINGS" || v === "HNB SAVINGS") return "hnb_savings";
  if (v === "C" || v === "CURRENT" || v === "HNB CURRENT") return "hnb_current";
  if (v === "BOC" || v === "B") return "boc";
  return null;
}
