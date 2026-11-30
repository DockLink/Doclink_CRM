"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRole } from "@/lib/role-context";
import { formatMoney, toDateInput } from "@/lib/finance-format";
import { PAGE_ROUTES } from "@/lib/types";

export default function FinanceSettings() {
  const role = useRole();
  const [accounts, setAccounts] = useState<Array<{ accountId: string; name: string; openingBalance: string; openingDate: string; balance: string }>>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string; kind: string; isSystem: boolean; isActive: boolean }>>([]);
  const [parties, setParties] = useState<Array<{ id: string; name: string; kind: string; isActive: boolean }>>([]);
  const [newCatName, setNewCatName] = useState("");
  const [newCatKind, setNewCatKind] = useState<"income" | "expense">("expense");
  const [newPartyName, setNewPartyName] = useState("");
  const [newPartyKind, setNewPartyKind] = useState<"employee" | "contractor" | "vendor">("vendor");

  async function reload() {
    const [acc, cat, party] = await Promise.all([
      fetch("/api/finance/accounts").then((r) => r.json()),
      fetch("/api/finance/categories").then((r) => r.json()),
      fetch("/api/finance/parties?includeInactive=true").then((r) => r.json()),
    ]);
    setAccounts(acc.accounts || []);
    setCategories(cat.categories || []);
    setParties(party.parties || []);
  }

  useEffect(() => {
    if (role === "superadmin") reload();
  }, [role]);

  if (role !== "superadmin") {
    return <div style={{ padding: 24, color: "#6B7280" }}>Super Admin only</div>;
  }

  return (
    <div style={page}>
      <div style={{ ...card, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={pageTitle}>Finance settings</h1>
          <p style={pageSubtitle}>Manage accounts, categories, and parties used across the ledger</p>
        </div>
        <Link href={PAGE_ROUTES.finance} style={btnSecondary}>Back to ledger</Link>
      </div>

      <div style={card}>
        <div style={sectionTitle}>Accounts & opening balances</div>
        <p style={sectionHint}>Opening values update when you leave a field. Current balance is calculated from the ledger.</p>
        {accounts.map((a) => (
          <div key={a.accountId} style={accountRow}>
            <div style={{ minWidth: 140 }}>
              <div style={{ fontWeight: 700, color: "#111827" }}>{a.name}</div>
              <div style={{ fontSize: 12, color: "#0E7A70", marginTop: 2, fontWeight: 600 }}>
                Balance {formatMoney(a.balance)}
              </div>
            </div>
            <label style={fieldLabel}>Opening balance
              <input
                defaultValue={a.openingBalance}
                style={inputFull}
                onBlur={async (e) => {
                  await fetch("/api/finance/accounts", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ id: a.accountId, openingBalance: e.target.value }),
                  });
                  reload();
                }}
              />
            </label>
            <label style={fieldLabel}>Opening date
              <input
                type="date"
                defaultValue={toDateInput(a.openingDate)}
                style={inputFull}
                onBlur={async (e) => {
                  await fetch("/api/finance/accounts", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ id: a.accountId, openingDate: e.target.value }),
                  });
                  reload();
                }}
              />
            </label>
          </div>
        ))}
        {!accounts.length && <div style={emptyState}>No accounts yet</div>}
      </div>

      <div style={card}>
        <div style={sectionTitle}>Categories</div>
        <p style={sectionHint}>System categories stay active. Custom ones can be deactivated without deleting history.</p>
        <div style={addBox}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", marginBottom: 8 }}>Add category</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="Name" style={{ ...input, flex: "1 1 160px" }} />
            <select value={newCatKind} onChange={(e) => setNewCatKind(e.target.value as "income" | "expense")} style={input}>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
            <button
              type="button"
              style={btn}
              onClick={async () => {
                if (!newCatName.trim()) return;
                await fetch("/api/finance/categories", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name: newCatName, kind: newCatKind }),
                });
                setNewCatName("");
                reload();
              }}
            >
              Add
            </button>
          </div>
        </div>
        {categories.map((c) => (
          <div key={c.id} style={listRow}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", minWidth: 0 }}>
              <span style={{ fontWeight: 600, color: c.isActive ? "#111827" : "#9CA3AF" }}>{c.name}</span>
              <span style={c.kind === "income" ? kindIncome : kindExpense}>{c.kind}</span>
              {c.isSystem ? <span style={kindSystem}>System</span> : null}
              {!c.isActive ? <span style={kindInactive}>Inactive</span> : null}
            </div>
            {!c.isSystem && (
              <button
                type="button"
                style={btnSecondary}
                onClick={async () => {
                  await fetch("/api/finance/categories", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ id: c.id, isActive: !c.isActive }),
                  });
                  reload();
                }}
              >
                {c.isActive ? "Deactivate" : "Activate"}
              </button>
            )}
          </div>
        ))}
      </div>

      <div style={card}>
        <div style={sectionTitle}>Employees / contractors / vendors</div>
        <p style={sectionHint}>Ledger parties for expenses and reimbursements. Clients still come from CRM invoices.</p>
        <div style={addBox}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", marginBottom: 8 }}>Add party</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input value={newPartyName} onChange={(e) => setNewPartyName(e.target.value)} placeholder="Name" style={{ ...input, flex: "1 1 160px" }} />
            <select value={newPartyKind} onChange={(e) => setNewPartyKind(e.target.value as typeof newPartyKind)} style={input}>
              <option value="employee">Employee</option>
              <option value="contractor">Contractor</option>
              <option value="vendor">Vendor</option>
            </select>
            <button
              type="button"
              style={btn}
              onClick={async () => {
                if (!newPartyName.trim()) return;
                await fetch("/api/finance/parties", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name: newPartyName, kind: newPartyKind }),
                });
                setNewPartyName("");
                reload();
              }}
            >
              Add
            </button>
          </div>
        </div>
        {parties.map((p) => (
          <div key={p.id} style={listRow}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontWeight: 600, color: p.isActive ? "#111827" : "#9CA3AF" }}>{p.name}</span>
              <span style={kindNeutral}>{p.kind}</span>
              {!p.isActive ? <span style={kindInactive}>Inactive</span> : null}
            </div>
            <button
              type="button"
              style={btnSecondary}
              onClick={async () => {
                await fetch("/api/finance/parties", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ id: p.id, isActive: !p.isActive }),
                });
                reload();
              }}
            >
              {p.isActive ? "Deactivate" : "Activate"}
            </button>
          </div>
        ))}
        {!parties.length && <div style={emptyState}>No parties yet</div>}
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
const input: CSSProperties = { height: 34, border: "1px solid #D1D5DB", borderRadius: 6, padding: "0 10px", fontSize: 13, background: "#fff" };
const inputFull: CSSProperties = { ...input, width: "100%", boxSizing: "border-box" };
const fieldLabel: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "#6B7280", fontWeight: 500, flex: "1 1 140px" };
const addBox: CSSProperties = { marginBottom: 12, padding: 12, background: "#F8FAFC", borderRadius: 8, border: "1px solid #E5E7EB" };
const accountRow: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(140px, 1.1fr) minmax(140px, 1fr) minmax(150px, 1fr)",
  gap: 12,
  alignItems: "end",
  padding: "14px 0",
  borderTop: "1px solid #F3F4F6",
};
const listRow: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, fontSize: 13, padding: "10px 0", borderTop: "1px solid #F3F4F6" };
const emptyState: CSSProperties = { color: "#9CA3AF", fontSize: 13, padding: "8px 0" };
const badge: CSSProperties = { fontSize: 11, fontWeight: 600, borderRadius: 999, padding: "2px 8px", border: "1px solid", textTransform: "capitalize" };
const kindIncome: CSSProperties = { ...badge, color: "#047857", background: "#ECFDF5", borderColor: "#A7F3D0" };
const kindExpense: CSSProperties = { ...badge, color: "#B91C1C", background: "#FEF2F2", borderColor: "#FECACA" };
const kindSystem: CSSProperties = { ...badge, color: "#1D4ED8", background: "#EFF6FF", borderColor: "#BFDBFE" };
const kindNeutral: CSSProperties = { ...badge, color: "#374151", background: "#F3F4F6", borderColor: "#D1D5DB" };
const kindInactive: CSSProperties = { ...badge, color: "#6B7280", background: "#F9FAFB", borderColor: "#E5E7EB" };
