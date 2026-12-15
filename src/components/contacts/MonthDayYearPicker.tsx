import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  composeMonthDay,
  getDaysInMonth,
  MONTH_OPTIONS,
  parseMonthDay,
} from "../../lib/contactUtils";

interface MonthDayYearPickerProps {
  value: string | null | undefined;
  onChange: (next: string | null) => void;
  ariaLabel?: string;
}

export const MonthDayYearPicker: React.FC<MonthDayYearPickerProps> = ({
  value,
  onChange,
  ariaLabel = "Select date",
}) => {
  const parsed = parseMonthDay(value);
  const month = parsed?.month ?? null;
  const day = parsed?.day ?? null;
  const year = parsed?.year ?? null;

  const [yearDraft, setYearDraft] = useState(year ? String(year) : "");

  useEffect(() => {
    setYearDraft(year ? String(year) : "");
  }, [year]);

  const maxDays = month ? getDaysInMonth(month, year) : 31;

  const handleMonthChange = (raw: string) => {
    const nextMonth = raw ? Number(raw) : null;
    if (!nextMonth) {
      onChange(null);
      return;
    }
    const nextDay = day ?? 1;
    onChange(composeMonthDay(nextMonth, nextDay, year));
  };

  const handleDayChange = (raw: string) => {
    const nextDay = raw ? Number(raw) : null;
    if (!nextDay || !month) {
      if (!nextDay && !month) onChange(null);
      return;
    }
    onChange(composeMonthDay(month, nextDay, year));
  };

  const commitYear = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (month && day && year !== null) {
        onChange(composeMonthDay(month, day, null));
      }
      return;
    }
    const parsedYear = Number(trimmed);
    if (
      Number.isFinite(parsedYear) &&
      parsedYear >= 1900 &&
      parsedYear <= 2200 &&
      month &&
      day
    ) {
      onChange(composeMonthDay(month, day, parsedYear));
    } else {
      setYearDraft(year ? String(year) : "");
    }
  };

  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label={ariaLabel}
    >
      <select
        value={month ?? ""}
        onChange={(e) => handleMonthChange(e.target.value)}
        aria-label={`${ariaLabel} month`}
        className="h-8 px-2 rounded-lg border text-xs outline-none focus:border-[var(--accent)] cursor-pointer"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
          color: month ? "var(--text-primary)" : "var(--text-muted)",
        }}
      >
        <option value="">Month</option>
        {MONTH_OPTIONS.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </select>

      <select
        value={day ?? ""}
        onChange={(e) => handleDayChange(e.target.value)}
        disabled={!month}
        aria-label={`${ariaLabel} day`}
        className="h-8 px-2 rounded-lg border text-xs tabular-nums outline-none focus:border-[var(--accent)] disabled:opacity-50 cursor-pointer"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
          color: day ? "var(--text-primary)" : "var(--text-muted)",
        }}
      >
        <option value="">Day</option>
        {Array.from({ length: maxDays }, (_, idx) => idx + 1).map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </select>

      <input
        type="number"
        min={1900}
        max={2200}
        value={yearDraft}
        onChange={(e) => {
          const val = e.target.value;
          setYearDraft(val);
          const trimmed = val.trim();
          if (!trimmed && month && day && year !== null) {
            onChange(composeMonthDay(month, day, null));
          } else if (trimmed.length === 4 && month && day) {
            const num = Number(trimmed);
            if (Number.isFinite(num) && num >= 1900 && num <= 2200) {
              onChange(composeMonthDay(month, day, num));
            }
          }
        }}
        onBlur={() => commitYear(yearDraft)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitYear(yearDraft);
            (e.target as HTMLInputElement).blur();
          }
        }}
        disabled={!month}
        placeholder="Year (opt.)"
        aria-label={`${ariaLabel} year (optional)`}
        className="h-8 w-24 px-2 rounded-lg border text-xs tabular-nums outline-none focus:border-[var(--accent)] disabled:opacity-50"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      />

      {value && (
        <button
          type="button"
          onClick={() => {
            setYearDraft("");
            onChange(null);
          }}
          className="h-8 w-8 shrink-0 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          style={{ color: "var(--text-muted)" }}
          title="Clear date"
          aria-label="Clear date"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
