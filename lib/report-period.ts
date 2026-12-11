import { FINANCE_TZ, parseDateOnly, todayColomboDateOnly } from "@/lib/finance-format";

export const REPORT_TZ = FINANCE_TZ; // Asia/Colombo
export const MAX_CUSTOM_RANGE_DAYS = 366; // ~12 months inclusive
export const REPORTS_HISTORY_GO_LIVE =
  process.env.REPORTS_HISTORY_GO_LIVE?.trim() || "2026-12-07";

export type ReportPeriodType = "daily" | "weekly" | "monthly" | "custom";

export type ReportPeriod = {
  type: ReportPeriodType;
  /** Inclusive start instant (UTC) — SLT day start */
  start: Date;
  /** Exclusive end instant (UTC) — day after SLT end day at 00:00 */
  endExclusive: Date;
  /** Inclusive end calendar date in SLT as YYYY-MM-DD */
  startDate: string;
  endDate: string;
  label: string;
  inProgress: boolean;
  previous: {
    start: Date;
    endExclusive: Date;
    startDate: string;
    endDate: string;
    label: string;
  };
};

const COLOMBO_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/** Format a UTC date-only (midnight UTC representing a calendar day) as YYYY-MM-DD. */
export function toYmd(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/** SLT calendar day start as UTC instant. */
export function colomboDayStartUtc(ymd: string): Date {
  const date = parseDateOnly(ymd);
  if (!date) throw new Error(`Invalid date: ${ymd}`);
  return new Date(date.getTime() - COLOMBO_OFFSET_MS);
}

/** Exclusive end = start of the day after endYmd in Colombo. */
export function colomboDayEndExclusiveUtc(ymd: string): Date {
  const start = parseDateOnly(ymd);
  if (!start) throw new Error(`Invalid date: ${ymd}`);
  const next = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + 1));
  return new Date(next.getTime() - COLOMBO_OFFSET_MS);
}

export function todayColomboYmd(): string {
  return toYmd(todayColomboDateOnly());
}

/** Monday (inclusive) of the week containing ymd, Monday–Sunday. */
export function weekMondayYmd(ymd: string): string {
  const date = parseDateOnly(ymd)!;
  // getUTCDay: 0=Sun … 6=Sat. Convert so Monday=0.
  const day = date.getUTCDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + mondayOffset));
  return toYmd(monday);
}

export function addDaysYmd(ymd: string, days: number): string {
  const date = parseDateOnly(ymd)!;
  return toYmd(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days)));
}

export function daysBetweenInclusive(startYmd: string, endYmd: string): number {
  const a = parseDateOnly(startYmd)!;
  const b = parseDateOnly(endYmd)!;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
}

function monthLabel(ymd: string): string {
  const date = parseDateOnly(ymd)!;
  return date.toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

function buildPeriod(
  type: ReportPeriodType,
  startYmd: string,
  endYmd: string,
  label: string,
): ReportPeriod {
  const today = todayColomboYmd();
  const start = colomboDayStartUtc(startYmd);
  const endExclusive = colomboDayEndExclusiveUtc(endYmd);
  const dayCount = daysBetweenInclusive(startYmd, endYmd);
  const prevEndYmd = addDaysYmd(startYmd, -1);
  const prevStartYmd = addDaysYmd(prevEndYmd, -(dayCount - 1));
  const inProgress = endYmd >= today;

  return {
    type,
    start,
    endExclusive,
    startDate: startYmd,
    endDate: endYmd,
    label,
    inProgress,
    previous: {
      start: colomboDayStartUtc(prevStartYmd),
      endExclusive: colomboDayEndExclusiveUtc(prevEndYmd),
      startDate: prevStartYmd,
      endDate: prevEndYmd,
      label: `${formatDisplayDate(prevStartYmd)} to ${formatDisplayDate(prevEndYmd)}`,
    },
  };
}

export type ParsePeriodResult =
  | { ok: true; period: ReportPeriod }
  | { ok: false; error: string };

export function parseReportPeriod(params: {
  period?: string | null;
  date?: string | null;
  start?: string | null;
  end?: string | null;
}): ParsePeriodResult {
  const today = todayColomboYmd();
  const type = (params.period ?? "daily").toLowerCase() as ReportPeriodType;

  if (type === "daily") {
    const date = params.date?.trim() || today;
    if (!parseDateOnly(date)) return { ok: false, error: "Invalid date" };
    return {
      ok: true,
      period: buildPeriod("daily", date, date, `Daily report: ${formatDisplayDate(date)}`),
    };
  }

  if (type === "weekly") {
    const anchor = params.date?.trim() || today;
    if (!parseDateOnly(anchor)) return { ok: false, error: "Invalid date" };
    const monday = weekMondayYmd(anchor);
    const sunday = addDaysYmd(monday, 6);
    return {
      ok: true,
      period: buildPeriod(
        "weekly",
        monday,
        sunday,
        `Weekly report: ${formatDisplayDate(monday)} to ${formatDisplayDate(sunday)}`,
      ),
    };
  }

  if (type === "monthly") {
    const anchor = params.date?.trim() || today;
    const parsed = parseDateOnly(anchor);
    if (!parsed) return { ok: false, error: "Invalid date" };
    const startYmd = toYmd(new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), 1)));
    const endYmd = toYmd(new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth() + 1, 0)));
    return {
      ok: true,
      period: buildPeriod("monthly", startYmd, endYmd, `Monthly report: ${monthLabel(startYmd)}`),
    };
  }

  if (type === "custom") {
    const startYmd = params.start?.trim() || addDaysYmd(today, -6);
    const endYmd = params.end?.trim() || today;
    if (!parseDateOnly(startYmd) || !parseDateOnly(endYmd)) {
      return { ok: false, error: "Start and end dates are required" };
    }
    if (startYmd > endYmd) {
      return { ok: false, error: "Start date cannot be after the end date" };
    }
    const span = daysBetweenInclusive(startYmd, endYmd);
    if (span > MAX_CUSTOM_RANGE_DAYS) {
      return {
        ok: false,
        error: "Custom range cannot exceed 12 months. Please shorten the date range.",
      };
    }
    return {
      ok: true,
      period: buildPeriod(
        "custom",
        startYmd,
        endYmd,
        `Custom report: ${formatDisplayDate(startYmd)} to ${formatDisplayDate(endYmd)}`,
      ),
    };
  }

  return { ok: false, error: "Period must be daily, weekly, monthly, or custom" };
}

export type TrendBucket = "hour" | "day" | "week";

export function trendBucketFor(period: ReportPeriod): TrendBucket {
  if (period.type === "daily") return "hour";
  const span = daysBetweenInclusive(period.startDate, period.endDate);
  if (span <= 31) return "day";
  return "week";
}

/** History metrics accurate from this date (YYYY-MM-DD, SLT calendar). */
export function historyGoLiveYmd(): string {
  const raw = REPORTS_HISTORY_GO_LIVE;
  return parseDateOnly(raw) ? toYmd(parseDateOnly(raw)!) : "2026-12-07";
}

export function historyGoLiveUtc(): Date {
  return colomboDayStartUtc(historyGoLiveYmd());
}

export function formatHistoryGoLiveNotice(): string {
  return `Stage and follow-up history not available before ${formatDisplayDate(historyGoLiveYmd())}`;
}

/** Parts of a UTC instant in Asia/Colombo. */
export function colomboParts(instant: Date): {
  ymd: string;
  hour: number;
  weekday: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: REPORT_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
    weekday: "short",
  }).formatToParts(instant);
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  let hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  if (hour === 24) hour = 0;
  const wd = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const map: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 0 };
  return { ymd: `${y}-${m}-${d}`, hour, weekday: map[wd] ?? 1 };
}
