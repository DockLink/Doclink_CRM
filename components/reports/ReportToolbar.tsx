"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import type { FiltersState, ReportSummary } from "@/components/reports/types";
import { chipStyle, inputStyle } from "@/components/reports/styles";
import { templateFor } from "@/components/reports/templates";
import { addDaysYmd, weekMondayYmd } from "@/lib/report-period";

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

function toggleValue(list: string[], value: string) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function MultiSelect({
  label,
  options,
  values,
  onChange,
}: {
  label: string;
  options: Array<{ value: string; label: string }>;
  values: string[];
  onChange: (next: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ position: "relative", minWidth: 0 }}>
      <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 4 }}>{label}</div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          height: 34,
          width: "100%",
          border: "1px solid #E5E7EB",
          borderRadius: 6,
          background: values.length ? "#E3F7F5" : "#fff",
          fontSize: 12,
          color: "#111",
          padding: "0 10px",
          textAlign: "left",
          cursor: "pointer",
        }}
      >
        {values.length ? `${values.length} selected` : "Any"}
      </button>
      {open && (
        <div
          style={{
            position: "absolute",
            zIndex: 40,
            top: 58,
            left: 0,
            right: 0,
            minWidth: 200,
            maxHeight: 220,
            overflowY: "auto",
            background: "#fff",
            border: "1px solid #E5E7EB",
            borderRadius: 8,
            boxShadow: "0 8px 24px rgba(0,0,0,0.08)",
            padding: 8,
          }}
        >
          {options.map((opt) => (
            <label
              key={opt.value}
              className="flex items-center gap-2"
              style={{ fontSize: 12, padding: "4px 6px", cursor: "pointer" }}
            >
              <input
                type="checkbox"
                checked={values.includes(opt.value)}
                onChange={() => onChange(toggleValue(values, opt.value))}
              />
              {opt.label}
            </label>
          ))}
          <button
            type="button"
            onClick={() => setOpen(false)}
            style={{
              marginTop: 6,
              width: "100%",
              height: 28,
              border: "none",
              borderRadius: 4,
              background: "#E3F7F5",
              color: "#0E7A70",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
}

const PERIODS: Array<{ id: FiltersState["period"]; label: string }> = [
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "custom", label: "Custom" },
];

type Chip = { key: string; label: string; onRemove: () => void };

export function ReportToolbar({
  filters,
  setFilters,
  queryString,
  meta,
  todayYmd,
  onClearAdvanced,
}: {
  filters: FiltersState;
  setFilters: Dispatch<SetStateAction<FiltersState>>;
  queryString: string;
  meta: ReportSummary["meta"] | null;
  todayYmd: () => string;
  onClearAdvanced: () => void;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const focus = templateFor(filters.period).focus;

  useEffect(() => {
    if (!exportOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [exportOpen]);

  const applyPreset = (preset: "7" | "30" | "90" | "year") => {
    const today = todayYmd();
    if (preset === "year") {
      setFilters((f) => ({
        ...f,
        period: "custom",
        start: `${today.slice(0, 4)}-01-01`,
        end: today,
      }));
      return;
    }
    const days = Number(preset);
    setFilters((f) => ({
      ...f,
      period: "custom",
      start: addDaysYmd(today, -(days - 1)),
      end: today,
    }));
  };

  const setPeriod = (period: FiltersState["period"]) => {
    setFilters((f) => ({
      ...f,
      period,
      date: period === "weekly" ? weekMondayYmd(f.date || todayYmd()) : f.date || todayYmd(),
    }));
  };

  const activeCount =
    filters.niches.length +
    filters.priorities.length +
    filters.stageIds.length +
    filters.assigneeIds.length +
    filters.sourceIds.length;

  const chips: Chip[] = [];
  if (meta) {
    for (const n of filters.niches) {
      const label = n === "__none__" ? "No niche" : meta.niches.find((x) => x.label === n)?.label || n;
      chips.push({
        key: `niche:${n}`,
        label: `Niche: ${label}`,
        onRemove: () => setFilters((f) => ({ ...f, niches: f.niches.filter((v) => v !== n) })),
      });
    }
    for (const p of filters.priorities) {
      const label = meta.priorities.find((x) => x.key === p)?.label || p;
      chips.push({
        key: `pri:${p}`,
        label: `Temp: ${label}`,
        onRemove: () => setFilters((f) => ({ ...f, priorities: f.priorities.filter((v) => v !== p) })),
      });
    }
    for (const id of filters.stageIds) {
      const label = meta.stages.find((x) => x.id === id)?.name || id;
      chips.push({
        key: `stage:${id}`,
        label: `Stage: ${label}`,
        onRemove: () => setFilters((f) => ({ ...f, stageIds: f.stageIds.filter((v) => v !== id) })),
      });
    }
    for (const id of filters.assigneeIds) {
      const label = meta.assignees.find((x) => x.id === id)?.name || id;
      chips.push({
        key: `assignee:${id}`,
        label: `Assignee: ${label}`,
        onRemove: () =>
          setFilters((f) => ({ ...f, assigneeIds: f.assigneeIds.filter((v) => v !== id) })),
      });
    }
    for (const id of filters.sourceIds) {
      const label =
        id === "__none__" ? "No source" : meta.sources.find((x) => x.id === id)?.name || id;
      chips.push({
        key: `source:${id}`,
        label: `Source: ${label}`,
        onRemove: () => setFilters((f) => ({ ...f, sourceIds: f.sourceIds.filter((v) => v !== id) })),
      });
    }
  }

  const exportItems = [
    { format: "xlsx", label: "Excel (.xlsx)" },
    { format: "csv", label: "CSV" },
    { format: "pdf", label: "PDF" },
  ] as const;

  return (
    <CardShell style={{ padding: 16 }}>
      {/* Row A — report picker */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div style={{ flex: "1 1 420px", minWidth: 0 }}>
          <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 6, fontWeight: 600 }}>
            Report type
          </div>
          <div
            role="tablist"
            aria-label="Report period"
            style={{
              display: "inline-flex",
              border: "1px solid #E5E7EB",
              borderRadius: 8,
              overflow: "hidden",
              background: "#F9FAFB",
            }}
          >
            {PERIODS.map((p) => {
              const active = filters.period === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPeriod(p.id)}
                  style={{
                    height: 36,
                    padding: "0 16px",
                    border: "none",
                    borderRight: p.id !== "custom" ? "1px solid #E5E7EB" : "none",
                    background: active ? "#0E7A70" : "transparent",
                    color: active ? "#fff" : "#374151",
                    fontSize: 13,
                    fontWeight: active ? 600 : 500,
                    cursor: "pointer",
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <p style={{ margin: "8px 0 0", fontSize: 12, color: "#6B7280" }}>{focus}</p>
        </div>

        <div className="flex flex-wrap items-end gap-3" style={{ flex: "1 1 320px" }}>
          {filters.period !== "custom" ? (
            <label style={{ fontSize: 11, color: "#6B7280", fontWeight: 600 }}>
              {filters.period === "monthly" ? "Month" : filters.period === "weekly" ? "Week of" : "Date"}
              <input
                type={filters.period === "monthly" ? "month" : "date"}
                value={
                  filters.period === "monthly" ? filters.date.slice(0, 7) : filters.date
                }
                onChange={(e) => {
                  const v = e.target.value;
                  setFilters((f) => ({
                    ...f,
                    date: filters.period === "monthly" ? `${v}-01` : v,
                  }));
                }}
                style={{ ...inputStyle, minWidth: 160 }}
              />
            </label>
          ) : (
            <>
              <label style={{ fontSize: 11, color: "#6B7280", fontWeight: 600 }}>
                Start
                <input
                  type="date"
                  value={filters.start}
                  onChange={(e) => setFilters((f) => ({ ...f, start: e.target.value }))}
                  style={inputStyle}
                />
              </label>
              <label style={{ fontSize: 11, color: "#6B7280", fontWeight: 600 }}>
                End
                <input
                  type="date"
                  value={filters.end}
                  onChange={(e) => setFilters((f) => ({ ...f, end: e.target.value }))}
                  style={inputStyle}
                />
              </label>
              <div className="flex gap-1 flex-wrap" style={{ paddingBottom: 2 }}>
                {([
                  ["7", "7d"],
                  ["30", "30d"],
                  ["90", "90d"],
                  ["year", "YTD"],
                ] as const).map(([k, label]) => (
                  <button key={k} type="button" onClick={() => applyPreset(k)} style={{ ...chipStyle, height: 28, padding: "0 8px" }}>
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}

          <div ref={exportRef} style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              style={{
                ...chipStyle,
                background: "#0E7A70",
                color: "#fff",
                borderColor: "#0E7A70",
                gap: 6,
                fontWeight: 600,
              }}
            >
              Export
              <span aria-hidden style={{ fontSize: 10 }}>▾</span>
            </button>
            {exportOpen && (
              <div
                style={{
                  position: "absolute",
                  right: 0,
                  top: 40,
                  zIndex: 40,
                  minWidth: 160,
                  background: "#fff",
                  border: "1px solid #E5E7EB",
                  borderRadius: 8,
                  boxShadow: "0 8px 24px rgba(0,0,0,0.1)",
                  padding: 6,
                }}
              >
                {exportItems.map((item) => (
                  <a
                    key={item.format}
                    href={`/api/reports/export?${queryString}&format=${item.format}`}
                    onClick={() => setExportOpen(false)}
                    style={{
                      display: "block",
                      padding: "8px 10px",
                      fontSize: 12,
                      color: "#111",
                      textDecoration: "none",
                      borderRadius: 4,
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLAnchorElement).style.background = "#F3F4F6";
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLAnchorElement).style.background = "transparent";
                    }}
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row B — advanced filters */}
      <div style={{ marginTop: 14, borderTop: "1px solid #F3F4F6", paddingTop: 12 }}>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            style={{
              ...chipStyle,
              background: filtersOpen || activeCount ? "#E3F7F5" : "#fff",
              color: "#0E7A70",
              borderColor: activeCount ? "#9DE0D9" : "#E5E7EB",
              fontWeight: 600,
              gap: 8,
            }}
          >
            Filters
            {activeCount > 0 ? (
              <span
                style={{
                  minWidth: 18,
                  height: 18,
                  borderRadius: 9,
                  background: "#0E7A70",
                  color: "#fff",
                  fontSize: 11,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "0 5px",
                }}
              >
                {activeCount}
              </span>
            ) : null}
            <span aria-hidden style={{ fontSize: 10 }}>{filtersOpen ? "▴" : "▾"}</span>
          </button>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onClearAdvanced}
              style={{ ...chipStyle, background: "#F3F4F6", color: "#374151" }}
            >
              Clear filters
            </button>
          )}
        </div>

        {chips.length > 0 && (
          <div className="flex flex-wrap gap-1.5" style={{ marginTop: 10 }}>
            {chips.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={c.onRemove}
                title="Remove filter"
                style={{
                  height: 26,
                  border: "1px solid #D1D5DB",
                  borderRadius: 999,
                  padding: "0 10px",
                  fontSize: 11,
                  background: "#F9FAFB",
                  color: "#374151",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                {c.label}
                <span style={{ color: "#9CA3AF" }}>×</span>
              </button>
            ))}
          </div>
        )}

        {filtersOpen && meta && (
          <div
            className="grid gap-3"
            style={{
              marginTop: 12,
              gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
            }}
          >
            <MultiSelect
              label="Niche"
              values={filters.niches}
              onChange={(niches) => setFilters((f) => ({ ...f, niches }))}
              options={[
                ...meta.niches.map((n) => ({ value: n.label, label: n.label })),
                { value: "__none__", label: "No niche" },
              ]}
            />
            <MultiSelect
              label="Temperature"
              values={filters.priorities}
              onChange={(priorities) => setFilters((f) => ({ ...f, priorities }))}
              options={meta.priorities.map((p) => ({ value: p.key, label: p.label }))}
            />
            <MultiSelect
              label="Stage"
              values={filters.stageIds}
              onChange={(stageIds) => setFilters((f) => ({ ...f, stageIds }))}
              options={meta.stages.map((s) => ({ value: s.id, label: s.name }))}
            />
            <MultiSelect
              label="Assignee"
              values={filters.assigneeIds}
              onChange={(assigneeIds) => setFilters((f) => ({ ...f, assigneeIds }))}
              options={meta.assignees.map((a) => ({ value: a.id, label: a.name }))}
            />
            <MultiSelect
              label="Source"
              values={filters.sourceIds}
              onChange={(sourceIds) => setFilters((f) => ({ ...f, sourceIds }))}
              options={[
                ...meta.sources.map((s) => ({ value: s.id, label: s.name })),
                { value: "__none__", label: "No source" },
              ]}
            />
          </div>
        )}

        {filtersOpen && !meta && (
          <p style={{ margin: "10px 0 0", fontSize: 12, color: "#9CA3AF" }}>
            Filter options load with the report.
          </p>
        )}
      </div>
    </CardShell>
  );
}
