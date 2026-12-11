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
  groupByLabel: string;
  hasGroupBy2: boolean;
};

const FOCUS: Record<ReportPdfData["period"]["type"], string> = {
  daily: "Daily ops snapshot",
  weekly: "Team performance & weekly trend",
  monthly: "Pipeline health & stage movement",
  custom: "Full custom-range report",
};

const BRAND = "#0E7A70";
const INK = "#111111";
const MUTED = "#6B7280";
const BORDER = "#E5E7EB";

const LOGO_SRC = `data:image/jpeg;base64,${fs
  .readFileSync(path.join(process.cwd(), "public/branding/doclink-logo.jpg"))
  .toString("base64")}`;

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 48,
    paddingHorizontal: 36,
    fontSize: 9,
    color: INK,
    fontFamily: "Helvetica",
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
    paddingBottom: 12,
  },
  logo: {
    width: 64,
    height: 64,
    objectFit: "contain",
  },
  titleBlock: {
    flex: 1,
    paddingLeft: 16,
  },
  title: {
    fontSize: 18,
    fontFamily: "Helvetica-Bold",
    color: INK,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 10,
    color: MUTED,
    marginBottom: 2,
  },
  section: {
    marginTop: 14,
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: BRAND,
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  kpiCard: {
    width: "23%",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 4,
    padding: 8,
    marginBottom: 4,
  },
  kpiLabel: {
    fontSize: 8,
    color: MUTED,
    marginBottom: 3,
  },
  kpiValue: {
    fontSize: 14,
    fontFamily: "Helvetica-Bold",
    color: INK,
  },
  table: {
    width: "100%",
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#F9FAFB",
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
    paddingVertical: 5,
    paddingHorizontal: 4,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  th: {
    fontSize: 7,
    fontFamily: "Helvetica-Bold",
    color: MUTED,
  },
  td: {
    fontSize: 8,
    color: INK,
  },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 36,
    right: 36,
    fontSize: 7,
    color: MUTED,
    borderTopWidth: 1,
    borderTopColor: BORDER,
    paddingTop: 8,
  },
  metaLine: {
    fontSize: 8,
    color: MUTED,
    marginBottom: 2,
  },
  chartLegend: {
    flexDirection: "row",
    marginBottom: 5,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: 12,
  },
  legendSwatch: {
    width: 7,
    height: 7,
    marginRight: 4,
  },
  chartRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 5,
    minHeight: 12,
  },
  chartLabel: {
    width: 56,
    fontSize: 7,
    color: INK,
  },
  chartValue: {
    width: 122,
    fontSize: 7,
    color: MUTED,
    textAlign: "right",
  },
  chartTrack: {
    flex: 1,
    height: 9,
    flexDirection: "row",
    backgroundColor: "#F3F4F6",
    borderRadius: 2,
    overflow: "hidden",
  },
  chartMiniTrack: {
    flex: 1,
    height: 9,
    backgroundColor: "#F3F4F6",
    borderRadius: 2,
    overflow: "hidden",
    marginRight: 3,
  },
  chartBar: {
    height: 9,
  },
  nicheLabel: {
    width: 110,
    fontSize: 7,
    color: INK,
  },
  nicheValue: {
    width: 104,
    fontSize: 7,
    color: MUTED,
    textAlign: "right",
  },
});

function Kpi({ label, card }: { label: string; card: MetricCard }) {
  return (
    <View style={styles.kpiCard}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={styles.kpiValue}>{card.value}</Text>
    </View>
  );
}

function Legend({ items }: { items: Array<{ label: string; color: string }> }) {
  return (
    <View style={styles.chartLegend}>
      {items.map((item) => (
        <View key={item.label} style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: item.color }]} />
          <Text style={styles.metaLine}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

function WeekdayCharts({ rows }: { rows: ReportPdfData["weekdays"] }) {
  const maxCalls = Math.max(1, ...rows.map((row) => row.totalCalls));
  const maxFollowUps = Math.max(1, ...rows.map((row) => row.followUpsDue));
  const answeredColor = "#16A34A";
  const unansweredColor = "#D97706";
  const dueColor = "#6366F1";
  const completedColor = "#16A34A";
  const missedColor = "#DC2626";
  const activeDays = rows.filter((row) => row.totalCalls > 0);
  const busiestCount = activeDays.length
    ? Math.max(...activeDays.map((row) => row.totalCalls))
    : 0;
  const busiestDays = activeDays.filter((row) => row.totalCalls === busiestCount);
  const completedCount = activeDays.length
    ? Math.max(...activeDays.map((row) => row.followUpsCompleted))
    : 0;
  const completedDays = activeDays.filter((row) => row.followUpsCompleted === completedCount);

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Weekday calls & follow-ups</Text>
      <Text style={styles.metaLine}>
        Monday to Friday call and follow-up totals.
      </Text>
      <Text style={[styles.metaLine, { color: BRAND, marginTop: 2 }]}>
        Busiest: {busiestDays.length ? busiestDays.map((row) => row.label).join(", ") : "No calls"}
        {busiestDays.length ? ` (${busiestCount} calls)` : ""}
        {" · "}
        Most follow-ups completed: {completedDays.length ? `${completedDays.map((row) => row.label).join(", ")} (${completedCount})` : "None"}
      </Text>
      <Text style={[styles.metaLine, { fontFamily: "Helvetica-Bold", marginTop: 4 }]}>
        Call volume and answered calls
      </Text>
      <Legend
        items={[
          { label: "Answered", color: answeredColor },
          { label: "Not answered", color: unansweredColor },
        ]}
      />
      {rows.map((row) => (
        <View key={`calls-${row.key}`} style={styles.chartRow}>
          <Text style={styles.chartLabel}>{row.label}</Text>
          <View style={styles.chartTrack}>
            <View
              style={[
                styles.chartBar,
                { width: `${(row.answered / maxCalls) * 100}%`, backgroundColor: answeredColor },
              ]}
            />
            <View
              style={[
                styles.chartBar,
                { width: `${(row.unanswered / maxCalls) * 100}%`, backgroundColor: unansweredColor },
              ]}
            />
          </View>
          <Text style={styles.chartValue}>
            {row.totalCalls} calls · {row.answered} answered · {row.meetingsSet} meetings
          </Text>
        </View>
      ))}
      <Text style={[styles.metaLine, { fontFamily: "Helvetica-Bold", marginTop: 7 }]}>
        Follow-ups by scheduled weekday
      </Text>
      <Legend
        items={[
          { label: "Scheduled", color: dueColor },
          { label: "Completed", color: completedColor },
          { label: "Missed", color: missedColor },
        ]}
      />
      {rows.map((row) => (
        <View key={`followups-${row.key}`} style={styles.chartRow}>
          <Text style={styles.chartLabel}>{row.label}</Text>
          <View style={{ flex: 1, flexDirection: "row" }}>
            {[
              { value: row.followUpsDue, color: dueColor },
              { value: row.followUpsCompleted, color: completedColor },
              { value: row.followUpsMissed, color: missedColor },
            ].map((item, index) => (
              <View
                key={index}
                style={[
                  styles.chartMiniTrack,
                  { marginRight: index === 2 ? 0 : 3 },
                ]}
              >
                <View
                  style={[
                    styles.chartBar,
                    { width: `${(item.value / maxFollowUps) * 100}%`, backgroundColor: item.color },
                  ]}
                />
              </View>
            ))}
          </View>
          <Text style={[styles.chartValue, { width: 144 }]}>
            {row.followUpsDue} due · {row.followUpsCompleted} done · {row.followUpsMissed} missed
          </Text>
        </View>
      ))}
    </View>
  );
}

function MonthlyNicheChart({ rows }: { rows: ReportPdfData["nicheComparison"] }) {
  const visibleRows = rows.filter((row) => row.totalCalls > 0);
  if (visibleRows.length === 0) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Monthly niche comparison</Text>
        <Text style={styles.metaLine}>No niche activity this month.</Text>
      </View>
    );
  }
  const best = visibleRows.reduce((top, row) => (row.answered > top.answered ? row : top));

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Answered calls by niche</Text>
      {best ? (
        <Text style={[styles.metaLine, { color: BRAND, fontFamily: "Helvetica-Bold", marginBottom: 6 }]}>
          Most answered calls: {best.label} · {best.answered} answered · {best.meetingsBooked} meetings · {best.proposalsSent} proposals
        </Text>
      ) : null}
      <Legend items={[{ label: "Answered calls", color: "#16A34A" }]} />
      {visibleRows.slice(0, 12).map((row) => (
        <View key={row.key} style={styles.chartRow}>
          <Text style={styles.nicheLabel}>{row.label}</Text>
          <View style={styles.chartTrack}>
            <View
              style={[
                styles.chartBar,
                {
                  width: `${(row.answered / Math.max(1, ...visibleRows.map((item) => item.answered))) * 100}%`,
                  backgroundColor: "#16A34A",
                },
              ]}
            />
          </View>
          <Text style={styles.nicheValue}>
            {row.answered} answered · {row.totalCalls} calls · {row.meetingsBooked} meet · {row.proposalsSent} prop
          </Text>
        </View>
      ))}
    </View>
  );
}

function kpisForPeriod(type: ReportPdfData["period"]["type"], summary: ReportPdfData["summary"]) {
  if (type === "daily") {
    return [
      { label: "Total calls", card: summary.totalCalls },
      { label: "Answered", card: summary.answered },
      { label: "Unanswered", card: summary.unanswered },
      { label: "Meetings", card: summary.meetingsBooked },
      { label: "Proposals", card: summary.proposalsSent },
      { label: "Closed Won", card: summary.closedWon },
      { label: "Dead", card: summary.dead },
    ];
  }
  if (type === "monthly") {
    return [
      { label: "New leads", card: summary.newLeads },
      { label: "Never called", card: summary.neverCalled },
      { label: "Meetings", card: summary.meetingsBooked },
      { label: "Proposals", card: summary.proposalsSent },
      { label: "Closed Won", card: summary.closedWon },
      { label: "Closed Lost", card: summary.closedLost },
      { label: "Dead", card: summary.dead },
    ];
  }
  return [
    { label: "Total calls", card: summary.totalCalls },
    { label: "Answered", card: summary.answered },
    { label: "Unanswered", card: summary.unanswered },
    { label: "Meetings", card: summary.meetingsBooked },
    { label: "Proposals", card: summary.proposalsSent },
    { label: "Closed Won", card: summary.closedWon },
    { label: "Closed Lost", card: summary.closedLost },
    { label: "Dead", card: summary.dead },
  ];
}

export function ReportPdfDocument({ data }: { data: ReportPdfData }) {
  const focus = FOCUS[data.period.type];
  const kpis = kpisForPeriod(data.period.type, data.summary);
  const showStage = data.period.type === "monthly" || data.period.type === "custom";
  const colGroup = data.hasGroupBy2 ? 1.4 : 1.8;
  const colThen = data.hasGroupBy2 ? 1.2 : 0;
  const metricCols = 9;
  const metricW = (10 - colGroup - colThen) / metricCols;

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Image src={LOGO_SRC} style={styles.logo} />
          <View style={styles.titleBlock}>
            <Text style={styles.title}>DocLink CRM Report</Text>
            <Text style={styles.subtitle}>
              {data.period.label}
              {data.period.inProgress ? " (in progress)" : ""}
            </Text>
            <Text style={styles.metaLine}>{focus}</Text>
            <Text style={styles.metaLine}>Compared with {data.period.previousLabel}</Text>
            <Text style={styles.metaLine}>Generated {data.generatedAt} (Asia/Colombo)</Text>
            {data.filterSummary ? (
              <Text style={styles.metaLine}>Filters: {data.filterSummary}</Text>
            ) : (
              <Text style={styles.metaLine}>Filters: none</Text>
            )}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Key metrics</Text>
          <View style={styles.kpiGrid}>
            {kpis.map((k) => (
              <Kpi key={k.label} label={k.label} card={k.card} />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Breakdown by {data.groupByLabel}</Text>
          <View style={styles.table}>
            <View style={styles.tableHeader}>
              <Text style={[styles.th, { width: `${colGroup * 10}%` }]}>{data.groupByLabel}</Text>
              {data.hasGroupBy2 ? (
                <Text style={[styles.th, { width: `${colThen * 10}%` }]}>Then</Text>
              ) : null}
              {[
                "Calls",
                "Ans",
                "Unans",
                "Meet",
                "Prop",
                "Port",
                "Won",
                "Lost",
                "Dead",
              ].map((h) => (
                <Text key={h} style={[styles.th, { width: `${metricW * 10}%`, textAlign: "right" }]}>
                  {h}
                </Text>
              ))}
            </View>
            {data.breakdown.rows.slice(0, 40).map((r, i) => (
              <View key={`${r.label}-${r.label2}-${i}`} style={styles.tableRow}>
                <Text style={[styles.td, { width: `${colGroup * 10}%` }]}>{r.label}</Text>
                {data.hasGroupBy2 ? (
                  <Text style={[styles.td, { width: `${colThen * 10}%` }]}>{r.label2 || ""}</Text>
                ) : null}
                {[
                  r.totalCalls,
                  r.answered,
                  r.unanswered,
                  r.meetingsBooked,
                  r.proposalsSent,
                  r.portfoliosSent,
                  r.closedWon,
                  r.closedLost,
                  r.dead,
                ].map((v, idx) => (
                  <Text
                    key={idx}
                    style={[styles.td, { width: `${metricW * 10}%`, textAlign: "right" }]}
                  >
                    {v}
                  </Text>
                ))}
              </View>
            ))}
            <View style={[styles.tableRow, { borderBottomWidth: 0 }]}>
              <Text style={[styles.td, { width: `${colGroup * 10}%`, fontFamily: "Helvetica-Bold" }]}>
                Total
              </Text>
              {data.hasGroupBy2 ? (
                <Text style={[styles.td, { width: `${colThen * 10}%` }]} />
              ) : null}
              {[
                data.breakdown.total.totalCalls,
                data.breakdown.total.answered,
                data.breakdown.total.unanswered,
                data.breakdown.total.meetingsBooked,
                data.breakdown.total.proposalsSent,
                data.breakdown.total.portfoliosSent,
                data.breakdown.total.closedWon,
                data.breakdown.total.closedLost,
                data.breakdown.total.dead,
              ].map((v, idx) => (
                <Text
                  key={idx}
                  style={[
                    styles.td,
                    { width: `${metricW * 10}%`, textAlign: "right", fontFamily: "Helvetica-Bold" },
                  ]}
                >
                  {v}
                </Text>
              ))}
            </View>
          </View>
        </View>

        {data.period.type === "weekly" || data.period.type === "monthly" ? (
          <WeekdayCharts rows={data.weekdays} />
        ) : null}

        {data.period.type === "monthly" ? (
          <MonthlyNicheChart rows={data.nicheComparison} />
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Calls per user</Text>
          {data.callsPerUser.length === 0 ? (
            <Text style={styles.metaLine}>No calls in this period</Text>
          ) : (
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { width: "50%" }]}>User</Text>
                <Text style={[styles.th, { width: "25%", textAlign: "right" }]}>Calls</Text>
                <Text style={[styles.th, { width: "25%", textAlign: "right" }]}>Answered</Text>
              </View>
              {data.callsPerUser.map((u) => (
                <View key={u.name} style={styles.tableRow}>
                  <Text style={[styles.td, { width: "50%" }]}>{u.name}</Text>
                  <Text style={[styles.td, { width: "25%", textAlign: "right" }]}>{u.total}</Text>
                  <Text style={[styles.td, { width: "25%", textAlign: "right" }]}>{u.answered}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Follow-ups</Text>
          <View style={styles.kpiGrid}>
            <Kpi
              label="Due"
              card={{ value: data.followUps.due, previous: null, changePct: null }}
            />
            <Kpi
              label="Completed"
              card={{ value: data.followUps.completed, previous: null, changePct: null }}
            />
            <Kpi
              label="Missed"
              card={{ value: data.followUps.missed, previous: null, changePct: null }}
            />
          </View>
          <Text style={[styles.metaLine, { marginTop: 6 }]}>
            Re-engaged {data.followUps.reengagement.reengaged} · Avg attempts to first answer{" "}
            {data.followUps.avgAttemptsToFirstAnswer ?? "—"}
          </Text>
        </View>

        {showStage && data.stageMovement.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Stage entries this period</Text>
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { width: "70%" }]}>Stage</Text>
                <Text style={[styles.th, { width: "30%", textAlign: "right" }]}>Leads</Text>
              </View>
              {data.stageMovement.map((s) => (
                <View key={s.stageName} style={styles.tableRow}>
                  <Text style={[styles.td, { width: "70%" }]}>{s.stageName}</Text>
                  <Text style={[styles.td, { width: "30%", textAlign: "right" }]}>{s.count}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <Text style={styles.footer} fixed>
          {data.historyNotice}
        </Text>
      </Page>
    </Document>
  );
}
