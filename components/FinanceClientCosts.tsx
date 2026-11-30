"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { colomboYearMonth, formatMoney, todayColomboDateOnly } from "@/lib/finance-format";

export type FinanceClientCostRow = {
  id: string;
  company: string;
  clientName: string;
  incomeEntryCount: number;
  expenseEntryCount: number;
  revenue: string;
  infrastructureCosts: string;
  costPerClient: string;
};

type Summary = {
  revenue: string;
  infrastructureCosts: string;
  costPerClient: string;
  clientCount: number;
};

const emptySummary = (): Summary => ({
  revenue: "0.00",
  infrastructureCosts: "0.00",
  costPerClient: "0.00",
  clientCount: 0,
});

export function FinanceClientCosts() {
  const [clients, setClients] = useState<FinanceClientCostRow[]>([]);
  const [summary, setSummary] = useState<Summary>(emptySummary);
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (month) params.set("month", month);
      const response = await fetch(`/api/finance/clients${params.toString() ? `?${params}` : ""}`);
      const result = await response.json() as {
        clients?: FinanceClientCostRow[];
        summary?: Summary;
        error?: string;
      };
      if (!response.ok) throw new Error(result.error ?? "Unable to load client costs.");
      setClients(result.clients ?? []);
      setSummary(result.summary ?? emptySummary());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load client costs.");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return clients;
    return clients.filter(
      (client) =>
        client.company.toLowerCase().includes(needle) ||
        client.clientName.toLowerCase().includes(needle),
    );
  }, [clients, query]);

  const periodLabel = month
    ? new Date(`${month}-01T00:00:00`).toLocaleString("en-GB", { month: "long", year: "numeric" })
    : "All time";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 style={{ fontSize: 18, fontWeight: 700, color: "#111111" }}>Client costs</h3>
          <p style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>
            Cost per client is total infrastructure cost · {periodLabel}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "#6B7280", fontWeight: 600 }}>
            Month
            <div className="flex items-center gap-2">
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="rounded-lg px-3"
                style={{ height: 36, border: "1.5px solid #E3E7EF", fontSize: 13, outline: "none", background: "#FFFFFF" }}
              />
              {month ? (
                <button
                  type="button"
                  onClick={() => setMonth("")}
                  className="rounded-lg px-3"
                  style={{ height: 36, border: "1.5px solid #E3E7EF", background: "#FFFFFF", fontSize: 12, fontWeight: 600, color: "#374151", cursor: "pointer" }}
                >
                  All time
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMonth(colomboYearMonth(todayColomboDateOnly()))}
                  className="rounded-lg px-3"
                  style={{ height: 36, border: "1.5px solid #E3E7EF", background: "#FFFFFF", fontSize: 12, fontWeight: 600, color: "#374151", cursor: "pointer" }}
                >
                  This month
                </button>
              )}
            </div>
          </label>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
        <SummaryCard label="Total revenue" value={formatMoney(summary.revenue)} accent="#059669" hint={periodLabel} />
        <SummaryCard
          label="Cost per client"
          value={formatMoney(summary.costPerClient)}
          accent="#DC2626"
          hint="Total infrastructure costs"
        />
        <SummaryCard label="Clients" value={String(summary.clientCount)} accent="#0E7A70" hint="With ledger activity" />
      </div>

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search clients"
        className="rounded-lg px-3"
        style={{ height: 36, width: 280, border: "1.5px solid #E3E7EF", fontSize: 13, outline: "none", background: "#FFFFFF" }}
      />

      {loading && <p style={{ fontSize: 13, color: "#6B7280" }}>Loading client costs…</p>}
      {error && <p style={{ fontSize: 13, color: "#DC2626" }}>{error}</p>}
      {!loading && !error && filtered.length === 0 && (
        <p style={{ fontSize: 13, color: "#6B7280" }}>No client ledger activity for this period.</p>
      )}

      <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
        {filtered.map((client) => (
            <Link
              key={client.id}
              href={`/finance/clients/${client.id}`}
              className="rounded-xl flex flex-col text-left"
              style={{
                background: "#FFFFFF",
                border: "1px solid #E3E7EF",
                color: "inherit",
                overflow: "hidden",
                textDecoration: "none",
              }}
            >
              <div className="px-4 pt-4 pb-3 flex items-start gap-3">
                <div
                  className="rounded-lg flex items-center justify-center shrink-0"
                  style={{ width: 36, height: 36, background: "#E3F7F5", color: "#0E7A70", fontWeight: 700 }}
                >
                  {client.company.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div style={{ fontSize: 15, fontWeight: 700, color: "#111111" }}>{client.company}</div>
                  <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>{client.clientName}</div>
                  <div style={{ fontSize: 12, color: "#0E7A70", fontWeight: 600, marginTop: 6 }}>
                    {client.incomeEntryCount} income{client.incomeEntryCount === 1 ? "" : "s"}
                    {" · "}
                    {client.expenseEntryCount} expense{client.expenseEntryCount === 1 ? "" : "s"}
                  </div>
                </div>
              </div>
              <div
                className="grid gap-2 px-4 py-3"
                style={{ gridTemplateColumns: "1fr 1fr", borderTop: "1px solid #F3F4F6", background: "#F9FAFB" }}
              >
                <div>
                  <div style={{ fontSize: 10, color: "#6B7280", fontWeight: 700, letterSpacing: "0.04em" }}>REVENUE</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#059669", marginTop: 4 }}>{formatMoney(client.revenue)}</div>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: "#6B7280", fontWeight: 700, letterSpacing: "0.04em" }}>COST / CLIENT</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#DC2626", marginTop: 4 }}>
                    {formatMoney(client.costPerClient)}
                  </div>
                </div>
              </div>
            </Link>
        ))}
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  accent,
  hint,
}: {
  label: string;
  value: string;
  accent: string;
  hint: string;
}) {
  return (
    <div
      className="rounded-xl px-4 py-3"
      style={{ background: "#FFFFFF", border: "1px solid #E3E7EF" }}
    >
      <div style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", letterSpacing: "0.06em" }}>
        {label}
      </div>
      <div style={{ fontSize: 22, fontWeight: 700, color: accent, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
        {value}
      </div>
      <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 4 }}>{hint}</div>
    </div>
  );
}
