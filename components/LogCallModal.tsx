"use client";

import { useState, useEffect } from "react";
import { readDraft, useFormDraft } from "@/lib/use-form-draft";
import { ExistingFollowUpDialog } from "@/components/ExistingFollowUpDialog";
import { ScheduleQuickPicker } from "@/components/ScheduleQuickPicker";

// ─── Types ────────────────────────────────────────────────────────────────────

export type CallOutcome =
  | "answered"
  | "no_answer"
  | "try_again"
  | "callback_requested"
  | "proposal_discussed"
  | "meeting_set"
  | "portfolio_sent";

/** Call outcomes plus any existing activity outcome when editing. */
export type Outcome = CallOutcome | (string & {}) | null;

export interface LogCallForm {
  outcome: Outcome;
  notes: string;
  followUpDate: string;
  followUpTime: string;
}

interface OutcomeMeta {
  label: string;
  bg: string;
  text: string;
  border: string;
}

// ─── Outcome config ───────────────────────────────────────────────────────────

const OUTCOMES: { key: Exclude<Outcome, null>; meta: OutcomeMeta }[] = [
  {
    key: "answered",
    meta: { label: "Answered",          bg: "#16A34A", text: "#FFFFFF", border: "#16A34A" },
  },
  {
    key: "no_answer",
    meta: { label: "No Answer",         bg: "#D97706", text: "#FFFFFF", border: "#D97706" },
  },
  {
    key: "try_again",
    meta: { label: "Try Again",         bg: "#EA580C", text: "#FFFFFF", border: "#EA580C" },
  },
  {
    key: "callback_requested",
    meta: { label: "Callback Requested", bg: "#6366F1", text: "#FFFFFF", border: "#6366F1" },
  },
  {
    key: "proposal_discussed",
    meta: { label: "Proposal Discussed", bg: "#4338CA", text: "#FFFFFF", border: "#4338CA" },
  },
  {
    key: "meeting_set",
    meta: { label: "Meeting Set",       bg: "#F59E0B", text: "#FFFFFF", border: "#F59E0B" },
  },
  {
    key: "portfolio_sent",
    meta: { label: "Portfolio Sent",       bg: "#8B5CF6", text: "#FFFFFF", border: "#8B5CF6" },
  },
];

// ─── Icons ────────────────────────────────────────────────────────────────────

function XIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

// ─── Outcome chip ─────────────────────────────────────────────────────────────

function OutcomeChip({
  outcomeKey,
  meta,
  selected,
  onClick,
}: {
  outcomeKey: Exclude<Outcome, null>;
  meta: OutcomeMeta;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap"
      style={{
        height: 32,
        paddingInline: 14,
        fontSize: 12,
        background: selected ? meta.bg : "transparent",
        color: selected ? meta.text : "#6B7280",
        border: `1.5px solid ${selected ? meta.border : "#E3E7EF"}`,
        transition: "all 140ms",
        boxShadow: selected ? `0 1px 6px ${meta.bg}40` : "none",
      }}
      onMouseEnter={(e) => {
        if (!selected) {
          (e.currentTarget as HTMLButtonElement).style.borderColor = meta.border;
          (e.currentTarget as HTMLButtonElement).style.color = meta.bg;
          (e.currentTarget as HTMLButtonElement).style.background = `${meta.bg}0D`;
        }
      }}
      onMouseLeave={(e) => {
        if (!selected) {
          (e.currentTarget as HTMLButtonElement).style.borderColor = "#E3E7EF";
          (e.currentTarget as HTMLButtonElement).style.color = "#6B7280";
          (e.currentTarget as HTMLButtonElement).style.background = "transparent";
        }
      }}
    >
      {selected && <CheckIcon />}
      {meta.label}
    </button>
  );
}

// ─── Main modal ───────────────────────────────────────────────────────────────

interface LogCallModalProps {
  leadId?: string;
  companyName?: string;
  initialOutcome?: Outcome;
  /** Prefill the form (used when editing an existing activity). */
  initialValues?: Partial<LogCallForm>;
  /** Distinct draft key when editing so create drafts are not overwritten. */
  draftSuffix?: string;
  /** Modal title prefix. Defaults to "Log Call". */
  title?: string;
  /** Primary save button label. Defaults to "Save Call Log". */
  saveLabel?: string;
  /** True when this lead already has a general follow-up scheduled. */
  existingFollowUp?: boolean;
  /** @deprecated Schedule date/time are always optional. Kept for callers. */
  requireFollowUpSchedule?: boolean;
  /** When true, skip the replace-confirm dialog (user already chose replace intent). */
  allowReplaceFollowUp?: boolean;
  onClose?: () => void;
  onSave?: (data: LogCallForm) => void | Promise<void>;
}

function isBlankCallLog(form: LogCallForm) {
  return !form.outcome && !form.notes.trim() && !form.followUpDate && !form.followUpTime;
}

export function LogCallModal({
  leadId,
  companyName = "Meridian Corp",
  initialOutcome = null,
  initialValues,
  draftSuffix,
  title = "Log Call",
  saveLabel = "Save Call Log",
  existingFollowUp = false,
  requireFollowUpSchedule = false,
  allowReplaceFollowUp = false,
  onClose,
  onSave,
}: LogCallModalProps) {
  void requireFollowUpSchedule;
  const draftKey = leadId
    ? `lead:${leadId}:log-call${draftSuffix ? `:${draftSuffix}` : ""}`
    : null;
  const [form, setForm] = useState<LogCallForm>(() => ({
    outcome: initialValues?.outcome ?? initialOutcome,
    notes: initialValues?.notes ?? "",
    followUpDate: initialValues?.followUpDate ?? "",
    followUpTime: initialValues?.followUpTime ?? "",
    ...readDraft<Partial<LogCallForm>>(draftKey),
  }));
  const clearDraft = useFormDraft(draftKey, form, { isEmpty: isBlankCallLog });
  const [submitted, setSubmitted] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [showExistingFollowUpDialog, setShowExistingFollowUpDialog] = useState(false);

  const knownOutcomes = new Set(OUTCOMES.map((item) => item.key));
  const extraOutcome = form.outcome && !knownOutcomes.has(form.outcome as Exclude<Outcome, null>)
    ? form.outcome
    : null;

  // Show optional follow-up for any selected outcome
  const showFollowUp = Boolean(form.outcome);
  const outcomeError = submitted && !form.outcome;
  const schedulingOverExisting =
    existingFollowUp && Boolean(form.followUpDate || form.followUpTime) && !allowReplaceFollowUp;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !showExistingFollowUpDialog && onClose) onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose, showExistingFollowUpDialog]);

  const persist = async () => {
    setSaving(true);
    try {
      await onSave?.(form);
      clearDraft();
      onClose?.();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Unable to save this call.");
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    setSubmitted(true);
    setSaveError("");
    if (!form.outcome) return;
    if (schedulingOverExisting) {
      setShowExistingFollowUpDialog(true);
      return;
    }
    await persist();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center"
      style={{ background: "rgba(15,27,60,0.45)" }}
      onClick={onClose}
    >
      <div
        className="flex flex-col"
        style={{
          width: 480,
          background: "#FFFFFF",
          borderRadius: 12,
          boxShadow: "0 8px 48px rgba(15,27,60,0.18)",
          border: "1px solid #E3E7EF",
          maxHeight: "90vh",
          overflow: "hidden",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-6 py-4 shrink-0"
          style={{ borderBottom: "1px solid #E3E7EF" }}
        >
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: "#111111" }}>
              {title}
              <span style={{ color: "#9CA3AF", fontWeight: 400, marginLeft: 6 }}>—</span>
              <span style={{ color: "#2FBEB3", fontWeight: 600, marginLeft: 6 }}>{companyName}</span>
            </h3>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="flex items-center justify-center rounded-lg"
              style={{ width: 30, height: 30, background: "#F3F4F6", color: "#6B7280" }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#E5E7EB"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#F3F4F6"; }}
            >
              <XIcon />
            </button>
          )}
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">

          {/* Outcome chips */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <label style={{ fontSize: 12, fontWeight: 700, color: "#374151", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Outcome <span style={{ color: "#DC2626" }}>*</span>
              </label>
              {outcomeError && (
                <span className="flex items-center gap-1" style={{ fontSize: 11, color: "#DC2626" }}>
                  <AlertIcon /> Select an outcome
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {OUTCOMES.map(({ key, meta }) => (
                <OutcomeChip
                  key={key}
                  outcomeKey={key}
                  meta={meta}
                  selected={form.outcome === key}
                  onClick={() => setForm((prev) => ({ ...prev, outcome: prev.outcome === key ? null : key }))}
                />
              ))}
              {extraOutcome && (
                <OutcomeChip
                  outcomeKey={extraOutcome as Exclude<Outcome, null>}
                  meta={{
                    label: extraOutcome.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
                    bg: "#64748B",
                    text: "#FFFFFF",
                    border: "#64748B",
                  }}
                  selected={form.outcome === extraOutcome}
                  onClick={() => setForm((prev) => ({
                    ...prev,
                    outcome: prev.outcome === extraOutcome ? null : (extraOutcome as Outcome),
                  }))}
                />
              )}
            </div>
            {outcomeError && (
              <div
                className="mt-2.5 rounded-lg px-3 py-2 flex items-center gap-2"
                style={{ background: "#FFF8F8", border: "1px solid #FCA5A5" }}
              >
                <AlertIcon />
                <span style={{ fontSize: 12, color: "#DC2626" }}>Please select an outcome before saving.</span>
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: "#374151", textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 8 }}>
              Notes
            </label>
            <textarea
              value={form.notes}
              onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder="What happened on this call? Key points, objections, next steps…"
              rows={4}
              className="w-full rounded-lg px-3 py-2.5 resize-none"
              style={{
                border: "1.5px solid #E3E7EF",
                fontSize: 13,
                color: "#111111",
                lineHeight: 1.65,
                outline: "none",
              }}
              onFocus={(e) => { e.currentTarget.style.borderColor = "#2FBEB3"; }}
              onBlur={(e) => { e.currentTarget.style.borderColor = "#E3E7EF"; }}
            />
          </div>

          {/* Follow-up section — shown for every outcome */}
          {showFollowUp && (
            <div
              className="rounded-xl flex flex-col gap-3.5 px-4 py-4"
              style={{
                background: "#E3F7F5",
                border: "1.5px solid #A7F3D0",
                animation: "fadeSlideIn 180ms ease",
              }}
            >
              <div>
                <p style={{ fontSize: 13, fontWeight: 700, color: "#0E7A70" }}>
                  {form.outcome === "meeting_set" ? "Schedule Meeting" : "Schedule Follow-up"}
                </p>
                <p style={{ fontSize: 11, color: "#0E7A70", opacity: 0.8, marginTop: 2 }}>
                  Optional — tap a quick option, or leave blank
                </p>
                {existingFollowUp && !allowReplaceFollowUp && (
                  <p style={{ fontSize: 11, color: "#B45309", marginTop: 6, lineHeight: 1.45 }}>
                    A follow-up already exists. Mark it as Done on the Follow-ups tab before scheduling a new one, or replace it when saving.
                  </p>
                )}
              </div>

              <ScheduleQuickPicker
                date={form.followUpDate}
                time={form.followUpTime}
                onDateChange={(followUpDate) => setForm((prev) => ({ ...prev, followUpDate }))}
                onTimeChange={(followUpTime) => setForm((prev) => ({ ...prev, followUpTime }))}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-end gap-3 px-6 py-4 shrink-0"
          style={{ borderTop: "1px solid #E3E7EF" }}
        >
          {saveError && <span className="mr-auto" style={{ fontSize: 12, color: "#DC2626" }}>{saveError}</span>}
          <button
            type="button"
            onClick={() => { clearDraft(); onClose?.(); }}
            className="rounded-lg font-semibold"
            style={{ height: 38, paddingInline: 18, fontSize: 13, color: "#374151", background: "#F3F4F6" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#E5E7EB"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#F3F4F6"; }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-lg font-semibold"
            style={{ height: 38, paddingInline: 20, fontSize: 13, color: "#FFFFFF", background: "#2FBEB3", opacity: saving ? 0.7 : 1 }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#0E7A70"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#2FBEB3"; }}
          >
            {saving ? "Saving..." : saveLabel}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes fadeSlideIn {
          from { opacity: 0; transform: translateY(-6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {showExistingFollowUpDialog && (
        <ExistingFollowUpDialog
          sectionLabel="Quick Actions"
          onCancel={() => setShowExistingFollowUpDialog(false)}
          onReplace={() => {
            setShowExistingFollowUpDialog(false);
            void persist();
          }}
        />
      )}
    </div>
  );
}

// ─── Dev preview page ─────────────────────────────────────────────────────────

export function LogCallPage({ frame }: { frame: "answered" | "no_answer" }) {
  return (
    <div
      style={{
        minHeight: "calc(100vh - 64px)",
        background: "#F9FAFB",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 40,
      }}
    >
      <LogCallModal
        companyName="Meridian Corp"
        initialOutcome={frame}
      />
    </div>
  );
}

export default LogCallModal;
