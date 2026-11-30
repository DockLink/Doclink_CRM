"use client";

import { useEffect } from "react";

interface ExistingFollowUpDialogProps {
  sectionLabel?: string;
  onCancel: () => void;
  onReplace: () => void;
}

/**
 * Soft warning when scheduling over an existing follow-up.
 * Cancel keeps the current schedule; Replace continues with the new one.
 */
export function ExistingFollowUpDialog({
  sectionLabel = "this section",
  onCancel,
  onReplace,
}: ExistingFollowUpDialogProps) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center"
      style={{ background: "rgba(15,27,60,0.45)" }}
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="existing-follow-up-title"
    >
      <div
        className="flex flex-col"
        style={{
          width: 420,
          background: "#FFFFFF",
          borderRadius: 12,
          border: "1px solid #E3E7EF",
          boxShadow: "0 8px 48px rgba(15,27,60,0.18)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4" style={{ borderBottom: "1px solid #E3E7EF" }}>
          <h3 id="existing-follow-up-title" style={{ fontSize: 15, fontWeight: 700, color: "#111111" }}>
            Follow-up already exists
          </h3>
          <p style={{ fontSize: 13, color: "#6B7280", marginTop: 8, lineHeight: 1.55 }}>
            A follow-up is already scheduled under {sectionLabel}. Open the{" "}
            <strong style={{ color: "#374151", fontWeight: 600 }}>Follow-ups</strong> tab and use{" "}
            <strong style={{ color: "#374151", fontWeight: 600 }}>Mark as Done</strong> on the existing
            one before adding a new schedule, or replace it now.
          </p>
        </div>
        <div className="flex justify-end gap-3 px-6 py-4">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg font-semibold"
            style={{ height: 36, paddingInline: 16, fontSize: 13, background: "#F3F4F6", color: "#374151" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#E5E7EB"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#F3F4F6"; }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onReplace}
            className="rounded-lg font-semibold"
            style={{ height: 36, paddingInline: 16, fontSize: 13, background: "#2FBEB3", color: "#FFFFFF" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#0E7A70"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#2FBEB3"; }}
          >
            Replace anyway
          </button>
        </div>
      </div>
    </div>
  );
}

export default ExistingFollowUpDialog;
