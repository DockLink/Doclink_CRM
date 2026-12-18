"use client";

import { useState, useRef, useEffect, useMemo, useCallback, type ReactNode, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { UserRole } from "@/lib/types";
import { type ApiLead, localDateKey, urgencyFor } from "@/lib/lead-ui";
import { stageColor } from "@/lib/pipeline-stages";
import { usePipelineStages } from "@/lib/use-pipeline-stages";
import { clearDraft, readDraft, useFormDraft } from "@/lib/use-form-draft";
import { LogCallModal, type LogCallForm } from "@/components/LogCallModal";
import { ScheduleQuickPicker } from "@/components/ScheduleQuickPicker";
import { notifyCrmDataChanged, onCrmDataChanged } from "@/lib/crm-invalidation";

const rescheduleDraftKey = (leadId: string) => `lead:${leadId}:reschedule`;

// ─── Types ────────────────────────────────────────────────────────────────────

type Priority = "hot" | "warm" | "cold";
type Urgency = "overdue" | "today" | "upcoming";

interface FollowUp {
  id: string;
  company: string;
  contact: string;
  phone: string;
  priority: Priority;
  stage: string;
  niche: string;
  date: string;       // ISO yyyy-mm-dd
  time: string;       // "HH:MM" 24h
  timeLabel: string;  // "10:30 AM"
  urgency: Urgency;
  overdueLabel?: string; // "Overdue by 2h" | "Overdue by 1d"
  assignee: string;
  calls: number;
  notes: string;
  lastOutcome: string;
}

function storedDateKey(iso: string | null) {
  return iso ? iso.slice(0, 10) : "";
}

function timeParts(iso: string | null) {
  if (!iso) return { sort: "99:99", label: "—" };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { sort: "99:99", label: "—" };
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const period = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 || 12;
  return {
    sort: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
    label: `${hour12}:${String(minutes).padStart(2, "0")} ${period}`,
  };
}

function overdueLabel(dateKey: string, time: string, now = new Date()) {
  if (dateKey === localDateKey(now) && time !== "99:99") {
    const [hours, minutes] = time.split(":").map(Number);
    const late = Math.max(1, now.getHours() * 60 + now.getMinutes() - (hours * 60 + minutes));
    return late < 60 ? `Overdue by ${late}m` : `Overdue by ${Math.floor(late / 60)}h`;
  }
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const [year, month, day] = dateKey.split("-").map(Number);
  const target = new Date(year, month - 1, day);
  const days = Math.max(1, Math.round((today.getTime() - target.getTime()) / 86_400_000));
  return `Overdue by ${days}d`;
}

function classify(dateKey: string, time: string, now = new Date()): Pick<FollowUp, "urgency" | "overdueLabel"> | null {
  const urgency = urgencyFor(
    `${dateKey}T00:00:00.000Z`,
    time === "99:99" ? null : `1970-01-01T${time}:00.000Z`,
    now,
  );
  if (urgency === "none") return null;
  if (urgency === "upcoming" && dateKey > localDateKey(new Date(now.getTime() + 7 * 86_400_000))) return null;
  return { urgency, overdueLabel: urgency === "overdue" ? overdueLabel(dateKey, time, now) : undefined };
}

function toFollowUp(lead: ApiLead): FollowUp | null {
  if (!lead.followUpDate) return null;
  const date = storedDateKey(lead.followUpDate);
  const time = timeParts(lead.followUpTime);
  const status = classify(date, time.sort);
  if (!status) return null;
  return {
    id: lead.id,
    company: lead.company,
    contact: lead.contact || "—",
    phone: lead.phone || "—",
    priority: lead.priority ?? "cold",
    stage: lead.stage,
    niche: lead.niche || "—",
    date,
    time: time.sort,
    timeLabel: time.label,
    ...status,
    assignee: lead.assigneeName,
    calls: lead.calls,
    notes: [outcomeLabel(lead.lastOutcome), lead.lastNotes].filter(Boolean).join(" — "),
    lastOutcome: lead.lastOutcome ?? "",
  };
}

const PRIORITY_COLOR: Record<Priority, string> = {
  hot: "#EF4444",
  warm: "#F59E0B",
  cold: "#3B82F6",
};

const PRIORITY_LABEL: Record<Priority, string> = {
  hot: "Hot",
  warm: "Warm",
  cold: "Cold",
};

const OUTCOME_LABEL: Record<string, string> = {
  answered: "Answered",
  no_answer: "No Answer",
  try_again: "Try Again",
  callback_requested: "Callback Requested",
  proposal_discussed: "Proposal Discussed",
  proposal_sent: "Proposal Sent",
  meeting_set: "Meeting Set",
  closed_lost: "Closed Lost",
};

function outcomeLabel(outcome?: string) {
  if (!outcome) return "";
  return OUTCOME_LABEL[outcome] ?? outcome;
}

// ─── Date labels ──────────────────────────────────────────────────────────────

function dateSectionLabel(dateStr: string): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const formatted = date.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "short" });
  const tomorrow = new Date();
  tomorrow.setHours(0, 0, 0, 0);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (date.getTime() === tomorrow.getTime()) return `Tomorrow — ${formatted}`;
  return formatted;
}

// ─── Icons ────────────────────────────────────────────────────────────────────

function PhoneIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.6 1.17h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.74a16 16 0 0 0 6 6l.94-.94a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>
    </svg>
  );
}

function KebabIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="5" r="1" fill="currentColor"/>
      <circle cx="12" cy="12" r="1" fill="currentColor"/>
      <circle cx="12" cy="19" r="1" fill="currentColor"/>
    </svg>
  );
}

function MenuCalendarIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2"/>
      <line x1="16" y1="2" x2="16" y2="6"/>
      <line x1="8" y1="2" x2="8" y2="6"/>
      <line x1="3" y1="10" x2="21" y2="10"/>
    </svg>
  );
}

function MenuCheckIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
      <polyline points="22 4 12 14.01 9 11.01"/>
    </svg>
  );
}

function MenuRefreshCheckIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12a9 9 0 1 1-2.6-6.3"/>
      <polyline points="21 3 21 9 15 9"/>
      <polyline points="9 11 11 13 15 9"/>
    </svg>
  );
}

function MenuUserIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
      <circle cx="12" cy="7" r="4"/>
    </svg>
  );
}

function ClockIcon({ color = "currentColor" }: { color?: string }) {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="10"/>
      <polyline points="12 6 12 12 16 14"/>
    </svg>
  );
}

function EmptyCheckIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#16A34A" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
      <polyline points="22 4 12 14.01 9 11.01"/>
    </svg>
  );
}

function UserIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
      <circle cx="12" cy="7" r="4"/>
    </svg>
  );
}

// ─── Kebab Menu ───────────────────────────────────────────────────────────────

const KEBAB_MENU_MIN_WIDTH = 292;
/** Approximate panel height for flip-up positioning */
const KEBAB_MENU_EST_HEIGHT = 280;

type KebabItem = {
  id: string;
  label: string;
  description: string;
  action: () => void;
  icon: ReactNode;
  accent: string;
  accentBg: string;
  emphasize?: boolean;
};

function KebabMenu({
  onReschedule,
  onMarkDone,
  onMarkDoneAndSchedule,
  onDoneAndSetNewMeeting,
  onViewLead,
}: {
  onReschedule: () => void;
  onMarkDone: () => void;
  onMarkDoneAndSchedule?: () => void;
  onDoneAndSetNewMeeting?: () => void;
  onViewLead: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const items: KebabItem[] = [
    {
      id: "reschedule",
      label: "Reschedule",
      description: "Pick a new date or time",
      action: onReschedule,
      icon: <MenuCalendarIcon />,
      accent: "#0E7A70",
      accentBg: "#E3F7F5",
    },
    {
      id: "done",
      label: "Mark as Done",
      description: "Clear this follow-up",
      action: onMarkDone,
      icon: <MenuCheckIcon />,
      accent: "#15803D",
      accentBg: "#DCFCE7",
    },
    ...(onMarkDoneAndSchedule
      ? [{
          id: "done-and-schedule",
          label: "Done + Schedule next",
          description: "Complete and log the next follow-up",
          action: onMarkDoneAndSchedule,
          icon: <MenuRefreshCheckIcon />,
          accent: "#0E7A70",
          accentBg: "#E3F7F5",
          emphasize: true,
        } satisfies KebabItem]
      : []),
    ...(onDoneAndSetNewMeeting
      ? [{
          id: "done-and-set-meeting",
          label: "Done + Set New Meeting",
          description: "Open lead details to set the next meeting",
          action: onDoneAndSetNewMeeting,
          icon: <MenuRefreshCheckIcon />,
          accent: "#B45309",
          accentBg: "#FEF3C7",
          emphasize: true,
        } satisfies KebabItem]
      : []),
    {
      id: "view",
      label: "View Lead",
      description: "Open full lead details",
      action: onViewLead,
      icon: <MenuUserIcon />,
      accent: "#4B5563",
      accentBg: "#F3F4F6",
    },
  ];

  useEffect(() => {
    if (!open) {
      setMenuStyle(null);
      setHoveredId(null);
      return;
    }

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < KEBAB_MENU_EST_HEIGHT + 8 && rect.top > spaceBelow;
      setMenuStyle({
        position: "fixed",
        top: openUpward ? undefined : rect.bottom + 6,
        bottom: openUpward ? window.innerHeight - rect.top + 6 : undefined,
        left: Math.max(8, Math.min(rect.right - KEBAB_MENU_MIN_WIDTH, window.innerWidth - KEBAB_MENU_MIN_WIDTH - 8)),
        width: KEBAB_MENU_MIN_WIDTH,
        zIndex: 50,
      });
    };

    updatePosition();

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("resize", updatePosition);
    document.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("resize", updatePosition);
      document.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  const menu =
    open &&
    menuStyle &&
    createPortal(
      <div
        ref={menuRef}
        className="overflow-hidden"
        style={{
          ...menuStyle,
          background: "#FFFFFF",
          borderRadius: 14,
          border: "1px solid #E3E7EF",
          boxShadow: "0 12px 32px rgba(15,27,60,0.14), 0 2px 8px rgba(15,27,60,0.06)",
          animation: "kebabMenuIn 140ms ease-out",
        }}
      >
        <div
          className="px-3.5 py-2.5"
          style={{ borderBottom: "1px solid #F3F4F6", background: "linear-gradient(180deg, #F9FAFB 0%, #FFFFFF 100%)" }}
        >
          <p style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", letterSpacing: "0.06em", textTransform: "uppercase" }}>
            Follow-up actions
          </p>
        </div>
        <div className="p-1.5 flex flex-col gap-0.5">
          {items.map((item, index) => {
            const hovered = hoveredId === item.id;
            const showDivider = index === items.length - 1;
            return (
              <div key={item.id}>
                {showDivider && <div className="mx-2 my-1" style={{ height: 1, background: "#F3F4F6" }} />}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    item.action();
                    setOpen(false);
                  }}
                  onMouseEnter={() => setHoveredId(item.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className="w-full flex items-start gap-3 text-left rounded-xl px-2.5 py-2.5 transition-colors"
                  style={{
                    background: hovered
                      ? item.emphasize
                        ? "#E3F7F5"
                        : "#F9FAFB"
                      : item.emphasize
                        ? "#F0FDFA"
                        : "transparent",
                  }}
                >
                  <span
                    className="flex items-center justify-center shrink-0 rounded-lg"
                    style={{
                      width: 32,
                      height: 32,
                      color: item.accent,
                      background: item.accentBg,
                      marginTop: 1,
                    }}
                  >
                    {item.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className="block"
                      style={{
                        fontSize: 13,
                        fontWeight: item.emphasize ? 700 : 600,
                        color: item.emphasize ? "#0E7A70" : "#111827",
                        lineHeight: 1.3,
                      }}
                    >
                      {item.label}
                    </span>
                    <span
                      className="block"
                      style={{ fontSize: 11, color: "#6B7280", marginTop: 2, lineHeight: 1.35 }}
                    >
                      {item.description}
                    </span>
                  </span>
                </button>
              </div>
            );
          })}
        </div>
        <style>{`
          @keyframes kebabMenuIn {
            from { opacity: 0; transform: translateY(-4px) scale(0.98); }
            to { opacity: 1; transform: translateY(0) scale(1); }
          }
        `}</style>
      </div>,
      document.body,
    );

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Follow-up actions"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="flex items-center justify-center rounded-lg"
        style={{
          width: 32,
          height: 32,
          color: open ? "#0E7A70" : "#9CA3AF",
          background: open ? "#E3F7F5" : "transparent",
          border: open ? "1px solid #A7F3D0" : "1px solid transparent",
        }}
        onMouseEnter={(e) => {
          if (open) return;
          (e.currentTarget as HTMLButtonElement).style.background = "#F3F4F6";
          (e.currentTarget as HTMLButtonElement).style.color = "#6B7280";
        }}
        onMouseLeave={(e) => {
          if (open) return;
          (e.currentTarget as HTMLButtonElement).style.background = "transparent";
          (e.currentTarget as HTMLButtonElement).style.color = "#9CA3AF";
        }}
      >
        <KebabIcon />
      </button>
      {menu}
    </div>
  );
}

// ─── Follow-up Row ────────────────────────────────────────────────────────────

function FollowUpRow({
  lead,
  variant,
  onClick,
  onCall,
  onReschedule,
  onMarkDone,
  onMarkDoneAndSchedule,
  onDoneAndSetNewMeeting,
}: {
  lead: FollowUp;
  variant: "today" | "overdue" | "upcoming";
  onClick: () => void;
  onCall: () => void;
  onReschedule: () => void;
  onMarkDone: () => void;
  onMarkDoneAndSchedule?: () => void;
  onDoneAndSetNewMeeting?: () => void;
}) {
  const { stages } = usePipelineStages();
  const color = stageColor(stages, lead.stage);
  const rowBg =
    variant === "overdue" ? "#FFF8F8" :
    variant === "today" ? "#FFFFFF" :
    "#FFFFFF";

  const borderLeft =
    variant === "overdue" ? "3px solid #DC2626" : "3px solid transparent";

  return (
    <div
      onClick={onClick}
      className="flex items-center gap-4 px-5 py-3.5 cursor-pointer"
      style={{ minWidth: 980, background: rowBg, borderLeft, borderBottom: "1px solid #F3F4F6", transition: "background 150ms" }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.background = variant === "overdue" ? "#FFF0F0" : "#F9FAFB"; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.background = rowBg; }}
    >
      {/* Time / overdue chip */}
      <div style={{ width: 112, flexShrink: 0 }}>
        {variant === "overdue" ? (
          <span
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full"
            style={{ background: "#FEE2E2", color: "#DC2626", fontSize: 11, fontWeight: 600, whiteSpace: "nowrap" }}
          >
            <ClockIcon color="#DC2626" />
            {lead.overdueLabel}
          </span>
        ) : (
          <span style={{ fontSize: 14, fontWeight: 700, color: "#111111" }}>{lead.timeLabel}</span>
        )}
      </div>

      {/* Company + niche */}
      <div style={{ flex: "0 0 240px", minWidth: 0, maxWidth: 240, overflow: "hidden" }}>
        <p style={{ fontSize: 13, fontWeight: 600, color: "#111111", marginBottom: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{lead.company}</p>
        <p className="flex items-center gap-1.5" style={{ fontSize: 11, color: "#6B7280", minWidth: 0 }}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{lead.niche}</span>
          <span className="px-1.5 py-0.5 rounded-full shrink-0" style={{ background: `${color}22`, color, fontWeight: 600 }}>
            {lead.stage}
          </span>
        </p>
        {lead.notes && (
          <p title={lead.notes} style={{ fontSize: 11, color: "#374151", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{lead.notes}</p>
        )}
      </div>

      {/* Contact + phone */}
      <div style={{ flex: "0 0 170px" }}>
        <p className="flex items-center gap-1" style={{ fontSize: 13, color: "#374151", marginBottom: 2 }}>
          <UserIcon /> {lead.contact}
        </p>
        <p className="flex items-center gap-1" style={{ fontSize: 11, color: "#6B7280" }}>
          <PhoneIcon /> {lead.phone}
        </p>
      </div>

      {/* Priority dot */}
      <div className="flex items-center gap-1.5" style={{ flex: "0 0 64px" }}>
        <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: PRIORITY_COLOR[lead.priority] }} />
        <span style={{ fontSize: 11, fontWeight: 500, color: PRIORITY_COLOR[lead.priority] }}>{PRIORITY_LABEL[lead.priority]}</span>
      </div>

      {/* Assignee */}
      <div style={{ flex: 1, fontSize: 12, color: "#6B7280", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {lead.assignee}
      </div>

      <span
        className="shrink-0 px-2 py-1 rounded-full"
        style={{ fontSize: 11, fontWeight: 700, color: "#0E7A70", background: "#E3F7F5" }}
      >
        {lead.calls} {lead.calls === 1 ? "call" : "calls"}
      </span>

      {/* Actions */}
      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onCall}
          className="flex items-center gap-1.5 rounded-lg font-semibold"
          style={{ height: 32, paddingInline: 12, border: "1.5px solid #2FBEB3", color: "#0E7A70", fontSize: 12, background: "transparent" }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#E3F7F5"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "transparent"; }}
        >
          <PhoneIcon /> Call Now
        </button>
        <KebabMenu
          onReschedule={onReschedule}
          onMarkDone={onMarkDone}
          onMarkDoneAndSchedule={onMarkDoneAndSchedule}
          onDoneAndSetNewMeeting={onDoneAndSetNewMeeting}
          onViewLead={onClick}
        />
      </div>
    </div>
  );
}

// ─── Section card ─────────────────────────────────────────────────────────────

function SectionCard({
  id,
  children,
  accentLeft,
}: {
  id?: string;
  children: ReactNode;
  accentLeft?: string;
}) {
  return (
    <div
      id={id}
      className="rounded-xl overflow-hidden"
      style={{
        background: "#FFFFFF",
        border: "1px solid #E3E7EF",
        boxShadow: "0 1px 4px rgba(15,27,60,0.06)",
        borderLeft: accentLeft ? `4px solid ${accentLeft}` : undefined,
        overflowX: "auto",
        overflowY: "visible",
      }}
    >
      {children}
    </div>
  );
}

function SectionHeader({
  title,
  count,
  accentColor,
}: {
  title: string;
  count: number;
  accentColor?: string;
}) {
  return (
    <div
      className="flex items-center gap-3 px-5 py-4"
      style={{ borderBottom: "1px solid #E3E7EF" }}
    >
      <h2 style={{ fontSize: 15, fontWeight: 700, color: "#111111" }}>{title}</h2>
      <span
        className="flex items-center justify-center rounded-full"
        style={{
          minWidth: 24,
          height: 24,
          paddingInline: 8,
          background: accentColor ? `${accentColor}18` : "#E3F7F5",
          color: accentColor ?? "#0E7A70",
          fontSize: 12,
          fontWeight: 700,
        }}
      >
        {count}
      </span>
    </div>
  );
}

function groupFollowUpsByDate(list: FollowUp[]) {
  const map: Record<string, FollowUp[]> = {};
  for (const item of list) {
    if (!map[item.date]) map[item.date] = [];
    map[item.date].push(item);
  }
  return map;
}

type MeetingRowProps = {
  lead: FollowUp;
  onClick: () => void;
  onCall: () => void;
  onReschedule: () => void;
  onMarkDone: () => void;
  onMarkDoneAndSchedule?: () => void;
  onDoneAndSetNewMeeting?: () => void;
};

type CallIntent = "call" | "doneAndSchedule";

function MeetingDateGroups({
  dates,
  byDate,
  rowProps,
  rowVariant,
  countBg = "#E3F7F5",
  countColor = "#0E7A70",
  startBorder = false,
}: {
  dates: string[];
  byDate: Record<string, FollowUp[]>;
  rowProps: (lead: FollowUp) => MeetingRowProps;
  rowVariant: "overdue" | "upcoming";
  countBg?: string;
  countColor?: string;
  startBorder?: boolean;
}) {
  return (
    <>
      {dates.map((date, di) => (
        <div key={date}>
          <div
            className="px-5 py-2.5 flex items-center gap-2"
            style={{
              background: "#F9FAFB",
              borderBottom: "1px solid #F3F4F6",
              borderTop: di > 0 || startBorder ? "1px solid #E3E7EF" : undefined,
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", letterSpacing: "0.07em" }}>
              {dateSectionLabel(date)}
            </span>
            <span
              className="flex items-center justify-center rounded-full"
              style={{ width: 18, height: 18, background: countBg, color: countColor, fontSize: 10, fontWeight: 700 }}
            >
              {byDate[date].length}
            </span>
          </div>
          {byDate[date].map((lead) => (
            <FollowUpRow key={lead.id} variant={rowVariant} {...rowProps(lead)} />
          ))}
        </div>
      ))}
    </>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

function RescheduleModal({
  lead,
  onClose,
  onSave,
}: {
  lead: FollowUp;
  onClose: () => void;
  onSave: (date: string, time: string) => void;
}) {
  const scheduledTime = lead.time === "99:99" ? "" : lead.time;
  const [initial] = useState(() => ({ date: lead.date, time: scheduledTime, ...readDraft<{ date: string; time: string }>(rescheduleDraftKey(lead.id)) }));
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [error, setError] = useState("");
  const schedule = useMemo(() => ({ date, time }), [date, time]);
  const clearScheduleDraft = useFormDraft(rescheduleDraftKey(lead.id), schedule, {
    isEmpty: (value) => value.date === lead.date && value.time === scheduledTime,
  });

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center" style={{ background: "rgba(15,27,60,0.45)" }} onClick={onClose}>
      <div
        className="flex flex-col"
        style={{ width: 460, background: "#FFFFFF", borderRadius: 12, border: "1px solid #E3E7EF", boxShadow: "0 8px 48px rgba(15,27,60,0.18)", maxHeight: "90vh", overflow: "auto" }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="px-6 py-4" style={{ borderBottom: "1px solid #E3E7EF" }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, color: "#111111" }}>Reschedule — {lead.company}</h3>
          <p style={{ fontSize: 12, color: "#6B7280", marginTop: 4 }}>Tap a quick date or time, or pick an exact value below.</p>
        </div>
        <div className="px-6 py-5">
          <ScheduleQuickPicker
            date={date}
            time={time}
            onDateChange={(next) => { setDate(next); setError(""); }}
            onTimeChange={(next) => { setTime(next); setError(""); }}
            dateRequired
            timeRequired
          />
        </div>
        {error && <p className="px-6 pb-2" style={{ fontSize: 12, color: "#DC2626", marginTop: -4 }}>{error}</p>}
        <div className="flex justify-end gap-3 px-6 py-4" style={{ borderTop: "1px solid #E3E7EF" }}>
          <button type="button" onClick={() => { clearScheduleDraft(); onClose(); }} className="rounded-lg font-semibold" style={{ height: 36, paddingInline: 16, fontSize: 13, background: "#F3F4F6", color: "#374151" }}>Cancel</button>
          <button
            type="button"
            className="rounded-lg font-semibold"
            style={{ height: 36, paddingInline: 16, fontSize: 13, background: "#2FBEB3", color: "#FFFFFF" }}
            onClick={() => {
              if (!date || !time) {
                setError("Pick a date and time to reschedule.");
                return;
              }
              onSave(date, time);
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

export function FollowUps({ role }: { role: UserRole }) {
  void role;
  const router = useRouter();
  const [items, setItems] = useState<FollowUp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [callLead, setCallLead] = useState<FollowUp | null>(null);
  const [callIntent, setCallIntent] = useState<CallIntent>("call");
  const [rescheduleLead, setRescheduleLead] = useState<FollowUp | null>(null);

  const openLogCall = (lead: FollowUp, intent: CallIntent = "call") => {
    setCallIntent(intent);
    setCallLead(lead);
  };

  const closeLogCall = () => {
    setCallLead(null);
    setCallIntent("call");
  };

  const load = useCallback(async () => {
      try {
        const response = await fetch("/api/leads?followups=1");
        const result = await response.json() as { leads?: ApiLead[]; error?: string };
        if (!response.ok) {
          setError(result.error ?? "Unable to load follow-ups.");
          return;
        }
        setItems((result.leads ?? []).map(toFollowUp).filter((lead): lead is FollowUp => lead !== null));
      } catch {
        setError("Unable to reach the server. Please refresh and try again.");
      } finally {
        setLoading(false);
      }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => onCrmDataChanged(
    ["leads", "followups"],
    () => void load(),
  ), [load]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date();
      setItems((prev) => prev.flatMap((item) => {
        const status = classify(item.date, item.time, now);
        return status ? [{ ...item, ...status }] : [];
      }));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (loading) return;
    const hash = window.location.hash.slice(1);
    if (hash) document.getElementById(hash)?.scrollIntoView({ block: "start" });
  }, [loading]);

  const openLeadDetails = (lead: FollowUp) => router.push(`/leads/${lead.id}`);

  const patchFollowUp = async (leadId: string, followUpDate: string | null, followUpTime: string | null) => {
    const response = await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ followUpDate, followUpTime }),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(result.error ?? "Unable to update the follow-up.");
    }
    notifyCrmDataChanged("leads", "followups", "dashboard", "notifications");
  };

  const applySchedule = (leadId: string, date: string, time: string) => {
    const clock = timeParts(`1970-01-01T${time}:00.000Z`);
    const status = classify(date, clock.sort);
    setItems((prev) => prev.flatMap((item) => {
      if (item.id !== leadId) return [item];
      if (!status) return [];
      return [{
        ...item,
        date,
        time: clock.sort,
        timeLabel: clock.label,
        ...status,
      }];
    }));
  };

  const handleLogCall = async (data: LogCallForm) => {
    if (!callLead || !data.outcome) return;
    const hasSchedule = Boolean(data.followUpDate || data.followUpTime);
    const completeFollowUp =
      !hasSchedule &&
      (callIntent === "doneAndSchedule" || callLead.urgency === "overdue");
    const response = await fetch("/api/activities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: callLead.id,
        outcome: data.outcome,
        notes: data.notes,
        followUpDate: data.followUpDate || undefined,
        followUpTime: data.followUpTime || undefined,
        completeFollowUp,
      }),
    });
    const result = await response.json().catch(() => ({})) as { error?: string; calls?: number };
    if (!response.ok) throw new Error(result.error ?? "Unable to save the call log.");
    if (completeFollowUp) {
      setItems((prev) => prev.filter((item) => item.id !== callLead.id));
      notifyCrmDataChanged("leads", "followups", "dashboard", "notifications");
      setError("");
      return;
    }
    const calls = result.calls ?? callLead.calls + 1;
    const note = [outcomeLabel(data.outcome), data.notes].filter(Boolean).join(" — ");
    setItems((prev) => prev.map((item) => item.id === callLead.id ? { ...item, calls, notes: note } : item));
    if (data.followUpDate && data.followUpTime) {
      applySchedule(callLead.id, data.followUpDate, data.followUpTime);
    }
    notifyCrmDataChanged("leads", "followups", "dashboard", "notifications");
    setError("");
  };

  const handleReschedule = async (date: string, time: string) => {
    if (!rescheduleLead) return;
    try {
      await patchFollowUp(rescheduleLead.id, date, time);
      clearDraft(rescheduleDraftKey(rescheduleLead.id));
      applySchedule(rescheduleLead.id, date, time);
      setRescheduleLead(null);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reschedule this follow-up.");
    }
  };

  const handleMarkDone = async (lead: FollowUp) => {
    try {
      await patchFollowUp(lead.id, null, null);
      setItems((prev) => prev.filter((item) => item.id !== lead.id));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to complete this follow-up.");
    }
  };

  const handleMarkDoneAndOpenLead = async (lead: FollowUp) => {
    try {
      await patchFollowUp(lead.id, null, null);
      setItems((prev) => prev.filter((item) => item.id !== lead.id));
      setError("");
      openLeadDetails(lead);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to complete this follow-up.");
    }
  };

  const todayKey = localDateKey(new Date());
  const allMeetings = items.filter((item) => item.lastOutcome === "meeting_set");
  const meetingToday = allMeetings
    .filter((m) => m.date === todayKey)
    .sort((a, b) => a.time.localeCompare(b.time));
  const meetingFuture = allMeetings
    .filter((m) => m.date > todayKey)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const meetingPast = allMeetings
    .filter((m) => m.date < todayKey)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const meetingFutureByDate = groupFollowUpsByDate(meetingFuture);
  const meetingPastByDate = groupFollowUpsByDate(meetingPast);
  const meetingFutureDates = Object.keys(meetingFutureByDate).sort();
  const meetingPastDates = Object.keys(meetingPastByDate).sort().reverse();
  const meetingsCount = meetingToday.length + meetingFuture.length + meetingPast.length;

  const nonMeetingItems = items.filter((item) => item.lastOutcome !== "meeting_set");
  const todays = nonMeetingItems.filter((f) => f.urgency === "today").sort((a, b) => a.time.localeCompare(b.time));
  const missed = nonMeetingItems.filter((f) => f.urgency === "overdue").sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const upcoming = nonMeetingItems.filter((f) => f.urgency === "upcoming").sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  // Group upcoming by date
  const upcomingByDate: Record<string, FollowUp[]> = {};
  for (const f of upcoming) {
    if (!upcomingByDate[f.date]) upcomingByDate[f.date] = [];
    upcomingByDate[f.date].push(f);
  }
  const upcomingDates = Object.keys(upcomingByDate).sort();

  const rowProps = (
    lead: FollowUp,
    options?: { allowDoneAndSchedule?: boolean; allowDoneAndSetNewMeeting?: boolean },
  ): MeetingRowProps => ({
    lead,
    onClick: () => openLeadDetails(lead),
    onCall: () => openLogCall(lead, "call"),
    onReschedule: () => setRescheduleLead(lead),
    onMarkDone: () => { void handleMarkDone(lead); },
    onMarkDoneAndSchedule: options?.allowDoneAndSchedule
      ? () => { void handleMarkDoneAndOpenLead(lead); }
      : undefined,
    onDoneAndSetNewMeeting: options?.allowDoneAndSetNewMeeting
      ? () => openLeadDetails(lead)
      : undefined,
  });

  /** Shared props for non-meeting sections (Today / Missed / Upcoming). */
  const followUpRowProps = (lead: FollowUp) => rowProps(lead, { allowDoneAndSchedule: true });
  /** Meetings: Done + Set New Meeting opens lead details. */
  const meetingRowProps = (lead: FollowUp) => rowProps(lead, { allowDoneAndSetNewMeeting: true });

  return (
    <div style={{ padding: "24px 28px", display: "flex", flexDirection: "column", gap: 20, maxWidth: 1100 }}>
      {loading && <p style={{ fontSize: 13, color: "#6B7280" }}>Loading follow-ups...</p>}
      {error && <p style={{ fontSize: 13, color: "#DC2626" }}>{error}</p>}

      <div
        className="rounded-xl px-4 py-3"
        style={{ background: "#FFFBEB", border: "1px solid #FDE68A" }}
      >
        <p style={{ fontSize: 13, color: "#92400E", lineHeight: 1.55 }}>
          Already have a follow-up scheduled for a lead? Use{" "}
          <strong style={{ fontWeight: 700 }}>Mark as Done</strong> on that row before adding a new
          follow-up under the same section. Reschedule remains available if you only need a new date or time.
        </p>
      </div>

      {/* ── Section 1: Today */}
      <SectionCard id="today">
        <SectionHeader title="Today's Follow-ups" count={todays.length} />
        {todays.length === 0 ? (
          <EmptyState message="No follow-ups scheduled for today." />
        ) : (
          <div>
            {todays.map((lead) => (
              <FollowUpRow key={lead.id} variant="today" {...followUpRowProps(lead)} />
            ))}
          </div>
        )}
      </SectionCard>

      {/* ── Section 2: Missed */}
      <SectionCard id="missed" accentLeft="#DC2626">
        <SectionHeader title="Missed Follow-ups" count={missed.length} accentColor="#DC2626" />
        {missed.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <EmptyCheckIcon />
            <p style={{ fontSize: 14, color: "#6B7280", textAlign: "center", maxWidth: 300, lineHeight: 1.6 }}>
              No missed follow-ups — great job staying on top of things!
            </p>
          </div>
        ) : (
          <div>
            {missed.map((lead) => (
              <FollowUpRow key={lead.id} variant="overdue" {...followUpRowProps(lead)} />
            ))}
          </div>
        )}
      </SectionCard>

      {/* ── Section 3: Upcoming */}
      <SectionCard id="upcoming">
        <SectionHeader title="Upcoming Follow-ups" count={upcoming.length} />
        {upcomingDates.length === 0 ? (
          <EmptyState message="No upcoming follow-ups in the next 7 days." />
        ) : (
          <div>
            {upcomingDates.map((date, di) => (
              <div key={date}>
                {/* Date sub-header */}
                <div
                  className="px-5 py-2.5 flex items-center gap-2"
                  style={{
                    background: "#F9FAFB",
                    borderBottom: "1px solid #F3F4F6",
                    borderTop: di > 0 ? "1px solid #E3E7EF" : undefined,
                  }}
                >
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", letterSpacing: "0.07em" }}>
                    {dateSectionLabel(date)}
                  </span>
                  <span
                    className="flex items-center justify-center rounded-full"
                    style={{ width: 18, height: 18, background: "#E3F7F5", color: "#0E7A70", fontSize: 10, fontWeight: 700 }}
                  >
                    {upcomingByDate[date].length}
                  </span>
                </div>
                {upcomingByDate[date].map((lead) => (
                  <FollowUpRow key={lead.id} variant="upcoming" {...followUpRowProps(lead)} />
                ))}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* ── Section 4: Meetings — today → future (by day) → past (by day) */}
      <SectionCard id="meetings" accentLeft="#F59E0B">
        <SectionHeader title="Follow-up Meetings" count={meetingsCount} accentColor="#B45309" />
        {meetingsCount === 0 ? (
          <EmptyState message="No follow-up meetings scheduled." />
        ) : (
          <div>
            {meetingToday.map((lead) => (
              <FollowUpRow
                key={lead.id}
                variant={lead.urgency === "overdue" ? "overdue" : "today"}
                {...meetingRowProps(lead)}
              />
            ))}
            <MeetingDateGroups
              dates={meetingFutureDates}
              byDate={meetingFutureByDate}
              rowProps={meetingRowProps}
              rowVariant="upcoming"
              startBorder={meetingToday.length > 0}
            />
            <MeetingDateGroups
              dates={meetingPastDates}
              byDate={meetingPastByDate}
              rowProps={meetingRowProps}
              rowVariant="overdue"
              countBg="#FEF2F2"
              countColor="#DC2626"
              startBorder={meetingToday.length > 0 || meetingFutureDates.length > 0}
            />
          </div>
        )}
      </SectionCard>

      {callLead && (
        <LogCallModal
          leadId={callLead.id}
          companyName={callLead.company}
          existingFollowUp
          requireFollowUpSchedule={callIntent === "doneAndSchedule"}
          allowReplaceFollowUp={callIntent === "doneAndSchedule"}
          onClose={closeLogCall}
          onSave={handleLogCall}
        />
      )}
      {rescheduleLead && (
        <RescheduleModal
          lead={rescheduleLead}
          onClose={() => setRescheduleLead(null)}
          onSave={(date, time) => { void handleReschedule(date, time); }}
        />
      )}
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center py-10">
      <p style={{ fontSize: 13, color: "#6B7280" }}>{message}</p>
    </div>
  );
}

export default FollowUps;
