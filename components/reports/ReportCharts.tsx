"use client";

import type { CSSProperties, ReactNode } from "react";
import type { NicheComparisonRow, WeekdayReportRow } from "@/components/reports/types";

type TrendPoint = {
  key: string;
  label: string;
  answered: number;
  unanswered: number;
};
type OutcomePoint = { outcome: string; label: string; count: number };

const COLORS = {
  answered: "#16A34A",
  unanswered: "#D97706",
  palette: ["#16A34A", "#D97706", "#6366F1", "#6366F1", "#F59E0B", "#6366F1"],
};
const OUTCOME_COLORS: Record<string, string> = {
  answered: "#16A34A",
  no_answer: "#D97706",
  try_again: "#EA580C",
  callback_requested: "#6366F1",
  proposal_discussed: "#6366F1",
  meeting_set: "#F59E0B",
  portfolio_sent: "#6366F1",
};

export function TrendChart({
  points,
  bucket,
  onSelect,
}: {
  points: TrendPoint[];
  bucket: string;
  onSelect: (point: TrendPoint, metric: "answered" | "unanswered") => void;
}) {
  const width = 640;
  const height = 220;
  const pad = { t: 16, r: 16, b: 36, l: 36 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const max = Math.max(1, ...points.map((p) => p.answered + p.unanswered));
  const n = Math.max(points.length, 1);
  const gap = innerW / n;
  return (
    <div>
      <div className="flex items-center gap-4 mb-2" style={{ fontSize: 11, color: "#6B7280" }}>
        <span className="inline-flex items-center gap-1">
          <span style={{ width: 10, height: 10, background: COLORS.answered, borderRadius: 2 }} /> Answered
        </span>
        <span className="inline-flex items-center gap-1">
          <span style={{ width: 10, height: 10, background: COLORS.unanswered, borderRadius: 2 }} /> Unanswered
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={220}
        role="img"
        aria-label={bucket === "hour" ? "Calls by hour, answered and not answered" : "Calls trend, answered and not answered"}
      >
        {[0.25, 0.5, 0.75, 1].map((f) => {
          const y = pad.t + innerH * (1 - f);
          return (
            <g key={f}>
              <line x1={pad.l} x2={width - pad.r} y1={y} y2={y} stroke="#E5E7EB" strokeWidth={1} />
              <text x={pad.l - 6} y={y + 3} textAnchor="end" fontSize={10} fill="#9CA3AF">
                {Math.round(max * f)}
              </text>
            </g>
          );
        })}
        {points.map((p, i) => {
          const x = pad.l + gap * i + gap * 0.15;
          const barW = gap * 0.7;
          const ansH = (p.answered / max) * innerH;
          const unH = (p.unanswered / max) * innerH;
          const base = pad.t + innerH;
          return (
            <g key={p.key}>
              <title>{`${p.label}: ${p.answered} answered, ${p.unanswered} not answered`}</title>
              <rect
                x={x}
                y={base - unH - ansH}
                width={barW}
                height={ansH}
                fill={COLORS.answered}
                rx={2}
                role="button"
                tabIndex={0}
                aria-label={`${p.label}: ${p.answered} answered calls`}
                style={{ cursor: "pointer" }}
                onClick={() => onSelect(p, "answered")}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(p, "answered");
                  }
                }}
              />
              <rect
                x={x}
                y={base - unH}
                width={barW}
                height={unH}
                fill={COLORS.unanswered}
                rx={2}
                role="button"
                tabIndex={0}
                aria-label={`${p.label}: ${p.unanswered} not answered calls`}
                style={{ cursor: "pointer" }}
                onClick={() => onSelect(p, "unanswered")}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(p, "unanswered");
                  }
                }}
              />
              {(n <= 14 || i % Math.ceil(n / 10) === 0) && (
                <text x={x + barW / 2} y={height - 10} textAnchor="middle" fontSize={9} fill="#6B7280">
                  {p.label.length > 8 ? `${p.label.slice(0, 7)}…` : p.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function WeekdayCallsChart({ points }: { points: WeekdayReportRow[] }) {
  const width = 640;
  const height = 220;
  const pad = { t: 18, r: 16, b: 34, l: 38 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const max = Math.max(1, ...points.map((point) => point.totalCalls));
  const gap = innerW / Math.max(points.length, 1);
  const answeredColor = COLORS.answered;
  const unansweredColor = COLORS.unanswered;

  return (
    <div>
      <div className="flex items-center gap-4 mb-2" style={{ fontSize: 11, color: "#6B7280" }}>
        <span className="inline-flex items-center gap-1">
          <span style={{ width: 10, height: 10, background: answeredColor, borderRadius: 2 }} />
          Answered
        </span>
        <span className="inline-flex items-center gap-1">
          <span style={{ width: 10, height: 10, background: unansweredColor, borderRadius: 2 }} />
          Not answered
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img" aria-label="Monday to Friday call volume, split by answered and unanswered calls">
        {[0.25, 0.5, 0.75, 1].map((fraction) => {
          const y = pad.t + innerH * (1 - fraction);
          return (
            <g key={fraction}>
              <line x1={pad.l} x2={width - pad.r} y1={y} y2={y} stroke="#E5E7EB" />
              <text x={pad.l - 6} y={y + 3} textAnchor="end" fontSize={10} fill="#9CA3AF">
                {Math.round(max * fraction)}
              </text>
            </g>
          );
        })}
        {points.map((point, index) => {
          const x = pad.l + gap * index + gap * 0.22;
          const barWidth = gap * 0.56;
          const base = pad.t + innerH;
          const answeredHeight = (point.answered / max) * innerH;
          const unansweredHeight = (point.unanswered / max) * innerH;
          return (
            <g key={point.key}>
              <title>{`${point.label}: ${point.totalCalls} calls, ${point.answered} answered, ${point.unanswered} not answered, ${point.meetingsSet} Meeting Set outcomes`}</title>
              <rect x={x} y={base - answeredHeight} width={barWidth} height={answeredHeight} rx={2} fill={answeredColor} />
              <rect x={x} y={base - answeredHeight - unansweredHeight} width={barWidth} height={unansweredHeight} rx={2} fill={unansweredColor} />
              <text x={x + barWidth / 2} y={height - 10} textAnchor="middle" fontSize={10} fill="#6B7280">
                {point.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function WeekdayFollowUpsChart({ points }: { points: WeekdayReportRow[] }) {
  const width = 640;
  const height = 220;
  const pad = { t: 18, r: 16, b: 34, l: 38 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const max = Math.max(1, ...points.map((point) => point.followUpsDue));
  const gap = innerW / Math.max(points.length, 1);
  const series = [
    { key: "due", label: "Scheduled", color: "#6366F1", value: (point: WeekdayReportRow) => point.followUpsDue },
    { key: "completed", label: "Completed", color: "#16A34A", value: (point: WeekdayReportRow) => point.followUpsCompleted },
    { key: "missed", label: "Missed", color: "#DC2626", value: (point: WeekdayReportRow) => point.followUpsMissed },
  ];

  return (
    <div>
      <div className="flex items-center gap-4 mb-2 flex-wrap" style={{ fontSize: 11, color: "#6B7280" }}>
        {series.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1">
            <span style={{ width: 10, height: 10, background: item.color, borderRadius: 2 }} />
            {item.label}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img" aria-label="Monday to Friday scheduled, completed, and missed follow-ups">
        {[0.25, 0.5, 0.75, 1].map((fraction) => {
          const y = pad.t + innerH * (1 - fraction);
          return (
            <g key={fraction}>
              <line x1={pad.l} x2={width - pad.r} y1={y} y2={y} stroke="#E5E7EB" />
              <text x={pad.l - 6} y={y + 3} textAnchor="end" fontSize={10} fill="#9CA3AF">
                {Math.round(max * fraction)}
              </text>
            </g>
          );
        })}
        {points.map((point, index) => {
          const groupWidth = gap * 0.66;
          const barWidth = groupWidth / (series.length * 1.5);
          const startX = pad.l + gap * index + (gap - groupWidth) / 2;
          const base = pad.t + innerH;
          return (
            <g key={point.key}>
              <title>{`${point.label}: ${point.followUpsDue} scheduled, ${point.followUpsCompleted} completed, ${point.followUpsMissed} missed`}</title>
              {series.map((item, seriesIndex) => {
                const value = item.value(point);
                const barHeight = (value / max) * innerH;
                return (
                  <rect
                    key={item.key}
                    x={startX + seriesIndex * barWidth * 1.5}
                    y={base - barHeight}
                    width={barWidth}
                    height={barHeight}
                    rx={2}
                    fill={item.color}
                  />
                );
              })}
              <text x={pad.l + gap * index + gap / 2} y={height - 10} textAnchor="middle" fontSize={10} fill="#6B7280">
                {point.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function NicheAnsweredChart({
  rows,
  onSelect,
}: {
  rows: NicheComparisonRow[];
  onSelect: (row: NicheComparisonRow) => void;
}) {
  const visibleRows = rows.filter((row) => row.answered > 0);
  if (visibleRows.length === 0) {
    return (
      <div style={{ fontSize: 12, color: "#6B7280", padding: "20px 0" }}>
        No answered calls in this period.
      </div>
    );
  }

  const width = 640;
  const left = 150;
  const right = 42;
  const top = 18;
  const rowHeight = 32;
  const height = top + visibleRows.length * rowHeight + 32;
  const plotWidth = width - left - right;
  const max = Math.max(1, ...visibleRows.map((row) => row.answered));

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      height={height}
      role="img"
      aria-label="Answered calls by niche"
    >
      {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
        const value = Math.round(max * fraction);
        const x = left + plotWidth * fraction;
        return (
          <g key={`${fraction}-${value}`}>
            <line x1={x} x2={x} y1={top - 4} y2={height - 28} stroke="#E5E7EB" />
            <text x={x} y={height - 8} textAnchor="middle" fontSize={10} fill="#6B7280">
              {value}
            </text>
          </g>
        );
      })}
      {visibleRows.map((row, index) => {
        const y = top + index * rowHeight;
        const barWidth = (plotWidth * row.answered) / max;
        return (
          <g key={row.key}>
            <text x={left - 8} y={y + 15} textAnchor="end" fontSize={11} fill="#374151">
              {row.label.length > 22 ? `${row.label.slice(0, 21)}…` : row.label}
            </text>
            <rect x={left} y={y + 3} width={plotWidth} height={18} rx={3} fill="#F3F4F6" />
            <rect
              x={left}
              y={y + 3}
              width={barWidth}
              height={18}
              rx={3}
              fill="#16A34A"
              role="button"
              tabIndex={0}
              aria-label={`${row.label}: ${row.answered} answered calls; view calls`}
              style={{ cursor: "pointer" }}
              onClick={() => onSelect(row)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect(row);
                }
              }}
            >
              <title>{`${row.label}: ${row.answered} answered calls`}</title>
            </rect>
            <text
              x={Math.min(left + barWidth + 6, width - right + 4)}
              y={y + 16}
              fontSize={10}
              fill="#374151"
            >
              {row.answered}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function NicheResultsChart({
  rows,
  onSelect,
}: {
  rows: NicheComparisonRow[];
  onSelect: (row: NicheComparisonRow, metric: "meetings_booked" | "proposals_sent") => void;
}) {
  const visibleRows = rows.filter(
    (row) => row.totalCalls > 0 || row.meetingsBooked > 0 || row.proposalsSent > 0,
  );
  if (visibleRows.length === 0) {
    return (
      <div style={{ fontSize: 12, color: "#6B7280", padding: "20px 0" }}>
        No meetings or proposals in this period.
      </div>
    );
  }

  const width = 640;
  const left = 150;
  const right = 24;
  const top = 18;
  const rowHeight = 42;
  const height = top + visibleRows.length * rowHeight + 30;
  const plotWidth = width - left - right;
  const max = Math.max(
    1,
    ...visibleRows.map((row) => Math.max(row.meetingsBooked, row.proposalsSent)),
  );

  return (
    <div>
      <div className="flex items-center gap-4 mb-2" style={{ fontSize: 11, color: "#6B7280" }}>
        <span className="inline-flex items-center gap-1">
          <span style={{ width: 10, height: 10, background: "#F59E0B", borderRadius: 2 }} />
          Meetings booked
        </span>
        <span className="inline-flex items-center gap-1">
          <span style={{ width: 10, height: 10, background: "#6366F1", borderRadius: 2 }} />
          Proposals sent
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        role="img"
        aria-label="Grouped comparison of meetings booked and proposals sent by niche"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const value = Math.round(max * fraction);
          const x = left + plotWidth * fraction;
          return (
            <g key={`${fraction}-${value}`}>
              <line x1={x} x2={x} y1={top - 4} y2={height - 26} stroke="#E5E7EB" />
              <text x={x} y={height - 7} textAnchor="middle" fontSize={10} fill="#6B7280">
                {value}
              </text>
            </g>
          );
        })}
        {visibleRows.map((row, index) => {
          const y = top + index * rowHeight;
          const meetingWidth = (plotWidth * row.meetingsBooked) / max;
          const proposalWidth = (plotWidth * row.proposalsSent) / max;
          return (
            <g key={row.key}>
              <text x={left - 8} y={y + 19} textAnchor="end" fontSize={11} fill="#374151">
                {row.label.length > 22 ? `${row.label.slice(0, 21)}…` : row.label}
              </text>
              <rect
                x={left}
                y={y + 2}
                width={meetingWidth}
                height={12}
                rx={2}
                fill="#F59E0B"
                role="button"
                tabIndex={0}
                aria-label={`${row.label}: ${row.meetingsBooked} meetings booked`}
                style={{ cursor: "pointer" }}
                onClick={() => onSelect(row, "meetings_booked")}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(row, "meetings_booked");
                  }
                }}
              >
                <title>{`${row.label}: ${row.meetingsBooked} meetings booked`}</title>
              </rect>
              <rect
                x={left}
                y={y + 17}
                width={proposalWidth}
                height={12}
                rx={2}
                fill="#6366F1"
                role="button"
                tabIndex={0}
                aria-label={`${row.label}: ${row.proposalsSent} proposals sent`}
                style={{ cursor: "pointer" }}
                onClick={() => onSelect(row, "proposals_sent")}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(row, "proposals_sent");
                  }
                }}
              >
                <title>{`${row.label}: ${row.proposalsSent} proposals sent`}</title>
              </rect>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function OutcomeChart({
  points,
  onSelect,
}: {
  points: OutcomePoint[];
  onSelect: (point: OutcomePoint) => void;
}) {
  const total = points.reduce((s, p) => s + p.count, 0) || 1;
  const size = 180;
  const cx = size / 2;
  const cy = size / 2;
  const r = 62;
  const stroke = 28;
  let angle = -Math.PI / 2;

  const arcs = points.map((p, i) => {
    const slice = (p.count / total) * Math.PI * 2;
    const start = angle;
    angle += slice || 0.0001;
    const large = slice > Math.PI ? 1 : 0;
    const x1 = cx + r * Math.cos(start);
    const y1 = cy + r * Math.sin(start);
    const x2 = cx + r * Math.cos(angle);
    const y2 = cy + r * Math.sin(angle);
    return {
      ...p,
      color: OUTCOME_COLORS[p.outcome] ?? COLORS.palette[i % COLORS.palette.length],
      d: `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`,
    };
  });

  return (
    <div className="flex items-center gap-6 flex-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Call outcome breakdown">
        <title>Call outcome breakdown</title>
        {points.every((p) => p.count === 0) ? (
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#E5E7EB" strokeWidth={stroke} />
        ) : (
          arcs.map((a) => (
            <path
              key={a.outcome}
              d={a.d}
              fill="none"
              stroke={a.color}
              strokeWidth={stroke}
              strokeLinecap="butt"
              role={a.count > 0 ? "button" : undefined}
              tabIndex={a.count > 0 ? 0 : undefined}
              aria-label={a.count > 0 ? `${a.label}: ${a.count} calls` : undefined}
              style={a.count > 0 ? { cursor: "pointer" } : undefined}
              onClick={() => a.count > 0 && onSelect(a)}
              onKeyDown={(event) => {
                if (a.count > 0 && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault();
                  onSelect(a);
                }
              }}
            >
              <title>{`${a.label}: ${a.count} calls`}</title>
            </path>
          ))
        )}
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize={18} fontWeight={700} fill="#111111">
          {points.reduce((s, p) => s + p.count, 0)}
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" fontSize={11} fill="#6B7280">
          calls
        </text>
      </svg>
      <div className="flex flex-col gap-1.5 min-w-[160px]">
        {arcs.map((a) => (
          <div key={a.outcome} className="flex items-center gap-2" style={{ fontSize: 12, color: "#374151" }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: a.color, display: "inline-block" }} />
            <span className="flex-1">{a.label}</span>
            <span style={{ fontWeight: 600 }}>{a.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartCard({
  title,
  children,
  style,
}: {
  title: string;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div
      style={{
        background: "#FFFFFF",
        border: "1px solid #E5E7EB",
        borderRadius: 8,
        boxShadow: "0 1px 3px rgba(17,17,17,0.06)",
        padding: "16px 20px",
        ...style,
      }}
    >
      <h3 style={{ fontSize: 14, fontWeight: 600, color: "#111111", marginBottom: 12 }}>{title}</h3>
      {children}
    </div>
  );
}
