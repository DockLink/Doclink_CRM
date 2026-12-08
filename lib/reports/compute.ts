import { prisma } from "@/lib/prisma";
import { Prisma } from "../../generated/prisma/client";
import {
  CALL_OUTCOMES,
  CLOSED_LOST,
  CLOSED_WON,
  DEAD_LEAD,
  MEETING_BOOKED,
  NON_CALL_OUTCOMES,
  OUTCOME_LABELS,
  PRIORITY_LABELS,
  TRY_AGAIN,
  UNANSWERED_OUTCOME,
  type ReportGroupBy,
  type ReportMetricKey,
} from "@/lib/reports/constants";
import {
  leadFilterWhere,
  nicheKey,
  nicheLabel,
  type ReportFilters,
} from "@/lib/reports/filters";
import { buildLeadFilterSql } from "@/lib/reports/sql";
import {
  addDaysYmd,
  colomboDayEndExclusiveUtc,
  colomboDayStartUtc,
  colomboParts,
  formatDisplayDate,
  formatHistoryGoLiveNotice,
  historyGoLiveYmd,
  todayColomboYmd,
  toYmd,
  trendBucketFor,
  type ReportPeriod,
  weekMondayYmd,
} from "@/lib/report-period";
import { CLOSED_LOST_OUTCOME } from "@/lib/lost-reasons";
import { parseDateOnly } from "@/lib/finance-format";

type Window = { start: Date; endExclusive: Date };

export function reportTrendBucketWindow(
  period: ReportPeriod,
  bucketType: string,
  bucketKey: string,
): Window | null {
  if (bucketType !== trendBucketFor(period)) return null;

  if (bucketType === "hour") {
    if (!/^(?:[01]\d|2[0-3])$/.test(bucketKey)) return null;
    const start = new Date(colomboDayStartUtc(period.startDate).getTime() + Number(bucketKey) * 3_600_000);
    return { start, endExclusive: new Date(start.getTime() + 3_600_000) };
  }

  const parsed = parseDateOnly(bucketKey);
  if (!parsed || toYmd(parsed) !== bucketKey) return null;

  if (bucketType === "day") {
    if (bucketKey < period.startDate || bucketKey > period.endDate) return null;
    return {
      start: colomboDayStartUtc(bucketKey),
      endExclusive: colomboDayEndExclusiveUtc(bucketKey),
    };
  }

  if (bucketType === "week") {
    if (weekMondayYmd(bucketKey) !== bucketKey) return null;
    const bucketEnd = addDaysYmd(bucketKey, 6);
    const startDate = bucketKey < period.startDate ? period.startDate : bucketKey;
    const endDate = bucketEnd > period.endDate ? period.endDate : bucketEnd;
    if (startDate > endDate) return null;
    return {
      start: colomboDayStartUtc(startDate),
      endExclusive: colomboDayEndExclusiveUtc(endDate),
    };
  }

  return null;
}

function pct(n: number, d: number): number {
  if (d <= 0) return 0;
  return Math.round((n / d) * 100);
}

function deltaPct(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 100);
}

function card(value: number, previous: number) {
  return { value, previous, changePct: deltaPct(value, previous) };
}

async function callStats(filters: ReportFilters, window: Window) {
  const lf = buildLeadFilterSql(filters, "l", 5);
  const rows = await prisma.$queryRawUnsafe<
    Array<{ total: bigint; answered: bigint; unanswered: bigint; leads_contacted: bigint }>
  >(
    `SELECT
      COUNT(*)::bigint AS total,
      COUNT(*) FILTER (WHERE a.outcome <> $3)::bigint AS answered,
      COUNT(*) FILTER (WHERE a.outcome = $3)::bigint AS unanswered,
      COUNT(DISTINCT a.lead_id)::bigint AS leads_contacted
    FROM activities a
    INNER JOIN leads l ON l.id = a.lead_id
    WHERE a.created_at >= $1 AND a.created_at < $2
      AND a.outcome <> ALL($4::text[])
      ${lf.sql}`,
    window.start,
    window.endExclusive,
    UNANSWERED_OUTCOME,
    [...NON_CALL_OUTCOMES],
    ...lf.params,
  );
  const r = rows[0];
  return {
    total: Number(r?.total ?? 0),
    answered: Number(r?.answered ?? 0),
    unanswered: Number(r?.unanswered ?? 0),
    leadsContacted: Number(r?.leads_contacted ?? 0),
  };
}

async function outcomeBreakdown(filters: ReportFilters, window: Window) {
  const lf = buildLeadFilterSql(filters, "l", 4);
  const rows = await prisma.$queryRawUnsafe<Array<{ outcome: string; count: bigint }>>(
    `SELECT a.outcome, COUNT(*)::bigint AS count
    FROM activities a
    INNER JOIN leads l ON l.id = a.lead_id
    WHERE a.created_at >= $1 AND a.created_at < $2
      AND a.outcome <> ALL($3::text[])
      ${lf.sql}
    GROUP BY a.outcome
    ORDER BY count DESC`,
    window.start,
    window.endExclusive,
    [...NON_CALL_OUTCOMES],
    ...lf.params,
  );
  return rows.map((r) => ({
    outcome: r.outcome,
    label: OUTCOME_LABELS[r.outcome] ?? r.outcome,
    count: Number(r.count),
  }));
}

async function callsPerUser(filters: ReportFilters, window: Window) {
  const lf = buildLeadFilterSql(filters, "l", 5);
  const rows = await prisma.$queryRawUnsafe<
    Array<{ user_id: string; name: string; total: bigint; answered: bigint }>
  >(
    `SELECT u.id AS user_id, u.name,
      COUNT(*)::bigint AS total,
      COUNT(*) FILTER (WHERE a.outcome <> $3)::bigint AS answered
    FROM activities a
    INNER JOIN leads l ON l.id = a.lead_id
    INNER JOIN users u ON u.id = a.logged_by
    WHERE a.created_at >= $1 AND a.created_at < $2
      AND a.outcome <> ALL($4::text[])
      ${lf.sql}
    GROUP BY u.id, u.name
    ORDER BY total DESC`,
    window.start,
    window.endExclusive,
    UNANSWERED_OUTCOME,
    [...NON_CALL_OUTCOMES],
    ...lf.params,
  );
  return rows.map((r) => ({
    userId: r.user_id,
    name: r.name,
    total: Number(r.total),
    answered: Number(r.answered),
  }));
}

async function countLeadsCreated(filters: ReportFilters, window: Window) {
  return prisma.lead.count({
    where: {
      ...leadFilterWhere(filters),
      createdAt: { gte: window.start, lt: window.endExclusive },
    },
  });
}

async function countNeverCalled(filters: ReportFilters) {
  return prisma.lead.count({
    where: {
      ...leadFilterWhere(filters),
      activities: { none: { outcome: { notIn: [...NON_CALL_OUTCOMES] } } },
    },
  });
}

async function countProposalsSent(filters: ReportFilters, window: Window) {
  return prisma.lead.count({
    where: {
      ...leadFilterWhere(filters),
      proposalSentDate: { gte: window.start, lt: window.endExclusive },
    },
  });
}

async function countDistinctOutcome(filters: ReportFilters, window: Window, outcome: string) {
  const lf = buildLeadFilterSql(filters, "l", 4);
  const rows = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
    `SELECT COUNT(DISTINCT a.lead_id)::bigint AS count
    FROM activities a
    INNER JOIN leads l ON l.id = a.lead_id
    WHERE a.created_at >= $1 AND a.created_at < $2
      AND a.outcome = $3
      ${lf.sql}`,
    window.start,
    window.endExclusive,
    outcome,
    ...lf.params,
  );
  return Number(rows[0]?.count ?? 0);
}

async function stageEnterCount(filters: ReportFilters, window: Window, stageName: string) {
  const lf = buildLeadFilterSql(filters, "l", 4);
  const rows = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
    `SELECT COUNT(DISTINCT h.lead_id)::bigint AS count
    FROM lead_stage_history h
    INNER JOIN leads l ON l.id = h.lead_id
    INNER JOIN pipeline_stages ps ON ps.id = h.to_stage_id
    WHERE h.changed_at >= $1 AND h.changed_at < $2
      AND ps.name = $3
      ${lf.sql}`,
    window.start,
    window.endExclusive,
    stageName,
    ...lf.params,
  );
  return Number(rows[0]?.count ?? 0);
}

async function meetingsBooked(filters: ReportFilters, window: Window) {
  const lf = buildLeadFilterSql(filters, "l", 4);
  const rows = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
    `WITH stage_hits AS (
      SELECT DISTINCT h.lead_id
      FROM lead_stage_history h
      INNER JOIN leads l ON l.id = h.lead_id
      INNER JOIN pipeline_stages ps ON ps.id = h.to_stage_id
      WHERE h.changed_at >= $1 AND h.changed_at < $2
        AND ps.name = $3
        ${lf.sql}
    ),
    call_hits AS (
      SELECT DISTINCT a.lead_id
      FROM activities a
      INNER JOIN leads l ON l.id = a.lead_id
      WHERE a.created_at >= $1 AND a.created_at < $2
        AND a.outcome = 'meeting_set'
        ${lf.sql}
    )
    SELECT COUNT(*)::bigint AS count FROM (
      SELECT lead_id FROM stage_hits
      UNION
      SELECT lead_id FROM call_hits
    ) u`,
    window.start,
    window.endExclusive,
    MEETING_BOOKED,
    ...lf.params,
  );
  return Number(rows[0]?.count ?? 0);
}

async function stageMovement(filters: ReportFilters, window: Window) {
  const lf = buildLeadFilterSql(filters, "l", 3);
  const rows = await prisma.$queryRawUnsafe<
    Array<{ stage_id: string; stage_name: string; count: bigint }>
  >(
    `SELECT ps.id AS stage_id, ps.name AS stage_name, COUNT(DISTINCT h.lead_id)::bigint AS count
    FROM lead_stage_history h
    INNER JOIN leads l ON l.id = h.lead_id
    INNER JOIN pipeline_stages ps ON ps.id = h.to_stage_id
    WHERE h.changed_at >= $1 AND h.changed_at < $2
      ${lf.sql}
    GROUP BY ps.id, ps.name, ps.position
    ORDER BY ps.position ASC`,
    window.start,
    window.endExclusive,
    ...lf.params,
  );
  return rows.map((r) => ({
    stageId: r.stage_id,
    stageName: r.stage_name,
    count: Number(r.count),
  }));
}

async function stageSnapshot(filters: ReportFilters) {
  const rows = await prisma.lead.groupBy({
    by: ["stageId"],
    where: leadFilterWhere(filters),
    _count: { _all: true },
  });
  const stages = await prisma.pipelineStage.findMany({
    where: { isActive: true },
    orderBy: { position: "asc" },
    select: { id: true, name: true },
  });
  const byId = new Map(rows.map((r) => [r.stageId, r._count._all]));
  return stages.map((s) => ({
    stageId: s.id,
    stageName: s.name,
    count: byId.get(s.id) ?? 0,
  }));
}

async function followUpMetrics(filters: ReportFilters, period: ReportPeriod) {
  const lf = buildLeadFilterSql(filters, "l", 3);
  const dueRows = await prisma.$queryRawUnsafe<
    Array<{ due: bigint; completed: bigint; missed: bigint }>
  >(
    `SELECT
      COUNT(*)::bigint AS due,
      COUNT(*) FILTER (WHERE f.completed_at IS NOT NULL)::bigint AS completed,
      COUNT(*) FILTER (
        WHERE f.completed_at IS NULL AND f.scheduled_for < NOW()
      )::bigint AS missed
    FROM lead_followups f
    INNER JOIN leads l ON l.id = f.lead_id
    WHERE f.scheduled_for >= $1 AND f.scheduled_for < $2
      ${lf.sql}`,
    period.start,
    period.endExclusive,
    ...lf.params,
  );

  const upcomingEnd = colomboDayEndExclusiveUtc(addDaysYmd(period.endDate, 7));
  const upcomingRows = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
    `SELECT COUNT(*)::bigint AS count
    FROM lead_followups f
    INNER JOIN leads l ON l.id = f.lead_id
    WHERE f.completed_at IS NULL
      AND f.scheduled_for >= $1 AND f.scheduled_for < $2
      ${lf.sql}`,
    period.endExclusive,
    upcomingEnd,
    ...lf.params,
  );

  const due = Number(dueRows[0]?.due ?? 0);
  const completed = Number(dueRows[0]?.completed ?? 0);
  const missed = Number(dueRows[0]?.missed ?? 0);
  return {
    due,
    completed,
    missed,
    completionRate: pct(completed, due),
    upcoming: Number(upcomingRows[0]?.count ?? 0),
  };
}

async function followUpLists(filters: ReportFilters, period: ReportPeriod) {
  const today = todayColomboYmd();
  const todayStartUtc = colomboDayStartUtc(today);
  const todayEnd = colomboDayEndExclusiveUtc(today);
  const upcomingEnd = colomboDayEndExclusiveUtc(addDaysYmd(today, 7));
  const lf = buildLeadFilterSql(filters, "l", 5);

  const rows = await prisma.$queryRawUnsafe<
    Array<{
      id: string;
      lead_id: string;
      company: string;
      contact: string | null;
      scheduled_for: Date;
      kind: string;
      bucket: string;
    }>
  >(
    `SELECT f.id, f.lead_id, l.company, l.contact, f.scheduled_for, f.kind::text,
      CASE
        WHEN f.scheduled_for < $1 THEN 'missed'
        WHEN f.scheduled_for >= $1 AND f.scheduled_for < $2 THEN 'today'
        WHEN f.scheduled_for >= $2 AND f.scheduled_for < $3 THEN 'upcoming'
        ELSE 'other'
      END AS bucket
    FROM lead_followups f
    INNER JOIN leads l ON l.id = f.lead_id
    WHERE f.completed_at IS NULL
      AND (
        (f.scheduled_for < $1 AND f.scheduled_for >= $4)
        OR (f.scheduled_for >= $1 AND f.scheduled_for < $3)
      )
      ${lf.sql}
    ORDER BY f.scheduled_for ASC
    LIMIT 100`,
    todayStartUtc,
    todayEnd,
    upcomingEnd,
    period.start,
    ...lf.params,
  );

  const mapRow = (r: (typeof rows)[0]) => {
    const parts = colomboParts(r.scheduled_for);
    const local = new Date(r.scheduled_for.getTime() + (5 * 60 + 30) * 60 * 1000);
    const hh = String(local.getUTCHours()).padStart(2, "0");
    const mm = String(local.getUTCMinutes()).padStart(2, "0");
    return {
      id: r.id,
      leadId: r.lead_id,
      company: r.company,
      contact: r.contact ?? "",
      scheduledFor: r.scheduled_for.toISOString(),
      scheduledLabel: `${formatDisplayDate(parts.ymd)} ${hh}:${mm}`,
      kind: r.kind,
    };
  };

  return {
    today: rows.filter((r) => r.bucket === "today").map(mapRow),
    upcoming: rows.filter((r) => r.bucket === "upcoming").map(mapRow),
    missed: rows.filter((r) => r.bucket === "missed").map(mapRow),
  };
}

async function reengagement(filters: ReportFilters, window: Window) {
  const lf = buildLeadFilterSql(filters, "l", 5);
  const rows = await prisma.$queryRawUnsafe<
    Array<{ previously_unanswered: bigint; reengaged: bigint }>
  >(
    `WITH prior_unanswered AS (
      SELECT DISTINCT a.lead_id
      FROM activities a
      INNER JOIN leads l ON l.id = a.lead_id
      WHERE a.created_at < $1
        AND a.outcome = '${UNANSWERED_OUTCOME}'
        ${lf.sql}
      UNION
      SELECT DISTINCT l.id
      FROM leads l
      INNER JOIN pipeline_stages ps ON ps.id = l.stage_id
      WHERE ps.name = '${TRY_AGAIN}'
        ${lf.sql}
    ),
    answered_in_period AS (
      SELECT DISTINCT a.lead_id
      FROM activities a
      INNER JOIN leads l ON l.id = a.lead_id
      WHERE a.created_at >= $1 AND a.created_at < $2
        AND a.outcome <> $3
        AND a.outcome <> ALL($4::text[])
        ${lf.sql}
    )
    SELECT
      (SELECT COUNT(*) FROM prior_unanswered)::bigint AS previously_unanswered,
      (
        SELECT COUNT(*) FROM prior_unanswered p
        INNER JOIN answered_in_period a ON a.lead_id = p.lead_id
      )::bigint AS reengaged`,
    window.start,
    window.endExclusive,
    UNANSWERED_OUTCOME,
    [...NON_CALL_OUTCOMES],
    ...lf.params,
  );
  const previouslyUnanswered = Number(rows[0]?.previously_unanswered ?? 0);
  const reengaged = Number(rows[0]?.reengaged ?? 0);
  return {
    previouslyUnanswered,
    reengaged,
    rate: pct(reengaged, previouslyUnanswered),
  };
}

async function avgAttemptsToFirstAnswer(filters: ReportFilters, window: Window) {
  const lf = buildLeadFilterSql(filters, "l", 5);
  const rows = await prisma.$queryRawUnsafe<Array<{ avg_attempts: number | null }>>(
    `WITH first_answer AS (
      SELECT a.lead_id, MIN(a.created_at) AS first_at
      FROM activities a
      INNER JOIN leads l ON l.id = a.lead_id
      WHERE a.outcome <> $3
        AND a.outcome <> ALL($4::text[])
        AND a.created_at >= $1 AND a.created_at < $2
        ${lf.sql}
      GROUP BY a.lead_id
    ),
    attempts AS (
      SELECT fa.lead_id,
        (
          SELECT COUNT(*)::int
          FROM activities a2
          WHERE a2.lead_id = fa.lead_id
            AND a2.created_at <= fa.first_at
            AND a2.outcome <> ALL($4::text[])
        ) AS attempt_count
      FROM first_answer fa
    )
    SELECT AVG(attempt_count)::float AS avg_attempts FROM attempts`,
    window.start,
    window.endExclusive,
    UNANSWERED_OUTCOME,
    [...NON_CALL_OUTCOMES],
    ...lf.params,
  );
  const avg = rows[0]?.avg_attempts;
  return avg == null ? null : Math.round(avg * 10) / 10;
}

async function deadWithAttempts(filters: ReportFilters, window: Window) {
  const lf = buildLeadFilterSql(filters, "l", 5);
  const rows = await prisma.$queryRawUnsafe<
    Array<{ lead_id: string; company: string; attempts: bigint }>
  >(
    `SELECT l.id AS lead_id, l.company,
      (
        SELECT COUNT(*)::bigint FROM activities a
        WHERE a.lead_id = l.id AND a.outcome <> ALL($4::text[])
      ) AS attempts
    FROM lead_stage_history h
    INNER JOIN leads l ON l.id = h.lead_id
    INNER JOIN pipeline_stages ps ON ps.id = h.to_stage_id
    WHERE h.changed_at >= $1 AND h.changed_at < $2
      AND ps.name = $3
      ${lf.sql}
    ORDER BY attempts DESC
    LIMIT 50`,
    window.start,
    window.endExclusive,
    DEAD_LEAD,
    [...NON_CALL_OUTCOMES],
    ...lf.params,
  );
  return rows.map((r) => ({
    leadId: r.lead_id,
    company: r.company,
    attempts: Number(r.attempts),
  }));
}

async function trendSeries(filters: ReportFilters, period: ReportPeriod) {
  const bucket = trendBucketFor(period);
  const lf = buildLeadFilterSql(filters, "l", 5);
  const bucketExpr =
    bucket === "hour"
      ? `to_char(a.created_at + INTERVAL '5 hours 30 minutes', 'HH24')`
      : bucket === "day"
        ? `to_char(a.created_at + INTERVAL '5 hours 30 minutes', 'YYYY-MM-DD')`
        : `to_char(date_trunc('week', a.created_at + INTERVAL '5 hours 30 minutes'), 'YYYY-MM-DD')`;
  const rows = await prisma.$queryRawUnsafe<
    Array<{ bucket_key: string; answered: bigint; unanswered: bigint; answer_rate: number }>
  >(
    `SELECT ${bucketExpr} AS bucket_key,
      COUNT(*) FILTER (WHERE a.outcome <> $4)::bigint AS answered,
      COUNT(*) FILTER (WHERE a.outcome = $4)::bigint AS unanswered,
      ROUND(
        100.0 * COUNT(*) FILTER (WHERE a.outcome <> $4) / COUNT(*)
      )::int AS answer_rate
    FROM activities a
    INNER JOIN leads l ON l.id = a.lead_id
    WHERE a.created_at >= $1 AND a.created_at < $2
      AND a.outcome <> ALL($3::text[])
      ${lf.sql}
    GROUP BY ${bucketExpr}
    ORDER BY bucket_key`,
    period.start,
    period.endExclusive,
    [...NON_CALL_OUTCOMES],
    UNANSWERED_OUTCOME,
    ...lf.params,
  );

  const map = new Map<
    string,
    { label: string; answered: number; unanswered: number; answerRate: number }
  >();
  const ensure = (key: string, label: string) => {
    if (!map.has(key)) {
      map.set(key, { label, answered: 0, unanswered: 0, answerRate: 0 });
    }
    return map.get(key)!;
  };

  if (bucket === "hour") {
    for (let h = 0; h < 24; h++) {
      ensure(String(h).padStart(2, "0"), `${String(h).padStart(2, "0")}:00`);
    }
  } else if (bucket === "day") {
    let d = period.startDate;
    while (d <= period.endDate) {
      ensure(d, formatDisplayDate(d));
      d = addDaysYmd(d, 1);
    }
  } else {
    let d = weekMondayYmd(period.startDate);
    const endMonday = weekMondayYmd(period.endDate);
    while (d <= endMonday) {
      const sun = addDaysYmd(d, 6);
      ensure(d, `${formatDisplayDate(d)}–${formatDisplayDate(sun)}`);
      d = addDaysYmd(d, 7);
    }
  }

  for (const row of rows) {
    const entry = map.get(row.bucket_key);
    if (!entry) continue;
    entry.answered = Number(row.answered);
    entry.unanswered = Number(row.unanswered);
    entry.answerRate = Number(row.answer_rate);
  }

  return {
    bucket,
    points: [...map.entries()].map(([key, v]) => ({ key, ...v })),
  };
}

async function weekdayReport(filters: ReportFilters, period: ReportPeriod) {
  const callFilters = buildLeadFilterSql(filters, "l", 6);
  const followUpFilters = buildLeadFilterSql(filters, "l", 3);
  const [callRows, followUpRows] = await Promise.all([
    prisma.$queryRawUnsafe<
      Array<{
        weekday: number;
        total_calls: bigint;
        answered: bigint;
        unanswered: bigint;
        meetings_set: bigint;
      }>
    >(
      `SELECT EXTRACT(ISODOW FROM a.created_at + INTERVAL '5 hours 30 minutes')::int AS weekday,
        COUNT(*)::bigint AS total_calls,
        COUNT(*) FILTER (WHERE a.outcome <> $5)::bigint AS answered,
        COUNT(*) FILTER (WHERE a.outcome = $5)::bigint AS unanswered,
        COUNT(*) FILTER (WHERE a.outcome = $4)::bigint AS meetings_set
      FROM activities a
      INNER JOIN leads l ON l.id = a.lead_id
      WHERE a.created_at >= $1 AND a.created_at < $2
        AND a.outcome <> ALL($3::text[])
        AND EXTRACT(ISODOW FROM a.created_at + INTERVAL '5 hours 30 minutes') BETWEEN 1 AND 5
        ${callFilters.sql}
      GROUP BY weekday`,
      period.start,
      period.endExclusive,
      [...NON_CALL_OUTCOMES],
      "meeting_set",
      UNANSWERED_OUTCOME,
      ...callFilters.params,
    ),
    prisma.$queryRawUnsafe<
      Array<{
        weekday: number;
        due: bigint;
        completed: bigint;
        missed: bigint;
      }>
    >(
      `SELECT EXTRACT(ISODOW FROM f.scheduled_for + INTERVAL '5 hours 30 minutes')::int AS weekday,
        COUNT(*)::bigint AS due,
        COUNT(*) FILTER (WHERE f.completed_at IS NOT NULL)::bigint AS completed,
        COUNT(*) FILTER (
          WHERE f.completed_at IS NULL AND f.scheduled_for < NOW()
        )::bigint AS missed
      FROM lead_followups f
      INNER JOIN leads l ON l.id = f.lead_id
      WHERE f.scheduled_for >= $1 AND f.scheduled_for < $2
        AND EXTRACT(ISODOW FROM f.scheduled_for + INTERVAL '5 hours 30 minutes') BETWEEN 1 AND 5
        ${followUpFilters.sql}
      GROUP BY weekday`,
      period.start,
      period.endExclusive,
      ...followUpFilters.params,
    ),
  ]);
  const callsByDay = new Map(callRows.map((row) => [row.weekday, row]));
  const followUpsByDay = new Map(followUpRows.map((row) => [row.weekday, row]));
  const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

  return weekdays.map((label, index) => {
    const key = index + 1;
    const calls = callsByDay.get(key);
    const followUps = followUpsByDay.get(key);
    const totalCalls = Number(calls?.total_calls ?? 0);
    const answered = Number(calls?.answered ?? 0);
    const due = Number(followUps?.due ?? 0);
    const completed = Number(followUps?.completed ?? 0);
    return {
      key,
      label,
      totalCalls,
      answered,
      unanswered: Number(calls?.unanswered ?? 0),
      answerRate: pct(answered, totalCalls),
      meetingsSet: Number(calls?.meetings_set ?? 0),
      followUpsDue: due,
      followUpsCompleted: completed,
      followUpsMissed: Number(followUps?.missed ?? 0),
      followUpCompletionRate: pct(completed, due),
    };
  });
}

function groupExpr(groupBy: "niche" | "temperature" | "stage", alias = "l") {
  if (groupBy === "niche") {
    return {
      keySql: `CASE WHEN ${alias}.niche IS NULL OR trim(${alias}.niche) = '' THEN '__none__' ELSE lower(trim(${alias}.niche)) END`,
      labelSql: `CASE WHEN ${alias}.niche IS NULL OR trim(${alias}.niche) = '' THEN 'No niche' ELSE trim(${alias}.niche) END`,
    };
  }
  if (groupBy === "temperature") {
    return {
      keySql: `COALESCE(${alias}.priority::text, 'unset')`,
      labelSql: `CASE COALESCE(${alias}.priority::text, 'unset')
        WHEN 'hot' THEN 'Hot' WHEN 'warm' THEN 'Warm' WHEN 'cold' THEN 'Cold' ELSE 'Unset' END`,
    };
  }
  return {
    keySql: `${alias}.stage_id::text`,
    labelSql: `(SELECT name FROM pipeline_stages ps WHERE ps.id = ${alias}.stage_id)`,
  };
}

async function breakdownTable(filters: ReportFilters, window: Window) {
  const g1 = groupExpr(filters.groupBy);
  const g2 = filters.groupBy2 ? groupExpr(filters.groupBy2) : null;
  const lf = buildLeadFilterSql(filters, "l", 5);
  const selectKeys = g2
    ? `${g1.keySql} AS g1, MIN(${g1.labelSql}) AS l1, ${g2.keySql} AS g2, MIN(${g2.labelSql}) AS l2`
    : `${g1.keySql} AS g1, MIN(${g1.labelSql}) AS l1, NULL::text AS g2, NULL::text AS l2`;
  const groupBySql = g2 ? `${g1.keySql}, ${g2.keySql}` : g1.keySql;

  type Agg = {
    key: string;
    label: string;
    key2: string | null;
    label2: string | null;
    totalCalls: number;
    answered: number;
    unanswered: number;
    meetings: Set<string>;
    proposalsSent: number;
    portfoliosSent: number;
    closedWon: number;
    closedLost: number;
    dead: number;
    outcomeCounts: Record<string, number>;
  };

  const map = new Map<string, Agg>();
  const rowKey = (a: string, b: string | null) => `${a}||${b ?? ""}`;
  const ensure = (g1k: string, g2k: string | null, l1?: string, l2?: string | null) => {
    const k = rowKey(g1k, g2k);
    if (!map.has(k)) {
      map.set(k, {
        key: g1k,
        label: l1 ?? g1k,
        key2: g2k,
        label2: l2 ?? null,
        totalCalls: 0,
        answered: 0,
        unanswered: 0,
        meetings: new Set(),
        proposalsSent: 0,
        portfoliosSent: 0,
        closedWon: 0,
        closedLost: 0,
        dead: 0,
        outcomeCounts: {},
      });
    }
    return map.get(k)!;
  };

  const callRows = await prisma.$queryRawUnsafe<
    Array<{
      g1: string;
      l1: string;
      g2: string | null;
      l2: string | null;
      total_calls: bigint;
      answered: bigint;
      unanswered: bigint;
      portfolios: bigint;
    }>
  >(
    `SELECT ${selectKeys},
      COUNT(*)::bigint AS total_calls,
      COUNT(*) FILTER (WHERE a.outcome <> $3)::bigint AS answered,
      COUNT(*) FILTER (WHERE a.outcome = $3)::bigint AS unanswered,
      COUNT(DISTINCT a.lead_id) FILTER (WHERE a.outcome = 'portfolio_sent')::bigint AS portfolios
    FROM activities a
    INNER JOIN leads l ON l.id = a.lead_id
    WHERE a.created_at >= $1 AND a.created_at < $2
      AND a.outcome <> ALL($4::text[])
      ${lf.sql}
    GROUP BY ${groupBySql}`,
    window.start,
    window.endExclusive,
    UNANSWERED_OUTCOME,
    [...NON_CALL_OUTCOMES],
    ...lf.params,
  );

  for (const r of callRows) {
    const e = ensure(r.g1, r.g2, r.l1, r.l2);
    e.totalCalls = Number(r.total_calls);
    e.answered = Number(r.answered);
    e.unanswered = Number(r.unanswered);
    e.portfoliosSent = Number(r.portfolios);
  }

  const outcomeFilter = buildLeadFilterSql(filters, "l", 4);
  const outcomeRows = await prisma.$queryRawUnsafe<
    Array<{
      g1: string;
      g2: string | null;
      l1: string;
      l2: string | null;
      outcome: string;
      count: bigint;
    }>
  >(
    `SELECT ${selectKeys}, a.outcome, COUNT(*)::bigint AS count
    FROM activities a
    INNER JOIN leads l ON l.id = a.lead_id
    WHERE a.created_at >= $1 AND a.created_at < $2
      AND a.outcome <> ALL($3::text[])
      ${outcomeFilter.sql}
    GROUP BY ${groupBySql}, a.outcome`,
    window.start,
    window.endExclusive,
    [...NON_CALL_OUTCOMES],
    ...outcomeFilter.params,
  );
  for (const r of outcomeRows) {
    ensure(r.g1, r.g2, r.l1, r.l2).outcomeCounts[r.outcome] = Number(r.count);
  }

  const lf3 = buildLeadFilterSql(filters, "l", 3);
  const proposalRows = await prisma.$queryRawUnsafe<
    Array<{ g1: string; g2: string | null; l1: string; l2: string | null; count: bigint }>
  >(
    `SELECT ${g1.keySql} AS g1, MIN(${g1.labelSql}) AS l1,
      ${g2 ? `${g2.keySql} AS g2, MIN(${g2.labelSql}) AS l2` : "NULL::text AS g2, NULL::text AS l2"},
      COUNT(*)::bigint AS count
    FROM leads l
    WHERE l.proposal_sent_date >= $1 AND l.proposal_sent_date < $2
      ${lf3.sql}
    GROUP BY ${groupBySql}`,
    window.start,
    window.endExclusive,
    ...lf3.params,
  );
  for (const r of proposalRows) {
    ensure(r.g1, r.g2, r.l1, r.l2).proposalsSent = Number(r.count);
  }

  const stageRows = await prisma.$queryRawUnsafe<
    Array<{ g1: string; g2: string | null; l1: string; l2: string | null; stage_name: string; lead_id: string }>
  >(
    `SELECT ${g1.keySql} AS g1, MIN(${g1.labelSql}) AS l1,
      ${g2 ? `${g2.keySql} AS g2, MIN(${g2.labelSql}) AS l2` : "NULL::text AS g2, NULL::text AS l2"},
      ps.name AS stage_name, h.lead_id
    FROM lead_stage_history h
    INNER JOIN leads l ON l.id = h.lead_id
    INNER JOIN pipeline_stages ps ON ps.id = h.to_stage_id
    WHERE h.changed_at >= $1 AND h.changed_at < $2
      AND ps.name IN ('${CLOSED_WON}', '${CLOSED_LOST}', '${DEAD_LEAD}', '${MEETING_BOOKED}')
      ${lf3.sql}
    GROUP BY ${groupBySql}, ps.name, h.lead_id`,
    window.start,
    window.endExclusive,
    ...lf3.params,
  );

  for (const r of stageRows) {
    const e = ensure(r.g1, r.g2, r.l1, r.l2);
    if (r.stage_name === CLOSED_WON) e.closedWon += 1;
    else if (r.stage_name === CLOSED_LOST) e.closedLost += 1;
    else if (r.stage_name === DEAD_LEAD) e.dead += 1;
    else if (r.stage_name === MEETING_BOOKED) e.meetings.add(r.lead_id);
  }

  const meetingCalls = await prisma.$queryRawUnsafe<
    Array<{ g1: string; g2: string | null; l1: string; l2: string | null; lead_id: string }>
  >(
    `SELECT DISTINCT ${g1.keySql} AS g1, MIN(${g1.labelSql}) AS l1,
      ${g2 ? `${g2.keySql} AS g2, MIN(${g2.labelSql}) AS l2` : "NULL::text AS g2, NULL::text AS l2"},
      a.lead_id
    FROM activities a
    INNER JOIN leads l ON l.id = a.lead_id
    WHERE a.created_at >= $1 AND a.created_at < $2
      AND a.outcome = 'meeting_set'
      ${lf3.sql}
    GROUP BY ${groupBySql}, a.lead_id`,
    window.start,
    window.endExclusive,
    ...lf3.params,
  );
  for (const r of meetingCalls) {
    ensure(r.g1, r.g2, r.l1, r.l2).meetings.add(r.lead_id);
  }

  const rowsOut = [...map.values()].map((e) => ({
    key: e.key,
    label: e.label,
    key2: e.key2,
    label2: e.label2,
    totalCalls: e.totalCalls,
    answered: e.answered,
    unanswered: e.unanswered,
    answerRate: pct(e.answered, e.totalCalls),
    meetingsBooked: e.meetings.size,
    proposalsSent: e.proposalsSent,
    portfoliosSent: e.portfoliosSent,
    closedWon: e.closedWon,
    closedLost: e.closedLost,
    dead: e.dead,
    outcomeCounts: e.outcomeCounts,
  }));

  rowsOut.sort(
    (a, b) => a.label.localeCompare(b.label) || (a.label2 ?? "").localeCompare(b.label2 ?? ""),
  );

  const total = rowsOut.reduce(
    (acc, r) => {
      acc.totalCalls += r.totalCalls;
      acc.answered += r.answered;
      acc.unanswered += r.unanswered;
      acc.meetingsBooked += r.meetingsBooked;
      acc.proposalsSent += r.proposalsSent;
      acc.portfoliosSent += r.portfoliosSent;
      acc.closedWon += r.closedWon;
      acc.closedLost += r.closedLost;
      acc.dead += r.dead;
      for (const [outcome, count] of Object.entries(r.outcomeCounts)) {
        acc.outcomeCounts[outcome] = (acc.outcomeCounts[outcome] ?? 0) + count;
      }
      return acc;
    },
    {
      totalCalls: 0,
      answered: 0,
      unanswered: 0,
      meetingsBooked: 0,
      proposalsSent: 0,
      portfoliosSent: 0,
      closedWon: 0,
      closedLost: 0,
      dead: 0,
      outcomeCounts: {} as Record<string, number>,
    },
  );

  return {
    rows: rowsOut,
    total: { ...total, answerRate: pct(total.answered, total.totalCalls) },
  };
}

async function nicheComparison(filters: ReportFilters, window: Window) {
  const niche = groupExpr("niche");
  const groupFilters = buildLeadFilterSql(filters, "l", 1);
  const callFilters = buildLeadFilterSql(filters, "l", 5);
  const meetingFilters = buildLeadFilterSql(filters, "l", 3);
  const proposalFilters = buildLeadFilterSql(filters, "l", 3);
  const [nicheRows, callRows, meetingRows, proposalRows] = await Promise.all([
    prisma.$queryRawUnsafe<Array<{ key: string; label: string }>>(
      `SELECT ${niche.keySql} AS key, MIN(${niche.labelSql}) AS label
      FROM leads l
      WHERE 1 = 1 ${groupFilters.sql}
      GROUP BY ${niche.keySql}
      ORDER BY label`,
      ...groupFilters.params,
    ),
    prisma.$queryRawUnsafe<
      Array<{
        key: string;
        label: string;
        total_calls: bigint;
        answered: bigint;
        unanswered: bigint;
      }>
    >(
      `SELECT ${niche.keySql} AS key, MIN(${niche.labelSql}) AS label,
        COUNT(*)::bigint AS total_calls,
        COUNT(*) FILTER (WHERE a.outcome <> $3)::bigint AS answered,
        COUNT(*) FILTER (WHERE a.outcome = $3)::bigint AS unanswered
      FROM activities a
      INNER JOIN leads l ON l.id = a.lead_id
      WHERE a.created_at >= $1 AND a.created_at < $2
        AND a.outcome <> ALL($4::text[])
        ${callFilters.sql}
      GROUP BY ${niche.keySql}`,
      window.start,
      window.endExclusive,
      UNANSWERED_OUTCOME,
      [...NON_CALL_OUTCOMES],
      ...callFilters.params,
    ),
    prisma.$queryRawUnsafe<
      Array<{ key: string; label: string; meetings_booked: bigint }>
    >(
      `WITH meeting_hits AS (
        SELECT DISTINCT l.id AS lead_id, ${niche.keySql} AS key, ${niche.labelSql} AS label
        FROM lead_stage_history h
        INNER JOIN leads l ON l.id = h.lead_id
        INNER JOIN pipeline_stages ps ON ps.id = h.to_stage_id
        WHERE h.changed_at >= $1 AND h.changed_at < $2
          AND ps.name = '${MEETING_BOOKED}'
          ${meetingFilters.sql}
        UNION
        SELECT DISTINCT l.id AS lead_id, ${niche.keySql} AS key, ${niche.labelSql} AS label
        FROM activities a
        INNER JOIN leads l ON l.id = a.lead_id
        WHERE a.created_at >= $1 AND a.created_at < $2
          AND a.outcome = 'meeting_set'
          ${meetingFilters.sql}
      )
      SELECT key, MIN(label) AS label, COUNT(DISTINCT lead_id)::bigint AS meetings_booked
      FROM meeting_hits
      GROUP BY key`,
      window.start,
      window.endExclusive,
      ...meetingFilters.params,
    ),
    prisma.$queryRawUnsafe<
      Array<{ key: string; label: string; proposals_sent: bigint }>
    >(
      `SELECT ${niche.keySql} AS key, MIN(${niche.labelSql}) AS label,
        COUNT(*)::bigint AS proposals_sent
      FROM leads l
      WHERE l.proposal_sent_date >= $1 AND l.proposal_sent_date < $2
        ${proposalFilters.sql}
      GROUP BY ${niche.keySql}`,
      window.start,
      window.endExclusive,
      ...proposalFilters.params,
    ),
  ]);

  const rows = new Map<
    string,
    {
      key: string;
      label: string;
      totalCalls: number;
      answered: number;
      unanswered: number;
      meetingsBooked: number;
      proposalsSent: number;
    }
  >();
  const ensure = (key: string, label: string) => {
    let row = rows.get(key);
    if (!row) {
      row = {
        key,
        label,
        totalCalls: 0,
        answered: 0,
        unanswered: 0,
        meetingsBooked: 0,
        proposalsSent: 0,
      };
      rows.set(key, row);
    }
    return row;
  };

  for (const row of nicheRows) ensure(row.key, row.label);
  for (const row of callRows) {
    const target = ensure(row.key, row.label);
    target.totalCalls = Number(row.total_calls);
    target.answered = Number(row.answered);
    target.unanswered = Number(row.unanswered);
  }
  for (const row of meetingRows) {
    ensure(row.key, row.label).meetingsBooked = Number(row.meetings_booked);
  }
  for (const row of proposalRows) {
    ensure(row.key, row.label).proposalsSent = Number(row.proposals_sent);
  }

  const compared = [...rows.values()].map((row) => ({
    ...row,
    answerRate: pct(row.answered, row.totalCalls),
    meetingRate: pct(row.meetingsBooked, row.totalCalls),
    rankable: row.totalCalls >= 10,
    isBest: false,
  }));
  const best = compared
    .filter((row) => row.rankable)
    .sort((a, b) => b.answerRate - a.answerRate || a.label.localeCompare(b.label))[0];
  if (best) {
    const bestRow = compared.find((row) => row.key === best.key);
    if (bestRow) bestRow.isBest = true;
  }

  return compared.sort(
    (a, b) =>
      Number(b.rankable) - Number(a.rankable) ||
      b.answerRate - a.answerRate ||
      a.label.localeCompare(b.label),
  );
}

async function loadMeta() {
  const [stages, assignees, nicheRows, sources] = await Promise.all([
    prisma.pipelineStage.findMany({
      where: { isActive: true },
      orderBy: { position: "asc" },
      select: { id: true, name: true },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.lead.findMany({
      where: { niche: { not: null } },
      distinct: ["niche"],
      select: { niche: true },
      orderBy: { niche: "asc" },
    }),
    prisma.leadSource.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const nicheMap = new Map<string, string>();
  for (const row of nicheRows) {
    const key = nicheKey(row.niche);
    if (!nicheMap.has(key)) nicheMap.set(key, nicheLabel(row.niche));
  }

  return {
    stages,
    assignees,
    niches: [...nicheMap.entries()].map(([key, label]) => ({ key, label })),
    sources,
    priorities: Object.entries(PRIORITY_LABELS).map(([key, label]) => ({ key, label })),
  };
}

export async function computeReportSummary(filters: ReportFilters, period: ReportPeriod) {
  const current = { start: period.start, endExclusive: period.endExclusive };
  const previous = {
    start: period.previous.start,
    endExclusive: period.previous.endExclusive,
  };

  const [
    callsNow,
    callsPrev,
    outcomesNow,
    outcomesPrev,
    perUser,
    newLeadsNow,
    newLeadsPrev,
    neverCalled,
    proposalsNow,
    proposalsPrev,
    portfoliosNow,
    portfoliosPrev,
    meetingsNow,
    meetingsPrev,
    wonNow,
    wonPrev,
    lostNow,
    lostPrev,
    deadNow,
    deadPrev,
    movement,
    snapshot,
    followUps,
    followLists,
    reengage,
    avgAttempts,
    deadAttempts,
    trend,
    weekdays,
    breakdown,
    meta,
    nicheRows,
  ] = await Promise.all([
    callStats(filters, current),
    callStats(filters, previous),
    outcomeBreakdown(filters, current),
    outcomeBreakdown(filters, previous),
    callsPerUser(filters, current),
    countLeadsCreated(filters, current),
    countLeadsCreated(filters, previous),
    countNeverCalled(filters),
    countProposalsSent(filters, current),
    countProposalsSent(filters, previous),
    countDistinctOutcome(filters, current, "portfolio_sent"),
    countDistinctOutcome(filters, previous, "portfolio_sent"),
    meetingsBooked(filters, current),
    meetingsBooked(filters, previous),
    stageEnterCount(filters, current, CLOSED_WON),
    stageEnterCount(filters, previous, CLOSED_WON),
    stageEnterCount(filters, current, CLOSED_LOST),
    stageEnterCount(filters, previous, CLOSED_LOST),
    stageEnterCount(filters, current, DEAD_LEAD),
    stageEnterCount(filters, previous, DEAD_LEAD),
    stageMovement(filters, current),
    stageSnapshot(filters),
    followUpMetrics(filters, period),
    followUpLists(filters, period),
    reengagement(filters, current),
    avgAttemptsToFirstAnswer(filters, current),
    deadWithAttempts(filters, current),
    trendSeries(filters, period),
    period.type === "weekly" || period.type === "monthly"
      ? weekdayReport(filters, period)
      : Promise.resolve([]),
    breakdownTable(filters, current),
    loadMeta(),
    period.type === "weekly" || period.type === "monthly"
      ? nicheComparison(filters, current)
      : Promise.resolve([]),
  ]);

  const winRate = pct(wonNow, wonNow + lostNow);

  const nowByOutcome = new Map(outcomesNow.map((o) => [o.outcome, o.count]));
  const prevByOutcome = new Map(outcomesPrev.map((o) => [o.outcome, o.count]));
  const extraOutcomes = [
    ...new Set([
      ...outcomesNow.map((o) => o.outcome),
      ...outcomesPrev.map((o) => o.outcome),
    ]),
  ].filter((o) => !(CALL_OUTCOMES as readonly string[]).includes(o));
  const outcomes = [...CALL_OUTCOMES, ...extraOutcomes].map((outcome) => {
    const count = nowByOutcome.get(outcome) ?? 0;
    const previousCount = prevByOutcome.get(outcome) ?? 0;
    return {
      outcome,
      label: OUTCOME_LABELS[outcome] ?? outcome,
      count,
      previous: previousCount,
      changePct: deltaPct(count, previousCount),
      sharePct: pct(count, callsNow.total),
    };
  });

  return {
    period: {
      type: period.type,
      label: period.label,
      startDate: period.startDate,
      endDate: period.endDate,
      inProgress: period.inProgress,
      previousLabel: period.previous.label,
    },
    historyNotice: formatHistoryGoLiveNotice(),
    historyGoLive: historyGoLiveYmd(),
    summary: {
      totalCalls: card(callsNow.total, callsPrev.total),
      answered: card(callsNow.answered, callsPrev.answered),
      unanswered: card(callsNow.unanswered, callsPrev.unanswered),
      answerRate: card(
        pct(callsNow.answered, callsNow.total),
        pct(callsPrev.answered, callsPrev.total),
      ),
      meetingsBooked: card(meetingsNow, meetingsPrev),
      proposalsSent: card(proposalsNow, proposalsPrev),
      portfoliosSent: card(portfoliosNow, portfoliosPrev),
      closedWon: card(wonNow, wonPrev),
      closedLost: card(lostNow, lostPrev),
      dead: card(deadNow, deadPrev),
      newLeads: card(newLeadsNow, newLeadsPrev),
      leadsContacted: card(callsNow.leadsContacted, callsPrev.leadsContacted),
      neverCalled: { value: neverCalled, previous: null as number | null, changePct: null as number | null },
      winRate: {
        value: winRate,
        previous: pct(wonPrev, wonPrev + lostPrev),
        changePct: deltaPct(winRate, pct(wonPrev, wonPrev + lostPrev)),
      },
    },
    breakdown,
    nicheComparison: nicheRows,
    trend,
    weekdays,
    outcomes,
    callsPerUser: perUser,
    stageMovement: movement,
    stageSnapshot: snapshot,
    followUps: {
      ...followUps,
      lists: followLists,
      reengagement: reengage,
      avgAttemptsToFirstAnswer: avgAttempts,
      deadLeads: deadAttempts,
    },
    meta,
    empty:
      callsNow.total === 0 &&
      newLeadsNow === 0 &&
      meetingsNow === 0 &&
      proposalsNow === 0 &&
      wonNow === 0,
  };
}

function applyGroupToLeadWhere(
  leadWhere: Prisma.LeadWhereInput,
  filters: ReportFilters,
  groupKey?: string | null,
  groupKey2?: string | null,
  groupBy: ReportGroupBy = filters.groupBy,
) {
  const applyOne = (by: ReportGroupBy, key: string): Prisma.LeadWhereInput | null => {
    if (by === "niche") return null;
    if (by === "temperature") {
      return key === "unset"
        ? { priority: null }
        : { priority: key as "hot" | "warm" | "cold" };
    }
    return { stageId: key };
  };

  const extras: Prisma.LeadWhereInput[] = [];
  if (groupKey) {
    const group = applyOne(groupBy, groupKey);
    if (group) extras.push(group);
  }
  if (groupKey2 && filters.groupBy2) {
    const group = applyOne(filters.groupBy2, groupKey2);
    if (group) extras.push(group);
  }
  if (extras.length === 0) return leadWhere;
  return { AND: [leadWhere, ...extras] };
}

async function normalizedNicheLeadIds(
  filters: ReportFilters,
  groupKeys: string[],
): Promise<string[]> {
  const params: unknown[] = [];
  const clauses = groupKeys.map((key) => {
    if (key === "__none__") return "(l.niche IS NULL OR trim(l.niche) = '')";
    params.push(key.trim().toLowerCase());
    return `lower(trim(coalesce(l.niche, ''))) = $${params.length}::text`;
  });
  const leadFilters = buildLeadFilterSql(filters, "l", params.length + 1);
  const rows = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
    `SELECT l.id FROM leads l WHERE 1=1
      ${clauses.map((clause) => `AND ${clause}`).join("\n")}
      ${leadFilters.sql}`,
    ...params,
    ...leadFilters.params,
  );
  return rows.map((row) => row.id);
}

export async function resolveDrillLeadIds(
  filters: ReportFilters,
  period: ReportPeriod,
  metric: ReportMetricKey,
  opts: {
    groupBy?: ReportGroupBy;
    groupKey?: string | null;
    groupKey2?: string | null;
    outcome?: string | null;
    bucketType?: string | null;
    bucketKey?: string | null;
  },
): Promise<string[]> {
  const hasBucket = opts.bucketType != null || opts.bucketKey != null;
  if (hasBucket && (!opts.bucketType || !opts.bucketKey)) return [];
  const window = hasBucket
    ? reportTrendBucketWindow(period, opts.bucketType!, opts.bucketKey!)
    : { start: period.start, endExclusive: period.endExclusive };
  if (!window) return [];

  const groupBy = opts.groupBy ?? filters.groupBy;
  const nicheGroupKeys: string[] = [];
  if (opts.groupKey && groupBy === "niche") nicheGroupKeys.push(opts.groupKey);
  if (opts.groupKey2 && filters.groupBy2 === "niche") nicheGroupKeys.push(opts.groupKey2);
  const filterHasNiche =
    filters.niches.length > 0 || filters.includeNoNiche || nicheGroupKeys.length > 0;
  const nonNicheFilters = filterHasNiche
    ? { ...filters, niches: [], includeNoNiche: false }
    : filters;
  const leadWhere = applyGroupToLeadWhere(
    leadFilterWhere(nonNicheFilters),
    filters,
    opts.groupKey,
    opts.groupKey2,
    groupBy,
  );
  if (filterHasNiche) {
    const nicheLeadIds = await normalizedNicheLeadIds(filters, nicheGroupKeys);
    if (nicheLeadIds.length === 0) return [];
    leadWhere.AND = [
      ...(Array.isArray(leadWhere.AND) ? leadWhere.AND : leadWhere.AND ? [leadWhere.AND] : []),
      { id: { in: nicheLeadIds } },
    ];
  }

  switch (metric) {
    case "new_leads": {
      const leads = await prisma.lead.findMany({
        where: { ...leadWhere, createdAt: { gte: window.start, lt: window.endExclusive } },
        select: { id: true },
      });
      return leads.map((l) => l.id);
    }
    case "never_called": {
      const leads = await prisma.lead.findMany({
        where: {
          ...leadWhere,
          activities: { none: { outcome: { notIn: [...NON_CALL_OUTCOMES] } } },
        },
        select: { id: true },
      });
      return leads.map((l) => l.id);
    }
    case "proposals_sent": {
      const leads = await prisma.lead.findMany({
        where: {
          ...leadWhere,
          proposalSentDate: { gte: window.start, lt: window.endExclusive },
        },
        select: { id: true },
      });
      return leads.map((l) => l.id);
    }
    case "portfolios_sent":
    case "outcome":
    case "total_calls":
    case "answered":
    case "unanswered":
    case "leads_contacted": {
      const outcomeFilter =
        metric === "answered"
          ? { notIn: [...NON_CALL_OUTCOMES, UNANSWERED_OUTCOME] as string[] }
          : metric === "unanswered"
            ? UNANSWERED_OUTCOME
            : metric === "portfolios_sent"
              ? "portfolio_sent"
              : metric === "outcome" && opts.outcome
                ? opts.outcome
                : { notIn: [...NON_CALL_OUTCOMES] as string[] };
      const activities = await prisma.activity.findMany({
        where: {
          createdAt: { gte: window.start, lt: window.endExclusive },
          outcome: outcomeFilter,
          lead: leadWhere,
        },
        select: { leadId: true },
        distinct: ["leadId"],
      });
      return activities.map((a) => a.leadId);
    }
    case "meetings_booked": {
      const [stageHits, callHits] = await Promise.all([
        prisma.leadStageHistory.findMany({
          where: {
            changedAt: { gte: window.start, lt: window.endExclusive },
            toStage: { name: MEETING_BOOKED },
            lead: leadWhere,
          },
          select: { leadId: true },
          distinct: ["leadId"],
        }),
        prisma.activity.findMany({
          where: {
            createdAt: { gte: window.start, lt: window.endExclusive },
            outcome: "meeting_set",
            lead: leadWhere,
          },
          select: { leadId: true },
          distinct: ["leadId"],
        }),
      ]);
      return [...new Set([...stageHits, ...callHits].map((r) => r.leadId))];
    }
    case "closed_won":
    case "closed_lost":
    case "dead": {
      const name =
        metric === "closed_won" ? CLOSED_WON : metric === "closed_lost" ? CLOSED_LOST : DEAD_LEAD;
      const hits = await prisma.leadStageHistory.findMany({
        where: {
          changedAt: { gte: window.start, lt: window.endExclusive },
          toStage: { name },
          lead: leadWhere,
        },
        select: { leadId: true },
        distinct: ["leadId"],
      });
      return hits.map((h) => h.leadId);
    }
    case "followups_due":
    case "followups_completed":
    case "followups_missed": {
      const fus = await prisma.leadFollowUp.findMany({
        where: {
          scheduledFor: { gte: window.start, lt: window.endExclusive },
          lead: leadWhere,
          ...(metric === "followups_completed" ? { completedAt: { not: null } } : {}),
          ...(metric === "followups_missed"
            ? { completedAt: null, scheduledFor: { lt: new Date() } }
            : {}),
        },
        select: { leadId: true },
        distinct: ["leadId"],
      });
      return fus.map((f) => f.leadId);
    }
    case "reengaged": {
      const lf = buildLeadFilterSql(filters, "l", 5);
      const rows = await prisma.$queryRawUnsafe<Array<{ lead_id: string }>>(
        `WITH prior_unanswered AS (
          SELECT DISTINCT a.lead_id
          FROM activities a
          INNER JOIN leads l ON l.id = a.lead_id
          WHERE a.created_at < $1 AND a.outcome = '${UNANSWERED_OUTCOME}'
            ${lf.sql}
          UNION
          SELECT DISTINCT l.id
          FROM leads l
          INNER JOIN pipeline_stages ps ON ps.id = l.stage_id
          WHERE ps.name = '${TRY_AGAIN}'
            ${lf.sql}
        ),
        answered_in_period AS (
          SELECT DISTINCT a.lead_id
          FROM activities a
          INNER JOIN leads l ON l.id = a.lead_id
          WHERE a.created_at >= $1 AND a.created_at < $2
            AND a.outcome <> $3
            AND a.outcome <> ALL($4::text[])
            ${lf.sql}
        )
        SELECT p.lead_id FROM prior_unanswered p
        INNER JOIN answered_in_period a ON a.lead_id = p.lead_id`,
        window.start,
        window.endExclusive,
        UNANSWERED_OUTCOME,
        [...NON_CALL_OUTCOMES],
        ...lf.params,
      );
      return rows.map((r) => r.lead_id);
    }
    default:
      return [];
  }
}

export async function fetchDrillLeads(
  leadIds: string[],
  page: number,
  pageSize: number,
  q?: string,
) {
  if (leadIds.length === 0) {
    return { total: 0, page, pageSize, leads: [] as Array<Record<string, unknown>> };
  }

  const where: Prisma.LeadWhereInput = { id: { in: leadIds } };
  if (q?.trim()) {
    const term = q.trim();
    where.AND = [
      {
        OR: [
          { company: { contains: term, mode: "insensitive" } },
          { contact: { contains: term, mode: "insensitive" } },
          { phone: { contains: term, mode: "insensitive" } },
          { niche: { contains: term, mode: "insensitive" } },
        ],
      },
    ];
  }

  const [total, leads] = await Promise.all([
    prisma.lead.count({ where }),
    prisma.lead.findMany({
      where,
      orderBy: { company: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        company: true,
        niche: true,
        contact: true,
        phone: true,
        priority: true,
        followUpDate: true,
        followUpTime: true,
        stageChangedAt: true,
        lastActivityAt: true,
        createdAt: true,
        stage: { select: { name: true, color: true } },
        assignee: { select: { name: true } },
        source: { select: { name: true } },
        _count: {
          select: { activities: { where: { outcome: { not: CLOSED_LOST_OUTCOME } } } },
        },
        activities: {
          where: { outcome: { notIn: [...NON_CALL_OUTCOMES] } },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { outcome: true, createdAt: true },
        },
      },
    }),
  ]);

  const now = Date.now();
  return {
    total,
    page,
    pageSize,
    leads: leads.map((lead) => {
      const daysInStage = Math.max(
        0,
        Math.floor((now - (lead.stageChangedAt ?? lead.createdAt).getTime()) / 86_400_000),
      );
      const last = lead.activities[0];
      return {
        id: lead.id,
        priority: lead.priority,
        company: lead.company,
        niche: lead.niche ?? "",
        source: lead.source?.name ?? "",
        contact: lead.contact ?? "",
        phone: lead.phone ?? "",
        stage: lead.stage.name,
        stageColor: lead.stage.color,
        followUpDate: lead.followUpDate ? toYmd(lead.followUpDate) : "",
        followUpTime: lead.followUpTime
          ? `${String(lead.followUpTime.getUTCHours()).padStart(2, "0")}:${String(lead.followUpTime.getUTCMinutes()).padStart(2, "0")}`
          : "",
        daysInStage,
        callsMade: lead._count.activities,
        assignee: lead.assignee.name,
        lastOutcome: last?.outcome ?? null,
        lastOutcomeLabel: last ? (OUTCOME_LABELS[last.outcome] ?? last.outcome) : null,
        lastContacted: last?.createdAt.toISOString() ?? null,
        neverCalled: lead._count.activities === 0,
      };
    }),
  };
}
