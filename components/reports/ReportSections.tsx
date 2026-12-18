"use client";

import { useState, type CSSProperties, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { useRouter } from "next/navigation";
import {
  ChartCard,
  NicheAnsweredChart,
  NicheResultsChart,
  OutcomeChart,
  TrendChart,
  WeekdayCallsChart,
  WeekdayFollowUpsChart,
} from "@/components/reports/ReportCharts";
import type {
  FiltersState,
  MetricCard,
  NicheComparisonRow,
  OpenDrill,
  ReportSummary,
} from "@/components/reports/types";
import { chipStyle, linkBtn, selectStyle, thStyle, tdStyle } from "@/components/reports/styles";
import { CALL_OUTCOMES, OUTCOME_LABELS, type ReportMetricKey } from "@/lib/reports/constants";

const OUTCOME_ACCENTS: Record<string, string> = {
  answered: "#16A34A",
  no_answer: "#D97706",
  try_again: "#EA580C",
  callback_requested: "#6366F1",
  proposal_discussed: "#6366F1",
  meeting_set: "#F59E0B",
  portfolio_sent: "#6366F1",
};

function CardShell({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      style={{
        background: "#FFFFFF",
        border: "1px solid #E5E7EB",
        borderRadius: 8,
        boxShadow: "0 1px 3px rgba(17,17,17,0.06)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function cardValue(data: ReportSummary, key: string): MetricCard {
  const map: Record<string, MetricCard> = {
    total_calls: data.summary.totalCalls,
    answered: data.summary.answered,
    unanswered: data.summary.unanswered,
    answer_rate: data.summary.answerRate,
    meetings_booked: data.summary.meetingsBooked,
    proposals_sent: data.summary.proposalsSent,
    portfolios_sent: data.summary.portfoliosSent,
    closed_won: data.summary.closedWon,
    closed_lost: data.summary.closedLost,
    dead: data.summary.dead,
    new_leads: data.summary.newLeads,
    never_called: data.summary.neverCalled,
    win_rate: data.summary.winRate,
    leads_contacted: data.summary.leadsContacted,
  };
  return map[key] ?? { value: 0, previous: 0, changePct: null };
}

type KpiDef = {
  key: string;
  label: string;
  metric?: ReportMetricKey;
  accent?: string;
};

function MetricGroup({
  title,
  data,
  cards,
  openDrill,
}: {
  title: string;
  data: ReportSummary;
  cards: KpiDef[];
  openDrill: OpenDrill;
}) {
  return (
    <CardShell style={{ padding: 14 }}>
      <h3 style={{ fontSize: 13, fontWeight: 700, color: "#111", margin: "0 0 10px" }}>{title}</h3>
      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: "repeat(auto-fill, minmax(128px, 1fr))" }}
      >
        {cards.map((c) => {
          const m = cardValue(data, c.key);
          const clickable = Boolean(c.metric);
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => c.metric && openDrill(c.metric, c.label)}
              disabled={!clickable}
              title={clickable ? `View leads: ${c.label}` : c.label}
              style={{
                textAlign: "left",
                background: "#FAFAFA",
                border: "1px solid #E5E7EB",
                borderRadius: 8,
                padding: "10px 12px",
                borderTop: `3px solid ${c.accent || "#2FBEB3"}`,
                cursor: clickable ? "pointer" : "default",
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: "#4B5563",
                  marginBottom: 4,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {c.label}
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, color: "#111", lineHeight: 1.1 }}>
                {m.value.toLocaleString()}
              </div>
            </button>
          );
        })}
      </div>
    </CardShell>
  );
}

/** All Log Call outcomes side-by-side for easy comparison. */
function CallOutcomesCompare({
  data,
  openDrill,
}: {
  data: ReportSummary;
  openDrill: OpenDrill;
}) {
  const byKey = new Map(data.outcomes.map((o) => [o.outcome, o]));
  const rows = CALL_OUTCOMES.map((key) => {
    const row = byKey.get(key);
    return (
      row ?? {
        outcome: key,
        label: OUTCOME_LABELS[key] ?? key,
        count: 0,
        previous: 0,
        changePct: 0 as number | null,
        sharePct: 0,
      }
    );
  });
  // Include any unexpected call outcomes after the standard set
  for (const o of data.outcomes) {
    if (!(CALL_OUTCOMES as readonly string[]).includes(o.outcome)) rows.push(o);
  }

  return (
    <CardShell style={{ padding: 14 }}>
      <div className="flex items-baseline justify-between gap-2 flex-wrap" style={{ marginBottom: 10 }}>
        <h3 style={{ fontSize: 13, fontWeight: 700, color: "#111", margin: 0 }}>
          Log call outcomes
        </h3>
        <span style={{ fontSize: 11, color: "#6B7280" }}>
          Same options as Log Call · click to open leads
        </span>
      </div>
      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))" }}
      >
        {rows.map((o) => {
          const accent = OUTCOME_ACCENTS[o.outcome] || "#2FBEB3";
          return (
            <button
              key={o.outcome}
              type="button"
              onClick={() => openDrill("outcome", o.label, { outcome: o.outcome })}
              style={{
                textAlign: "left",
                background: "#fff",
                border: "1px solid #E5E7EB",
                borderRadius: 8,
                padding: "10px 12px",
                borderTop: `3px solid ${accent}`,
                cursor: "pointer",
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: "#111",
                  marginBottom: 6,
                  lineHeight: 1.25,
                  minHeight: 28,
                }}
              >
                {o.label}
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontSize: 22, fontWeight: 700, color: "#111", lineHeight: 1 }}>
                  {o.count.toLocaleString()}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </CardShell>
  );
}

function CallActivityBlock({
  data,
  openDrill,
}: {
  data: ReportSummary;
  openDrill: OpenDrill;
}) {
  return (
    <div className="flex flex-col gap-3">
      <MetricGroup
        title="Call totals"
        data={data}
        cards={[
          { key: "total_calls", label: "Total calls", metric: "total_calls", accent: "#2FBEB3" },
          { key: "answered", label: "Answered", metric: "answered", accent: "#16A34A" },
          { key: "unanswered", label: "Not answered", metric: "unanswered", accent: "#D97706" },
          { key: "leads_contacted", label: "Leads contacted", metric: "leads_contacted", accent: "#2FBEB3" },
        ]}
        openDrill={openDrill}
      />
      <CallOutcomesCompare data={data} openDrill={openDrill} />
    </div>
  );
}

const PIPELINE_KPIS: KpiDef[] = [
  { key: "new_leads", label: "New leads", metric: "new_leads", accent: "#2FBEB3" },
  { key: "never_called", label: "Never called", metric: "never_called", accent: "#F59E0B" },
  { key: "meetings_booked", label: "Meetings", metric: "meetings_booked", accent: "#F59E0B" },
  { key: "proposals_sent", label: "Proposals", metric: "proposals_sent", accent: "#6366F1" },
  { key: "portfolios_sent", label: "Portfolios", metric: "portfolios_sent", accent: "#64748B" },
  { key: "closed_won", label: "Won", metric: "closed_won", accent: "#16A34A" },
  { key: "closed_lost", label: "Lost", metric: "closed_lost", accent: "#57534E" },
  { key: "dead", label: "Dead", metric: "dead", accent: "#6B7280" },
];

const COMPACT_PIPELINE_KPIS: KpiDef[] = [
  { key: "meetings_booked", label: "Meetings", metric: "meetings_booked", accent: "#F59E0B" },
  { key: "proposals_sent", label: "Proposals", metric: "proposals_sent", accent: "#6366F1" },
  { key: "portfolios_sent", label: "Portfolios", metric: "portfolios_sent", accent: "#64748B" },
  { key: "closed_won", label: "Won", metric: "closed_won", accent: "#16A34A" },
  { key: "closed_lost", label: "Lost", metric: "closed_lost", accent: "#57534E" },
  { key: "dead", label: "Dead", metric: "dead", accent: "#6B7280" },
];

export function SectionKpiCalls({ data, openDrill }: { data: ReportSummary; openDrill: OpenDrill }) {
  return <CallActivityBlock data={data} openDrill={openDrill} />;
}

export function SectionKpiPipeline({ data, openDrill }: { data: ReportSummary; openDrill: OpenDrill }) {
  return <MetricGroup title="Pipeline results" data={data} cards={PIPELINE_KPIS} openDrill={openDrill} />;
}

export function SectionKpiMixed({ data, openDrill }: { data: ReportSummary; openDrill: OpenDrill }) {
  return (
    <div className="flex flex-col gap-3">
      <CallActivityBlock data={data} openDrill={openDrill} />
      <MetricGroup title="Pipeline results" data={data} cards={COMPACT_PIPELINE_KPIS} openDrill={openDrill} />
    </div>
  );
}

export function SectionKpiCompactPipeline({
  data,
  openDrill,
}: {
  data: ReportSummary;
  openDrill: OpenDrill;
}) {
  return <MetricGroup title="Pipeline outcomes" data={data} cards={COMPACT_PIPELINE_KPIS} openDrill={openDrill} />;
}

export function SectionCallSummarySecondary({
  data,
  openDrill,
}: {
  data: ReportSummary;
  openDrill: OpenDrill;
}) {
  return <CallActivityBlock data={data} openDrill={openDrill} />;
}

export function SectionTrend({
  data,
  openDrill,
}: {
  data: ReportSummary;
  openDrill: OpenDrill;
}) {
  return (
    <ChartCard
      title={data.trend.bucket === "hour" ? "Calls by hour (Sri Lanka time)" : "Calls trend"}
    >
      <TrendChart
        points={data.trend.points}
        bucket={data.trend.bucket}
        onSelect={(point, metric) =>
          openDrill(metric, `${point.label} — ${metric === "answered" ? "Answered" : "Not answered"}`, {
            bucketType: data.trend.bucket,
            bucketKey: point.key,
          })
        }
      />
    </ChartCard>
  );
}

export function SectionOutcomes({ data, openDrill }: { data: ReportSummary; openDrill: OpenDrill }) {
  return (
    <ChartCard title="Outcome mix">
      <OutcomeChart
        points={data.outcomes}
        onSelect={(outcome) =>
          openDrill("outcome", outcome.label, { outcome: outcome.outcome })
        }
      />
      <div className="flex flex-wrap gap-2 mt-2">
        {data.outcomes.map((o) => (
          <button
            key={o.outcome}
            type="button"
            onClick={() => openDrill("outcome", o.label, { outcome: o.outcome })}
            style={chipStyle}
          >
            {o.label}: {o.count}
          </button>
        ))}
      </div>
    </ChartCard>
  );
}

export function SectionBreakdown({
  data,
  filters,
  setFilters,
  openDrill,
}: {
  data: ReportSummary;
  filters: FiltersState;
  setFilters: Dispatch<SetStateAction<FiltersState>>;
  openDrill: OpenDrill;
}) {
  const groupLabel =
    filters.groupBy === "temperature" ? "Temperature" : filters.groupBy === "stage" ? "Stage" : "Niche";
  const outcomeColumns = data.period.type === "daily" ? data.outcomes : [];

  return (
    <CardShell style={{ padding: 16, overflowX: "auto" }}>
      <div className="flex items-start justify-between gap-3 flex-wrap" style={{ marginBottom: 12 }}>
        <div>
          <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Results by group</h3>
          <p style={{ margin: "4px 0 0", fontSize: 12, color: "#6B7280" }}>
            Compare performance across niche, temperature, or stage. Click a number to see leads.
          </p>
        </div>
        <div className="flex items-end gap-3 flex-wrap">
          <label style={{ fontSize: 11, color: "#6B7280", fontWeight: 600 }}>
            Group by
            <select
              value={filters.groupBy}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  groupBy: e.target.value as FiltersState["groupBy"],
                }))
              }
              style={{ ...selectStyle, marginTop: 4 }}
            >
              <option value="niche">Niche</option>
              <option value="temperature">Temperature</option>
              <option value="stage">Stage</option>
            </select>
          </label>
          <label style={{ fontSize: 11, color: "#6B7280", fontWeight: 600 }}>
            Then by
            <select
              value={filters.groupBy2}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  groupBy2: e.target.value as FiltersState["groupBy2"],
                }))
              }
              style={{ ...selectStyle, marginTop: 4 }}
            >
              <option value="">None</option>
              <option value="niche">Niche</option>
              <option value="temperature">Temperature</option>
              <option value="stage">Stage</option>
            </select>
          </label>
        </div>
      </div>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
        <thead>
          <tr style={{ background: "#F9FAFB", textAlign: "left" }}>
            <th style={thStyle}>{groupLabel}</th>
            {filters.groupBy2 ? <th style={thStyle}>Then</th> : null}
            {[
              "Total calls",
              "Answered",
              "Unanswered",
              "Meetings",
              "Proposals",
              "Portfolios",
              "Won",
              "Lost",
              "Dead",
            ].map((h) => (
              <th key={h} style={{ ...thStyle, textAlign: "right" }}>
                {h}
              </th>
            ))}
            {outcomeColumns.map((outcome) => (
              <th key={outcome.outcome} style={{ ...thStyle, textAlign: "right" }}>
                {outcome.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.breakdown.rows.map((r) => (
            <tr key={`${r.key}-${r.key2}`} style={{ borderTop: "1px solid #F3F4F6" }}>
              <td style={tdStyle}>{r.label}</td>
              {filters.groupBy2 ? <td style={tdStyle}>{r.label2}</td> : null}
              {(
                [
                  ["totalCalls", "total_calls" as const],
                  ["answered", "answered" as const],
                  ["unanswered", "unanswered" as const],
                  ["meetingsBooked", "meetings_booked" as const],
                  ["proposalsSent", "proposals_sent" as const],
                  ["portfoliosSent", "portfolios_sent" as const],
                  ["closedWon", "closed_won" as const],
                  ["closedLost", "closed_lost" as const],
                  ["dead", "dead" as const],
                ] as Array<
                  [
                    | "totalCalls"
                    | "answered"
                    | "unanswered"
                    | "meetingsBooked"
                    | "proposalsSent"
                    | "portfoliosSent"
                    | "closedWon"
                    | "closedLost"
                    | "dead",
                    ReportMetricKey,
                  ]
                >
              ).map(([field, metric]) => (
                <td key={String(field)} style={{ ...tdStyle, textAlign: "right" }}>
                  <button
                    type="button"
                    onClick={() =>
                      openDrill(metric, `${r.label}${r.label2 ? ` / ${r.label2}` : ""} — ${metric}`, {
                        groupKey: r.key,
                        groupKey2: r.key2 ?? undefined,
                      })
                    }
                    style={linkBtn}
                  >
                    {r[field]}
                  </button>
                </td>
              ))}
              {outcomeColumns.map((outcome) => (
                <td key={outcome.outcome} style={{ ...tdStyle, textAlign: "right" }}>
                  <button
                    type="button"
                    onClick={() =>
                      openDrill("outcome", `${r.label} — ${outcome.label}`, {
                        groupKey: r.key,
                        groupKey2: r.key2 ?? undefined,
                        outcome: outcome.outcome,
                      })
                    }
                    style={linkBtn}
                  >
                    {r.outcomeCounts[outcome.outcome] ?? 0}
                  </button>
                </td>
              ))}
            </tr>
          ))}
          <tr style={{ borderTop: "2px solid #E5E7EB", fontWeight: 700 }}>
            <td style={tdStyle}>Total</td>
            {filters.groupBy2 ? <td style={tdStyle} /> : null}
            <td style={{ ...tdStyle, textAlign: "right" }}>{data.breakdown.total.totalCalls}</td>
            <td style={{ ...tdStyle, textAlign: "right" }}>{data.breakdown.total.answered}</td>
            <td style={{ ...tdStyle, textAlign: "right" }}>{data.breakdown.total.unanswered}</td>
            <td style={{ ...tdStyle, textAlign: "right" }}>{data.breakdown.total.meetingsBooked}</td>
            <td style={{ ...tdStyle, textAlign: "right" }}>{data.breakdown.total.proposalsSent}</td>
            <td style={{ ...tdStyle, textAlign: "right" }}>{data.breakdown.total.portfoliosSent}</td>
            <td style={{ ...tdStyle, textAlign: "right" }}>{data.breakdown.total.closedWon}</td>
            <td style={{ ...tdStyle, textAlign: "right" }}>{data.breakdown.total.closedLost}</td>
            <td style={{ ...tdStyle, textAlign: "right" }}>{data.breakdown.total.dead}</td>
            {outcomeColumns.map((outcome) => (
              <td key={outcome.outcome} style={{ ...tdStyle, textAlign: "right" }}>
                {data.breakdown.total.outcomeCounts[outcome.outcome] ?? 0}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </CardShell>
  );
}

export function SectionCallsPerUser({ data }: { data: ReportSummary }) {
  return (
    <CardShell style={{ padding: 16 }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 4px" }}>Team call volume</h3>
      <p style={{ margin: "0 0 12px", fontSize: 12, color: "#6B7280" }}>
        Calls logged by each team member in this period.
      </p>
      {data.callsPerUser.length === 0 ? (
        <div style={{ fontSize: 12, color: "#9CA3AF" }}>No calls in this period</div>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr>
              <th style={thStyle}>User</th>
              <th style={{ ...thStyle, textAlign: "right" }}>Calls</th>
              <th style={{ ...thStyle, textAlign: "right" }}>Answered</th>
            </tr>
          </thead>
          <tbody>
            {data.callsPerUser.map((u) => (
              <tr key={u.userId} style={{ borderTop: "1px solid #F3F4F6" }}>
                <td style={tdStyle}>{u.name}</td>
                <td style={{ ...tdStyle, textAlign: "right" }}>{u.total}</td>
                <td style={{ ...tdStyle, textAlign: "right" }}>{u.answered}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </CardShell>
  );
}

export function SectionWeekdayComparison({ data }: { data: ReportSummary }) {
  const activeDays = data.weekdays.filter((day) => day.totalCalls > 0);
  const peakCalls = activeDays.length
    ? Math.max(...activeDays.map((day) => day.totalCalls))
    : 0;
  const topCallDays = activeDays.filter((day) => day.totalCalls === peakCalls);
  const peakCompleted = activeDays.length
    ? Math.max(...activeDays.map((day) => day.followUpsCompleted))
    : 0;
  const topCompletedDays = activeDays.filter((day) => day.followUpsCompleted === peakCompleted);

  return (
    <CardShell style={{ padding: 16, overflowX: "auto" }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 4px" }}>
        Weekday activity
      </h3>
      <p style={{ margin: "0 0 12px", fontSize: 12, color: "#6B7280" }}>
        Monday to Friday comparison. Follow-ups are grouped by their scheduled weekday.
      </p>
      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", marginBottom: 14 }}>
        <div style={{ border: "1px solid #E5E7EB", borderLeft: "3px solid #2563EB", borderRadius: 8, padding: 11 }}>
          <div style={{ fontSize: 11, color: "#6B7280" }}>Most calls</div>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#111" }}>
            {topCallDays.length ? topCallDays.map((day) => day.label).join(", ") : "No calls"}
          </div>
          {topCallDays.length > 0 && (
            <div style={{ fontSize: 11, color: "#6B7280" }}>{peakCalls} calls</div>
          )}
        </div>
        <div style={{ border: "1px solid #E5E7EB", borderLeft: "3px solid #F97316", borderRadius: 8, padding: 11 }}>
          <div style={{ fontSize: 11, color: "#6B7280" }}>Most follow-ups completed</div>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#111" }}>
            {topCompletedDays.length ? topCompletedDays.map((day) => day.label).join(", ") : "No follow-ups"}
          </div>
          {topCompletedDays.length > 0 && (
            <div style={{ fontSize: 11, color: "#6B7280" }}>{peakCompleted} completed</div>
          )}
        </div>
      </div>
      <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
        <ChartCard title="Calls by weekday">
          <WeekdayCallsChart points={data.weekdays} />
        </ChartCard>
        <ChartCard title="Follow-ups by scheduled weekday">
          <WeekdayFollowUpsChart points={data.weekdays} />
        </ChartCard>
      </div>
      <div style={{ overflowX: "auto", marginTop: 16 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr style={{ background: "#F9FAFB" }}>
              <th style={thStyle}>Weekday</th>
              <th style={{ ...thStyle, textAlign: "right" }}>Calls</th>
              <th style={{ ...thStyle, textAlign: "right" }}>Meeting Set</th>
              <th style={{ ...thStyle, textAlign: "right" }}>Follow-ups scheduled</th>
              <th style={{ ...thStyle, textAlign: "right" }}>Completed</th>
              <th style={{ ...thStyle, textAlign: "right" }}>Missed</th>
            </tr>
          </thead>
          <tbody>
            {data.weekdays.map((day) => (
              <tr key={day.key} style={{ borderTop: "1px solid #F3F4F6" }}>
                <td style={tdStyle}>{day.label}</td>
                <td style={{ ...tdStyle, textAlign: "right" }}>{day.totalCalls}</td>
                <td style={{ ...tdStyle, textAlign: "right" }}>{day.meetingsSet}</td>
                <td style={{ ...tdStyle, textAlign: "right" }}>{day.followUpsDue}</td>
                <td style={{ ...tdStyle, textAlign: "right" }}>{day.followUpsCompleted}</td>
                <td style={{ ...tdStyle, textAlign: "right", color: day.followUpsMissed > 0 ? "#DC2626" : undefined }}>
                  {day.followUpsMissed}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </CardShell>
  );
}

function FollowUpLists({ data }: { data: ReportSummary }) {
  const router = useRouter();
  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
      {(
        [
          ["Today", data.followUps.lists.today, undefined],
          ["Upcoming", data.followUps.lists.upcoming, undefined],
          ["Missed", data.followUps.lists.missed, "#DC2626"],
        ] as const
      ).map(([title, rows, color]) => (
        <div key={title}>
          <div style={{ fontSize: 12, fontWeight: 600, color: color || "#111", marginBottom: 6 }}>
            {title} ({rows.length})
          </div>
          {rows.slice(0, 5).map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => router.push(`/leads/${row.leadId}`)}
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                border: "none",
                background: "transparent",
                padding: "6px 0",
                borderBottom: "1px solid #F3F4F6",
                cursor: "pointer",
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 500, color: color || "#111" }}>{row.company}</div>
              <div style={{ fontSize: 11, color: "#6B7280" }}>{row.scheduledLabel}</div>
            </button>
          ))}
          {rows.length === 0 && <div style={{ fontSize: 11, color: "#9CA3AF" }}>None</div>}
        </div>
      ))}
    </div>
  );
}

export function SectionFollowUpsDaily({
  data,
  openDrill,
}: {
  data: ReportSummary;
  openDrill: OpenDrill;
}) {
  return (
    <CardShell style={{ padding: 16 }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 4px" }}>Follow-ups for today</h3>
      <p style={{ margin: "0 0 12px", fontSize: 12, color: "#6B7280" }}>
        Due, completed, and missed follow-ups. Open a company name to go to the lead.
      </p>
      <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginBottom: 12 }}>
        {[
          ["Scheduled", "Follow-ups due in period", data.followUps.due, "followups_due", "#2563EB"],
          ["Completed", "Marked done", data.followUps.completed, "followups_completed", "#16A34A"],
          ["Missed", "Past due, still open", data.followUps.missed, "followups_missed", "#DC2626"],
        ].map(([label, hint, value, metric, accent]) => (
          <button
            key={String(label)}
            type="button"
            onClick={() => openDrill(metric as ReportMetricKey, String(label))}
            style={{
              border: "1px solid #E5E7EB",
              borderLeft: `3px solid ${accent}`,
              borderRadius: 6,
              padding: 10,
              background: "#fff",
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: "#111" }}>{label}</div>
            <div style={{ fontSize: 10, color: "#6B7280", marginBottom: 4 }}>{hint}</div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{value as number}</div>
          </button>
        ))}
      </div>
      <FollowUpLists data={data} />
    </CardShell>
  );
}

export function SectionFollowUps({ data, openDrill }: { data: ReportSummary; openDrill: OpenDrill }) {
  return (
    <CardShell style={{ padding: 16 }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 4px" }}>
        Follow-ups & re-engagement
      </h3>
      <p style={{ margin: "0 0 12px", fontSize: 12, color: "#6B7280" }}>
        Follow-up completion for this period, plus leads that were unanswered before and later answered.
      </p>
      <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginBottom: 12 }}>
        {[
          ["Scheduled", "Follow-ups due in period", data.followUps.due, "followups_due", "#2563EB"],
          ["Completed", "Marked done", data.followUps.completed, "followups_completed", "#16A34A"],
          ["Missed", "Past due, still open", data.followUps.missed, "followups_missed", "#DC2626"],
        ].map(([label, hint, value, metric, accent]) => (
          <button
            key={String(label)}
            type="button"
            onClick={() => openDrill(metric as ReportMetricKey, String(label))}
            style={{
              border: "1px solid #E5E7EB",
              borderLeft: `3px solid ${accent}`,
              borderRadius: 6,
              padding: 10,
              background: "#fff",
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: "#111" }}>{label}</div>
            <div style={{ fontSize: 10, color: "#6B7280", marginBottom: 4 }}>{hint}</div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{value as number}</div>
          </button>
        ))}
      </div>
      <p style={{ fontSize: 12, color: "#374151", margin: "0 0 12px" }}>
        Reached again{" "}
        <button type="button" style={linkBtn} onClick={() => openDrill("reengaged", "Re-engaged leads")}>
          {data.followUps.reengagement.reengaged}
        </button>{" "}
        {" · "}
        Avg attempts to first answer <strong>{data.followUps.avgAttemptsToFirstAnswer ?? "—"}</strong>
      </p>
      <FollowUpLists data={data} />
    </CardShell>
  );
}

export function SectionReengagement({
  data,
  openDrill,
}: {
  data: ReportSummary;
  openDrill: OpenDrill;
}) {
  return (
    <CardShell style={{ padding: 16 }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 4px" }}>Re-engagement</h3>
      <p style={{ margin: "0 0 12px", fontSize: 12, color: "#6B7280" }}>
        Leads that had no answer earlier and were reached again in this period.
      </p>
      <div
        className="grid gap-3"
        style={{ gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", marginBottom: 14 }}
      >
        <div style={{ border: "1px solid #E5E7EB", borderRadius: 8, padding: 12 }}>
          <div style={{ fontSize: 11, color: "#6B7280" }}>Previously unanswered</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>{data.followUps.reengagement.previouslyUnanswered}</div>
        </div>
        <button
          type="button"
          onClick={() => openDrill("reengaged", "Re-engaged leads")}
          style={{
            border: "1px solid #E5E7EB",
            borderRadius: 8,
            padding: 12,
            background: "#fff",
            textAlign: "left",
            cursor: "pointer",
          }}
        >
          <div style={{ fontSize: 11, color: "#6B7280" }}>Reached again</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "#2563EB" }}>
            {data.followUps.reengagement.reengaged}
          </div>
        </button>
        <div style={{ border: "1px solid #E5E7EB", borderRadius: 8, padding: 12 }}>
          <div style={{ fontSize: 11, color: "#6B7280" }}>Avg attempts to first answer</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>
            {data.followUps.avgAttemptsToFirstAnswer ?? "—"}
          </div>
        </div>
      </div>
      {data.followUps.deadLeads.length > 0 && (
        <>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
            Dead leads that still received calls
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr>
                <th style={thStyle}>Company</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Attempts</th>
              </tr>
            </thead>
            <tbody>
              {data.followUps.deadLeads.slice(0, 10).map((row) => (
                <tr key={row.leadId} style={{ borderTop: "1px solid #F3F4F6" }}>
                  <td style={tdStyle}>{row.company}</td>
                  <td style={{ ...tdStyle, textAlign: "right" }}>{row.attempts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </CardShell>
  );
}

export function SectionStageMovement({ data }: { data: ReportSummary }) {
  return (
    <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
      <CardShell style={{ padding: 16 }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 4px" }}>Stage movement</h3>
        <p style={{ margin: "0 0 12px", fontSize: 12, color: "#6B7280" }}>
          How many leads entered each stage during this period.
        </p>
        {data.stageMovement.length === 0 ? (
          <div style={{ fontSize: 12, color: "#9CA3AF" }}>No stage changes in this period</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr>
                <th style={thStyle}>Stage entered</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Leads</th>
              </tr>
            </thead>
            <tbody>
              {data.stageMovement.map((s) => (
                <tr key={s.stageId} style={{ borderTop: "1px solid #F3F4F6" }}>
                  <td style={tdStyle}>{s.stageName}</td>
                  <td style={{ ...tdStyle, textAlign: "right" }}>{s.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardShell>
      <CardShell style={{ padding: 16 }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 4px" }}>Where leads sit now</h3>
        <p style={{ margin: "0 0 12px", fontSize: 12, color: "#6B7280" }}>
          Current pipeline snapshot for the filtered leads.
        </p>
        {data.stageSnapshot.length === 0 ? (
          <div style={{ fontSize: 12, color: "#9CA3AF" }}>No leads</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr>
                <th style={thStyle}>Current stage</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Leads</th>
              </tr>
            </thead>
            <tbody>
              {data.stageSnapshot.map((s) => (
                <tr key={s.stageId} style={{ borderTop: "1px solid #F3F4F6" }}>
                  <td style={tdStyle}>{s.stageName}</td>
                  <td style={{ ...tdStyle, textAlign: "right" }}>{s.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardShell>
    </div>
  );
}

type NicheSortKey =
  | "label"
  | "totalCalls"
  | "answered"
  | "unanswered"
  | "meetingsBooked";

const NICHE_SORT_COLUMNS: Array<{ key: NicheSortKey; label: string }> = [
  { key: "label", label: "Niche" },
  { key: "totalCalls", label: "Total calls" },
  { key: "answered", label: "Answered" },
  { key: "unanswered", label: "Not answered" },
  { key: "meetingsBooked", label: "Meetings booked" },
];

export function SectionNicheComparison({
  data,
  openDrill,
}: {
  data: ReportSummary;
  openDrill: OpenDrill;
}) {
  const [sort, setSort] = useState<{ key: NicheSortKey; direction: 1 | -1 }>({
    key: "totalCalls",
    direction: -1,
  });
  const rows = [...data.nicheComparison].sort((a, b) => {
    const aValue = a[sort.key];
    const bValue = b[sort.key];
    const difference =
      typeof aValue === "string" && typeof bValue === "string"
        ? aValue.localeCompare(bValue)
        : Number(aValue) - Number(bValue);
    return difference * sort.direction || a.label.localeCompare(b.label);
  });
  const bestNiche = rows.length
    ? rows.reduce((best, row) => (row.answered > best.answered ? row : best))
    : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
        <ChartCard title="Answered calls by niche">
          <NicheAnsweredChart
            rows={data.nicheComparison}
            onSelect={(row) =>
              openDrill("total_calls", `${row.label} — Calls`, {
                groupBy: "niche",
                groupKey: row.key,
              })
            }
          />
        </ChartCard>
        <ChartCard title="Meetings and proposals by niche">
          <NicheResultsChart
            rows={data.nicheComparison}
            onSelect={(row, metric) =>
              openDrill(metric, `${row.label} — ${metric === "meetings_booked" ? "Meetings booked" : "Proposals sent"}`, {
                groupBy: "niche",
                groupKey: row.key,
              })
            }
          />
        </ChartCard>
      </div>
      <CardShell style={{ padding: 16, overflowX: "auto" }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 4px" }}>
          {data.period.type === "monthly" ? "Monthly niche comparison" : "Niche performance"}
        </h3>
        <p style={{ margin: "0 0 12px", fontSize: 12, color: "#6B7280" }}>
          Compare call outcomes across niches. Use the Temperature filter above to compare Hot,
          Warm, or Cold leads.
        </p>
        {data.period.type === "monthly" && (
          <div
            role="status"
            style={{
              padding: "10px 12px",
              marginBottom: 12,
              borderRadius: 6,
              background: "#EFF6FF",
              color: "#1D4ED8",
              fontSize: 12,
            }}
          >
            {bestNiche ? (
              <>
                <strong>Most answered calls this month: {bestNiche.label}</strong>
                {" · "}
                {bestNiche.answered} answered calls
                {" · "}
                {bestNiche.meetingsBooked} meetings
                {" · "}
                {bestNiche.proposalsSent} proposals
              </>
            ) : (
              "No niche data for this month."
            )}
          </div>
        )}
        {rows.length === 0 ? (
          <div style={{ fontSize: 12, color: "#6B7280", padding: "16px 0" }}>
            No niche data for this period.
          </div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ background: "#F9FAFB", textAlign: "left" }}>
                {NICHE_SORT_COLUMNS.map((column) => (
                  <th
                    key={column.key}
                    aria-sort={
                      sort.key === column.key
                        ? sort.direction === 1
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    style={{ ...thStyle, textAlign: column.key === "label" ? "left" : "right" }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setSort((current) =>
                          current.key === column.key
                            ? { key: column.key, direction: current.direction === 1 ? -1 : 1 }
                            : { key: column.key, direction: column.key === "label" ? 1 : -1 },
                        )
                      }
                      style={{
                        border: 0,
                        padding: 0,
                        background: "transparent",
                        color: "inherit",
                        font: "inherit",
                        cursor: "pointer",
                      }}
                    >
                      {column.label}
                      {sort.key === column.key ? (sort.direction === 1 ? " ↑" : " ↓") : ""}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row: NicheComparisonRow) => (
                <tr
                  key={row.key}
                  style={{
                    borderTop: "1px solid #F3F4F6",
                    background: row.key === bestNiche?.key ? "#EFF6FF" : undefined,
                  }}
                >
                  <td style={{ ...tdStyle, fontWeight: row.key === bestNiche?.key ? 700 : 500 }}>
                    {row.label}
                    {row.key === bestNiche?.key && (
                      <span
                        style={{
                          marginLeft: 8,
                          color: "#1D4ED8",
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      >
                        Best
                      </span>
                    )}
                  </td>
                  <td style={{ ...tdStyle, textAlign: "right" }}>
                    <button
                      type="button"
                      onClick={() =>
                        openDrill("total_calls", `${row.label} — Calls`, {
                          groupBy: "niche",
                          groupKey: row.key,
                        })
                      }
                      style={linkBtn}
                    >
                      {row.totalCalls}
                    </button>
                  </td>
                  <td style={{ ...tdStyle, textAlign: "right" }}>
                    <button
                      type="button"
                      onClick={() =>
                        openDrill("answered", `${row.label} — Answered`, {
                          groupBy: "niche",
                          groupKey: row.key,
                        })
                      }
                      style={linkBtn}
                    >
                      {row.answered}
                    </button>
                  </td>
                  <td style={{ ...tdStyle, textAlign: "right" }}>
                    <button
                      type="button"
                      onClick={() =>
                        openDrill("unanswered", `${row.label} — Not answered`, {
                          groupBy: "niche",
                          groupKey: row.key,
                        })
                      }
                      style={linkBtn}
                    >
                      {row.unanswered}
                    </button>
                  </td>
                  <td style={{ ...tdStyle, textAlign: "right" }}>
                    <button
                      type="button"
                      onClick={() =>
                        openDrill("meetings_booked", `${row.label} — Meetings booked`, {
                          groupBy: "niche",
                          groupKey: row.key,
                        })
                      }
                      style={linkBtn}
                    >
                      {row.meetingsBooked}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardShell>
    </div>
  );
}
