"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRole } from "@/lib/role-context";
import { colomboYearMonth, formatFinanceDate, formatMoney, todayColomboDateOnly } from "@/lib/finance-format";
import { PAGE_ROUTES } from "@/lib/types";

type Account = { accountId: string; name: string; balance: string };

type LockRow = {
  id: string;
  yearMonth: string;
  account: { name: string } | null;
  lockedAt?: string;
  lockedBy?: { name: string } | null;
  unlockedAt?: string | null;
  unlockedBy?: { name: string } | null;
  unlockReason?: string | null;
};

export default function FinanceReconcile() {
  const role = useRole();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState("");
  const [month, setMonth] = useState(colomboYearMonth(todayColomboDateOnly()));
  const [statementBalance, setStatementBalance] = useState("");
  const [data, setData] = useState<{
    systemBalance: string;
    statementBalance?: string;
    difference?: string;
    unreconciled: Array<{ id: string; date: string; description: string | null; amount: string; partyName: string | null }>;
  } | null>(null);
  const [locks, setLocks] = useState<LockRow[]>([]);
  const [unlockHistory, setUnlockHistory] = useState<LockRow[]>([]);
  const [error, setError] = useState("");

  async function reloadLocks() {
    const locksRes = await fetch("/api/finance/locks").then((r) => r.json());
    setLocks(locksRes.locks || []);
    setUnlockHistory(locksRes.unlockHistory || []);
  }

  useEffect(() => {
    if (role !== "superadmin") return;
    fetch("/api/finance/accounts")
      .then((r) => r.json())
      .then((d) => {
        setAccounts(d.accounts || []);
        if (d.accounts?.[0]) setAccountId(d.accounts[0].accountId);
      });
    reloadLocks();
  }, [role]);

  async function load() {
    if (!accountId || !month) return;
    setError("");
    const res = await fetch(`/api/finance/reconcile?accountId=${accountId}&month=${month}`);
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed");
      return;
    }
    setData(json);
  }

  useEffect(() => {
    if (accountId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, month]);

  async function compare() {
    const res = await fetch("/api/finance/reconcile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountId, month, statementBalance }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed");
      return;
    }
    setData(json);
  }

  async function markReconciled(id: string) {
    await fetch(`/api/finance/entries/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reconciled: true }),
    });
    await load();
  }

  async function lockMonth() {
    const res = await fetch("/api/finance/locks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ yearMonth: month, accountId: null }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.error || "Lock failed");
      return;
    }
    await reloadLocks();
  }

  async function unlock(id: string) {
    const password = window.prompt("Re-enter password to unlock");
    const reason = window.prompt("Reason for unlock");
    if (!password || !reason) return;
    const res = await fetch("/api/finance/locks", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, password, reason }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.error || "Unlock failed");
      return;
    }
    await reloadLocks();
  }

  if (role !== "superadmin") {
    return <div style={{ padding: 24, color: "#6B7280" }}>Super Admin only</div>;
  }

  const selectedAccount = accounts.find((a) => a.accountId === accountId)?.name;
  const diffNum = data?.difference != null && data.difference !== "" ? Number(data.difference) : null;
  const diffBalanced = diffNum != null && Math.abs(diffNum) < 0.005;

  return (
    <div style={page}>
      <div style={{ ...card, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={pageTitle}>Month-end reconciliation</h1>
          <p style={pageSubtitle}>Compare system balances to your bank statement, clear unreconciled entries, and lock closed months</p>
        </div>
        <Link href={PAGE_ROUTES.finance} style={btnSecondary}>Back to ledger</Link>
      </div>

      {error && <div style={errorBanner}>{error}</div>}

      <div style={card}>
        <div style={sectionTitle}>Compare balances</div>
        <p style={sectionHint}>Pick an account and month, enter the statement closing balance, then compare</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, alignItems: "end" }}>
          <label style={fieldLabel}>Account
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)} style={inputFull}>
              {accounts.map((a) => <option key={a.accountId} value={a.accountId}>{a.name}</option>)}
            </select>
          </label>
          <label style={fieldLabel}>Month
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={inputFull} />
          </label>
          <label style={fieldLabel}>Statement balance
            <input
              placeholder="0.00"
              value={statementBalance}
              onChange={(e) => setStatementBalance(e.target.value)}
              style={inputFull}
              inputMode="decimal"
            />
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" style={btn} onClick={compare}>Compare</button>
            <button type="button" style={btnSecondary} onClick={lockMonth} title="Lock this month for all accounts">Lock month</button>
          </div>
        </div>
      </div>

      {data && (
        <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={eyebrow}>
            <span style={eyebrowTitle}>Balance check</span>
            <span style={eyebrowHint}>{selectedAccount || "Account"} · {month}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
            <div style={metricCard}>
              <div style={metricLabel}>System balance</div>
              <div style={metricValue}>{formatMoney(data.systemBalance)}</div>
            </div>
            <div style={metricCard}>
              <div style={metricLabel}>Statement</div>
              <div style={metricValue}>{data.statementBalance ? formatMoney(data.statementBalance) : "—"}</div>
            </div>
            <div style={{
              ...metricCard,
              ...(diffBalanced
                ? { background: "#ECFDF5", borderColor: "#A7F3D0" }
                : diffNum != null
                  ? { background: "#FEF2F2", borderColor: "#FECACA" }
                  : null),
            }}>
              <div style={metricLabel}>Difference</div>
              <div style={{
                ...metricValue,
                color: diffBalanced ? "#059669" : diffNum != null ? "#DC2626" : "#111827",
              }}>
                {data.difference ? formatMoney(data.difference) : "—"}
              </div>
              <div style={metricMeta}>
                {diffBalanced ? "Balanced" : diffNum != null ? "Needs attention" : "Enter statement to compare"}
              </div>
            </div>
          </div>
        </section>
      )}

      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "flex-start", marginBottom: 8 }}>
          <div>
            <div style={sectionTitle}>Unreconciled entries</div>
            <p style={{ ...sectionHint, marginBottom: 0 }}>Mark each entry once it matches the statement</p>
          </div>
          <span style={chip}>{(data?.unreconciled || []).length} open</span>
        </div>
        {(data?.unreconciled || []).map((e) => (
          <div key={e.id} style={listRow}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, color: "#111827" }}>
                {e.partyName || "No party"}
                <span style={{ fontWeight: 500, color: "#6B7280" }}> · {formatFinanceDate(e.date)}</span>
              </div>
              <div style={{ color: "#6B7280", fontSize: 12, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {e.description || "No description"}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}>
              <strong style={{ fontVariantNumeric: "tabular-nums" }}>{formatMoney(e.amount)}</strong>
              <button type="button" style={btnSecondary} onClick={() => markReconciled(e.id)}>Reconcile</button>
            </div>
          </div>
        ))}
        {!data?.unreconciled?.length && (
          <div style={emptyState}>All clear — no unreconciled entries for this account and month</div>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
        <div style={card}>
          <div style={sectionTitle}>Active month locks</div>
          <p style={sectionHint}>Locked months block edits that would change closed books</p>
          {locks.map((l) => (
            <div key={l.id} style={listRow}>
              <div>
                <div style={{ fontWeight: 600 }}>{l.yearMonth}</div>
                <div style={{ fontSize: 12, color: "#6B7280" }}>{l.account ? l.account.name : "All accounts"}</div>
              </div>
              <button type="button" style={btnSecondary} onClick={() => unlock(l.id)}>Unlock</button>
            </div>
          ))}
          {!locks.length && <div style={emptyState}>No active locks</div>}
        </div>

        <div style={card}>
          <div style={sectionTitle}>Unlock history</div>
          <p style={sectionHint}>Audit trail of months that were reopened</p>
          {unlockHistory.map((l) => (
            <div key={l.id} style={{ ...listRow, alignItems: "flex-start" }}>
              <div>
                <div style={{ fontWeight: 600 }}>
                  {l.yearMonth} · {l.account ? l.account.name : "All accounts"}
                </div>
                <div style={{ color: "#6B7280", marginTop: 2, fontSize: 12 }}>
                  Unlocked {l.unlockedAt ? formatFinanceDate(l.unlockedAt) : "—"}
                  {l.unlockedBy?.name ? ` by ${l.unlockedBy.name}` : ""}
                  {l.unlockReason ? ` · ${l.unlockReason}` : ""}
                </div>
              </div>
            </div>
          ))}
          {!unlockHistory.length && <div style={emptyState}>No unlocks recorded</div>}
        </div>
      </div>
    </div>
  );
}

const page: CSSProperties = { padding: "20px 24px", display: "flex", flexDirection: "column", gap: 16, background: "#F3F4F6", minHeight: "100%" };
const card: CSSProperties = { background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 16 };
const pageTitle: CSSProperties = { margin: 0, fontSize: 22, fontWeight: 700, color: "#111827" };
const pageSubtitle: CSSProperties = { margin: "6px 0 0", color: "#6B7280", fontSize: 13 };
const sectionTitle: CSSProperties = { fontWeight: 700, fontSize: 14, color: "#111827", marginBottom: 4 };
const sectionHint: CSSProperties = { margin: "0 0 12px", fontSize: 12, color: "#6B7280" };
const btn: CSSProperties = { height: 34, padding: "0 14px", borderRadius: 6, border: "none", background: "#0E7A70", color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer" };
const btnSecondary: CSSProperties = { height: 34, padding: "0 12px", borderRadius: 6, border: "1px solid #D1D5DB", background: "#fff", color: "#111", fontSize: 13, cursor: "pointer", textDecoration: "none", display: "inline-flex", alignItems: "center" };
const inputFull: CSSProperties = { height: 34, border: "1px solid #D1D5DB", borderRadius: 6, padding: "0 10px", fontSize: 13, background: "#fff", width: "100%", boxSizing: "border-box" };
const fieldLabel: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "#6B7280", fontWeight: 500 };
const errorBanner: CSSProperties = { color: "#991B1B", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 8, padding: "10px 12px", fontSize: 13 };
const eyebrow: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" };
const eyebrowTitle: CSSProperties = { fontSize: 13, fontWeight: 700, color: "#111827" };
const eyebrowHint: CSSProperties = { fontSize: 12, color: "#6B7280" };
const metricCard: CSSProperties = { background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: "14px 16px", minHeight: 88, display: "flex", flexDirection: "column", gap: 4 };
const metricLabel: CSSProperties = { fontSize: 12, color: "#6B7280", fontWeight: 500 };
const metricValue: CSSProperties = { fontSize: 20, fontWeight: 700, color: "#111827", fontVariantNumeric: "tabular-nums", lineHeight: 1.2 };
const metricMeta: CSSProperties = { fontSize: 11, color: "#9CA3AF", marginTop: "auto" };
const chip: CSSProperties = { display: "inline-flex", alignItems: "center", padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600, color: "#0F766E", background: "#CCFBF1" };
const listRow: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "12px 0", borderTop: "1px solid #F3F4F6", fontSize: 13 };
const emptyState: CSSProperties = { color: "#9CA3AF", fontSize: 13, padding: "8px 0 4px" };
