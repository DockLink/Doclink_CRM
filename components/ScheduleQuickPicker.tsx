"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";

function localDateKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(base: Date, days: number) {
  const next = new Date(base);
  next.setHours(0, 0, 0, 0);
  next.setDate(next.getDate() + days);
  return next;
}

function formatChipDate(date: Date) {
  return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function formatTimeLabel(hhmm: string) {
  const [hRaw, mRaw] = hhmm.split(":").map(Number);
  const hours = hRaw ?? 0;
  const minutes = mRaw ?? 0;
  const period = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 || 12;
  return `${hour12}:${String(minutes).padStart(2, "0")} ${period}`;
}

const TIME_PRESETS = ["09:00", "10:00", "11:00", "12:00", "14:00", "15:00", "16:00", "17:00"] as const;

function Chip({
  label,
  selected,
  onClick,
  subtle,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  subtle?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full font-semibold whitespace-nowrap"
      style={{
        height: 30,
        paddingInline: 12,
        fontSize: 12,
        background: selected ? "#0E7A70" : subtle ? "#F3F4F6" : "#FFFFFF",
        color: selected ? "#FFFFFF" : "#374151",
        border: `1.5px solid ${selected ? "#0E7A70" : "#E3E7EF"}`,
        transition: "all 120ms",
      }}
    >
      {label}
    </button>
  );
}

function FieldShell({
  icon,
  children,
  focused,
}: {
  icon: ReactNode;
  children: ReactNode;
  focused: boolean;
}) {
  return (
    <div
      className="relative flex items-center rounded-lg"
      style={{
        height: 38,
        border: `1.5px solid ${focused ? "#2FBEB3" : "#C7EAE7"}`,
        background: "#FFFFFF",
        transition: "border-color 120ms",
      }}
    >
      <span
        className="absolute flex items-center justify-center"
        style={{ left: 10, color: "#0E7A70", pointerEvents: "none" }}
      >
        {icon}
      </span>
      {children}
    </div>
  );
}

function CalendarIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

export function ScheduleQuickPicker({
  date,
  time,
  onDateChange,
  onTimeChange,
  dateRequired = false,
  timeRequired = false,
}: {
  date: string;
  time: string;
  onDateChange: (value: string) => void;
  onTimeChange: (value: string) => void;
  dateRequired?: boolean;
  timeRequired?: boolean;
}) {
  const [dateFocused, setDateFocused] = useState(false);
  const [timeFocused, setTimeFocused] = useState(false);

  const dateOptions = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return [
      { key: localDateKey(today), label: "Today", hint: formatChipDate(today) },
      { key: localDateKey(addDays(today, 1)), label: "Tomorrow", hint: formatChipDate(addDays(today, 1)) },
      { key: localDateKey(addDays(today, 2)), label: "In 2 days", hint: formatChipDate(addDays(today, 2)) },
      { key: localDateKey(addDays(today, 3)), label: "In 3 days", hint: formatChipDate(addDays(today, 3)) },
      { key: localDateKey(addDays(today, 7)), label: "Next week", hint: formatChipDate(addDays(today, 7)) },
    ];
  }, []);

  const summaryStyle: CSSProperties = {
    fontSize: 11,
    color: "#0E7A70",
    opacity: 0.85,
    marginTop: 2,
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div>
        <div className="flex items-center justify-between mb-2">
          <label style={{ fontSize: 11, fontWeight: 600, color: "#0E7A70" }}>
            Date{dateRequired ? " *" : ""}
            {!dateRequired && (
              <span style={{ fontWeight: 500, opacity: 0.75 }}> — optional</span>
            )}
          </label>
          {date && (
            <button
              type="button"
              onClick={() => onDateChange("")}
              style={{ fontSize: 11, fontWeight: 600, color: "#6B7280" }}
            >
              Clear
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 mb-2.5">
          {dateOptions.map((option) => (
            <Chip
              key={option.key}
              label={option.label}
              selected={date === option.key}
              onClick={() => onDateChange(date === option.key ? "" : option.key)}
            />
          ))}
        </div>
        <FieldShell icon={<CalendarIcon />} focused={dateFocused}>
          <input
            type="date"
            value={date}
            onChange={(e) => onDateChange(e.target.value)}
            onFocus={() => setDateFocused(true)}
            onBlur={() => setDateFocused(false)}
            className="w-full rounded-lg"
            style={{
              height: "100%",
              paddingLeft: 32,
              paddingRight: 10,
              border: "none",
              fontSize: 13,
              color: "#111111",
              background: "transparent",
              outline: "none",
            }}
            aria-label="Follow-up date"
          />
        </FieldShell>
        {date && (
          <p style={summaryStyle}>
            {dateOptions.find((option) => option.key === date)?.hint
              ?? new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
                weekday: "long",
                month: "short",
                day: "numeric",
              })}
          </p>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <label style={{ fontSize: 11, fontWeight: 600, color: "#0E7A70" }}>
            Time{timeRequired ? " *" : ""}
            {!timeRequired && (
              <span style={{ fontWeight: 500, opacity: 0.75 }}> — optional</span>
            )}
          </label>
          {time && (
            <button
              type="button"
              onClick={() => onTimeChange("")}
              style={{ fontSize: 11, fontWeight: 600, color: "#6B7280" }}
            >
              Clear
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 mb-2.5">
          {TIME_PRESETS.map((preset) => (
            <Chip
              key={preset}
              label={formatTimeLabel(preset)}
              selected={time === preset}
              onClick={() => onTimeChange(time === preset ? "" : preset)}
            />
          ))}
        </div>
        <FieldShell icon={<ClockIcon />} focused={timeFocused}>
          <input
            type="time"
            value={time}
            onChange={(e) => onTimeChange(e.target.value)}
            onFocus={() => setTimeFocused(true)}
            onBlur={() => setTimeFocused(false)}
            className="w-full rounded-lg"
            style={{
              height: "100%",
              paddingLeft: 32,
              paddingRight: 10,
              border: "none",
              fontSize: 13,
              color: "#111111",
              background: "transparent",
              outline: "none",
            }}
            aria-label="Follow-up time"
          />
        </FieldShell>
        {time && <p style={summaryStyle}>{formatTimeLabel(time)}</p>}
      </div>
    </div>
  );
}
