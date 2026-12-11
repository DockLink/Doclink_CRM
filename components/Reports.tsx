"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PeriodTemplate } from "@/components/reports/PeriodTemplate";
import { ReportToolbar } from "@/components/reports/ReportToolbar";
import { templateFor } from "@/components/reports/templates";
import type { DrillLead, FiltersState, ReportSummary } from "@/components/reports/types";
import { chipStyle, inputStyle, thStyle, tdStyle } from "@/components/reports/styles";
import type { ReportMetricKey } from "@/lib/reports/constants";
import { todayColomboDateOnly } from "@/lib/finance-format";
import { addDaysYmd, toYmd } from "@/lib/report-period";

function todayYmd() {
  return toYmd(todayColomboDateOnly());
}

function defaultFilters(): FiltersState {
  const today = todayYmd();
  return {
    period: "daily",
    date: today,
    start: addDaysYmd(today, -6),
    end: today,
    niches: [],
    priorities: [],
    stageIds: [],
    assigneeIds: [],
    sourceIds: [],
    groupBy: "niche",
    groupBy2: "",
  };
}

function filtersFromUrl(search: string): FiltersState {
  const sp = new URLSearchParams(search);
  const base = defaultFilters();
  const period = (sp.get("period") || base.period) as FiltersState["period"];
  return {
    period: ["daily", "weekly", "monthly", "custom"].includes(period) ? period : base.period,
    date: sp.get("date") || base.date,
    start: sp.get("start") || base.start,
    end: sp.get("end") || base.end,
    niches: (sp.get("niche") || "").split(",").filter(Boolean),
    priorities: (sp.get("priority") || "").split(",").filter(Boolean),
    stageIds: (sp.get("stageId") || "").split(",").filter(Boolean),
    assigneeIds: (sp.get("assigneeId") || "").split(",").filter(Boolean),
    sourceIds: (sp.get("sourceId") || "").split(",").filter(Boolean),
    groupBy: (["niche", "temperature", "stage"].includes(sp.get("groupBy") || "")
      ? sp.get("groupBy")
      : "niche") as FiltersState["groupBy"],
    groupBy2: (["niche", "temperature", "stage", ""].includes(sp.get("groupBy2") || "")
      ? sp.get("groupBy2") || ""
      : "temperature") as FiltersState["groupBy2"],
  };
}

function filtersToParams(f: FiltersState): URLSearchParams {
  const sp = new URLSearchParams();
  sp.set("period", f.period);
  if (f.period === "custom") {
    sp.set("start", f.start);
    sp.set("end", f.end);
  } else {
    sp.set("date", f.date);
  }
  if (f.niches.length) sp.set("niche", f.niches.join(","));
  if (f.priorities.length) sp.set("priority", f.priorities.join(","));
  if (f.stageIds.length) sp.set("stageId", f.stageIds.join(","));
  if (f.assigneeIds.length) sp.set("assigneeId", f.assigneeIds.join(","));
  if (f.sourceIds.length) sp.set("sourceId", f.sourceIds.join(","));
  sp.set("groupBy", f.groupBy);
  if (f.groupBy2) sp.set("groupBy2", f.groupBy2);
  return sp;
}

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

export function Reports() {
  const router = useRouter();
  const [filters, setFilters] = useState<FiltersState>(() =>
    typeof window !== "undefined" ? filtersFromUrl(window.location.search) : defaultFilters(),
  );
  const [data, setData] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [drill, setDrill] = useState<{
    metric: ReportMetricKey;
    title: string;
    groupKey?: string;
    groupKey2?: string;
    outcome?: string;
    groupBy?: "niche" | "temperature" | "stage";
    bucketType?: "hour" | "day" | "week";
    bucketKey?: string;
  } | null>(null);
  const [drillLeads, setDrillLeads] = useState<DrillLead[]>([]);
  const [drillTotal, setDrillTotal] = useState(0);
  const [drillPage, setDrillPage] = useState(1);
  const [drillQ, setDrillQ] = useState("");
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillError, setDrillError] = useState<string | null>(null);

  const queryString = useMemo(() => filtersToParams(filters).toString(), [filters]);
  const focus = templateFor(filters.period).focus;

  useEffect(() => {
    const url = `/reports?${queryString}`;
    window.history.replaceState(null, "", url);
  }, [queryString]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports/summary?${queryString}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load report");
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load the report");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDrill = (
    metric: ReportMetricKey,
    title: string,
    extra?: {
      groupBy?: "niche" | "temperature" | "stage";
      groupKey?: string;
      groupKey2?: string;
      outcome?: string;
      bucketType?: "hour" | "day" | "week";
      bucketKey?: string;
    },
  ) => {
    setDrill({ metric, title, ...extra });
    setDrillPage(1);
    setDrillQ("");
    setDrillError(null);
  };

  useEffect(() => {
    if (!drill) return;
    let cancelled = false;
    (async () => {
      setDrillLoading(true);
      try {
        const sp = filtersToParams(filters);
        sp.set("metric", drill.metric);
        sp.set("page", String(drillPage));
        sp.set("pageSize", "25");
        if (drillQ) sp.set("q", drillQ);
        if (drill.groupKey) sp.set("groupKey", drill.groupKey);
        if (drill.groupKey2) sp.set("groupKey2", drill.groupKey2);
        if (drill.groupBy) sp.set("groupBy", drill.groupBy);
        if (drill.outcome) sp.set("outcome", drill.outcome);
        if (drill.bucketType) sp.set("bucketType", drill.bucketType);
        if (drill.bucketKey) sp.set("bucketKey", drill.bucketKey);
        const res = await fetch(`/api/reports/leads?${sp}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load leads");
        if (!cancelled) {
          setDrillError(null);
          setDrillLeads(json.leads || []);
          setDrillTotal(json.total || 0);
        }
      } catch (e) {
        if (!cancelled) {
          setDrillError(e instanceof Error ? e.message : "Unable to load leads for this metric.");
          setDrillLeads([]);
          setDrillTotal(0);
        }
      } finally {
        if (!cancelled) setDrillLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [drill, drillPage, drillQ, filters]);

  const clearAdvanced = () => {
    setFilters((f) => ({
      ...f,
      niches: [],
      priorities: [],
      stageIds: [],
      assigneeIds: [],
      sourceIds: [],
    }));
  };

  return (
    <div className="flex flex-col gap-4" style={{ padding: "20px 24px 40px", maxWidth: 1400 }}>
      <ReportToolbar
        filters={filters}
        setFilters={setFilters}
        queryString={queryString}
        meta={data?.meta ?? null}
        todayYmd={todayYmd}
        onClearAdvanced={clearAdvanced}
      />

      {loading && (
        <div style={{ padding: 40, textAlign: "center", color: "#6B7280", fontSize: 14 }}>
          Loading report…
        </div>
      )}
      {error && (
        <CardShell style={{ padding: 20, color: "#DC2626", fontSize: 14 }}>
          {error}
        </CardShell>
      )}

      {!loading && data && (
        <>
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#0E7A70", marginBottom: 2 }}>
              {focus}
            </div>
            <h1 style={{ fontSize: 18, fontWeight: 700, color: "#111111", margin: 0 }}>
              {data.period.label}
              {data.period.inProgress ? (
                <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 500, color: "#F59E0B" }}>
                  in progress
                </span>
              ) : null}
            </h1>
            <p style={{ margin: "4px 0 0", fontSize: 12, color: "#6B7280" }}>
              vs {data.period.previousLabel}. {data.historyNotice}.
            </p>
          </div>

          {data.empty ? (
            <CardShell style={{ padding: 48, textAlign: "center", color: "#6B7280", fontSize: 14 }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: "#374151", marginBottom: 6 }}>
                No data for this period
              </div>
              Try another date range, or clear filters to widen the report.
            </CardShell>
          ) : (
            <PeriodTemplate
              data={data}
              filters={filters}
              setFilters={setFilters}
              openDrill={openDrill}
            />
          )}
        </>
      )}

      {drill && (
        <CardShell style={{ padding: 16 }}>
          <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
            <div>
              <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>{drill.title}</h3>
              <div style={{ fontSize: 12, color: "#6B7280" }}>{drillTotal} leads</div>
            </div>
            <div className="flex items-center gap-2">
              <input
                value={drillQ}
                onChange={(e) => {
                  setDrillPage(1);
                  setDrillQ(e.target.value);
                }}
                placeholder="Search company, contact, phone, niche"
                style={{ ...inputStyle, width: 260, marginTop: 0 }}
              />
              <button type="button" onClick={() => setDrill(null)} style={chipStyle}>
                Close
              </button>
            </div>
          </div>
          {drillLoading ? (
            <div style={{ fontSize: 13, color: "#6B7280", padding: 20 }}>Loading leads…</div>
          ) : drillError ? (
            <div style={{ fontSize: 13, color: "#DC2626", padding: 20 }}>{drillError}</div>
          ) : drillLeads.length === 0 ? (
            <div style={{ fontSize: 13, color: "#9CA3AF", padding: 20 }}>No leads for this metric</div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr style={{ background: "#F9FAFB" }}>
                    {[
                      "Pri",
                      "Company",
                      "Niche",
                      "Source",
                      "Contact",
                      "Phone",
                      "Stage",
                      "Follow-up",
                      "Days",
                      "Calls",
                      "Assignee",
                      "Last outcome",
                    ].map((h) => (
                      <th key={h} style={thStyle}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {drillLeads.map((lead) => {
                    const overdue = lead.followUpDate && lead.followUpDate < todayYmd();
                    const isToday = lead.followUpDate === todayYmd();
                    return (
                      <tr
                        key={lead.id}
                        onClick={() => router.push(`/leads/${lead.id}`)}
                        style={{
                          borderTop: "1px solid #F3F4F6",
                          cursor: "pointer",
                          background: overdue
                            ? "#FEF2F2"
                            : isToday
                              ? "#FFFBEB"
                              : lead.neverCalled
                                ? "#F8FAFC"
                                : undefined,
                        }}
                      >
                        <td style={tdStyle}>{lead.priority ?? "—"}</td>
                        <td style={{ ...tdStyle, fontWeight: 500 }}>{lead.company}</td>
                        <td style={tdStyle}>{lead.niche || "—"}</td>
                        <td style={tdStyle}>{lead.source || "—"}</td>
                        <td style={tdStyle}>{lead.contact || "—"}</td>
                        <td style={tdStyle}>{lead.phone || "—"}</td>
                        <td style={tdStyle}>{lead.stage}</td>
                        <td style={tdStyle}>
                          {lead.followUpDate
                            ? `${lead.followUpDate}${lead.followUpTime ? ` ${lead.followUpTime}` : ""}`
                            : "—"}
                        </td>
                        <td style={tdStyle}>{lead.daysInStage}</td>
                        <td style={tdStyle}>{lead.callsMade}</td>
                        <td style={tdStyle}>{lead.assignee}</td>
                        <td style={tdStyle}>{lead.lastOutcomeLabel || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="flex items-center justify-between mt-3">
                <button
                  type="button"
                  disabled={drillPage <= 1}
                  onClick={() => setDrillPage((p) => Math.max(1, p - 1))}
                  style={chipStyle}
                >
                  Previous
                </button>
                <span style={{ fontSize: 12, color: "#6B7280" }}>
                  Page {drillPage} of {Math.max(1, Math.ceil(drillTotal / 25))}
                </span>
                <button
                  type="button"
                  disabled={drillPage * 25 >= drillTotal}
                  onClick={() => setDrillPage((p) => p + 1)}
                  style={chipStyle}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </CardShell>
      )}
    </div>
  );
}
