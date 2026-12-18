import React from "react";
import fs from "fs";
import path from "path";
import { Document, Page, Text, View, Image, StyleSheet } from "@react-pdf/renderer";

type MetricCard = { value: number; previous: number | null; changePct: number | null };

export type ReportPdfData = {
  period: {
    type: "daily" | "weekly" | "monthly" | "custom";
    label: string;
    inProgress: boolean;
    previousLabel: string;
  };
  historyNotice: string;
  generatedAt: string;
  filterSummary: string;
  summary: Record<string, MetricCard>;
  breakdown: {
    rows: Array<{
      label: string;
      label2: string | null;
      totalCalls: number;
      answered: number;
      unanswered: number;
      answerRate: number;
      meetingsBooked: number;
      proposalsSent: number;
      portfoliosSent: number;
      closedWon: number;
      closedLost: number;
      dead: number;
    }>;
    total: {
      totalCalls: number;
      answered: number;
      unanswered: number;
      answerRate: number;
      meetingsBooked: number;
      proposalsSent: number;
      portfoliosSent: number;
      closedWon: number;
      closedLost: number;
      dead: number;
    };
  };
  callsPerUser: Array<{ name: string; total: number; answered: number }>;
  followUps: {
    due: number;
    completed: number;
    missed: number;
    completionRate: number;
    reengagement: { previouslyUnanswered: number; reengaged: number; rate: number };
    avgAttemptsToFirstAnswer: number | null;
  };
  weekdays: Array<{
    key: number;
    label: string;
    totalCalls: number;
    answered: number;
    unanswered: number;
    answerRate: number;
    meetingsSet: number;
    followUpsDue: number;
    followUpsCompleted: number;
    followUpsMissed: number;
    followUpCompletionRate: number;
  }>;
  nicheComparison: Array<{
    key: string;
    label: string;
    totalCalls: number;
    answered: number;
    unanswered: number;
    answerRate: number;
    meetingsBooked: number;
    meetingRate: number;
    proposalsSent: number;
    rankable: boolean;
    isBest: boolean;
  }>;
  stageMovement: Array<{ stageName: string; count: number }>;
  trend: {
    bucket: string;
    points: Array<{
      key: string;
      label: string;
      answered: number;
      unanswered: number;
      answerRate: number;
    }>;
  };
  outcomes: Array<{
    outcome: string;
    label: string;
    count: number;
    sharePct: number;
  }>;
  groupByLabel: string;
  hasGroupBy2: boolean;
};

const FOCUS: Record<ReportPdfData["period"]["type"], string> = {
  daily: "Daily niche comparison — which niches answered, booked, and converted today",
  weekly: "Weekly niche comparison — call volume, answer rate, meetings, and proposals by niche",
  monthly: "Monthly niche comparison — pipeline results and conversion strength by niche",
  custom: "Niche-focused custom report — compare activity and conversion across niches",
};

const PERIOD_TITLE: Record<ReportPdfData["period"]["type"], string> = {
  daily: "Daily Report",
  weekly: "Weekly Report",
  monthly: "Monthly Report",
  custom: "Custom Report",
};

const C = {
  brand: "#0E7A70",
  brandDark: "#0A5C55",
  brandSoft: "#E6F4F2",
  ink: "#111827",
  muted: "#6B7280",
  soft: "#9CA3AF",
  border: "#E5E7EB",
  strip: "#F3F4F6",
  white: "#FFFFFF",
  green: "#16A34A",
  greenSoft: "#DCFCE7",
  amber: "#D97706",
  amberSoft: "#FEF3C7",
  red: "#DC2626",
  redSoft: "#FEE2E2",
  indigo: "#4F46E5",
  indigoSoft: "#EEF2FF",
};

const OUTCOME_COLORS: Record<string, string> = {
  answered: C.green,
  no_answer: C.amber,
  try_again: "#EA580C",
  callback_requested: C.indigo,
  proposal_discussed: "#0891B2",
  meeting_set: "#CA8A04",
  portfolio_sent: "#7C3AED",
};

const LOGO_SRC = `data:image/jpeg;base64,${fs
  .readFileSync(path.join(process.cwd(), "public/branding/doclink-logo.jpg"))
  .toString("base64")}`;

const styles = StyleSheet.create({
  page: {
    paddingTop: 78,
    paddingBottom: 52,
    paddingHorizontal: 32,
    fontSize: 9,
    color: C.ink,
    fontFamily: "Helvetica",
    backgroundColor: C.white,
  },
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 14,
    paddingBottom: 10,
    paddingHorizontal: 32,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.white,
  },
  headerAccent: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: C.brand,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  logo: {
    width: 36,
    height: 36,
    objectFit: "contain",
    marginRight: 10,
  },
  headerTitles: {
    flex: 1,
  },
  headerBrand: {
    fontSize: 8,
    color: C.brand,
    fontFamily: "Helvetica-Bold",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 1,
  },
  headerTitle: {
    fontSize: 12,
    fontFamily: "Helvetica-Bold",
    color: C.ink,
  },
  headerMeta: {
    fontSize: 7.5,
    color: C.muted,
    marginTop: 1,
  },
  badge: {
    backgroundColor: C.brandSoft,
    borderRadius: 3,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  badgeText: {
    fontSize: 8,
    color: C.brandDark,
    fontFamily: "Helvetica-Bold",
  },
  footer: {
    position: "absolute",
    bottom: 18,
    left: 32,
    right: 32,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 7,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerText: {
    fontSize: 7,
    color: C.soft,
    maxWidth: "78%",
  },
  footerPage: {
    fontSize: 7,
    color: C.muted,
    fontFamily: "Helvetica-Bold",
  },
  hero: {
    backgroundColor: C.brandSoft,
    borderRadius: 6,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#CDE8E4",
  },
  heroTitle: {
    fontSize: 14,
    fontFamily: "Helvetica-Bold",
    color: C.brandDark,
    marginBottom: 3,
  },
  heroLine: {
    fontSize: 8.5,
    color: C.muted,
    marginBottom: 2,
    lineHeight: 1.35,
  },
  section: {
    marginBottom: 12,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 7,
  },
  sectionBar: {
    width: 3,
    height: 11,
    backgroundColor: C.brand,
    marginRight: 6,
    borderRadius: 1,
  },
  sectionTitle: {
    fontSize: 10,
    fontFamily: "Helvetica-Bold",
    color: C.ink,
    textTransform: "uppercase",
    letterSpacing: 0.35,
  },
  sectionHint: {
    fontSize: 7.5,
    color: C.muted,
    marginBottom: 6,
  },
  insight: {
    backgroundColor: "#FFFBEB",
    borderLeftWidth: 3,
    borderLeftColor: C.amber,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginBottom: 8,
  },
  insightText: {
    fontSize: 8,
    color: C.ink,
    lineHeight: 1.35,
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -3,
  },
  kpiCard: {
    width: "25%",
    padding: 3,
  },
  kpiInner: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 5,
    paddingVertical: 8,
    paddingHorizontal: 8,
    backgroundColor: C.white,
    minHeight: 48,
  },
  kpiLabel: {
    fontSize: 7.5,
    color: C.muted,
    marginBottom: 4,
  },
  kpiValue: {
    fontSize: 15,
    fontFamily: "Helvetica-Bold",
    color: C.ink,
  },
  nicheHighlightRow: {
    flexDirection: "row",
    marginBottom: 8,
  },
  nicheHighlight: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 5,
    paddingVertical: 8,
    paddingHorizontal: 9,
    marginRight: 6,
    backgroundColor: C.brandSoft,
  },
  nicheHighlightLast: {
    marginRight: 0,
  },
  nicheHighlightLabel: {
    fontSize: 7,
    color: C.brandDark,
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    letterSpacing: 0.3,
    marginBottom: 3,
  },
  nicheHighlightName: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: C.ink,
    marginBottom: 2,
  },
  nicheHighlightMeta: {
    fontSize: 7.5,
    color: C.muted,
    lineHeight: 1.3,
  },
  nicheBestRow: {
    backgroundColor: C.brandSoft,
  },
  twoCol: {
    flexDirection: "row",
    gap: 10,
  },
  col: {
    flex: 1,
  },
  panel: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 5,
    padding: 9,
    backgroundColor: C.white,
  },
  panelTitle: {
    fontSize: 9,
    fontFamily: "Helvetica-Bold",
    color: C.ink,
    marginBottom: 6,
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 6,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: 10,
    marginBottom: 2,
  },
  legendSwatch: {
    width: 7,
    height: 7,
    borderRadius: 1,
    marginRight: 4,
  },
  legendText: {
    fontSize: 7,
    color: C.muted,
  },
  chartRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
    minHeight: 11,
  },
  chartLabel: {
    width: 62,
    fontSize: 7,
    color: C.ink,
  },
  chartLabelWide: {
    width: 100,
    fontSize: 7,
    color: C.ink,
  },
  chartTrack: {
    flex: 1,
    height: 9,
    flexDirection: "row",
    backgroundColor: C.strip,
    borderRadius: 2,
    overflow: "hidden",
  },
  chartBar: {
    height: 9,
  },
  chartValue: {
    width: 108,
    fontSize: 7,
    color: C.muted,
    textAlign: "right",
  },
  columnChart: {
    flexDirection: "row",
    alignItems: "flex-end",
    height: 92,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    paddingTop: 4,
  },
  columnSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    paddingHorizontal: 1,
  },
  columnStack: {
    width: "72%",
    flexDirection: "column-reverse",
    alignItems: "stretch",
    minHeight: 2,
  },
  columnLabel: {
    fontSize: 5.5,
    color: C.soft,
    marginTop: 3,
    textAlign: "center",
  },
  table: {
    width: "100%",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 4,
    overflow: "hidden",
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: C.brandSoft,
    paddingVertical: 5,
    paddingHorizontal: 5,
  },
  tableRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingVertical: 4,
    paddingHorizontal: 5,
  },
  tableRowAlt: {
    backgroundColor: "#FAFAFA",
  },
  tableTotal: {
    backgroundColor: C.strip,
  },
  th: {
    fontSize: 7,
    fontFamily: "Helvetica-Bold",
    color: C.brandDark,
  },
  td: {
    fontSize: 7.5,
    color: C.ink,
  },
  tdMuted: {
    fontSize: 7.5,
    color: C.muted,
  },
  metricStrip: {
    flexDirection: "row",
    marginBottom: 10,
  },
  metricChip: {
    flex: 1,
    marginRight: 6,
    borderRadius: 5,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  metricChipLast: {
    marginRight: 0,
  },
  metricChipLabel: {
    fontSize: 7,
    color: C.muted,
    marginBottom: 2,
  },
  metricChipValue: {
    fontSize: 13,
    fontFamily: "Helvetica-Bold",
    color: C.ink,
  },
  empty: {
    fontSize: 8,
    color: C.muted,
    fontStyle: "italic",
  },
});

function formatRate(value: number): string {
  return `${Math.round(value)}%`;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section} wrap={false}>
      <View style={styles.sectionHead}>
        <View style={styles.sectionBar} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {hint ? <Text style={styles.sectionHint}>{hint}</Text> : null}
      {children}
    </View>
  );
}

function Legend({ items }: { items: Array<{ label: string; color: string }> }) {
  return (
    <View style={styles.legend}>
      {items.map((item) => (
        <View key={item.label} style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: item.color }]} />
          <Text style={styles.legendText}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

function Kpi({
  label,
  card,
  asPercent,
}: {
  label: string;
  card: MetricCard;
  asPercent?: boolean;
}) {
  return (
    <View style={styles.kpiCard}>
      <View style={styles.kpiInner}>
        <Text style={styles.kpiLabel}>{label}</Text>
        <Text style={styles.kpiValue}>{asPercent ? formatRate(card.value) : card.value}</Text>
      </View>
    </View>
  );
}

function MetricChips({
  items,
}: {
  items: Array<{ label: string; value: string | number; bg: string }>;
}) {
  return (
    <View style={styles.metricStrip}>
      {items.map((item, index) => (
        <View
          key={item.label}
          style={[
            styles.metricChip,
            { backgroundColor: item.bg },
            ...(index === items.length - 1 ? [styles.metricChipLast] : []),
          ]}
        >
          <Text style={styles.metricChipLabel}>{item.label}</Text>
          <Text style={styles.metricChipValue}>{item.value}</Text>
        </View>
      ))}
    </View>
  );
}

function HorizontalBars({
  rows,
  labelWidth = "narrow",
}: {
  rows: Array<{ key: string; label: string; segments: Array<{ value: number; color: string }>; valueText: string }>;
  labelWidth?: "narrow" | "wide";
}) {
  const max = Math.max(1, ...rows.map((row) => row.segments.reduce((sum, s) => sum + s.value, 0)));
  return (
    <View>
      {rows.map((row) => (
        <View key={row.key} style={styles.chartRow}>
          <Text style={labelWidth === "wide" ? styles.chartLabelWide : styles.chartLabel}>{row.label}</Text>
          <View style={styles.chartTrack}>
            {row.segments.map((seg, index) =>
              seg.value > 0 ? (
                <View
                  key={`${row.key}-${index}`}
                  style={[
                    styles.chartBar,
                    { width: `${(seg.value / max) * 100}%`, backgroundColor: seg.color },
                  ]}
                />
              ) : null,
            )}
          </View>
          <Text style={styles.chartValue}>{row.valueText}</Text>
        </View>
      ))}
    </View>
  );
}

function TrendColumns({
  points,
}: {
  points: ReportPdfData["trend"]["points"];
}) {
  if (points.length === 0) {
    return <Text style={styles.empty}>No call activity in this period.</Text>;
  }
  const max = Math.max(1, ...points.map((p) => p.answered + p.unanswered));
  const visible = points.length > 24 ? points.filter((_, i) => i % 2 === 0) : points;
  return (
    <View>
      <Legend
        items={[
          { label: "Answered", color: C.green },
          { label: "Unanswered", color: C.amber },
        ]}
      />
      <View style={styles.columnChart}>
        {visible.map((point) => {
          const total = point.answered + point.unanswered;
          const height = Math.max(2, (total / max) * 78);
          const ansH = total > 0 ? (point.answered / total) * height : 0;
          const unH = total > 0 ? (point.unanswered / total) * height : 0;
          return (
            <View key={point.key} style={styles.columnSlot}>
              <View style={[styles.columnStack, { height }]}>
                {unH > 0 ? <View style={{ height: unH, backgroundColor: C.amber }} /> : null}
                {ansH > 0 ? <View style={{ height: ansH, backgroundColor: C.green }} /> : null}
              </View>
              <Text style={styles.columnLabel}>{point.label}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function OutcomeBars({ outcomes }: { outcomes: ReportPdfData["outcomes"] }) {
  const rows = outcomes.filter((o) => o.count > 0);
  if (rows.length === 0) {
    return <Text style={styles.empty}>No call outcomes logged.</Text>;
  }
  const max = Math.max(1, ...rows.map((o) => o.count));
  return (
    <View>
      {rows.map((row) => (
        <View key={row.outcome} style={styles.chartRow}>
          <Text style={styles.chartLabelWide}>{row.label}</Text>
          <View style={styles.chartTrack}>
            <View
              style={[
                styles.chartBar,
                {
                  width: `${(row.count / max) * 100}%`,
                  backgroundColor: OUTCOME_COLORS[row.outcome] ?? C.brand,
                },
              ]}
            />
          </View>
          <Text style={styles.chartValue}>
            {row.count} · {Math.round(row.sharePct)}%
          </Text>
        </View>
      ))}
    </View>
  );
}

function CallsPerUserChart({ rows }: { rows: ReportPdfData["callsPerUser"] }) {
  if (rows.length === 0) {
    return <Text style={styles.empty}>No calls attributed to users.</Text>;
  }
  return (
    <HorizontalBars
      labelWidth="wide"
      rows={rows.slice(0, 12).map((u) => ({
        key: u.name,
        label: u.name,
        segments: [
          { value: u.answered, color: C.green },
          { value: Math.max(0, u.total - u.answered), color: C.amber },
        ],
        valueText: `${u.total} calls · ${u.answered} ans`,
      }))}
    />
  );
}

function WeekdayCallChart({ rows }: { rows: ReportPdfData["weekdays"] }) {
  const active = rows.filter((r) => r.totalCalls > 0 || r.followUpsDue > 0);
  if (active.length === 0) {
    return <Text style={styles.empty}>No weekday activity in this period.</Text>;
  }
  const busiest = [...rows].sort((a, b) => b.totalCalls - a.totalCalls)[0];
  return (
    <View>
      {busiest && busiest.totalCalls > 0 ? (
        <View style={styles.insight}>
          <Text style={styles.insightText}>
            Busiest weekday: {busiest.label} with {busiest.totalCalls} calls
            ({busiest.answered} answered, {busiest.meetingsSet} meetings).
          </Text>
        </View>
      ) : null}
      <Legend
        items={[
          { label: "Answered", color: C.green },
          { label: "Unanswered", color: C.amber },
        ]}
      />
      <HorizontalBars
        rows={rows.map((row) => ({
          key: String(row.key),
          label: row.label,
          segments: [
            { value: row.answered, color: C.green },
            { value: row.unanswered, color: C.amber },
          ],
          valueText: `${row.totalCalls} · ${formatRate(row.answerRate)} ans`,
        }))}
      />
    </View>
  );
}

function WeekdayFollowUpChart({ rows }: { rows: ReportPdfData["weekdays"] }) {
  const max = Math.max(1, ...rows.map((r) => r.followUpsDue));
  return (
    <View>
      <Legend
        items={[
          { label: "Due", color: C.indigo },
          { label: "Completed", color: C.green },
          { label: "Missed", color: C.red },
        ]}
      />
      {rows.map((row) => (
        <View key={`fu-${row.key}`} style={styles.chartRow}>
          <Text style={styles.chartLabel}>{row.label}</Text>
          <View style={{ flex: 1, flexDirection: "row" }}>
            {[
              { value: row.followUpsDue, color: C.indigo },
              { value: row.followUpsCompleted, color: C.green },
              { value: row.followUpsMissed, color: C.red },
            ].map((item, index) => (
              <View
                key={index}
                style={{
                  flex: 1,
                  height: 9,
                  backgroundColor: C.strip,
                  borderRadius: 2,
                  overflow: "hidden",
                  marginRight: index === 2 ? 0 : 3,
                }}
              >
                <View
                  style={{
                    height: 9,
                    width: `${(item.value / max) * 100}%`,
                    backgroundColor: item.color,
                  }}
                />
              </View>
            ))}
          </View>
          <Text style={[styles.chartValue, { width: 120 }]}>
            {row.followUpsDue} / {row.followUpsCompleted} / {row.followUpsMissed}
          </Text>
        </View>
      ))}
    </View>
  );
}

function NicheComparisonSection({ rows }: { rows: ReportPdfData["nicheComparison"] }) {
  const visible = rows
    .filter((r) => r.totalCalls > 0)
    .sort(
      (a, b) =>
        b.answered - a.answered ||
        b.meetingsBooked - a.meetingsBooked ||
        b.answerRate - a.answerRate ||
        a.label.localeCompare(b.label),
    );
  if (visible.length === 0) {
    return (
      <Section title="Niche comparison" hint="Primary view — compare call and conversion results by niche">
        <Text style={styles.empty}>No niche activity in this period.</Text>
      </Section>
    );
  }

  const mostAnswered = [...visible].sort((a, b) => b.answered - a.answered)[0];
  const bestAnswerRate = [...visible]
    .filter((r) => r.rankable && r.totalCalls >= 3)
    .sort((a, b) => b.answerRate - a.answerRate || b.answered - a.answered)[0] ?? mostAnswered;
  const mostMeetings = [...visible].sort((a, b) => b.meetingsBooked - a.meetingsBooked)[0];
  const chartRows = visible.slice(0, 12);

  return (
    <Section
      title="Niche comparison"
      hint="Primary focus — niches ranked by answered calls, with answer rate, meetings, and proposals side by side"
    >
      <View style={styles.nicheHighlightRow}>
        <View style={styles.nicheHighlight}>
          <Text style={styles.nicheHighlightLabel}>Most answered</Text>
          <Text style={styles.nicheHighlightName}>{mostAnswered.label}</Text>
          <Text style={styles.nicheHighlightMeta}>
            {mostAnswered.answered} answered · {mostAnswered.totalCalls} calls · {formatRate(mostAnswered.answerRate)}
          </Text>
        </View>
        <View style={styles.nicheHighlight}>
          <Text style={styles.nicheHighlightLabel}>Best answer rate</Text>
          <Text style={styles.nicheHighlightName}>{bestAnswerRate.label}</Text>
          <Text style={styles.nicheHighlightMeta}>
            {formatRate(bestAnswerRate.answerRate)} · {bestAnswerRate.answered}/{bestAnswerRate.totalCalls} answered
          </Text>
        </View>
        <View style={[styles.nicheHighlight, styles.nicheHighlightLast]}>
          <Text style={styles.nicheHighlightLabel}>Most meetings</Text>
          <Text style={styles.nicheHighlightName}>{mostMeetings.label}</Text>
          <Text style={styles.nicheHighlightMeta}>
            {mostMeetings.meetingsBooked} meetings · {mostMeetings.proposalsSent} proposals
          </Text>
        </View>
      </View>

      <View style={[styles.twoCol, { marginBottom: 8 }]}>
        <View style={styles.col}>
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>Answered calls by niche</Text>
            <Legend items={[{ label: "Answered calls", color: C.green }]} />
            <HorizontalBars
              labelWidth="wide"
              rows={chartRows.map((row) => ({
                key: `ans-${row.key}`,
                label: row.label,
                segments: [{ value: row.answered, color: C.green }],
                valueText: `${row.answered} · ${formatRate(row.answerRate)}`,
              }))}
            />
          </View>
        </View>
        <View style={styles.col}>
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>Meetings & proposals by niche</Text>
            <Legend
              items={[
                { label: "Meetings", color: C.brand },
                { label: "Proposals", color: C.indigo },
              ]}
            />
            <HorizontalBars
              labelWidth="wide"
              rows={chartRows.map((row) => ({
                key: `conv-${row.key}`,
                label: row.label,
                segments: [
                  { value: row.meetingsBooked, color: C.brand },
                  { value: row.proposalsSent, color: C.indigo },
                ],
                valueText: `${row.meetingsBooked} meet · ${row.proposalsSent} prop`,
              }))}
            />
          </View>
        </View>
      </View>

      <View style={styles.table}>
        <View style={styles.tableHeader}>
          <Text style={[styles.th, { width: "22%" }]}>Niche</Text>
          <Text style={[styles.th, { width: "11%", textAlign: "right" }]}>Calls</Text>
          <Text style={[styles.th, { width: "11%", textAlign: "right" }]}>Answered</Text>
          <Text style={[styles.th, { width: "12%", textAlign: "right" }]}>Unanswered</Text>
          <Text style={[styles.th, { width: "12%", textAlign: "right" }]}>Answer %</Text>
          <Text style={[styles.th, { width: "12%", textAlign: "right" }]}>Meetings</Text>
          <Text style={[styles.th, { width: "10%", textAlign: "right" }]}>Meet %</Text>
          <Text style={[styles.th, { width: "10%", textAlign: "right" }]}>Props</Text>
        </View>
        {visible.slice(0, 16).map((row, index) => {
          const isTop = row.key === mostAnswered.key || row.isBest;
          return (
            <View
              key={row.key}
              style={[
                styles.tableRow,
                ...(index % 2 === 1 ? [styles.tableRowAlt] : []),
                ...(isTop ? [styles.nicheBestRow] : []),
              ]}
            >
              <Text style={[styles.td, { width: "22%", fontFamily: isTop ? "Helvetica-Bold" : "Helvetica" }]}>
                {row.label}
                {row.isBest ? " ★" : ""}
              </Text>
              <Text style={[styles.td, { width: "11%", textAlign: "right" }]}>{row.totalCalls}</Text>
              <Text style={[styles.td, { width: "11%", textAlign: "right" }]}>{row.answered}</Text>
              <Text style={[styles.td, { width: "12%", textAlign: "right" }]}>{row.unanswered}</Text>
              <Text style={[styles.td, { width: "12%", textAlign: "right" }]}>{formatRate(row.answerRate)}</Text>
              <Text style={[styles.td, { width: "12%", textAlign: "right" }]}>{row.meetingsBooked}</Text>
              <Text style={[styles.td, { width: "10%", textAlign: "right" }]}>{formatRate(row.meetingRate)}</Text>
              <Text style={[styles.td, { width: "10%", textAlign: "right" }]}>{row.proposalsSent}</Text>
            </View>
          );
        })}
      </View>
    </Section>
  );
}

function StageMovementChart({ rows }: { rows: ReportPdfData["stageMovement"] }) {
  if (rows.length === 0) {
    return <Text style={styles.empty}>No stage entries recorded for this period.</Text>;
  }
  return (
    <HorizontalBars
      labelWidth="wide"
      rows={rows.slice(0, 12).map((row) => ({
        key: row.stageName,
        label: row.stageName,
        segments: [{ value: row.count, color: C.brand }],
        valueText: `${row.count} leads`,
      }))}
    />
  );
}

function BreakdownTable({ data }: { data: ReportPdfData }) {
  const colGroup = data.hasGroupBy2 ? 1.5 : 2.0;
  const colThen = data.hasGroupBy2 ? 1.2 : 0;
  const metricCols = 8;
  const metricW = (10 - colGroup - colThen) / metricCols;
  const headers = ["Calls", "Ans", "Unans", "Meet", "Prop", "Won", "Lost", "Dead"];

  return (
    <View style={styles.table}>
      <View style={styles.tableHeader}>
        <Text style={[styles.th, { width: `${colGroup * 10}%` }]}>{data.groupByLabel}</Text>
        {data.hasGroupBy2 ? (
          <Text style={[styles.th, { width: `${colThen * 10}%` }]}>Then</Text>
        ) : null}
        {headers.map((h) => (
          <Text key={h} style={[styles.th, { width: `${metricW * 10}%`, textAlign: "right" }]}>
            {h}
          </Text>
        ))}
      </View>
      {data.breakdown.rows.slice(0, 28).map((r, i) => (
        <View
          key={`${r.label}-${r.label2}-${i}`}
          style={[styles.tableRow, ...(i % 2 === 1 ? [styles.tableRowAlt] : [])]}
        >
          <Text style={[styles.td, { width: `${colGroup * 10}%` }]}>{r.label}</Text>
          {data.hasGroupBy2 ? (
            <Text style={[styles.tdMuted, { width: `${colThen * 10}%` }]}>{r.label2 || ""}</Text>
          ) : null}
          {[
            r.totalCalls,
            r.answered,
            r.unanswered,
            r.meetingsBooked,
            r.proposalsSent,
            r.closedWon,
            r.closedLost,
            r.dead,
          ].map((v, idx) => (
            <Text key={idx} style={[styles.td, { width: `${metricW * 10}%`, textAlign: "right" }]}>
              {v}
            </Text>
          ))}
        </View>
      ))}
      <View style={[styles.tableRow, styles.tableTotal]}>
        <Text style={[styles.td, { width: `${colGroup * 10}%`, fontFamily: "Helvetica-Bold" }]}>Total</Text>
        {data.hasGroupBy2 ? <Text style={[styles.td, { width: `${colThen * 10}%` }]} /> : null}
        {[
          data.breakdown.total.totalCalls,
          data.breakdown.total.answered,
          data.breakdown.total.unanswered,
          data.breakdown.total.meetingsBooked,
          data.breakdown.total.proposalsSent,
          data.breakdown.total.closedWon,
          data.breakdown.total.closedLost,
          data.breakdown.total.dead,
        ].map((v, idx) => (
          <Text
            key={idx}
            style={[styles.td, { width: `${metricW * 10}%`, textAlign: "right", fontFamily: "Helvetica-Bold" }]}
          >
            {v}
          </Text>
        ))}
      </View>
    </View>
  );
}

function ReportHeader({ data, pageLabel }: { data: ReportPdfData; pageLabel: string }) {
  return (
    <View style={styles.header} fixed>
      <View style={styles.headerAccent} />
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Image src={LOGO_SRC} style={styles.logo} />
          <View style={styles.headerTitles}>
            <Text style={styles.headerBrand}>DocLink CRM</Text>
            <Text style={styles.headerTitle}>
              {PERIOD_TITLE[data.period.type]}
              {data.period.inProgress ? " · In progress" : ""}
            </Text>
            <Text style={styles.headerMeta}>
              {data.period.label} · Compared with {data.period.previousLabel}
            </Text>
          </View>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{pageLabel}</Text>
        </View>
      </View>
    </View>
  );
}

function ReportFooter({ data }: { data: ReportPdfData }) {
  return (
    <View style={styles.footer} fixed>
      <Text style={styles.footerText}>
        Generated {data.generatedAt} (Asia/Colombo)
        {data.filterSummary ? ` · Filters: ${data.filterSummary}` : " · Filters: none"}
        {" · "}
        {data.historyNotice}
      </Text>
      <Text
        style={styles.footerPage}
        render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
      />
    </View>
  );
}

function Hero({ data }: { data: ReportPdfData }) {
  return (
    <View style={styles.hero}>
      <Text style={styles.heroTitle}>{PERIOD_TITLE[data.period.type]}</Text>
      <Text style={styles.heroLine}>{FOCUS[data.period.type]}</Text>
      <Text style={styles.heroLine}>
        Period: {data.period.label}
        {data.period.inProgress ? " (still in progress)" : ""}
      </Text>
      <Text style={styles.heroLine}>Compared with {data.period.previousLabel}</Text>
    </View>
  );
}

function FollowUpPanel({ data }: { data: ReportPdfData }) {
  const fu = data.followUps;
  return (
    <View>
      <MetricChips
        items={[
          { label: "Due", value: fu.due, bg: C.indigoSoft },
          { label: "Completed", value: fu.completed, bg: C.greenSoft },
          { label: "Missed", value: fu.missed, bg: C.redSoft },
          { label: "Completion", value: formatRate(fu.completionRate), bg: C.amberSoft },
        ]}
      />
      <Text style={styles.sectionHint}>
        Re-engaged {fu.reengagement.reengaged} of {fu.reengagement.previouslyUnanswered} previously
        unanswered · Avg attempts to first answer: {fu.avgAttemptsToFirstAnswer ?? "—"}
      </Text>
    </View>
  );
}

function PdfPage({
  data,
  pageLabel,
  children,
}: {
  data: ReportPdfData;
  pageLabel: string;
  children: React.ReactNode;
}) {
  return (
    <Page size="A4" style={styles.page}>
      <ReportHeader data={data} pageLabel={pageLabel} />
      {children}
      <ReportFooter data={data} />
    </Page>
  );
}

function DailyPages({ data }: { data: ReportPdfData }) {
  const s = data.summary;
  return (
    <>
      <PdfPage data={data} pageLabel="Niches">
        <Hero data={data} />
        <Section title="Call activity">
          <View style={styles.kpiGrid}>
            <Kpi label="Total calls" card={s.totalCalls} />
            <Kpi label="Answered" card={s.answered} />
            <Kpi label="Unanswered" card={s.unanswered} />
            <Kpi label="Answer rate" card={s.answerRate} asPercent />
            <Kpi label="Leads contacted" card={s.leadsContacted} />
            <Kpi label="Meetings booked" card={s.meetingsBooked} />
            <Kpi label="Proposals sent" card={s.proposalsSent} />
            <Kpi label="Closed won" card={s.closedWon} />
          </View>
        </Section>
        <NicheComparisonSection rows={data.nicheComparison} />
      </PdfPage>

      <PdfPage data={data} pageLabel="Detail">
        <Section title="Follow-ups today" hint="Due, completed, and missed for this day">
          <FollowUpPanel data={data} />
        </Section>
        <Section
          title={`Call trend by ${data.trend.bucket === "hour" ? "hour" : "day"}`}
          hint="Stacked answered vs unanswered volume"
        >
          <View style={styles.panel}>
            <TrendColumns points={data.trend.points} />
          </View>
        </Section>
        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Section title="Call outcomes" hint="Share of each logged outcome">
              <View style={styles.panel}>
                <OutcomeBars outcomes={data.outcomes} />
              </View>
            </Section>
          </View>
          <View style={styles.col}>
            <Section title="Calls per user" hint="Answered shown in green">
              <View style={styles.panel}>
                <CallsPerUserChart rows={data.callsPerUser} />
              </View>
            </Section>
          </View>
        </View>
        <Section title="Pipeline snapshot">
          <View style={styles.kpiGrid}>
            <Kpi label="Portfolios sent" card={s.portfoliosSent} />
            <Kpi label="Closed lost" card={s.closedLost} />
            <Kpi label="Dead leads" card={s.dead} />
            <Kpi label="Win rate" card={s.winRate} asPercent />
          </View>
        </Section>
        <Section title={`Breakdown by ${data.groupByLabel}`}>
          <BreakdownTable data={data} />
        </Section>
      </PdfPage>
    </>
  );
}

function WeeklyPages({ data }: { data: ReportPdfData }) {
  const s = data.summary;
  return (
    <>
      <PdfPage data={data} pageLabel="Niches">
        <Hero data={data} />
        <Section title="Week at a glance">
          <View style={styles.kpiGrid}>
            <Kpi label="Total calls" card={s.totalCalls} />
            <Kpi label="Answered" card={s.answered} />
            <Kpi label="Answer rate" card={s.answerRate} asPercent />
            <Kpi label="Meetings" card={s.meetingsBooked} />
            <Kpi label="Proposals" card={s.proposalsSent} />
            <Kpi label="Closed won" card={s.closedWon} />
            <Kpi label="Closed lost" card={s.closedLost} />
            <Kpi label="Dead" card={s.dead} />
          </View>
        </Section>
        <NicheComparisonSection rows={data.nicheComparison} />
      </PdfPage>

      <PdfPage data={data} pageLabel="Weekdays & team">
        <Section title="Daily call trend" hint="Answered vs unanswered across the week">
          <View style={styles.panel}>
            <TrendColumns points={data.trend.points} />
          </View>
        </Section>
        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Section title="Weekday call pattern">
              <View style={styles.panel}>
                <WeekdayCallChart rows={data.weekdays} />
              </View>
            </Section>
          </View>
          <View style={styles.col}>
            <Section title="Follow-ups by weekday">
              <View style={styles.panel}>
                <WeekdayFollowUpChart rows={data.weekdays} />
              </View>
            </Section>
          </View>
        </View>
        <Section title="Calls per user">
          <View style={styles.panel}>
            <CallsPerUserChart rows={data.callsPerUser} />
          </View>
        </Section>
      </PdfPage>

      <PdfPage data={data} pageLabel="Breakdown">
        <Section title={`Breakdown by ${data.groupByLabel}`} hint="Full metric table for the selected grouping">
          <BreakdownTable data={data} />
        </Section>
        <View style={[styles.twoCol, { marginTop: 10 }]}>
          <View style={styles.col}>
            <Section title="Outcomes">
              <View style={styles.panel}>
                <OutcomeBars outcomes={data.outcomes} />
              </View>
            </Section>
          </View>
          <View style={styles.col}>
            <Section title="Follow-ups">
              <View style={styles.panel}>
                <FollowUpPanel data={data} />
              </View>
            </Section>
          </View>
        </View>
      </PdfPage>
    </>
  );
}

function MonthlyPages({ data }: { data: ReportPdfData }) {
  const s = data.summary;
  return (
    <>
      <PdfPage data={data} pageLabel="Niches">
        <Hero data={data} />
        <Section title="Pipeline health">
          <View style={styles.kpiGrid}>
            <Kpi label="New leads" card={s.newLeads} />
            <Kpi label="Never called" card={s.neverCalled} />
            <Kpi label="Meetings" card={s.meetingsBooked} />
            <Kpi label="Proposals" card={s.proposalsSent} />
            <Kpi label="Closed won" card={s.closedWon} />
            <Kpi label="Closed lost" card={s.closedLost} />
            <Kpi label="Dead" card={s.dead} />
            <Kpi label="Win rate" card={s.winRate} asPercent />
          </View>
        </Section>
        <NicheComparisonSection rows={data.nicheComparison} />
      </PdfPage>

      <PdfPage data={data} pageLabel="Patterns">
        <Section title="Call activity summary">
          <View style={styles.kpiGrid}>
            <Kpi label="Total calls" card={s.totalCalls} />
            <Kpi label="Answered" card={s.answered} />
            <Kpi label="Unanswered" card={s.unanswered} />
            <Kpi label="Answer rate" card={s.answerRate} asPercent />
          </View>
        </Section>
        <Section title="Stage entries this month" hint="How many leads entered each stage">
          <View style={styles.panel}>
            <StageMovementChart rows={data.stageMovement} />
          </View>
        </Section>
        <Section title="Weekday calling pattern">
          <View style={styles.panel}>
            <WeekdayCallChart rows={data.weekdays} />
          </View>
        </Section>
        <Section title="Monthly trend" hint="Answered vs unanswered over the month">
          <View style={styles.panel}>
            <TrendColumns points={data.trend.points} />
          </View>
        </Section>
      </PdfPage>

      <PdfPage data={data} pageLabel="Breakdown">
        <Section title={`Breakdown by ${data.groupByLabel}`}>
          <BreakdownTable data={data} />
        </Section>
        <View style={[styles.twoCol, { marginTop: 10 }]}>
          <View style={styles.col}>
            <Section title="Call outcomes">
              <View style={styles.panel}>
                <OutcomeBars outcomes={data.outcomes} />
              </View>
            </Section>
          </View>
          <View style={styles.col}>
            <Section title="Follow-ups & re-engagement">
              <View style={styles.panel}>
                <FollowUpPanel data={data} />
              </View>
            </Section>
          </View>
        </View>
        <Section title="Follow-ups by weekday">
          <View style={styles.panel}>
            <WeekdayFollowUpChart rows={data.weekdays} />
          </View>
        </Section>
      </PdfPage>
    </>
  );
}

function CustomPages({ data }: { data: ReportPdfData }) {
  const s = data.summary;
  return (
    <>
      <PdfPage data={data} pageLabel="Niches">
        <Hero data={data} />
        <Section title="Key metrics">
          <View style={styles.kpiGrid}>
            <Kpi label="Total calls" card={s.totalCalls} />
            <Kpi label="Answered" card={s.answered} />
            <Kpi label="Answer rate" card={s.answerRate} asPercent />
            <Kpi label="Meetings" card={s.meetingsBooked} />
            <Kpi label="Proposals" card={s.proposalsSent} />
            <Kpi label="Closed won" card={s.closedWon} />
            <Kpi label="Closed lost" card={s.closedLost} />
            <Kpi label="New leads" card={s.newLeads} />
          </View>
        </Section>
        <NicheComparisonSection rows={data.nicheComparison} />
      </PdfPage>

      <PdfPage data={data} pageLabel="Detail">
        <Section title="Trend">
          <View style={styles.panel}>
            <TrendColumns points={data.trend.points} />
          </View>
        </Section>
        <Section title={`Breakdown by ${data.groupByLabel}`}>
          <BreakdownTable data={data} />
        </Section>
        <View style={[styles.twoCol, { marginTop: 10 }]}>
          <View style={styles.col}>
            <Section title="Outcomes">
              <View style={styles.panel}>
                <OutcomeBars outcomes={data.outcomes} />
              </View>
            </Section>
          </View>
          <View style={styles.col}>
            <Section title="Calls per user">
              <View style={styles.panel}>
                <CallsPerUserChart rows={data.callsPerUser} />
              </View>
            </Section>
          </View>
        </View>
        <Section title="Follow-ups">
          <View style={styles.panel}>
            <FollowUpPanel data={data} />
          </View>
        </Section>
        {data.stageMovement.length > 0 ? (
          <Section title="Stage entries">
            <View style={styles.panel}>
              <StageMovementChart rows={data.stageMovement} />
            </View>
          </Section>
        ) : null}
      </PdfPage>
    </>
  );
}

export function ReportPdfDocument({ data }: { data: ReportPdfData }) {
  return (
    <Document
      title={`DocLink ${PERIOD_TITLE[data.period.type]}`}
      author="DocLink CRM"
      subject={data.period.label}
    >
      {data.period.type === "daily" ? <DailyPages data={data} /> : null}
      {data.period.type === "weekly" ? <WeeklyPages data={data} /> : null}
      {data.period.type === "monthly" ? <MonthlyPages data={data} /> : null}
      {data.period.type === "custom" ? <CustomPages data={data} /> : null}
    </Document>
  );
}
