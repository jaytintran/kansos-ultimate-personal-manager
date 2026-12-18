import React, { useEffect, useState } from "react";
import {
  CalendarClock,
  Clock3,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Entry } from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import {
  buildDateAtTime,
  formatCompactDayHeading,
  getTodayKey,
  pad2,
  toLocalDateKey,
} from "../../utils/date";
import { DayTimeScrubber } from "../timestamps/DayTimeScrubber";
import { RadialClockPicker } from "../timestamps/RadialClockPicker";
import { KansoCalendarPanel } from "../ui/KansoDatePicker";

interface FocusAutofocusScheduleModalProps {
  entry: Entry | null;
  bulkEntries?: Entry[] | null;
  timeFormat: "12h" | "24h";
  onClose: () => void;
  onSaveSchedule: (
    entry: Entry,
    patch: { scheduledAt: string | null; endAt?: string | null },
  ) => void;
  onSaveBulkSchedule?: (
    entries: Entry[],
    patch: { scheduledAt: string | null; endAt?: string | null },
  ) => void;
}

type TimeControlMode = "scrubber" | "clock";

function isoToMinutes(iso: string | null | undefined, fallback = 9 * 60): number {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  return d.getHours() * 60 + d.getMinutes();
}

function formatTimeFromMinutes(
  minutes: number,
  timeFormat: "12h" | "24h",
): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(minutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  if (timeFormat === "24h") {
    return `${pad2(h)}:${pad2(m)}`;
  }
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad2(m)} ${suffix}`;
}

export const FocusAutofocusScheduleModal: React.FC<
  FocusAutofocusScheduleModalProps
> = ({
  entry,
  bulkEntries = null,
  timeFormat,
  onClose,
  onSaveSchedule,
  onSaveBulkSchedule,
}) => {
  const isBulkMode = Boolean(bulkEntries && bulkEntries.length > 0);
  const primaryEntry = entry ?? bulkEntries?.[0] ?? null;

  const todayKey = getTodayKey();
  const [dateKey, setDateKey] = useState<string>(todayKey);
  const [minutes, setMinutes] = useState<number>(9 * 60);
  const [timeControlMode, setTimeControlMode] =
    useState<TimeControlMode>("scrubber");
  const [hourDraft, setHourDraft] = useState("09");
  const [minuteDraft, setMinuteDraft] = useState("00");
  const [isEditingDigits, setIsEditingDigits] = useState(false);

  useEffect(() => {
    if (!primaryEntry) return;
    const initDate = primaryEntry.scheduledAt
      ? toLocalDateKey(primaryEntry.scheduledAt)
      : getTodayKey();
    const initMins = isoToMinutes(primaryEntry.scheduledAt, 9 * 60);
    setDateKey(initDate || getTodayKey());
    setMinutes(initMins);
    setIsEditingDigits(false);
  }, [primaryEntry]);

  useEffect(() => {
    if (isEditingDigits) return;
    const h24 = Math.floor(minutes / 60);
    const m = minutes % 60;
    const displayH =
      timeFormat === "24h" ? h24 : h24 % 12 === 0 ? 12 : h24 % 12;
    setHourDraft(pad2(displayH));
    setMinuteDraft(pad2(m));
  }, [minutes, timeFormat, isEditingDigits]);

  useBackHandler(Boolean(primaryEntry), BACK_PRIORITY.MODAL, onClose);

  useEffect(() => {
    if (!primaryEntry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [primaryEntry, onClose]);

  if (!primaryEntry) return null;

  const currentHour24 = Math.floor(minutes / 60);
  const currentMinute = minutes % 60;
  const isPM = currentHour24 >= 12;

  const commitTypedDigits = (rawH: string, rawM: string) => {
    const parsedH = parseInt(rawH, 10);
    const parsedM = parseInt(rawM, 10);
    const safeM = Number.isNaN(parsedM)
      ? currentMinute
      : Math.max(0, Math.min(59, parsedM));

    let nextH24 = currentHour24;
    if (!Number.isNaN(parsedH)) {
      if (timeFormat === "24h") {
        nextH24 = Math.max(0, Math.min(23, parsedH));
      } else {
        const clamped12 = Math.max(1, Math.min(12, parsedH));
        nextH24 = isPM
          ? clamped12 === 12
            ? 12
            : clamped12 + 12
          : clamped12 === 12
            ? 0
            : clamped12;
      }
    }
    setMinutes(Math.max(0, Math.min(1439, nextH24 * 60 + safeM)));
  };

  const toggleMeridiem = (nextPm: boolean) => {
    if (nextPm === isPM) return;
    const nextH24 = (currentHour24 + 12) % 24;
    setMinutes(nextH24 * 60 + currentMinute);
  };

  const applyNudge = (delta: number) => {
    setMinutes((prev) => Math.max(0, Math.min(1439, prev + delta)));
  };

  const setNowTime = () => {
    const d = new Date();
    setMinutes(d.getHours() * 60 + d.getMinutes());
  };

  const handleClearSchedule = () => {
    if (isBulkMode && bulkEntries && onSaveBulkSchedule) {
      onSaveBulkSchedule(bulkEntries, { scheduledAt: null, endAt: null });
    } else if (entry) {
      onSaveSchedule(entry, { scheduledAt: null, endAt: null });
    }
    onClose();
  };

  const handleConfirm = () => {
    const activeDay = dateKey || getTodayKey();
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const nextScheduledAt = buildDateAtTime(activeDay, h, m);

    if (isBulkMode && bulkEntries && onSaveBulkSchedule) {
      onSaveBulkSchedule(bulkEntries, { scheduledAt: nextScheduledAt });
      onClose();
      return;
    }

    if (!entry) return;
    let nextEndAt: string | null | undefined;
    if (entry.endAt && entry.scheduledAt) {
      const oldStart = new Date(entry.scheduledAt).getTime();
      const oldEnd = new Date(entry.endAt).getTime();
      const dur = oldEnd - oldStart;
      if (!Number.isNaN(dur) && dur > 0) {
        nextEndAt = new Date(
          new Date(nextScheduledAt).getTime() + dur,
        ).toISOString();
      }
    }

    onSaveSchedule(entry, {
      scheduledAt: nextScheduledAt,
      ...(nextEndAt !== undefined ? { endAt: nextEndAt } : {}),
    });
    onClose();
  };

  const dayPreview =
    dateKey === todayKey ? "Today" : formatCompactDayHeading(dateKey);
  const timePreview = formatTimeFromMinutes(minutes, timeFormat);

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Schedule Autofocus task"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full sm:max-w-[420px] max-h-[92dvh] sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border-t sm:border flex flex-col overflow-hidden animate-in slide-in-from-bottom sm:fade-in sm:zoom-in-95 duration-200 sm:duration-150"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drag Handle */}
        <div
          className="flex sm:hidden justify-center pt-2 pb-1 shrink-0"
          style={{ backgroundColor: "var(--bg-surface)" }}
        >
          <span
            className="h-1 w-9 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
            aria-hidden="true"
          />
        </div>

        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 px-4 pt-2 pb-3 sm:py-3 border-b shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <CalendarClock
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <h3 className="font-display text-sm font-bold leading-tight">
                {isBulkMode && bulkEntries && bulkEntries.length > 1
                  ? `Schedule ${bulkEntries.length} Tasks`
                  : "Schedule Task"}
              </h3>
            </div>
            <p
              className="text-xs truncate mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              {isBulkMode && bulkEntries && bulkEntries.length > 1
                ? `Applies date & time to ${bulkEntries.length} selected tasks`
                : primaryEntry.title || "Untitled"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Strip */}
        <div
          className="px-4 py-2 border-b flex items-center justify-between gap-2 text-xs shrink-0"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <span style={{ color: "var(--text-muted)" }}>Scheduled for</span>
          <span
            className="font-mono tabular-nums font-semibold"
            style={{ color: "var(--accent)" }}
          >
            {dayPreview} · {timePreview}
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3.5">
          {/* Calendar Date Picker */}
          <div
            className="rounded-xl border p-2.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <KansoCalendarPanel
              compact
              value={dateKey}
              onSelectDate={(nextKey) => {
                if (nextKey === null) {
                  handleClearSchedule();
                  return;
                }
                setDateKey(nextKey);
              }}
            />
          </div>

          {/* Time Controller */}
          <div
            className="rounded-xl border p-3 space-y-3"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <div
                  className="inline-flex items-center rounded-xl border px-2 py-1 gap-0.5"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Hours"
                    maxLength={2}
                    value={hourDraft}
                    onFocus={(e) => {
                      setIsEditingDigits(true);
                      e.currentTarget.select();
                    }}
                    onChange={(e) =>
                      setHourDraft(
                        e.target.value.replace(/[^0-9]/g, "").slice(0, 2),
                      )
                    }
                    onBlur={() => {
                      setIsEditingDigits(false);
                      commitTypedDigits(hourDraft, minuteDraft);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        setIsEditingDigits(false);
                        commitTypedDigits(hourDraft, minuteDraft);
                        e.currentTarget.blur();
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setMinutes((prev) => (prev + 60) % 1440);
                      } else if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setMinutes((prev) => (prev + 1440 - 60) % 1440);
                      }
                    }}
                    className="w-8 h-7 bg-transparent text-center font-mono tabular-nums text-base font-semibold outline-none rounded focus:bg-[var(--accent-soft)]"
                    style={{ color: "var(--text-primary)" }}
                  />
                  <span
                    className="font-mono text-base font-semibold opacity-50 select-none"
                    aria-hidden="true"
                  >
                    :
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Minutes"
                    maxLength={2}
                    value={minuteDraft}
                    onFocus={(e) => {
                      setIsEditingDigits(true);
                      e.currentTarget.select();
                    }}
                    onChange={(e) =>
                      setMinuteDraft(
                        e.target.value.replace(/[^0-9]/g, "").slice(0, 2),
                      )
                    }
                    onBlur={() => {
                      setIsEditingDigits(false);
                      commitTypedDigits(hourDraft, minuteDraft);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        setIsEditingDigits(false);
                        commitTypedDigits(hourDraft, minuteDraft);
                        e.currentTarget.blur();
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        const step = e.shiftKey ? 5 : 1;
                        setMinutes((prev) => (prev + step) % 1440);
                      } else if (e.key === "ArrowDown") {
                        e.preventDefault();
                        const step = e.shiftKey ? 5 : 1;
                        setMinutes((prev) => (prev + 1440 - step) % 1440);
                      }
                    }}
                    className="w-8 h-7 bg-transparent text-center font-mono tabular-nums text-base font-semibold outline-none rounded focus:bg-[var(--accent-soft)]"
                    style={{ color: "var(--text-primary)" }}
                  />
                </div>

                {timeFormat === "12h" && (
                  <div
                    className="inline-flex flex-col p-0.5 rounded-lg border"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleMeridiem(false)}
                      className="h-[18px] px-2 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer"
                      style={{
                        backgroundColor: !isPM
                          ? "var(--accent-soft)"
                          : "transparent",
                        color: !isPM ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      AM
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleMeridiem(true)}
                      className="h-[18px] px-2 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer"
                      style={{
                        backgroundColor: isPM
                          ? "var(--accent-soft)"
                          : "transparent",
                        color: isPM ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      PM
                    </button>
                  </div>
                )}
              </div>

              {/* Scrubber vs Radial Clock Toggle */}
              <div
                className="inline-flex items-center h-8 p-0.5 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => setTimeControlMode("scrubber")}
                  className="h-full px-2 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                  style={{
                    backgroundColor:
                      timeControlMode === "scrubber"
                        ? "var(--accent-soft)"
                        : "transparent",
                    color:
                      timeControlMode === "scrubber"
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Scrubber</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTimeControlMode("clock")}
                  className="h-full px-2 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                  style={{
                    backgroundColor:
                      timeControlMode === "clock"
                        ? "var(--accent-soft)"
                        : "transparent",
                    color:
                      timeControlMode === "clock"
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  <Clock3 className="w-3 h-3" />
                  <span>Clock</span>
                </button>
              </div>
            </div>

            {timeControlMode === "scrubber" ? (
              <DayTimeScrubber
                minutes={minutes}
                timeFormat={timeFormat}
                accentColor="var(--accent)"
                isUnset={!primaryEntry.scheduledAt}
                onChange={setMinutes}
              />
            ) : (
              <div className="flex justify-center py-1">
                <RadialClockPicker
                  minutes={minutes}
                  timeFormat={timeFormat}
                  accentColor="var(--accent)"
                  onChange={setMinutes}
                />
              </div>
            )}

            {/* Quick Nudge Strip */}
            <div className="flex flex-wrap items-center justify-center gap-1 pt-0.5">
              {[
                { label: "-1h", delta: -60 },
                { label: "-15m", delta: -15 },
                { label: "-5m", delta: -5 },
              ].map((step) => (
                <button
                  key={step.label}
                  type="button"
                  onClick={() => applyNudge(step.delta)}
                  className="h-7 px-2 rounded-md border font-mono tabular-nums text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {step.label}
                </button>
              ))}
              <button
                type="button"
                onClick={setNowTime}
                className="h-7 px-2.5 rounded-md border text-[11px] font-semibold hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  borderColor: "var(--accent)",
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                Now
              </button>
              {[
                { label: "+5m", delta: 5 },
                { label: "+15m", delta: 15 },
                { label: "+1h", delta: 60 },
              ].map((step) => (
                <button
                  key={step.label}
                  type="button"
                  onClick={() => applyNudge(step.delta)}
                  className="h-7 px-2 rounded-md border font-mono tabular-nums text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {step.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between gap-2 px-4 pt-3 pb-[calc(0.85rem+env(safe-area-inset-bottom,0px))] sm:py-3 border-t shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div>
            {(isBulkMode
              ? bulkEntries?.some((e) => Boolean(e.scheduledAt))
              : Boolean(entry?.scheduledAt)) && (
              <button
                type="button"
                onClick={handleClearSchedule}
                className="h-9 px-3 rounded-xl border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--danger)",
                }}
              >
                Clear Schedule
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-xl border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Set Schedule
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
