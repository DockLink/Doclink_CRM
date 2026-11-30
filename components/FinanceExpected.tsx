"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRole } from "@/lib/role-context";
import { colomboYearMonth, formatFinanceDate, formatMoney, todayColomboDateOnly } from "@/lib/finance-format";
import { PAGE_ROUTES } from "@/lib/types";

type ExpectedSource = "overdue_unpaid" | "due_soon" | "draft" | "scheduled";

type ExpectedRow = {
  source: ExpectedSource;
  dueDate: string;
  status: string;
  template: {
    id: string;
    type: string;
    amount: string;
    partyName: string | null;
    description: string | null;
    category: { name: string } | null;
    account: { name: string } | null;
    invoiceId?: string | null;
    invoiceNumber?: string | null;
  };
};

const SOURCE_LABEL: Record<ExpectedSource, string> = {
  overdue_unpaid: "Overdue unpaid",
  due_soon: "Due soon",
  draft: "Saved draft",
  scheduled: "Scheduled to generate",
};

const SOURCE_ORDER: ExpectedSource[] = ["overdue_unpaid", "due_soon", "draft", "scheduled"];

export default function FinanceExpected() {
  const role = useRole();
  const [month, setMonth] = useState(colomboYearMonth(todayColomboDateOnly()));
  const [expected, setExpected] = useState<ExpectedRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (role !== "superadmin") return;
    let cancelled = false;
    setLoading(true);
    setError("");
    fetch(`/api/finance/expected?month=${month}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load expected");
        if (!cancelled) setExpected(d.expected || []);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [role, month]);

  const counts = useMemo(() => {
    const next: Record<ExpectedSource, number> = {
      overdue_unpaid: 0,
      due_soon: 0,
      draft: 0,
      scheduled: 0,
    };
    for (const row of expected) next[row.source] += 1;
    return next;
  }, [expected]);

  const totalAmount = useMemo(
    () => expected.reduce((sum, row) => sum + (Number(row.template.amount) || 0), 0),
    [expected],
  );

  const monthLabel = (() => {
    try {
      const [y, m] = month.split("-").map(Number);
      return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
    } catch {
      return month;
    }
  })();

  if (role !== "superadmin") {
    return <div style={{ padding: 24, color: "#6B7280" }}>Super Admin only</div>;
  }

  return (
    <div style={page}>
      <div style={{ ...card, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={pageTitle}>Expected this month</h1>
          <p style={pageSubtitle}>
            Invoice retainers: overdue unpaid, due soon, saved drafts, and scheduled to generate
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
          <label style={fieldLabel}>Month
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={input} />
          </label>
          <Link href={PAGE_ROUTES.finance} style={btnSecondary}>Back to ledger</Link>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
        {SOURCE_ORDER.map((source) => (
          <div key={source} style={metricCard}>
            <div style={metricLabel}>{SOURCE_LABEL[source]}</div>
            <div style={{ ...metricValue, color: source === "overdue_unpaid" && counts[source] > 0 ? "#DC2626" : "#111827" }}>
              {counts[source]}
            </div>
          </div>
        ))}
        <div style={{ ...metricCard, background: "#F0FDFA", borderColor: "#99F6E4" }}>
          <div style={metricLabel}>Total expected</div>
          <div style={metricValue}>{formatMoney(totalAmount)}</div>
          <div style={metricMeta}>{monthLabel}</div>
        </div>
      </div>

      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
          <div>
            <div style={sectionTitle}>Upcoming & outstanding</div>
            <p style={{ ...sectionHint, marginBottom: 0 }}>Sorted list for {monthLabel}</p>
          </div>
          <span style={chip}>{expected.length} item{expected.length === 1 ? "" : "s"}</span>
        </div>

        {error && <div style={errorBanner}>{error}</div>}
        {loading && <div style={emptyState}>Loading expected items…</div>}

        {!loading && expected.map((row) => {
          const badge = badgeFor(row.source);
          return (
            <div
              key={`${row.source}-${row.template.id}-${row.dueDate}`}
              style={listRow}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 700, color: "#111827" }}>{row.template.partyName || "—"}</span>
                  <span style={badge}>{SOURCE_LABEL[row.source]}</span>
                </div>
                <div style={{ color: "#6B7280", marginTop: 4, fontSize: 12 }}>
                  Due {formatFinanceDate(row.dueDate)} · {row.template.category?.name || "Client payment"}
                  {row.template.invoiceId ? (
                    <>
                      {" · "}
                      <Link href={`/invoices/${row.template.invoiceId}`} style={{ color: "#0E7A70", fontWeight: 600 }}>
                        {row.template.invoiceNumber || "Open draft"}
                      </Link>
                    </>
                  ) : null}
                  {row.template.description ? ` · ${row.template.description}` : ""}
                </div>
              </div>
              <div
                style={{
                  fontWeight: 700,
                  whiteSpace: "nowrap",
                  fontVariantNumeric: "tabular-nums",
                  color: row.source === "overdue_unpaid" ? "#DC2626" : "#111827",
                }}
              >
                {formatMoney(row.template.amount)}
              </div>
            </div>
          );
        })}

        {!loading && !expected.length && !error && (
          <div style={emptyBox}>
            <div style={{ fontWeight: 600, color: "#374151", marginBottom: 4 }}>Nothing expected</div>
            <div style={{ fontSize: 13, color: "#6B7280" }}>
              No overdue, due soon, drafts, or pending generations for this month
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function badgeFor(source: ExpectedSource): CSSProperties {
  switch (source) {
    case "overdue_unpaid":
      return badgeOverdue;
    case "due_soon":
      return badgeDueSoon;
    case "draft":
      return badgeDraft;
    default:
      return badgeScheduled;
  }
}

const page: CSSProperties = { padding: "20px 24px", display: "flex", flexDirection: "column", gap: 16, background: "#F3F4F6", minHeight: "100%" };
const card: CSSProperties = { background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 16 };
const pageTitle: CSSProperties = { margin: 0, fontSize: 22, fontWeight: 700, color: "#111827" };
const pageSubtitle: CSSProperties = { margin: "6px 0 0", color: "#6B7280", fontSize: 13 };
const sectionTitle: CSSProperties = { fontWeight: 700, fontSize: 14, color: "#111827", marginBottom: 4 };
const sectionHint: CSSProperties = { margin: "0 0 12px", fontSize: 12, color: "#6B7280" };
const btnSecondary: CSSProperties = { height: 34, padding: "0 12px", borderRadius: 6, border: "1px solid #D1D5DB", background: "#fff", color: "#111", fontSize: 13, cursor: "pointer", textDecoration: "none", display: "inline-flex", alignItems: "center" };
const input: CSSProperties = { height: 34, border: "1px solid #D1D5DB", borderRadius: 6, padding: "0 10px", fontSize: 13, background: "#fff" };
const fieldLabel: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "#6B7280", fontWeight: 500 };
const metricCard: CSSProperties = { background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: "14px 16px", minHeight: 78, display: "flex", flexDirection: "column", gap: 4 };
const metricLabel: CSSProperties = { fontSize: 12, color: "#6B7280", fontWeight: 500 };
const metricValue: CSSProperties = { fontSize: 20, fontWeight: 700, color: "#111827", fontVariantNumeric: "tabular-nums", lineHeight: 1.2 };
const metricMeta: CSSProperties = { fontSize: 11, color: "#9CA3AF", marginTop: "auto" };
const chip: CSSProperties = { display: "inline-flex", alignItems: "center", height: 28, padding: "0 10px", borderRadius: 999, fontSize: 12, fontWeight: 600, color: "#0F766E", background: "#CCFBF1" };
const listRow: CSSProperties = { display: "flex", justifyContent: "space-between", gap: 12, padding: "12px 0", borderTop: "1px solid #F3F4F6", fontSize: 13, alignItems: "flex-start" };
const emptyState: CSSProperties = { color: "#9CA3AF", fontSize: 13, padding: "8px 0" };
const emptyBox: CSSProperties = { textAlign: "center", padding: "28px 16px", border: "1px dashed #D1D5DB", borderRadius: 10, background: "#FAFAFA", marginTop: 8 };
const errorBanner: CSSProperties = { color: "#991B1B", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 8, padding: "10px 12px", fontSize: 13, marginBottom: 8 };
const badgeBase: CSSProperties = { fontSize: 11, fontWeight: 600, borderRadius: 999, padding: "2px 8px", border: "1px solid" };
const badgeOverdue: CSSProperties = { ...badgeBase, color: "#B91C1C", background: "#FEF2F2", borderColor: "#FECACA" };
const badgeDueSoon: CSSProperties = { ...badgeBase, color: "#B45309", background: "#FFFBEB", borderColor: "#FDE68A" };
const badgeDraft: CSSProperties = { ...badgeBase, color: "#374151", background: "#F3F4F6", borderColor: "#D1D5DB" };
const badgeScheduled: CSSProperties = { ...badgeBase, color: "#0E7A70", background: "#E3F7F5", borderColor: "#A7E6DF" };
