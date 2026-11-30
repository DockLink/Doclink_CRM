"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRole } from "@/lib/role-context";
import { formatFinanceDate, formatMoney } from "@/lib/finance-format";
import { PAGE_ROUTES } from "@/lib/types";

type ClientInfo = {
  id: string;
  company: string;
  clientName: string;
  contactPerson: string | null;
  billingType: string;
};

type MonthRow = {
  month: string;
  revenue: string;
  infrastructureCosts: string;
  fixedMonthlyAmount: string;
  costPerClient: string;
  incomeEntryCount: number;
  expenseEntryCount: number;
};

type EntryRow = {
  id: string;
  date: string;
  type: string;
  amount: string;
  currency: string;
  description: string | null;
  partyName: string | null;
  partySource: string | null;
  invoiceClientId: string | null;
  relatedInvoiceClientId: string | null;
  account: { id: string; name: string; code: string } | null;
  category: { id: string; name: string; kind: string; systemKey: string | null } | null;
  invoice: { id: string; invoiceNumber: string | null; status: string } | null;
  relatedInvoiceClient: { id: string; clientName: string; companyName: string } | null;
};

type DetailPayload = {
  client: ClientInfo;
  fixedMonthlyAmount: string;
  summary: {
    revenue: string;
    infrastructureCosts: string;
    costPerClient: string;
    entryCount: number;
  };
  months: MonthRow[];
  entries: EntryRow[];
};

function monthLabel(yearMonth: string) {
  try {
    const [y, m] = yearMonth.split("-").map(Number);
    return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(Date.UTC(y, m - 1, 1)),
    );
  } catch {
    return yearMonth;
  }
}

export default function FinanceClientDetail({ clientId }: { clientId: string }) {
  const role = useRole();
  const [data, setData] = useState<DetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/finance/clients/${clientId}`);
      const result = await response.json() as DetailPayload & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Unable to load client costs.");
      setData(result);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load client costs.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    if (role !== "superadmin") return;
    void load();
  }, [role, load]);

  if (role !== "superadmin") {
    return <div style={{ padding: 24, color: "#6B7280" }}>Finance is available to Super Admin only.</div>;
  }

  return (
    <div style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: 18, background: "#F3F4F6", minHeight: "100%" }}>
      <div style={card}>
        <Link
          href={`${PAGE_ROUTES.finance}?tab=clients`}
          style={{ color: "#0E7A70", fontSize: 12, fontWeight: 600, textDecoration: "none" }}
        >
          ← Client costs
        </Link>
        {loading && <p style={{ margin: "12px 0 0", fontSize: 13, color: "#6B7280" }}>Loading client…</p>}
        {error && <p style={{ margin: "12px 0 0", fontSize: 13, color: "#DC2626" }}>{error}</p>}
        {data && (
          <div style={{ marginTop: 12, display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#111827" }}>{data.client.company}</h1>
              <p style={{ margin: "6px 0 0", color: "#6B7280", fontSize: 13 }}>
                {data.client.clientName}
                {data.client.contactPerson ? ` · ${data.client.contactPerson}` : ""}
              </p>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", letterSpacing: "0.04em" }}>FIXED MONTHLY</div>
              <div style={{
                fontSize: 20,
                fontWeight: 700,
                color: Number(data.fixedMonthlyAmount) >= 0 ? "#059669" : "#DC2626",
                marginTop: 4,
              }}>
                {formatMoney(data.fixedMonthlyAmount)}
              </div>
              <div style={{ fontSize: 12, color: "#9CA3AF", marginTop: 2 }}>
                Income − costs (all time)
              </div>
            </div>
          </div>
        )}
      </div>

      {data && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
            <SummaryCard label="Total revenue" value={formatMoney(data.summary.revenue)} accent="#059669" />
            <SummaryCard
              label="Cost per client"
              value={formatMoney(data.summary.costPerClient)}
              accent="#DC2626"
            />
            <SummaryCard label="Ledger entries" value={String(data.summary.entryCount)} accent="#111827" />
          </div>

          <section style={card}>
            <div style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#111827" }}>Monthly breakdown</h2>
              <p style={{ margin: "4px 0 0", fontSize: 13, color: "#6B7280" }}>
                Fixed monthly amount = monthly income − monthly costs
              </p>
            </div>
            {data.months.length === 0 ? (
              <p style={{ fontSize: 13, color: "#6B7280" }}>No monthly activity yet.</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 640 }}>
                  <thead>
                    <tr>
                      {["Month", "Revenue", "Cost / client", "Fixed monthly", "Entries"].map((heading) => (
                        <th key={heading} style={th}>{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.months.map((row) => {
                      const fixed = Number(row.fixedMonthlyAmount);
                      return (
                        <tr key={row.month}>
                          <td style={td}>{monthLabel(row.month)}</td>
                          <td style={{ ...td, color: "#059669", fontWeight: 600 }}>{formatMoney(row.revenue)}</td>
                          <td style={{ ...td, color: "#DC2626", fontWeight: 700 }}>{formatMoney(row.costPerClient)}</td>
                          <td style={{ ...td, color: fixed >= 0 ? "#059669" : "#DC2626", fontWeight: 700 }}>
                            {formatMoney(row.fixedMonthlyAmount)}
                          </td>
                          <td style={td}>
                            {row.incomeEntryCount} income{row.incomeEntryCount === 1 ? "" : "s"}
                            {" · "}
                            {row.expenseEntryCount} expense{row.expenseEntryCount === 1 ? "" : "s"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section style={card}>
            <div style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#111827" }}>Related ledger records</h2>
              <p style={{ margin: "4px 0 0", fontSize: 13, color: "#6B7280" }}>
                All non-void income and expense entries linked to this client
              </p>
            </div>
            {data.entries.length === 0 ? (
              <p style={{ fontSize: 13, color: "#6B7280" }}>No ledger records for this client.</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 780 }}>
                  <thead>
                    <tr>
                      {["Date", "Type", "Category", "Description", "Account", "Amount", "Link"].map((heading) => (
                        <th key={heading} style={th}>{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.entries.map((entry) => {
                      const isIncome = entry.type === "income";
                      const relatedOnly =
                        entry.relatedInvoiceClientId === clientId && entry.invoiceClientId !== clientId;
                      return (
                        <tr key={entry.id}>
                          <td style={td}>{formatFinanceDate(entry.date)}</td>
                          <td style={td}>
                            <span style={{
                              fontSize: 11,
                              fontWeight: 700,
                              color: isIncome ? "#059669" : "#DC2626",
                              textTransform: "capitalize",
                            }}>
                              {entry.type}
                            </span>
                            {relatedOnly ? (
                              <div style={{ fontSize: 11, color: "#6B7280", marginTop: 2 }}>Related client</div>
                            ) : null}
                          </td>
                          <td style={td}>{entry.category?.name ?? "—"}</td>
                          <td style={td}>
                            <div style={{ maxWidth: 280 }}>{entry.description || "—"}</div>
                          </td>
                          <td style={td}>{entry.account?.name ?? "—"}</td>
                          <td style={{
                            ...td,
                            fontWeight: 700,
                            color: isIncome ? "#059669" : "#DC2626",
                            fontVariantNumeric: "tabular-nums",
                          }}>
                            {formatMoney(entry.amount, entry.currency)}
                          </td>
                          <td style={td}>
                            {entry.invoice?.id ? (
                              <Link href={`/invoices/${entry.invoice.id}`} style={{ color: "#0E7A70", fontWeight: 600, textDecoration: "none" }}>
                                {entry.invoice.invoiceNumber || "Invoice"}
                              </Link>
                            ) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function SummaryCard({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div style={{ ...card, padding: "14px 16px" }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", letterSpacing: "0.06em" }}>
        {label}
      </div>
      <div style={{ fontSize: 22, fontWeight: 700, color: accent, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
        {value}
      </div>
    </div>
  );
}

const card: CSSProperties = {
  background: "#FFFFFF",
  border: "1px solid #E3E7EF",
  borderRadius: 12,
  padding: 16,
};

const th: CSSProperties = {
  textAlign: "left",
  padding: "10px 12px",
  borderBottom: "1px solid #E5E7EB",
  color: "#6B7280",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  background: "#F9FAFB",
  whiteSpace: "nowrap",
};

const td: CSSProperties = {
  padding: "12px",
  borderBottom: "1px solid #F3F4F6",
  color: "#111827",
  verticalAlign: "top",
};
