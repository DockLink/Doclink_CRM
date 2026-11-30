"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { useRole } from "@/lib/role-context";
import { FINANCE_IMPORT_FIELDS, suggestMapping } from "@/lib/finance-import";
import { PAGE_ROUTES } from "@/lib/types";

type PreviewRow = {
  rowIndex: number;
  date: string | null;
  amount: string | null;
  type: string | null;
  categoryName: string | null;
  categoryId: string | null;
  partyName: string | null;
  partyMatch: { source: string; id: string; name: string } | null;
  accountId: string | null;
  accountCode: string | null;
  description: string | null;
  contactPerson: string | null;
  recurring: boolean;
  paidPersonally: boolean;
  reimbursementStatus: "owed" | "reimbursed" | null;
  reimbursedAt: string | null;
  refundOfEntryId: string | null;
  flags: Array<{ code: string; message: string }>;
  isDuplicate: boolean;
  valid: boolean;
  createCategory?: boolean;
  createPartyKind?: "employee" | "contractor" | "vendor";
};

const STEPS: Array<{ key: "upload" | "map" | "preview" | "done"; label: string }> = [
  { key: "upload", label: "Upload" },
  { key: "map", label: "Map columns" },
  { key: "preview", label: "Preview" },
  { key: "done", label: "Done" },
];

export default function FinanceImport() {
  const role = useRole();
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<PreviewRow[]>([]);
  const [summary, setSummary] = useState<{ total: number; valid: number; flagged: number; duplicates: number } | null>(null);
  const [filename, setFilename] = useState("");
  const [step, setStep] = useState<"upload" | "map" | "preview" | "done">("upload");
  const [result, setResult] = useState<{ batchId: string; summary: { imported: number; skipped: number } } | null>(null);
  const [batches, setBatches] = useState<Array<{ id: string; filename: string; createdAt: string; undoneAt: string | null; summary: unknown }>>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (role !== "superadmin") return;
    fetch("/api/finance/import/batches")
      .then((r) => r.json())
      .then((d) => setBatches(d.batches || []));
    fetch("/api/finance/import/mapping")
      .then((r) => r.json())
      .then((d) => {
        if (d.mapping) setMapping(d.mapping);
      });
  }, [role]);

  if (role !== "superadmin") {
    return <div style={{ padding: 24, color: "#6B7280" }}>Finance import is Super Admin only.</div>;
  }

  async function onFile(file: File) {
    setError("");
    setFilename(file.name);
    const buffer = await file.arrayBuffer();
    const book = XLSX.read(buffer, { type: "array", cellDates: true });
    const sheet = book.Sheets[book.SheetNames[0]];
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "", raw: false });
    const hdrs = json[0] ? Object.keys(json[0]) : [];
    setHeaders(hdrs);
    setRawRows(json);
    const saved = mapping && Object.keys(mapping).length ? mapping : suggestMapping(hdrs);
    setMapping(saved);
    setStep("map");
  }

  async function runPreview() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/finance/import/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ headers, rows: rawRows, mapping }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Preview failed");
      return;
    }
    setMapping(data.mapping || mapping);
    setPreview(data.rows || []);
    setSummary(data.summary || null);
    setStep("preview");
  }

  const importable = useMemo(
    () =>
      preview.filter((r) => {
        if (r.isDuplicate) return false;
        if (r.valid) return true;
        const onlyFixable = r.flags.every((f) => ["UNKNOWN_CATEGORY", "UNKNOWN_PARTY"].includes(f.code));
        if (onlyFixable && r.date && r.amount && r.type && r.accountId) {
          if (r.flags.some((f) => f.code === "UNKNOWN_CATEGORY") && !r.createCategory && !r.categoryId) return false;
          if (r.flags.some((f) => f.code === "UNKNOWN_PARTY") && !r.partyMatch && !r.createPartyKind) return false;
          return Boolean(r.categoryId || r.createCategory) && Boolean(r.partyMatch || r.createPartyKind);
        }
        return false;
      }),
    [preview],
  );

  async function commit() {
    setBusy(true);
    setError("");
    const rows = importable.map((r) => ({
      date: r.date!,
      accountId: r.accountId!,
      type: r.type as "income" | "expense",
      categoryId: r.categoryId || undefined,
      categoryName: r.categoryName || undefined,
      createCategory: r.createCategory,
      partyMatch: r.partyMatch as { source: "invoice_client" | "ledger_party"; id: string } | undefined,
      partyName: r.partyName || undefined,
      createParty: r.createPartyKind ? { kind: r.createPartyKind } : undefined,
      contactPerson: r.contactPerson,
      description: r.description,
      amount: r.amount!,
      recurring: r.recurring,
      paidPersonally: r.paidPersonally,
      reimbursementStatus: r.reimbursementStatus,
      reimbursedAt: r.reimbursedAt,
      refundOfEntryId: r.refundOfEntryId,
    }));

    const res = await fetch("/api/finance/import/commit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename, mapping, rows }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Import failed");
      return;
    }
    setResult(data);
    setStep("done");
    const batchRes = await fetch("/api/finance/import/batches").then((r) => r.json());
    setBatches(batchRes.batches || []);
  }

  async function undo(batchId: string) {
    const password = window.prompt("Re-enter your password to undo this import batch");
    if (!password) return;
    const res = await fetch("/api/finance/import/undo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ batchId, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Undo failed");
      return;
    }
    alert(`Undone: ${data.voided} entries voided`);
    const batchRes = await fetch("/api/finance/import/batches").then((r) => r.json());
    setBatches(batchRes.batches || []);
  }

  const stepIndex = STEPS.findIndex((s) => s.key === step);

  return (
    <div style={page}>
      <div style={{ ...card, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={pageTitle}>Finance Import</h1>
          <p style={pageSubtitle}>Upload a spreadsheet, map columns, preview rows, then import as a batch</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <a href="/api/finance/import/template" style={btnSecondary}>Download template</a>
          <Link href={PAGE_ROUTES.finance} style={btnSecondary}>Back to ledger</Link>
        </div>
      </div>

      <div style={card}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {STEPS.map((s, i) => {
            const active = s.key === step;
            const done = i < stepIndex;
            return (
              <div key={s.key} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{
                  ...stepPill,
                  ...(active ? stepPillActive : done ? stepPillDone : null),
                }}>
                  <span style={stepNum}>{i + 1}</span>
                  {s.label}
                </div>
                {i < STEPS.length - 1 && <span style={{ color: "#D1D5DB" }}>→</span>}
              </div>
            );
          })}
        </div>
      </div>

      {error && <div style={errorBanner}>{error}</div>}

      {step === "upload" && (
        <div style={card}>
          <div style={sectionTitle}>Upload file</div>
          <p style={sectionHint}>Accepted formats: .xlsx, .xls, .csv, .tsv. Use the template if you are starting fresh.</p>
          <label style={uploadZone}>
            <div style={{ fontWeight: 700, color: "#111827", marginBottom: 4 }}>Choose a spreadsheet</div>
            <div style={{ fontSize: 13, color: "#6B7280", marginBottom: 12 }}>Click to browse, or drop a file after selecting</div>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.tsv"
              style={{ fontSize: 13 }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onFile(file);
              }}
            />
          </label>
        </div>
      )}

      {step === "map" && (
        <div style={card}>
          <div style={sectionTitle}>Column mapping</div>
          <p style={sectionHint}>
            File: <strong style={{ color: "#111827" }}>{filename || "Untitled"}</strong>
            {" · "}
            {rawRows.length} rows · {headers.length} columns detected
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginTop: 4 }}>
            {FINANCE_IMPORT_FIELDS.map((field) => (
              <label key={field} style={fieldLabel}>
                {field}
                <select
                  value={mapping[field] || ""}
                  onChange={(e) => setMapping((m) => ({ ...m, [field]: e.target.value }))}
                  style={inputFull}
                >
                  <option value="">Not mapped</option>
                  {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </label>
            ))}
          </div>
          <div style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" style={btnSecondary} onClick={() => setStep("upload")}>Back</button>
            <button type="button" style={btn} disabled={busy} onClick={runPreview}>{busy ? "Previewing…" : "Preview rows"}</button>
          </div>
        </div>
      )}

      {step === "preview" && (
        <div style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-start", marginBottom: 12 }}>
            <div>
              <div style={sectionTitle}>Preview before import</div>
              <p style={{ ...sectionHint, marginBottom: 0 }}>Review flags and fix unknown categories or parties, then import only ready rows</p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {summary && (
                <>
                  <span style={{ ...chip, color: "#059669", background: "#ECFDF5" }}>{summary.valid} valid</span>
                  <span style={{ ...chip, color: "#B45309", background: "#FFFBEB" }}>{summary.flagged} flagged</span>
                  <span style={{ ...chip, color: "#6B7280", background: "#F3F4F6" }}>{summary.duplicates} duplicates</span>
                  <span style={{ ...chip, color: "#0F766E", background: "#CCFBF1" }}>Import {importable.length}</span>
                </>
              )}
            </div>
          </div>
          <div style={{ overflow: "auto", maxHeight: 480, border: "1px solid #E5E7EB", borderRadius: 10 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, minWidth: 860 }}>
              <thead>
                <tr style={{ background: "#F9FAFB", textAlign: "left" }}>
                  <th style={th}>#</th>
                  <th style={th}>Date</th>
                  <th style={th}>Type</th>
                  <th style={th}>Amount</th>
                  <th style={th}>Category</th>
                  <th style={th}>Party</th>
                  <th style={th}>Flags</th>
                  <th style={th}>Fix</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((row, idx) => (
                  <tr
                    key={row.rowIndex}
                    style={{
                      borderTop: "1px solid #F3F4F6",
                      background: row.isDuplicate ? "#F9FAFB" : row.valid ? "#fff" : "#FEF2F2",
                    }}
                  >
                    <td style={td}>{row.rowIndex}</td>
                    <td style={td}>{row.date || "—"}</td>
                    <td style={td}>{row.type || "—"}</td>
                    <td style={{ ...td, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{row.amount || "—"}</td>
                    <td style={td}>{row.categoryName || "—"}</td>
                    <td style={td}>{row.partyName || "—"}</td>
                    <td style={td}>
                      {row.flags.length
                        ? row.flags.map((f) => (
                          <div key={f.code} style={{ color: "#B91C1C", marginBottom: 2 }}>{f.message}</div>
                        ))
                        : row.isDuplicate
                          ? <span style={{ color: "#6B7280" }}>Duplicate</span>
                          : <span style={{ color: "#059669" }}>Ready</span>}
                    </td>
                    <td style={td}>
                      {row.flags.some((f) => f.code === "UNKNOWN_CATEGORY") && (
                        <label style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                          <input
                            type="checkbox"
                            checked={Boolean(row.createCategory)}
                            onChange={(e) => {
                              const next = [...preview];
                              next[idx] = { ...row, createCategory: e.target.checked };
                              setPreview(next);
                            }}
                          />
                          <span>Create category</span>
                        </label>
                      )}
                      {row.flags.some((f) => f.code === "UNKNOWN_PARTY") && (
                        <select
                          value={row.createPartyKind || ""}
                          onChange={(e) => {
                            const next = [...preview];
                            next[idx] = {
                              ...row,
                              createPartyKind: (e.target.value || undefined) as PreviewRow["createPartyKind"],
                            };
                            setPreview(next);
                          }}
                          style={input}
                        >
                          <option value="">Match later…</option>
                          <option value="vendor">Create vendor</option>
                          <option value="contractor">Create contractor</option>
                          <option value="employee">Create employee</option>
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" style={btnSecondary} onClick={() => setStep("map")}>Back to mapping</button>
            <button type="button" style={btn} disabled={busy || !importable.length} onClick={commit}>
              {busy ? "Importing…" : `Import ${importable.length} rows`}
            </button>
          </div>
        </div>
      )}

      {step === "done" && result && (
        <div style={{ ...card, borderColor: "#99F6E4", background: "#F0FDFA" }}>
          <div style={{ fontWeight: 700, fontSize: 16, color: "#0F766E", marginBottom: 6 }}>Import complete</div>
          <p style={{ margin: "0 0 8px", fontSize: 14, color: "#134E4A" }}>
            Imported <strong>{result.summary.imported}</strong>, skipped <strong>{result.summary.skipped}</strong>.
          </p>
          <p style={{ margin: "0 0 16px", fontSize: 12, color: "#0F766E" }}>Batch ID: {result.batchId}</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href={PAGE_ROUTES.finance} style={btn}>View ledger</Link>
            <button
              type="button"
              style={btnSecondary}
              onClick={() => {
                setStep("upload");
                setResult(null);
                setPreview([]);
                setFilename("");
                setSummary(null);
              }}
            >
              Import another
            </button>
          </div>
        </div>
      )}

      <div style={card}>
        <div style={sectionTitle}>Recent batches</div>
        <p style={sectionHint}>Undo voids every entry created by that import (password required)</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
          {batches.map((b) => (
            <div key={b.id} style={listRow}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, color: "#111827" }}>{b.filename}</div>
                <div style={{ color: "#6B7280", fontSize: 12, marginTop: 2 }}>
                  {new Date(b.createdAt).toLocaleString()}
                  {b.undoneAt ? " · Undone" : ""}
                </div>
              </div>
              {b.undoneAt ? (
                <span style={{ ...chip, color: "#6B7280", background: "#F3F4F6" }}>Undone</span>
              ) : (
                <button type="button" style={btnSecondary} onClick={() => undo(b.id)}>Undo</button>
              )}
            </div>
          ))}
          {!batches.length && <div style={emptyState}>No imports yet</div>}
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
const btn: CSSProperties = { height: 34, padding: "0 14px", borderRadius: 6, border: "none", background: "#0E7A70", color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer", textDecoration: "none", display: "inline-flex", alignItems: "center" };
const btnSecondary: CSSProperties = { height: 34, padding: "0 12px", borderRadius: 6, border: "1px solid #D1D5DB", background: "#fff", color: "#111", fontSize: 13, cursor: "pointer", textDecoration: "none", display: "inline-flex", alignItems: "center" };
const input: CSSProperties = { height: 32, border: "1px solid #D1D5DB", borderRadius: 6, padding: "0 8px", fontSize: 13, background: "#fff" };
const inputFull: CSSProperties = { ...input, height: 34, width: "100%", boxSizing: "border-box" };
const fieldLabel: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "#6B7280", fontWeight: 500 };
const th: CSSProperties = { padding: "10px 8px", fontSize: 11, color: "#6B7280", fontWeight: 600, position: "sticky", top: 0, background: "#F9FAFB" };
const td: CSSProperties = { padding: "10px 8px", verticalAlign: "top" };
const errorBanner: CSSProperties = { color: "#991B1B", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 8, padding: "10px 12px", fontSize: 13 };
const chip: CSSProperties = { display: "inline-flex", alignItems: "center", padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600 };
const stepPill: CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, height: 32, padding: "0 10px", borderRadius: 999, border: "1px solid #E5E7EB", background: "#F9FAFB", color: "#6B7280", fontSize: 12, fontWeight: 600 };
const stepPillActive: CSSProperties = { background: "#E3F7F5", borderColor: "#99F6E4", color: "#0F766E" };
const stepPillDone: CSSProperties = { background: "#ECFDF5", borderColor: "#A7F3D0", color: "#047857" };
const stepNum: CSSProperties = { width: 18, height: 18, borderRadius: 999, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.06)", fontSize: 11 };
const uploadZone: CSSProperties = { display: "block", border: "1px dashed #D1D5DB", borderRadius: 12, padding: 28, textAlign: "center", background: "#FAFAFA", cursor: "pointer" };
const listRow: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "12px 0", borderTop: "1px solid #F3F4F6", fontSize: 13 };
const emptyState: CSSProperties = { color: "#9CA3AF", fontSize: 13, padding: "12px 0" };
