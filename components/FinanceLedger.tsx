"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRole } from "@/lib/role-context";
import { FinanceClientCosts } from "@/components/FinanceClientCosts";
import { colomboYearMonth, formatFinanceDate, formatMoney, todayColomboDateOnly, toDateInput } from "@/lib/finance-format";
import { PAGE_ROUTES } from "@/lib/types";

type FinanceTab = "ledger" | "clients";
const FINANCE_TABS: Array<{ id: FinanceTab; label: string }> = [
  { id: "ledger", label: "Ledger" },
  { id: "clients", label: "Clients" },
];

type Account = { accountId: string; code: string; name: string; balance: string; openingBalance: string; openingDate: string };
type Category = { id: string; name: string; kind: string; systemKey?: string | null };
type PartyOption = { value: string; name: string; source: string; id: string; kind: string; subtitle?: string | null };
type Entry = {
  id: string;
  date: string;
  type: string;
  amount: string;
  lateFeeAmount?: string;
  currency: string;
  description: string | null;
  partyName: string | null;
  contactPerson: string | null;
  recurring: boolean;
  paidPersonally: boolean;
  reimbursementStatus: string | null;
  reimbursedAt: string | null;
  reconciled: boolean;
  voided: boolean;
  account: { id: string; name: string; code: string } | null;
  category: { id: string; name: string; kind: string; systemKey: string | null } | null;
  partySource: string | null;
  invoiceClientId: string | null;
  ledgerPartyId: string | null;
  projectLabel: string | null;
  receiptPath: string | null;
  invoiceId: string | null;
  invoice: { id: string; invoiceNumber: string | null; status: string } | null;
  relatedInvoiceClientId: string | null;
  relatedInvoiceClient: { id: string; clientName: string; companyName: string } | null;
  refundOfEntryId: string | null;
  refundOf: {
    id: string;
    date: string;
    amount: string;
    description: string | null;
    type: string;
    currency: string;
    category: { id: string; name: string; systemKey: string | null } | null;
  } | null;
};

type Filters = {
  month: string;
  accountId: string;
  categoryId: string;
  party: string;
  type: string;
  recurring: string;
  reimbursable: string;
  q: string;
};

type SortKey = "date" | "amount" | "createdAt";
type SortDir = "asc" | "desc";

const emptyFilters = (): Filters => ({
  month: colomboYearMonth(todayColomboDateOnly()),
  accountId: "",
  categoryId: "",
  party: "",
  type: "",
  recurring: "",
  reimbursable: "",
  q: "",
});

export default function FinanceLedger() {
  const role = useRole();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") as FinanceTab | null;
  const activeTab: FinanceTab = FINANCE_TABS.some((tab) => tab.id === tabParam) ? (tabParam as FinanceTab) : "ledger";

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [totalBalance, setTotalBalance] = useState("0.00");
  const [categories, setCategories] = useState<Category[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [totals, setTotals] = useState({ income: "0.00", expenses: "0.00", net: "0.00", refunds: "0.00" });
  const [totalOwed, setTotalOwed] = useState("0.00");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [sort, setSort] = useState<SortKey>("date");
  const [dir, setDir] = useState<SortDir>("desc");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [historyEntry, setHistoryEntry] = useState<Entry | null>(null);
  const [partyClientLabel, setPartyClientLabel] = useState("");
  const [summary, setSummary] = useState<{
    topClients: Array<{ name: string; total: string }>;
    byCategory: Array<{ name: string; kind: string; total: string }>;
    outstandingInvoices: string;
  } | null>(null);
  const [savedFilters, setSavedFilters] = useState<Array<{ id: string; name: string; filter: Filters }>>([]);
  const pageSize = 25;

  const setTab = (tab: FinanceTab) => {
    const params = new URLSearchParams(searchParams.toString());
    if (tab === "ledger") params.delete("tab");
    else params.set("tab", tab);
    const qs = params.toString();
    router.replace(qs ? `${PAGE_ROUTES.finance}?${qs}` : PAGE_ROUTES.finance);
  };


  const loadMeta = useCallback(async () => {
    const res = await fetch("/api/finance/bootstrap", { method: "POST" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load finance");
    setAccounts(data.accounts || []);
    setTotalBalance(data.totalBalance || "0.00");
    setCategories(data.categories || []);
    setTotalOwed(data.totalOwed || "0.00");
    const filterRes = await fetch("/api/finance/filters");
    const filterData = await filterRes.json();
    if (filterRes.ok) setSavedFilters(filterData.filters || []);
  }, []);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        sort,
        dir,
        // Soft-voided rows stay visible with a Voided badge (audit trail).
        includeVoided: "true",
      });
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params.set(k, v);
      });
      const res = await fetch(`/api/finance/entries?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load entries");
      setEntries(data.entries || []);
      setTotals(data.totals || { income: "0.00", expenses: "0.00", net: "0.00", refunds: "0.00" });
      setTotal(data.total || 0);
      setSelected(new Set());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [filters, page, sort, dir]);

  const loadSummary = useCallback(async () => {
    const res = await fetch(`/api/finance/summary?month=${encodeURIComponent(filters.month || colomboYearMonth())}`);
    const data = await res.json();
    if (res.ok) {
      setSummary({
        topClients: data.topClients || [],
        byCategory: (data.byCategory || []).filter((c: { kind: string }) => c.kind === "expense").slice(0, 6),
        outstandingInvoices: data.outstandingInvoices || "0.00",
      });
      if (data.cashPosition?.accounts) {
        setAccounts(data.cashPosition.accounts);
        setTotalBalance(data.cashPosition.total);
      }
      if (data.totalOwed) setTotalOwed(data.totalOwed);
    }
  }, [filters.month]);

  useEffect(() => {
    if (role !== "superadmin") return;
    loadMeta().catch((e) => setError(e.message));
  }, [role, loadMeta]);

  useEffect(() => {
    if (role !== "superadmin") return;
    loadEntries();
    loadSummary();
  }, [role, loadEntries, loadSummary]);

  const exportUrl = useMemo(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    return `/api/finance/export?${params}`;
  }, [filters]);

  if (role !== "superadmin") {
    return <div style={{ padding: 24, color: "#6B7280" }}>Finance is available to Super Admin only.</div>;
  }

  async function bulk(action: "reconcile" | "category" | "account" | "party", extra: Record<string, unknown> = {}) {
    if (!selected.size) return;
    const res = await fetch("/api/finance/entries/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [...selected], action, ...extra }),
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Bulk update failed");
      return;
    }
    await loadEntries();
    await loadSummary();
  }

  async function saveFilter() {
    const name = window.prompt("Name for this saved filter");
    if (!name?.trim()) return;
    const res = await fetch("/api/finance/filters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), filter: filters }),
    });
    if (!res.ok) {
      const data = await res.json();
      alert(data.error || "Could not save filter");
      return;
    }
    const list = await fetch("/api/finance/filters").then((r) => r.json());
    setSavedFilters(list.filters || []);
  }

  async function voidEntry(id: string) {
    if (!window.confirm("Void this entry? It will be marked Void and kept for history (not hard-deleted).")) return;
    try {
      const res = await fetch(`/api/finance/entries/${id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({} as { error?: string; entry?: Entry }));
      if (!res.ok) {
        alert(data.error || "Void failed");
        return;
      }
      // Optimistic: keep the row visible as voided while totals/summary refresh.
      setEntries((prev) =>
        prev.map((entry) => (entry.id === id ? { ...entry, voided: true } : entry)),
      );
      setSelected((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      await Promise.all([loadEntries(), loadSummary()]);
    } catch {
      alert("Void failed — could not reach the server.");
    }
  }

  function toggleSort(key: SortKey) {
    setPage(1);
    if (sort === key) {
      setDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSort(key);
      setDir(key === "date" || key === "createdAt" ? "desc" : "desc");
    }
  }

  function sortLabel(key: SortKey, label: string) {
    if (sort !== key) return label;
    return `${label} ${dir === "asc" ? "↑" : "↓"}`;
  }

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const filtersDirty = Boolean(
    filters.accountId ||
      filters.categoryId ||
      filters.party ||
      filters.type ||
      filters.recurring ||
      filters.reimbursable ||
      filters.q ||
      filters.month !== emptyFilters().month
  );

  const monthLabel = (() => {
    if (!filters.month) return "All time";
    try {
      const [y, m] = filters.month.split("-").map(Number);
      return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
    } catch {
      return filters.month;
    }
  })();
  const accountFilterName = accounts.find((a) => a.accountId === filters.accountId)?.name;
  const categoryFilterName = categories.find((c) => c.id === filters.categoryId)?.name;
  const partyFilterLabel =
    filters.party === "client" ? "Clients"
      : filters.party === "employee" ? "Employees"
        : filters.party === "contractor" ? "Contractors"
          : filters.party === "vendor" ? "Vendors"
            : filters.party.startsWith("invoice_client:")
              ? (partyClientLabel || "Selected client")
              : filters.party
                ? "Selected party"
                : "";
  const activeFilterChips: Array<{ key: string; label: string; clear: () => void }> = [];
  if (filters.month !== emptyFilters().month) {
    activeFilterChips.push({
      key: "month",
      label: `Month: ${monthLabel}`,
      clear: () => { setPage(1); setFilters((f) => ({ ...f, month: emptyFilters().month })); },
    });
  }
  if (filters.accountId) {
    activeFilterChips.push({
      key: "account",
      label: `Account: ${accountFilterName || "Selected"}`,
      clear: () => { setPage(1); setFilters((f) => ({ ...f, accountId: "" })); },
    });
  }
  if (filters.categoryId) {
    activeFilterChips.push({
      key: "category",
      label: `Category: ${categoryFilterName || "Selected"}`,
      clear: () => { setPage(1); setFilters((f) => ({ ...f, categoryId: "" })); },
    });
  }
  if (filters.party) {
    activeFilterChips.push({
      key: "party",
      label: `Party: ${partyFilterLabel}`,
      clear: () => {
        setPage(1);
        setPartyClientLabel("");
        setFilters((f) => ({ ...f, party: "" }));
      },
    });
  }
  if (filters.type) {
    activeFilterChips.push({
      key: "type",
      label: `Type: ${filters.type}`,
      clear: () => { setPage(1); setFilters((f) => ({ ...f, type: "" })); },
    });
  }
  if (filters.recurring) {
    activeFilterChips.push({
      key: "recurring",
      label: filters.recurring === "true" ? "Recurring only" : "Not recurring",
      clear: () => { setPage(1); setFilters((f) => ({ ...f, recurring: "" })); },
    });
  }
  if (filters.reimbursable) {
    activeFilterChips.push({
      key: "reimbursable",
      label: filters.reimbursable === "true" ? "Reimbursable only" : "Not reimbursable",
      clear: () => { setPage(1); setFilters((f) => ({ ...f, reimbursable: "" })); },
    });
  }
  if (filters.q) {
    activeFilterChips.push({
      key: "q",
      label: `Search: “${filters.q}”`,
      clear: () => { setPage(1); setFilters((f) => ({ ...f, q: "" })); },
    });
  }
  const topClientMax = Math.max(1, ...(summary?.topClients || []).slice(0, 5).map((c) => Number(c.total) || 0));
  const categoryMax = Math.max(1, ...(summary?.byCategory || []).map((c) => Number(c.total) || 0));

  return (
    <div style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: 18, background: "#F3F4F6", minHeight: "100%" }}>
      <div style={{ ...card, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#111827" }}>Finance Ledger</h1>
          <p style={{ margin: "6px 0 0", color: "#6B7280", fontSize: 13 }}>
            Cash position and transactions in LKR · Asia/Colombo
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <div style={navGroup}>
            <Link href={PAGE_ROUTES["finance-import"]} style={navLink}>Import</Link>
            <Link href={PAGE_ROUTES["finance-reconcile"]} style={navLink}>Reconcile</Link>
            <Link href={PAGE_ROUTES["finance-expected"]} style={navLink}>Expected</Link>
            <Link href={PAGE_ROUTES["finance-settings"]} style={navLink}>Settings</Link>
          </div>
          {activeTab === "ledger" ? (
            <>
              <a href={exportUrl} style={linkBtn}>Export Excel</a>
              <button type="button" style={primaryBtn} onClick={() => { setEditing(null); setShowForm(true); }}>New entry</button>
            </>
          ) : null}
        </div>
      </div>

      <div className="flex gap-1 flex-wrap" style={{ borderBottom: "1px solid #E5E7EB" }}>
        {FINANCE_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTab(tab.id)}
              className="px-3 py-2 font-semibold"
              style={{
                fontSize: 13,
                background: "none",
                border: "none",
                borderBottom: active ? "2px solid #0E7A70" : "2px solid transparent",
                color: active ? "#0E7A70" : "#6B7280",
                cursor: "pointer",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "clients" && <FinanceClientCosts />}

      {activeTab === "ledger" && (
      <>
      <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={sectionEyebrow}>
          <span style={sectionEyebrowTitle}>Cash position</span>
          <span style={sectionEyebrowHint}>Live account balances</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
          {accounts.map((a) => (
            <div key={a.accountId} style={metricCard}>
              <div style={metricLabel}>{a.name}</div>
              <div style={{ ...metricValue, color: "#0E7A70" }}>{formatMoney(a.balance)}</div>
              {a.code ? <div style={metricMeta}>{a.code}</div> : null}
            </div>
          ))}
          <div style={{ ...metricCard, background: "#F0FDFA", borderColor: "#99F6E4" }}>
            <div style={metricLabel}>Total cash</div>
            <div style={metricValue}>{formatMoney(totalBalance)}</div>
            <div style={metricMeta}>All accounts</div>
          </div>
        </div>
      </section>

      <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={sectionEyebrow}>
          <span style={sectionEyebrowTitle}>Period snapshot</span>
          <span style={sectionEyebrowHint}>{monthLabel}</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
          <div style={metricCard}>
            <div style={metricLabel}>Income</div>
            <div style={{ ...metricValue, color: "#16A34A" }}>{formatMoney(totals.income)}</div>
            <div style={metricMeta}>Filtered entries</div>
          </div>
          <div style={metricCard}>
            <div style={metricLabel}>Expenses</div>
            <div style={{ ...metricValue, color: "#DC2626" }}>{formatMoney(totals.expenses)}</div>
            <div style={metricMeta}>Filtered entries</div>
          </div>
          <div style={metricCard}>
            <div style={metricLabel}>Outstanding invoices</div>
            <div style={metricValue}>{formatMoney(summary?.outstandingInvoices || "0")}</div>
            <div style={metricMeta}>Unpaid balance</div>
          </div>
          <div style={metricCard}>
            <div style={metricLabel}>Owed reimbursements</div>
            <div style={{ ...metricValue, color: Number(totalOwed) > 0 ? "#B45309" : "#111827" }}>{formatMoney(totalOwed)}</div>
            <div style={metricMeta}>Paid personally</div>
          </div>
        </div>
      </section>

      {(summary?.topClients?.length || summary?.byCategory?.length) ? (
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
          <div style={card}>
            <div style={panelHeader}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: "#111827" }}>Top clients</div>
                <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>By income in {monthLabel}</div>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {(summary?.topClients || []).slice(0, 5).map((c, idx) => {
                const pct = Math.max(4, Math.round((Number(c.total) / topClientMax) * 100));
                return (
                  <div key={c.name}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13, marginBottom: 4 }}>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "#374151" }}>
                        <span style={{ color: "#9CA3AF", marginRight: 6 }}>{idx + 1}.</span>
                        {c.name}
                      </span>
                      <span style={{ fontWeight: 700, flexShrink: 0, color: "#16A34A" }}>{formatMoney(c.total)}</span>
                    </div>
                    <div style={barTrack}>
                      <div style={{ ...barFill, width: `${pct}%`, background: "#16A34A" }} />
                    </div>
                  </div>
                );
              })}
              {!summary?.topClients?.length && <div style={{ color: "#9CA3AF", fontSize: 13 }}>No income yet for this month</div>}
            </div>
          </div>
          <div style={card}>
            <div style={panelHeader}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: "#111827" }}>Expenses by category</div>
                <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>Highest spend in {monthLabel}</div>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {(summary?.byCategory || []).map((c, idx) => {
                const pct = Math.max(4, Math.round((Number(c.total) / categoryMax) * 100));
                return (
                  <div key={c.name}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13, marginBottom: 4 }}>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "#374151" }}>
                        <span style={{ color: "#9CA3AF", marginRight: 6 }}>{idx + 1}.</span>
                        {c.name}
                      </span>
                      <span style={{ fontWeight: 700, flexShrink: 0, color: "#DC2626" }}>{formatMoney(c.total)}</span>
                    </div>
                    <div style={barTrack}>
                      <div style={{ ...barFill, width: `${pct}%`, background: "#FCA5A5" }} />
                    </div>
                  </div>
                );
              })}
              {!summary?.byCategory?.length && <div style={{ color: "#9CA3AF", fontSize: 13 }}>No expenses yet for this month</div>}
            </div>
          </div>
        </section>
      ) : null}

      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14, color: "#111827" }}>Find entries</div>
            <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>Narrow the ledger without changing any data</div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {filtersDirty && (
              <button
                type="button"
                style={linkBtn}
                onClick={() => {
                  setPage(1);
                  setPartyClientLabel("");
                  setFilters(emptyFilters());
                }}
              >
                Clear all
              </button>
            )}
            <button type="button" style={linkBtn} onClick={saveFilter}>Save filter</button>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
          <label style={filterLabel}>Month
            <input type="month" value={filters.month} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, month: e.target.value })); }} style={filterInput} />
          </label>
          <label style={filterLabel}>Account
            <select value={filters.accountId} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, accountId: e.target.value })); }} style={filterInput}>
              <option value="">All accounts</option>
              {accounts.map((a) => <option key={a.accountId} value={a.accountId}>{a.name}</option>)}
            </select>
          </label>
          <label style={filterLabel}>Category
            <select value={filters.categoryId} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, categoryId: e.target.value })); }} style={filterInput}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.kind})</option>)}
            </select>
          </label>
          <label style={filterLabel}>Party
            <select
              value={filters.party}
              onChange={(e) => {
                setPage(1);
                if (!e.target.value.startsWith("invoice_client:")) setPartyClientLabel("");
                setFilters((f) => ({ ...f, party: e.target.value }));
              }}
              style={filterInput}
            >
              <option value="">All parties</option>
              {filters.party.startsWith("invoice_client:") ? (
                <option value={filters.party}>{partyClientLabel || "Selected client"}</option>
              ) : null}
              <option value="client">Clients</option>
              <option value="employee">Employees</option>
              <option value="contractor">Contractors</option>
              <option value="vendor">Vendors</option>
            </select>
          </label>
          <label style={filterLabel}>Type
            <select value={filters.type} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, type: e.target.value })); }} style={filterInput}>
              <option value="">All types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
              <option value="transfer">Transfer</option>
            </select>
          </label>
          <label style={filterLabel}>Recurring
            <select value={filters.recurring} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, recurring: e.target.value })); }} style={filterInput}>
              <option value="">Any</option>
              <option value="true">Recurring only</option>
              <option value="false">Not recurring</option>
            </select>
          </label>
          <label style={filterLabel}>Reimbursable
            <select value={filters.reimbursable} onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, reimbursable: e.target.value })); }} style={filterInput}>
              <option value="">Any</option>
              <option value="true">Reimbursable</option>
              <option value="false">Not reimbursable</option>
            </select>
          </label>
          <label style={filterLabel}>Search
            <input
              placeholder="Party, description…"
              value={filters.q}
              onChange={(e) => { setPage(1); setFilters((f) => ({ ...f, q: e.target.value })); }}
              style={filterInput}
            />
          </label>
          <label style={filterLabel}>Sort
            <select
              value={`${sort}:${dir}`}
              onChange={(e) => {
                const [s, d] = e.target.value.split(":") as [SortKey, SortDir];
                setPage(1);
                setSort(s);
                setDir(d);
              }}
              style={filterInput}
            >
              <option value="date:desc">Date (newest)</option>
              <option value="date:asc">Date (oldest)</option>
              <option value="amount:desc">Amount (high → low)</option>
              <option value="amount:asc">Amount (low → high)</option>
              <option value="createdAt:desc">Created (newest)</option>
              <option value="createdAt:asc">Created (oldest)</option>
            </select>
          </label>
        </div>
        {activeFilterChips.length > 0 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12, alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "#6B7280" }}>Active:</span>
            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                title="Remove this filter"
                style={activeFilterChip}
                onClick={chip.clear}
              >
                {chip.label}
                <span style={{ marginLeft: 6, opacity: 0.7 }}>×</span>
              </button>
            ))}
          </div>
        )}
        {savedFilters.length > 0 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12, alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "#6B7280" }}>Saved views:</span>
            {savedFilters.map((sf) => (
              <button
                key={sf.id}
                type="button"
                style={{ ...chipBtn, background: "#E3F7F5", color: "#0E7A70", borderColor: "#B6E6E0" }}
                onClick={() => {
                  setPage(1);
                  setFilters({ ...emptyFilters(), ...sf.filter });
                }}
              >
                {sf.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {selected.size > 0 && (
        <div style={{ ...card, background: "#F0FDFA", borderColor: "#99F6E4" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#0F766E" }}>{selected.size} entr{selected.size === 1 ? "y" : "ies"} selected</div>
              <div style={{ fontSize: 12, color: "#0F766E", opacity: 0.85 }}>Apply one action to the whole selection</div>
            </div>
            <button type="button" style={linkBtn} onClick={() => setSelected(new Set())}>Clear selection</button>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" style={linkBtn} onClick={() => bulk("reconcile", { reconciled: true })}>Mark reconciled</button>
            <select
              defaultValue=""
              style={input}
              onChange={(e) => {
                if (!e.target.value) return;
                bulk("category", { categoryId: e.target.value });
                e.target.value = "";
              }}
            >
              <option value="">Change category…</option>
              {categories.filter((c) => c.systemKey !== "refund").map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              defaultValue=""
              style={input}
              onChange={(e) => {
                if (!e.target.value) return;
                bulk("account", { accountId: e.target.value });
                e.target.value = "";
              }}
            >
              <option value="">Change account…</option>
              {accounts.map((a) => <option key={a.accountId} value={a.accountId}>{a.name}</option>)}
            </select>
            <div style={{ minWidth: 240, flex: "1 1 240px" }}>
              <PartyAutocomplete
                value=""
                displayLabel=""
                placeholder="Change party…"
                onChange={(value, option) => {
                  if (!value || !option) return;
                  const [source, id] = value.split(":");
                  if (source === "invoice_client") {
                    bulk("party", { partySource: "invoice_client", invoiceClientId: id });
                  } else if (source === "ledger_party") {
                    bulk("party", { partySource: "ledger_party", ledgerPartyId: id });
                  }
                }}
              />
            </div>
          </div>
        </div>
      )}

      <div style={{ ...card, padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "12px 16px", borderBottom: "1px solid #E5E7EB", display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center", background: "#FAFAFA" }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "#6B7280", fontWeight: 600 }}>Filtered totals</span>
            <span style={{ ...metricChip, color: "#059669", background: "#ECFDF5" }}>Income {formatMoney(totals.income)}</span>
            <span style={{ ...metricChip, color: "#DC2626", background: "#FEF2F2" }}>Expenses {formatMoney(totals.expenses)}</span>
            <span style={{ ...metricChip, color: "#9A3412", background: "#FFF7ED" }}>Refunds {formatMoney(totals.refunds)}</span>
            <span style={{ ...metricChip, color: "#111827", background: "#F3F4F6" }}>Net {formatMoney(totals.net)}</span>
          </div>
          <span style={{ color: "#6B7280", fontSize: 13 }}>{loading ? "Loading…" : `Showing ${from}–${to} of ${total}`}</span>
        </div>
        {error && <div style={{ padding: 14 }}><div style={errorBanner}>{error}</div></div>}
        <div style={{ overflow: "auto", maxHeight: "min(70vh, 820px)" }}>
          <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, fontSize: 13, minWidth: 980 }}>
            <thead>
              <tr style={{ textAlign: "left" }}>
                <th style={{ ...thSticky, width: 40 }}>
                  <input
                    type="checkbox"
                    aria-label="Select all active entries on this page"
                    checked={
                      entries.some((e) => !e.voided) &&
                      entries.filter((e) => !e.voided).every((e) => selected.has(e.id))
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? new Set(entries.filter((x) => !x.voided).map((x) => x.id))
                          : new Set(),
                      )
                    }
                  />
                </th>
                <th style={{ ...thSticky, width: 108 }}>
                  <button type="button" style={sortBtn} onClick={() => toggleSort("date")}>{sortLabel("date", "Date")}</button>
                </th>
                <th style={{ ...thSticky, width: 120 }}>Account</th>
                <th style={{ ...thSticky, width: 96 }}>Type</th>
                <th style={{ ...thSticky, minWidth: 120 }}>Category</th>
                <th style={{ ...thSticky, minWidth: 140 }}>Party</th>
                <th style={{ ...thSticky, minWidth: 200 }}>Description</th>
                <th style={{ ...thSticky, textAlign: "right", width: 120 }}>
                  <button type="button" style={{ ...sortBtn, width: "100%", textAlign: "right" }} onClick={() => toggleSort("amount")}>{sortLabel("amount", "Amount")}</button>
                </th>
                <th style={{ ...thSticky, minWidth: 160 }}>Status</th>
                <th style={{ ...thSticky, width: 168 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const amountColor =
                  entry.type === "income" ? "#059669" : entry.type === "expense" ? "#DC2626" : "#374151";
                return (
                  <tr
                    key={entry.id}
                    style={{
                      borderTop: "1px solid #F3F4F6",
                      background: selected.has(entry.id) ? "#F0FDFA" : entry.voided ? "#FAFAFA" : "#fff",
                      opacity: entry.voided ? 0.72 : 1,
                    }}
                  >
                    <td style={td}>
                      <input
                        type="checkbox"
                        aria-label={`Select entry ${formatFinanceDate(entry.date)}`}
                        disabled={entry.voided}
                        checked={!entry.voided && selected.has(entry.id)}
                        onChange={(e) => {
                          if (entry.voided) return;
                          const next = new Set(selected);
                          if (e.target.checked) next.add(entry.id);
                          else next.delete(entry.id);
                          setSelected(next);
                        }}
                      />
                    </td>
                    <td style={{ ...td, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", color: "#374151" }}>
                      {formatFinanceDate(entry.date)}
                    </td>
                    <td style={td}>
                      <div style={{ fontWeight: 500 }}>{entry.account?.name || "—"}</div>
                      {entry.account?.code ? <div style={{ fontSize: 11, color: "#9CA3AF" }}>{entry.account.code}</div> : null}
                    </td>
                    <td style={td}><TypeBadge type={entry.type} /></td>
                    <td style={td}>
                      <div>{entry.category?.name || "—"}</div>
                    </td>
                    <td style={td}>
                      <div style={{ fontWeight: 500 }}>{entry.partyName || "—"}</div>
                      {entry.contactPerson ? <div style={{ fontSize: 11, color: "#6B7280" }}>{entry.contactPerson}</div> : null}
                    </td>
                    <td style={{ ...td, maxWidth: 280 }}>
                      <div style={{ color: "#111827", lineHeight: 1.35 }}>{entry.description || <span style={{ color: "#9CA3AF" }}>No description</span>}</div>
                      {entry.invoice?.invoiceNumber ? (
                        <div style={{ fontSize: 11, color: "#0E7A70", marginTop: 4 }}>Invoice {entry.invoice.invoiceNumber}</div>
                      ) : null}
                      {entry.refundOf ? (
                        <div style={{ fontSize: 11, color: "#9A3412", marginTop: 4, lineHeight: 1.35 }}>
                          Refund of {formatFinanceDate(entry.refundOf.date)} · {formatMoney(entry.refundOf.amount, entry.refundOf.currency)}
                          {entry.refundOf.description ? ` · ${entry.refundOf.description}` : ""}
                        </div>
                      ) : null}
                      {entry.projectLabel ? (
                        <div style={{ fontSize: 11, color: "#6B7280", marginTop: 4 }}>{entry.projectLabel}</div>
                      ) : null}
                    </td>
                    <td
                      style={{
                        ...td,
                        textAlign: "right",
                        fontWeight: 700,
                        fontVariantNumeric: "tabular-nums",
                        color: amountColor,
                        textDecoration: entry.voided ? "line-through" : undefined,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {formatMoney(entry.amount, entry.currency)}
                    </td>
                    <td style={td}>
                      <EntryStatusChips entry={entry} />
                    </td>
                    <td style={td}>
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                        {!entry.voided && (
                          <button type="button" style={actionBtn} onClick={() => { setEditing(entry); setShowForm(true); }}>Edit</button>
                        )}
                        <button type="button" style={actionBtn} onClick={() => setHistoryEntry(entry)}>History</button>
                        {!entry.voided && (
                          <button type="button" style={{ ...actionBtn, color: "#B91C1C" }} onClick={() => voidEntry(entry.id)}>Void</button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!loading && !entries.length && (
                <tr>
                  <td colSpan={10} style={{ ...td, color: "#6B7280", textAlign: "center", padding: "40px 16px" }}>
                    <div style={{ fontWeight: 600, color: "#374151", marginBottom: 4 }}>No entries match these filters</div>
                    <div style={{ fontSize: 13 }}>Try clearing filters or pick a different month.</div>
                    {filtersDirty && (
                      <button
                        type="button"
                        style={{ ...linkBtn, marginTop: 12 }}
                        onClick={() => {
                          setPage(1);
                          setPartyClientLabel("");
                          setFilters(emptyFilters());
                        }}
                      >
                        Clear filters
                      </button>
                    )}
                  </td>
                </tr>
              )}
              {loading && !entries.length && (
                <tr>
                  <td colSpan={10} style={{ ...td, color: "#9CA3AF", textAlign: "center", padding: "36px 16px" }}>
                    Loading ledger entries…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div style={{ padding: "12px 16px", borderTop: "1px solid #E5E7EB", display: "flex", gap: 8, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", background: "#FAFAFA" }}>
          <div>
            <div style={{ fontSize: 13, color: "#374151", fontWeight: 600 }}>
              Page {Math.max(1, Math.ceil(from / pageSize) || 1)} of {Math.max(1, Math.ceil(total / pageSize) || 1)}
            </div>
            <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>
              {loading ? "Refreshing…" : total === 0 ? "No results" : `${from}–${to} of ${total} entries`}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" disabled={page <= 1 || loading} style={{ ...linkBtn, opacity: page <= 1 || loading ? 0.5 : 1 }} onClick={() => setPage((p) => p - 1)}>Previous</button>
            <button type="button" disabled={to >= total || loading} style={{ ...linkBtn, opacity: to >= total || loading ? 0.5 : 1 }} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>
        </div>
      </div>
      </>
      )}

      {showForm && (
        <EntryFormModal
          accounts={accounts}
          categories={categories}
          entry={editing}
          onClose={() => setShowForm(false)}
          onSaved={async () => {
            setShowForm(false);
            await loadMeta();
            await loadEntries();
            await loadSummary();
          }}
        />
      )}

      {historyEntry && (
        <EntryHistoryModal
          entry={historyEntry}
          accounts={accounts}
          categories={categories}
          onClose={() => setHistoryEntry(null)}
        />
      )}
    </div>
  );
}

const modalShell: CSSProperties = {
  background: "#fff",
  borderRadius: 14,
  width: "min(640px, 100%)",
  maxHeight: "90vh",
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  boxShadow: "0 20px 50px rgba(15, 23, 42, 0.18)",
};
const modalHeader: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: 12,
  padding: "16px 20px",
  borderBottom: "1px solid #E5E7EB",
  background: "#fff",
};
const modalBody: CSSProperties = {
  padding: "16px 20px",
  overflow: "auto",
  display: "flex",
  flexDirection: "column",
  gap: 16,
  flex: 1,
};
const modalFooter: CSSProperties = {
  display: "flex",
  justifyContent: "flex-end",
  gap: 8,
  padding: "12px 20px",
  borderTop: "1px solid #E5E7EB",
  background: "#F9FAFB",
};
const summaryCard: CSSProperties = {
  background: "#F8FAFC",
  border: "1px solid #E5E7EB",
  borderRadius: 10,
  padding: 14,
};
const emptyStateBox: CSSProperties = {
  textAlign: "center",
  padding: "28px 16px",
  border: "1px dashed #D1D5DB",
  borderRadius: 10,
  background: "#FAFAFA",
};
const errorBanner: CSSProperties = {
  color: "#991B1B",
  background: "#FEF2F2",
  border: "1px solid #FECACA",
  borderRadius: 8,
  padding: "10px 12px",
  fontSize: 13,
};
const formSection: CSSProperties = {
  border: "1px solid #E5E7EB",
  borderRadius: 10,
  padding: 14,
  background: "#fff",
};
const sectionTitle: CSSProperties = {
  fontSize: 13,
  fontWeight: 700,
  color: "#111827",
  marginBottom: 12,
  letterSpacing: "0.01em",
};
const formGrid: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: 12,
};
const formInput: CSSProperties = {
  height: 36,
  border: "1px solid #D1D5DB",
  borderRadius: 8,
  padding: "0 10px",
  fontSize: 13,
  background: "#fff",
  width: "100%",
  boxSizing: "border-box",
};
const textareaInput: CSSProperties = {
  border: "1px solid #D1D5DB",
  borderRadius: 8,
  padding: "8px 10px",
  fontSize: 13,
  background: "#fff",
  width: "100%",
  boxSizing: "border-box",
  resize: "vertical",
  fontFamily: "inherit",
  lineHeight: 1.4,
};
const fieldHint: CSSProperties = {
  display: "block",
  fontSize: 11,
  color: "#9CA3AF",
  fontWeight: 400,
  marginBottom: 4,
};
const inlinePartyBox: CSSProperties = {
  marginTop: 12,
  padding: 12,
  background: "#F8FAFC",
  borderRadius: 8,
  border: "1px solid #E5E7EB",
};
const typeToggleBtn: CSSProperties = {
  height: 36,
  borderRadius: 8,
  borderWidth: 1,
  borderStyle: "solid",
  borderColor: "#D1D5DB",
  background: "#fff",
  color: "#374151",
  fontSize: 13,
  fontWeight: 600,
};
const optionCard: CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  gap: 10,
  padding: "10px 12px",
  borderRadius: 8,
  border: "1px solid #E5E7EB",
  background: "#F9FAFB",
  fontSize: 13,
  cursor: "pointer",
};

function TypeBadge({ type }: { type: string }) {
  const style =
    type === "income"
      ? { color: "#047857", background: "#ECFDF5", borderColor: "#A7F3D0" }
      : type === "expense"
        ? { color: "#B91C1C", background: "#FEF2F2", borderColor: "#FECACA" }
        : { color: "#1D4ED8", background: "#EFF6FF", borderColor: "#BFDBFE" };
  const labelText = type === "income" ? "Income" : type === "expense" ? "Expense" : type === "transfer" ? "Transfer" : type;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 700,
        border: "1px solid",
        textTransform: "capitalize",
        ...style,
      }}
    >
      {labelText}
    </span>
  );
}

function StatusChip({
  children,
  title,
  tone = "neutral",
}: {
  children: ReactNode;
  title?: string;
  tone?: "neutral" | "teal" | "amber" | "orange" | "green" | "red" | "gray";
}) {
  const tones: Record<string, CSSProperties> = {
    neutral: { color: "#374151", background: "#F3F4F6", borderColor: "#E5E7EB" },
    teal: { color: "#0F766E", background: "#CCFBF1", borderColor: "#99F6E4" },
    amber: { color: "#92400E", background: "#FEF3C7", borderColor: "#FCD34D" },
    orange: { color: "#9A3412", background: "#FFEDD5", borderColor: "#FDBA74" },
    green: { color: "#166534", background: "#DCFCE7", borderColor: "#86EFAC" },
    red: { color: "#991B1B", background: "#FEE2E2", borderColor: "#FECACA" },
    gray: { color: "#4B5563", background: "#F9FAFB", borderColor: "#D1D5DB" },
  };
  return (
    <span
      title={title}
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 7px",
        borderRadius: 6,
        fontSize: 11,
        fontWeight: 600,
        border: "1px solid",
        whiteSpace: "nowrap",
        ...tones[tone],
      }}
    >
      {children}
    </span>
  );
}

type HistoryRow = {
  id: string;
  action: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  changedAt: string;
  actor: { id: string; name: string } | null;
};

const HISTORY_FIELDS: Array<{ key: string; label: string }> = [
  { key: "date", label: "Date" },
  { key: "accountId", label: "Account" },
  { key: "type", label: "Type" },
  { key: "categoryId", label: "Category" },
  { key: "partySource", label: "Party source" },
  { key: "invoiceClientId", label: "Client party" },
  { key: "ledgerPartyId", label: "Ledger party" },
  { key: "contactPerson", label: "Contact" },
  { key: "description", label: "Description" },
  { key: "amount", label: "Amount" },
  { key: "recurring", label: "Recurring" },
  { key: "invoiceId", label: "Invoice" },
  { key: "relatedInvoiceClientId", label: "Related client" },
  { key: "projectLabel", label: "Project" },
  { key: "paidPersonally", label: "Paid personally" },
  { key: "reimbursementStatus", label: "Reimbursement" },
  { key: "reimbursedAt", label: "Reimbursed at" },
  { key: "refundOfEntryId", label: "Refund of" },
  { key: "reconciled", label: "Reconciled" },
  { key: "voided", label: "Voided" },
  { key: "receiptPath", label: "Receipt" },
];

function actionLabel(action: string) {
  switch (action) {
    case "bulk_update":
      return "Bulk update";
    case "import_undo":
      return "Import undo";
    case "unreconcile":
      return "Unreconcile";
    default:
      return action.charAt(0).toUpperCase() + action.slice(1).replace(/_/g, " ");
  }
}

function formatHistoryWhen(iso: string) {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Colombo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatSnapshotValue(
  key: string,
  value: unknown,
  accounts: Account[],
  categories: Category[],
) {
  if (value == null || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (key === "accountId") {
    const account = accounts.find((a) => a.accountId === value);
    return account?.name || String(value);
  }
  if (key === "categoryId") {
    const category = categories.find((c) => c.id === value);
    return category?.name || String(value);
  }
  if (key === "date") return formatFinanceDate(String(value));
  if (key === "amount") return formatMoney(String(value));
  return String(value);
}

function diffHistory(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  accounts: Account[],
  categories: Category[],
) {
  const changes: Array<{ label: string; from: string; to: string }> = [];
  for (const field of HISTORY_FIELDS) {
    const prev = before?.[field.key];
    const next = after?.[field.key];
    if (JSON.stringify(prev ?? null) === JSON.stringify(next ?? null)) continue;
    changes.push({
      label: field.label,
      from: formatSnapshotValue(field.key, prev, accounts, categories),
      to: formatSnapshotValue(field.key, next, accounts, categories),
    });
  }
  return changes;
}

function EntryHistoryModal({
  entry,
  accounts,
  categories,
  onClose,
}: {
  entry: Entry;
  accounts: Account[];
  categories: Category[];
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<HistoryRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(`/api/finance/entries/${entry.id}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load history");
        if (!cancelled) setHistory(data.history || []);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load history");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [entry.id]);

  function historyActionTone(action: string): CSSProperties {
    if (action === "create") return { color: "#047857", background: "#ECFDF5", borderColor: "#A7F3D0" };
    if (action === "void") return { color: "#991B1B", background: "#FEE2E2", borderColor: "#FECACA" };
    if (action === "bulk_update") return { color: "#0F766E", background: "#CCFBF1", borderColor: "#99F6E4" };
    if (action === "unreconcile") return { color: "#92400E", background: "#FEF3C7", borderColor: "#FCD34D" };
    return { color: "#374151", background: "#F3F4F6", borderColor: "#E5E7EB" };
  }

  return (
    <div style={overlay} onClick={onClose}>
      <div style={{ ...modalShell, width: "min(760px, 100%)" }} onClick={(e) => e.stopPropagation()}>
        <div style={modalHeader}>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Entry history</h2>
            <p style={{ margin: "4px 0 0", color: "#6B7280", fontSize: 13 }}>
              Changes for this ledger entry, newest first
            </p>
          </div>
          <button type="button" style={linkBtn} onClick={onClose}>Close</button>
        </div>

        <div style={modalBody}>
          <div style={summaryCard}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
                  <TypeBadge type={entry.type} />
                  {entry.voided ? <StatusChip tone="gray">Voided</StatusChip> : null}
                  {entry.reconciled ? <StatusChip tone="teal">Reconciled</StatusChip> : null}
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>
                  {entry.partyName || "No party"}
                  {entry.category?.name ? ` · ${entry.category.name}` : ""}
                </div>
                <div style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>
                  {formatFinanceDate(entry.date)}
                  {entry.account?.name ? ` · ${entry.account.name}` : ""}
                  {entry.description ? ` · ${entry.description}` : ""}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 12, color: "#6B7280" }}>Amount</div>
                <div style={{
                  fontSize: 18,
                  fontWeight: 700,
                  color: entry.type === "income" ? "#059669" : entry.type === "expense" ? "#DC2626" : "#374151",
                  fontVariantNumeric: "tabular-nums",
                }}>
                  {formatMoney(entry.amount, entry.currency)}
                </div>
              </div>
            </div>
          </div>

          {loading && (
            <div style={{ ...emptyStateBox, color: "#6B7280" }}>Loading history…</div>
          )}
          {error && (
            <div style={errorBanner}>{error}</div>
          )}
          {!loading && !error && !history.length && (
            <div style={emptyStateBox}>
              <div style={{ fontWeight: 600, color: "#374151", marginBottom: 4 }}>No history yet</div>
              <div style={{ fontSize: 13, color: "#6B7280" }}>Edits, voids, and bulk updates will appear here.</div>
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 0, position: "relative" }}>
            {history.map((row, index) => {
              const changes = diffHistory(
                row.before as Record<string, unknown> | null,
                row.after as Record<string, unknown> | null,
                accounts,
                categories,
              );
              const tone = historyActionTone(row.action);
              return (
                <div key={row.id} style={{ display: "grid", gridTemplateColumns: "18px 1fr", gap: 12 }}>
                  <div style={{ position: "relative", display: "flex", justifyContent: "center" }}>
                    {index < history.length - 1 && (
                      <div style={{ position: "absolute", top: 18, bottom: -8, width: 2, background: "#E5E7EB" }} />
                    )}
                    <div style={{
                      width: 12,
                      height: 12,
                      borderRadius: 999,
                      marginTop: 8,
                      background: (tone.background as string) || "#F3F4F6",
                      border: `2px solid ${(tone.borderColor as string) || "#D1D5DB"}`,
                      zIndex: 1,
                    }} />
                  </div>
                  <div style={{ border: "1px solid #E5E7EB", borderRadius: 10, padding: 14, marginBottom: 12, background: "#fff" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: changes.length || row.action === "create" || row.action === "void" ? 10 : 0 }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <span style={{
                          display: "inline-flex",
                          alignItems: "center",
                          fontSize: 11,
                          fontWeight: 700,
                          borderRadius: 999,
                          padding: "3px 8px",
                          border: "1px solid",
                          ...tone,
                        }}>
                          {actionLabel(row.action)}
                        </span>
                        <span style={{ fontSize: 13, color: "#111827", fontWeight: 500 }}>{row.actor?.name || "Unknown user"}</span>
                      </div>
                      <span style={{ fontSize: 12, color: "#6B7280", whiteSpace: "nowrap" }}>{formatHistoryWhen(row.changedAt)}</span>
                    </div>
                    {row.action === "create" && !changes.length ? (
                      <div style={{ fontSize: 13, color: "#6B7280" }}>Entry was created.</div>
                    ) : null}
                    {row.action === "void" && !changes.length ? (
                      <div style={{ fontSize: 13, color: "#6B7280" }}>Entry was voided.</div>
                    ) : null}
                    {changes.length > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {changes.map((change) => (
                          <div
                            key={change.label}
                            style={{
                              display: "grid",
                              gridTemplateColumns: "minmax(100px, 140px) 1fr",
                              gap: 10,
                              padding: "8px 10px",
                              background: "#F9FAFB",
                              borderRadius: 8,
                              border: "1px solid #F3F4F6",
                            }}
                          >
                            <div style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>{change.label}</div>
                            <div style={{ display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap", fontSize: 12 }}>
                              <span style={{ color: "#9CA3AF", textDecoration: "line-through", wordBreak: "break-word" }}>{change.from}</span>
                              <span style={{ color: "#D1D5DB", flexShrink: 0 }}>→</span>
                              <span style={{ color: "#111827", fontWeight: 600, wordBreak: "break-word" }}>{change.to}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {!changes.length && row.action === "bulk_update" && (
                      <div style={{ fontSize: 13, color: "#6B7280" }}>Bulk update recorded (no field-level diff available).</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div style={modalFooter}>
          <button type="button" style={linkBtn} onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

function PartyAutocomplete({
  value,
  displayLabel,
  onChange,
  placeholder = "Search party…",
  clientsOnly = false,
  allowClear = false,
}: {
  value: string;
  displayLabel: string;
  onChange: (value: string, option: PartyOption | null) => void;
  placeholder?: string;
  clientsOnly?: boolean;
  allowClear?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<PartyOption[]>([]);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    if (!open) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: "40" });
        if (query.trim()) params.set("q", query.trim());
        if (clientsOnly) params.set("clientsOnly", "true");
        const res = await fetch(`/api/finance/parties?${params}`);
        const data = await res.json();
        if (res.ok) setOptions(data.options || []);
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [query, open, clientsOnly]);

  if (value && !open) {
    return (
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <div style={{ ...input, display: "flex", alignItems: "center", flex: 1, minHeight: 34, height: "auto", padding: "6px 10px" }}>
          <span style={{ fontSize: 13 }}>{displayLabel || "Selected party"}</span>
        </div>
        <button type="button" style={linkBtn} onClick={() => { setOpen(true); setQuery(""); }}>Change</button>
        {allowClear && (
          <button type="button" style={linkBtn} onClick={() => onChange("", null)}>Clear</button>
        )}
      </div>
    );
  }

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <input
        value={query}
        placeholder={placeholder}
        style={{ ...input, width: "100%" }}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
      />
      {open && (
        <div style={dropdown}>
          {loading && <div style={dropdownItemMuted}>Searching…</div>}
          {!loading && !options.length && <div style={dropdownItemMuted}>No matches</div>}
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              style={dropdownItem}
              onClick={() => {
                onChange(opt.value, opt);
                setQuery("");
                setOpen(false);
              }}
            >
              <span>{opt.name}</span>
              <span style={{ color: "#6B7280", fontSize: 11 }}>{opt.kind}{opt.subtitle ? ` · ${opt.subtitle}` : ""}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function InvoiceAutocomplete({
  value,
  displayLabel,
  onChange,
}: {
  value: string;
  displayLabel: string;
  onChange: (id: string, label: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Array<{ id: string; label: string }>>([]);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    if (!open || !query.trim()) {
      setOptions([]);
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/invoices?q=${encodeURIComponent(query.trim())}`);
        const data = await res.json();
        if (res.ok) {
          const list = (data.invoices || []).slice(0, 25).map((inv: {
            id: string;
            invoiceNumber: string | null;
            billToCompany?: string | null;
            billToName?: string | null;
            status: string;
          }) => ({
            id: inv.id,
            label: `${inv.invoiceNumber || "Draft"} · ${inv.billToCompany || inv.billToName || "Client"} (${inv.status})`,
          }));
          setOptions(list);
        }
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [query, open]);

  if (value && displayLabel && !open) {
    return (
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <div style={{ ...input, display: "flex", alignItems: "center", flex: 1, minHeight: 34, height: "auto", padding: "6px 10px" }}>
          <span style={{ fontSize: 13 }}>{displayLabel}</span>
        </div>
        <button type="button" style={linkBtn} onClick={() => { setOpen(true); setQuery(""); }}>Change</button>
        <button type="button" style={linkBtn} onClick={() => onChange("", "")}>Clear</button>
      </div>
    );
  }

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <input
        value={query}
        placeholder="Type invoice number or client…"
        style={{ ...input, width: "100%" }}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
      />
      {open && (
        <div style={dropdown}>
          {!query.trim() && <div style={dropdownItemMuted}>Type to search invoices</div>}
          {query.trim() && loading && <div style={dropdownItemMuted}>Searching…</div>}
          {query.trim() && !loading && !options.length && <div style={dropdownItemMuted}>No matches</div>}
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              style={dropdownItem}
              onClick={() => {
                onChange(opt.id, opt.label);
                setQuery("");
                setOpen(false);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function IncomeEntryAutocomplete({
  value,
  displayLabel,
  excludeId,
  onChange,
}: {
  value: string;
  displayLabel: string;
  excludeId?: string | null;
  onChange: (id: string, label: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Array<{ id: string; label: string }>>([]);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    if (!open) {
      setOptions([]);
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          type: "income",
          pageSize: "25",
          sort: "date",
          dir: "desc",
        });
        if (query.trim()) params.set("q", query.trim());
        const res = await fetch(`/api/finance/entries?${params}`);
        const data = await res.json();
        if (res.ok) {
          const list = ((data.entries || []) as Entry[])
            .filter((e) => e.id !== excludeId && e.category?.systemKey !== "refund")
            .slice(0, 25)
            .map((e) => ({
              id: e.id,
              label: `${formatFinanceDate(e.date)} · ${formatMoney(e.amount, e.currency)} · ${e.partyName || "—"} · ${e.description || e.category?.name || "Income"}`,
            }));
          setOptions(list);
        }
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [query, open, excludeId]);

  if (value && displayLabel && !open) {
    return (
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <div style={{ ...input, display: "flex", alignItems: "center", flex: 1, minHeight: 34, height: "auto", padding: "6px 10px" }}>
          <span style={{ fontSize: 13 }}>{displayLabel}</span>
        </div>
        <button type="button" style={linkBtn} onClick={() => { setOpen(true); setQuery(""); }}>Change</button>
        <button type="button" style={linkBtn} onClick={() => onChange("", "")}>Clear</button>
      </div>
    );
  }

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <input
        value={query}
        placeholder="Search original income by description, party…"
        style={{ ...input, width: "100%" }}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
      />
      {open && (
        <div style={dropdown}>
          {loading && <div style={dropdownItemMuted}>Searching…</div>}
          {!loading && !options.length && <div style={dropdownItemMuted}>No income entries found</div>}
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              style={dropdownItem}
              onClick={() => {
                onChange(opt.id, opt.label);
                setQuery("");
                setOpen(false);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function EntryFormModal({
  accounts,
  categories,
  entry,
  onClose,
  onSaved,
}: {
  accounts: Account[];
  categories: Category[];
  entry: Entry | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [date, setDate] = useState(entry?.date || toDateInput(todayColomboDateOnly()));
  const [accountId, setAccountId] = useState(entry?.account?.id || accounts[0]?.accountId || "");
  const [toAccountId, setToAccountId] = useState("");
  const [type, setType] = useState(entry?.type || "expense");
  const [categoryId, setCategoryId] = useState(entry?.category?.id || "");
  const [partyValue, setPartyValue] = useState(
    entry?.partySource === "invoice_client" && entry.invoiceClientId
      ? `invoice_client:${entry.invoiceClientId}`
      : entry?.partySource === "ledger_party" && entry.ledgerPartyId
        ? `ledger_party:${entry.ledgerPartyId}`
        : "",
  );
  const [partyLabel, setPartyLabel] = useState(
    entry?.partyName
      ? `${entry.partyName}${entry.partySource === "ledger_party" ? "" : " (client)"}`
      : "",
  );
  const [contactPerson, setContactPerson] = useState(entry?.contactPerson || "");
  const [description, setDescription] = useState(entry?.description || "");
  const [amount, setAmount] = useState(entry?.amount || "");
  const [recurring, setRecurring] = useState(entry?.recurring || false);
  const [paidPersonally, setPaidPersonally] = useState(entry?.paidPersonally || false);
  const [projectLabel, setProjectLabel] = useState(entry?.projectLabel || "");
  const [invoiceId, setInvoiceId] = useState(entry?.invoiceId || "");
  const [invoiceLabel, setInvoiceLabel] = useState(
    entry?.invoice?.invoiceNumber
      ? `${entry.invoice.invoiceNumber} (${entry.invoice.status})`
      : entry?.invoiceId
        ? "Linked invoice"
        : "",
  );
  const [relatedClientId, setRelatedClientId] = useState(entry?.relatedInvoiceClientId || "");
  const [relatedClientLabel, setRelatedClientLabel] = useState(
    entry?.relatedInvoiceClient
      ? entry.relatedInvoiceClient.companyName || entry.relatedInvoiceClient.clientName
      : "",
  );
  const [confirmFuture, setConfirmFuture] = useState(false);
  const [reimbursementStatus, setReimbursementStatus] = useState(entry?.reimbursementStatus || "owed");
  const [reimbursedAt, setReimbursedAt] = useState(
    entry?.reimbursedAt || toDateInput(todayColomboDateOnly()),
  );
  const [refundOfEntryId, setRefundOfEntryId] = useState(entry?.refundOfEntryId || "");
  const [refundOfLabel, setRefundOfLabel] = useState(
    entry?.refundOf
      ? `${formatFinanceDate(entry.refundOf.date)} · ${formatMoney(entry.refundOf.amount, entry.refundOf.currency)}${entry.refundOf.description ? ` · ${entry.refundOf.description}` : ""}`
      : "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [newPartyName, setNewPartyName] = useState("");
  const [newPartyKind, setNewPartyKind] = useState<"employee" | "contractor" | "vendor">("vendor");

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const isRefundCategory = selectedCategory?.systemKey === "refund";

  const filteredCategories = categories.filter((c) => {
    if (type === "transfer") return false;
    if (type === "income") return c.kind === "income" && c.systemKey !== "transfer_in";
    return c.kind === "expense" && c.systemKey !== "transfer_out";
  });

  async function createPartyInline() {
    if (!newPartyName.trim()) return;
    const res = await fetch("/api/finance/parties", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newPartyName.trim(), kind: newPartyKind }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not create party");
      return;
    }
    setPartyValue(`ledger_party:${data.party.id}`);
    setPartyLabel(`${data.party.name} (${data.party.kind})`);
    setNewPartyName("");
  }

  async function submit() {
    setSaving(true);
    setError("");
    if (type !== "transfer" && !partyValue) {
      setSaving(false);
      setError("Party is required");
      return;
    }
    if (isRefundCategory && !refundOfEntryId) {
      setSaving(false);
      setError("Refunds must link to the original income entry");
      return;
    }
    if (paidPersonally && reimbursementStatus === "reimbursed" && !reimbursedAt) {
      setSaving(false);
      setError("Reimbursed date is required");
      return;
    }
    const [source, id] = partyValue ? partyValue.split(":") : ["", ""];
    const payload: Record<string, unknown> = {
      date,
      accountId,
      type,
      categoryId: type === "transfer" ? undefined : categoryId,
      toAccountId: type === "transfer" ? toAccountId : undefined,
      partySource: source || null,
      invoiceClientId: source === "invoice_client" ? id : null,
      ledgerPartyId: source === "ledger_party" ? id : null,
      contactPerson,
      description,
      amount,
      recurring,
      paidPersonally,
      projectLabel,
      invoiceId: invoiceId || null,
      relatedInvoiceClientId: relatedClientId || null,
      confirmFutureDate: confirmFuture,
      reimbursementStatus: paidPersonally ? reimbursementStatus : null,
      reimbursedAt: paidPersonally && reimbursementStatus === "reimbursed" ? reimbursedAt : null,
      refundOfEntryId: isRefundCategory ? refundOfEntryId : null,
    };

    const res = await fetch(entry ? `/api/finance/entries/${entry.id}` : "/api/finance/entries", {
      method: entry ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      code?: string;
      error?: string;
      entry?: { id: string };
    };
    setSaving(false);
    if (!res.ok) {
      if (data.code === "FUTURE_DATE_CONFIRM") {
        setConfirmFuture(true);
        setError("Date is more than 30 days ahead — confirm and save again.");
        return;
      }
      setError(data.error || "Save failed");
      return;
    }

    const receiptInput = document.getElementById("receipt-file") as HTMLInputElement | null;
    const file = receiptInput?.files?.[0];
    const savedEntryId = entry?.id || data.entry?.id;
    if (file && savedEntryId) {
      const form = new FormData();
      form.set("entryId", savedEntryId);
      form.set("file", file);
      await fetch("/api/finance/receipts", { method: "POST", body: form });
    }

    await onSaved();
  }

  const typeOptions = [
    { value: "income", label: "Income" },
    { value: "expense", label: "Expense" },
    { value: "transfer", label: "Transfer" },
  ] as const;

  return (
    <div style={overlay} onClick={onClose}>
      <div style={{ ...modalShell, width: "min(720px, 100%)" }} onClick={(e) => e.stopPropagation()}>
        <div style={modalHeader}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{entry ? "Edit entry" : "New entry"}</h2>
            <p style={{ margin: "4px 0 0", color: "#6B7280", fontSize: 13 }}>
              {entry
                ? "Update this ledger entry. Type cannot be changed after creation."
                : "Record income, an expense, or a transfer between accounts."}
            </p>
          </div>
          <button type="button" style={linkBtn} onClick={onClose}>Close</button>
        </div>

        <div style={modalBody}>
          {error && <div style={errorBanner}>{error}</div>}

          <section style={formSection}>
            <div style={sectionTitle}>Basics</div>
            <div style={formGrid}>
              <label style={label}>Date
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={formInput} />
              </label>
              <div style={label}>
                <span>Type {entry ? <span style={{ color: "#9CA3AF", fontWeight: 400 }}>(locked)</span> : null}</span>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
                  {typeOptions.map((opt) => {
                    const active = type === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={Boolean(entry)}
                        onClick={() => setType(opt.value)}
                        style={{
                          ...typeToggleBtn,
                          opacity: entry && !active ? 0.55 : 1,
                          cursor: entry ? "not-allowed" : "pointer",
                          ...(active
                            ? opt.value === "income"
                              ? { background: "#ECFDF5", borderColor: "#6EE7B7", color: "#047857" }
                              : opt.value === "expense"
                                ? { background: "#FEF2F2", borderColor: "#FCA5A5", color: "#B91C1C" }
                                : { background: "#EFF6FF", borderColor: "#93C5FD", color: "#1D4ED8" }
                            : null),
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label style={label}>{type === "transfer" ? "From account" : "Account"}
                <select value={accountId} onChange={(e) => setAccountId(e.target.value)} style={formInput}>
                  {accounts.map((a) => <option key={a.accountId} value={a.accountId}>{a.name}</option>)}
                </select>
              </label>
              {type === "transfer" ? (
                <label style={label}>To account
                  <select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} style={formInput}>
                    <option value="">Select…</option>
                    {accounts.filter((a) => a.accountId !== accountId).map((a) => (
                      <option key={a.accountId} value={a.accountId}>{a.name}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <label style={label}>Category
                  <select
                    value={categoryId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setCategoryId(nextId);
                      const next = categories.find((c) => c.id === nextId);
                      if (next?.systemKey !== "refund") {
                        setRefundOfEntryId("");
                        setRefundOfLabel("");
                      }
                    }}
                    style={formInput}
                  >
                    <option value="">Select…</option>
                    {filteredCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
              )}
              <label style={label}>Amount (LKR)
                <input value={amount} onChange={(e) => setAmount(e.target.value)} style={formInput} placeholder="0.00" inputMode="decimal" />
              </label>
              {isRefundCategory && (
                <label style={{ ...label, gridColumn: "1 / -1" }}>
                  Original income entry
                  <span style={fieldHint}>Required for refunds — link the income being refunded</span>
                  <IncomeEntryAutocomplete
                    value={refundOfEntryId}
                    displayLabel={refundOfLabel}
                    excludeId={entry?.id}
                    onChange={(id, label) => {
                      setRefundOfEntryId(id);
                      setRefundOfLabel(label);
                    }}
                  />
                </label>
              )}
            </div>
          </section>

          <section style={formSection}>
            <div style={sectionTitle}>Party & details</div>
            <div style={formGrid}>
              <label style={{ ...label, gridColumn: "1 / -1" }}>
                Party{" "}
                {type === "transfer" ? (
                  <span style={{ color: "#9CA3AF", fontWeight: 400 }}>(optional)</span>
                ) : (
                  <span style={{ color: "#DC2626" }}>*</span>
                )}
                <PartyAutocomplete
                  value={partyValue}
                  displayLabel={partyLabel}
                  placeholder="Search clients, employees, contractors, vendors…"
                  allowClear={type === "transfer"}
                  onChange={(v, opt) => {
                    setPartyValue(v);
                    setPartyLabel(opt ? `${opt.name} (${opt.kind})` : "");
                  }}
                />
              </label>
              <label style={label}>Contact person
                <input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} style={formInput} placeholder="Optional" />
              </label>
              <label style={label}>Project / label
                <input value={projectLabel} onChange={(e) => setProjectLabel(e.target.value)} style={formInput} placeholder="Optional" />
              </label>
              <label style={{ ...label, gridColumn: "1 / -1" }}>Description
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  style={textareaInput}
                  placeholder="What is this entry for?"
                  rows={3}
                />
              </label>
            </div>

            <div style={inlinePartyBox}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", marginBottom: 2 }}>Need a new party?</div>
              <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 8 }}>Add an employee, contractor, or vendor without leaving this form.</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input value={newPartyName} onChange={(e) => setNewPartyName(e.target.value)} placeholder="Name" style={{ ...formInput, flex: "1 1 160px", minWidth: 140 }} />
                <select value={newPartyKind} onChange={(e) => setNewPartyKind(e.target.value as typeof newPartyKind)} style={{ ...formInput, width: 150, flex: "0 0 auto" }}>
                  <option value="employee">Employee</option>
                  <option value="contractor">Contractor</option>
                  <option value="vendor">Vendor</option>
                </select>
                <button type="button" style={linkBtn} onClick={createPartyInline}>Add party</button>
              </div>
            </div>
          </section>

          <section style={formSection}>
            <div style={sectionTitle}>Links</div>
            <div style={formGrid}>
              <label style={{ ...label, gridColumn: "1 / -1" }}>Related client
                <span style={fieldHint}>Optional CRM client association</span>
                <PartyAutocomplete
                  value={relatedClientId ? `invoice_client:${relatedClientId}` : ""}
                  displayLabel={relatedClientLabel}
                  placeholder="Search CRM clients…"
                  clientsOnly
                  allowClear
                  onChange={(v, opt) => {
                    if (!v || !opt) {
                      setRelatedClientId("");
                      setRelatedClientLabel("");
                      return;
                    }
                    setRelatedClientId(opt.id);
                    setRelatedClientLabel(opt.name);
                  }}
                />
              </label>
              <label style={{ ...label, gridColumn: "1 / -1" }}>Invoice link
                <span style={fieldHint}>Optional — link to an existing invoice</span>
                <InvoiceAutocomplete
                  value={invoiceId}
                  displayLabel={invoiceLabel}
                  onChange={(id, label) => {
                    setInvoiceId(id);
                    setInvoiceLabel(label);
                  }}
                />
              </label>
              <label style={{ ...label, gridColumn: "1 / -1" }}>Receipt
                <span style={fieldHint}>Image or PDF</span>
                <input id="receipt-file" type="file" accept="image/*,.pdf" style={{ fontSize: 13 }} />
                {entry?.receiptPath ? (
                  <span style={{ ...fieldHint, color: "#0F766E" }}>A receipt is already attached to this entry</span>
                ) : null}
              </label>
            </div>
          </section>

          <section style={formSection}>
            <div style={sectionTitle}>Options</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label style={optionCard}>
                <input type="checkbox" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} />
                <span>
                  <span style={{ display: "block", fontWeight: 600, color: "#111827" }}>Recurring</span>
                  <span style={{ display: "block", fontSize: 12, color: "#6B7280" }}>Mark if this repeats regularly</span>
                </span>
              </label>
              <label style={optionCard}>
                <input type="checkbox" checked={paidPersonally} onChange={(e) => setPaidPersonally(e.target.checked)} />
                <span>
                  <span style={{ display: "block", fontWeight: 600, color: "#111827" }}>Paid personally</span>
                  <span style={{ display: "block", fontSize: 12, color: "#6B7280" }}>Track for reimbursement</span>
                </span>
              </label>
              {paidPersonally && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, paddingLeft: 2 }}>
                  <label style={label}>Reimbursement status
                    <select value={reimbursementStatus} onChange={(e) => setReimbursementStatus(e.target.value)} style={formInput}>
                      <option value="owed">Owed</option>
                      <option value="reimbursed">Reimbursed</option>
                    </select>
                  </label>
                  {reimbursementStatus === "reimbursed" && (
                    <label style={label}>Reimbursed date
                      <input type="date" value={reimbursedAt} onChange={(e) => setReimbursedAt(e.target.value)} style={formInput} />
                    </label>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        <div style={modalFooter}>
          <button type="button" style={linkBtn} onClick={onClose}>Cancel</button>
          <button type="button" style={{ ...primaryBtn, opacity: saving ? 0.7 : 1 }} disabled={saving} onClick={submit}>
            {saving ? "Saving…" : confirmFuture ? "Confirm & save" : entry ? "Save changes" : "Create entry"}
          </button>
        </div>
      </div>
    </div>
  );
}

function EntryStatusChips({ entry }: { entry: Entry }) {
  const chips: ReactNode[] = [];
  if (entry.voided) {
    chips.push(<StatusChip key="voided" tone="gray">Voided</StatusChip>);
  }
  if (entry.recurring) {
    chips.push(<StatusChip key="recurring" tone="teal" title="Recurring entry">Recurring</StatusChip>);
  }
  const lateFee = Number(entry.lateFeeAmount || 0);
  const amount = Number(entry.amount || 0);
  if (lateFee > 0) {
    const base = Math.round((amount - lateFee) * 100) / 100;
    const label = base > 0 ? "Monthly + late fee" : "Late fee";
    const title =
      base > 0
        ? `Monthly ${formatMoney(base, entry.currency)} + Late fee ${formatMoney(lateFee, entry.currency)}`
        : `Late fee ${formatMoney(lateFee, entry.currency)}`;
    chips.push(
      <StatusChip key="late-fee" tone="orange" title={title}>
        {label}
      </StatusChip>
    );
  }
  if (entry.paidPersonally) {
    if (entry.reimbursementStatus === "reimbursed") {
      chips.push(
        <StatusChip
          key="reimbursed"
          tone="green"
          title={`Reimbursed ${formatFinanceDate(entry.reimbursedAt || entry.date)}`}
        >
          Reimbursed
        </StatusChip>
      );
    } else {
      chips.push(
        <StatusChip key="owed" tone="amber" title={`Owed since ${formatFinanceDate(entry.date)}`}>
          Owed
        </StatusChip>
      );
    }
  }
  if (entry.reconciled) {
    chips.push(<StatusChip key="reconciled" tone="teal" title="Reconciled">Reconciled</StatusChip>);
  }
  if (entry.receiptPath) {
    chips.push(<StatusChip key="receipt" tone="neutral" title="Receipt attached">Receipt</StatusChip>);
  }
  if (!chips.length) {
    return <span style={{ color: "#D1D5DB", fontSize: 12 }}>—</span>;
  }
  return <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>{chips}</div>;
}

const card: CSSProperties = { background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 16 };
const input: CSSProperties = { height: 34, border: "1px solid #D1D5DB", borderRadius: 6, padding: "0 10px", fontSize: 13, background: "#fff" };
const filterInput: CSSProperties = { ...input, width: "100%", boxSizing: "border-box" };
const primaryBtn: CSSProperties = { height: 34, padding: "0 14px", borderRadius: 6, border: "none", background: "#0E7A70", color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer", textDecoration: "none", display: "inline-flex", alignItems: "center" };
const linkBtn: CSSProperties = { height: 34, padding: "0 12px", borderRadius: 6, border: "1px solid #D1D5DB", background: "#fff", color: "#111", fontSize: 13, cursor: "pointer", textDecoration: "none", display: "inline-flex", alignItems: "center" };
const textBtn: CSSProperties = { border: "none", background: "transparent", color: "#0E7A70", cursor: "pointer", fontSize: 12, marginRight: 6 };
const navGroup: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 2,
  padding: 3,
  borderRadius: 8,
  border: "1px solid #E5E7EB",
  background: "#F9FAFB",
};
const navLink: CSSProperties = {
  height: 28,
  padding: "0 10px",
  borderRadius: 6,
  border: "none",
  background: "transparent",
  color: "#374151",
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
  textDecoration: "none",
  display: "inline-flex",
  alignItems: "center",
};
const sectionEyebrow: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" };
const sectionEyebrowTitle: CSSProperties = { fontSize: 13, fontWeight: 700, color: "#111827" };
const sectionEyebrowHint: CSSProperties = { fontSize: 12, color: "#6B7280" };
const metricCard: CSSProperties = {
  background: "#fff",
  border: "1px solid #E5E7EB",
  borderRadius: 12,
  padding: "14px 16px",
  minHeight: 88,
  display: "flex",
  flexDirection: "column",
  gap: 4,
};
const metricLabel: CSSProperties = { fontSize: 12, color: "#6B7280", fontWeight: 500 };
const metricValue: CSSProperties = { fontSize: 20, fontWeight: 700, color: "#111827", fontVariantNumeric: "tabular-nums", lineHeight: 1.2 };
const metricMeta: CSSProperties = { fontSize: 11, color: "#9CA3AF", marginTop: "auto" };
const panelHeader: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14, gap: 8 };
const barTrack: CSSProperties = { height: 6, borderRadius: 999, background: "#F3F4F6", overflow: "hidden" };
const barFill: CSSProperties = { height: "100%", borderRadius: 999 };
const activeFilterChip: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  height: 28,
  padding: "0 10px",
  borderRadius: 999,
  border: "1px solid #D1D5DB",
  background: "#fff",
  color: "#374151",
  fontSize: 12,
  fontWeight: 500,
  cursor: "pointer",
};
const actionBtn: CSSProperties = {
  border: "1px solid #E5E7EB",
  background: "#fff",
  color: "#0E7A70",
  cursor: "pointer",
  fontSize: 12,
  fontWeight: 600,
  padding: "4px 8px",
  borderRadius: 6,
};
const sortBtn: CSSProperties = { border: "none", background: "transparent", color: "#6B7280", cursor: "pointer", fontSize: 12, fontWeight: 600, padding: 0 };
const th: CSSProperties = { padding: "10px 12px", fontWeight: 600, color: "#6B7280", fontSize: 12 };
const thSticky: CSSProperties = {
  ...th,
  position: "sticky",
  top: 0,
  zIndex: 1,
  background: "#F9FAFB",
  borderBottom: "1px solid #E5E7EB",
  boxShadow: "0 1px 0 #E5E7EB",
};
const td: CSSProperties = { padding: "12px", verticalAlign: "top", borderTop: "1px solid #F3F4F6" };
const filterLabel: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "#6B7280", fontWeight: 500 };
const chipBtn: CSSProperties = { height: 28, padding: "0 10px", borderRadius: 999, border: "1px solid #D1D5DB", background: "#fff", fontSize: 12, cursor: "pointer" };
const metricChip: CSSProperties = { display: "inline-flex", alignItems: "center", padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600 };
const overlay: CSSProperties = { position: "fixed", inset: 0, background: "rgba(15,27,60,0.45)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 };
const label: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "#374151", fontWeight: 500 };
const dropdown: CSSProperties = {
  position: "absolute",
  zIndex: 60,
  top: "100%",
  left: 0,
  right: 0,
  marginTop: 4,
  maxHeight: 220,
  overflow: "auto",
  background: "#fff",
  border: "1px solid #D1D5DB",
  borderRadius: 8,
  boxShadow: "0 8px 24px rgba(15,23,42,0.12)",
};
const dropdownItem: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  gap: 8,
  width: "100%",
  textAlign: "left",
  border: "none",
  background: "transparent",
  padding: "8px 10px",
  fontSize: 13,
  cursor: "pointer",
};
const dropdownItemMuted: CSSProperties = { padding: "8px 10px", fontSize: 12, color: "#9CA3AF" };
