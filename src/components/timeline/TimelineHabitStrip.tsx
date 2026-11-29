import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Circle, LayoutGrid, X } from "lucide-react";
import { Habit } from "../../types";
import {
  addDaysToKey,
  computeHabitStreak,
  formatDaySlashMonth,
  isHabitScheduledOnDay,
  parseLocalDateKey,
} from "../../utils/date";
import { HabitIcon } from "../IconLibrary";

interface TimelineHabitStripProps {
  habits: Habit[];
  selectedDateKey: string;
  todayKey: string;
  onSetHabitStatus: (
    habitId: string,
    dateKey: string,
    status: "done" | "missed" | "empty",
  ) => void;
  onOpenHabitDetail: (habitId: string) => void;
}

const POPOVER_WIDTH = 256;
const STRIP_MODE_STORAGE_KEY = "kanso_timeline_habit_strip_mode";
type HabitStripMode = "circles" | "cards";
const WEEKDAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"] as const;

export const TimelineHabitStrip: React.FC<TimelineHabitStripProps> = ({
  habits,
  selectedDateKey,
  todayKey,
  onSetHabitStatus,
  onOpenHabitDetail,
}) => {
  const [stripMode, setStripMode] = useState<HabitStripMode>(() => {
    if (typeof window === "undefined") return "circles";
    try {
      const saved = window.localStorage.getItem(STRIP_MODE_STORAGE_KEY);
      return saved === "cards" ? "cards" : "circles";
    } catch {
      return "circles";
    }
  });
  const [openHabitId, setOpenHabitId] = useState<string | null>(null);
  const [popoverLeft, setPopoverLeft] = useState<number>(0);

  const handleStripModeChange = (mode: HabitStripMode) => {
    setStripMode(mode);
    if (mode === "cards") setOpenHabitId(null);
    try {
      window.localStorage.setItem(STRIP_MODE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  };

  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const activeHabit = habits.find((h) => h.id === openHabitId) ?? null;

  const updatePopoverPosition = useCallback((habitId: string) => {
    const containerEl = containerRef.current;
    const btnEl = buttonRefs.current[habitId];
    if (!containerEl || !btnEl) return;

    const containerRect = containerEl.getBoundingClientRect();
    const btnRect = btnEl.getBoundingClientRect();
    const effectiveWidth = Math.min(POPOVER_WIDTH, containerRect.width);
    const idealLeft =
      btnRect.left - containerRect.left + btnRect.width / 2 - effectiveWidth / 2;
    const clampedLeft = Math.max(
      0,
      Math.min(idealLeft, Math.max(0, containerRect.width - effectiveWidth)),
    );
    setPopoverLeft(clampedLeft);
  }, []);

  useEffect(() => {
    setOpenHabitId(null);
  }, [selectedDateKey]);

  useEffect(() => {
    if (!openHabitId) return;
    if (!habits.some((h) => h.id === openHabitId)) {
      setOpenHabitId(null);
      return;
    }

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpenHabitId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenHabitId(null);
      }
    };
    const handleReposition = () => {
      updatePopoverPosition(openHabitId);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleReposition);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleReposition);
    };
  }, [openHabitId, habits, updatePopoverPosition]);

  if (habits.length === 0) return null;

  const completedCount = habits.filter(
    (h) => Boolean(h.completions?.[selectedDateKey]),
  ).length;

  const dateLabel =
    selectedDateKey === todayKey
      ? "Today"
      : formatDaySlashMonth(selectedDateKey);

  const handleTileClick = (habitId: string) => {
    if (openHabitId === habitId) {
      setOpenHabitId(null);
      return;
    }
    updatePopoverPosition(habitId);
    setOpenHabitId(habitId);
  };

  return (
    <section
      ref={containerRef}
      aria-label="Daily habits"
      className="relative -mt-1"
    >
      {/* Quiet Header Row + Layout Mode Toggle */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-baseline gap-2 min-w-0">
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            Habits
          </span>
          <span
            className="text-[11px] font-mono tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            {completedCount}/{habits.length} · {dateLabel}
          </span>
        </div>

        <div
          role="group"
          aria-label="Habit strip layout"
          className="inline-flex items-center p-0.5 rounded-lg border shrink-0"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => handleStripModeChange("circles")}
            aria-label="Circular icon view"
            aria-pressed={stripMode === "circles"}
            title="Circular icons"
            className="w-6 h-5 rounded-md flex items-center justify-center transition-colors cursor-pointer"
            style={{
              backgroundColor:
                stripMode === "circles" ? "var(--bg-surface)" : "transparent",
              color:
                stripMode === "circles" ? "var(--accent)" : "var(--text-muted)",
              boxShadow:
                stripMode === "circles"
                  ? "0 1px 2px rgba(0,0,0,0.06)"
                  : undefined,
            }}
          >
            <Circle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleStripModeChange("cards")}
            aria-label="Compact cards view"
            aria-pressed={stripMode === "cards"}
            title="Compact cards"
            className="w-6 h-5 rounded-md flex items-center justify-center transition-colors cursor-pointer"
            style={{
              backgroundColor:
                stripMode === "cards" ? "var(--bg-surface)" : "transparent",
              color:
                stripMode === "cards" ? "var(--accent)" : "var(--text-muted)",
              boxShadow:
                stripMode === "cards"
                  ? "0 1px 2px rgba(0,0,0,0.06)"
                  : undefined,
            }}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Horizontal Habit Strip (Circular Icons OR Compact Cards) */}
      <div
        className="flex items-stretch gap-2 overflow-x-auto pt-1 pb-1.5 px-0.5 no-scrollbar"
        onScroll={() => {
          if (openHabitId) updatePopoverPosition(openHabitId);
        }}
      >
        {habits.map((habit) => {
          const isDone = Boolean(habit.completions?.[selectedDateKey]);
          const isMissed =
            !isDone && Boolean(habit.missedDates?.[selectedDateKey]);
          const isScheduled = isHabitScheduledOnDay(habit, selectedDateKey);
          const streak = computeHabitStreak(habit, todayKey);
          const isOpen = openHabitId === habit.id;

          const tileBackground = isDone
            ? `color-mix(in srgb, ${habit.color} 18%, var(--bg-surface))`
            : isMissed
              ? "var(--bg-surface-subtle)"
              : "var(--bg-surface)";

          const tileBorder = isOpen
            ? habit.color
            : isDone
              ? `color-mix(in srgb, ${habit.color} 68%, var(--border-strong))`
              : isMissed
                ? "rgba(217, 119, 6, 0.45)"
                : "var(--border-subtle)";

          if (stripMode === "cards") {
            const nextStatus: "done" | "missed" | "empty" = isDone
              ? "missed"
              : isMissed
                ? "empty"
                : "done";

            return (
              <button
                key={habit.id}
                type="button"
                onClick={() =>
                  onSetHabitStatus(habit.id, selectedDateKey, nextStatus)
                }
                aria-label={`${habit.title} — ${
                  isDone ? "checked" : isMissed ? "dismissed" : "pending"
                }. Click to cycle status.`}
                title={`${habit.title} (${streak}d streak) — Click to cycle Check → Dismiss → Normal`}
                className={`relative shrink-0 w-auto max-w-[260px] rounded-xl border px-2.5 py-1 flex items-center gap-2 text-left transition-transform duration-150 active:scale-[0.98] cursor-pointer ${
                  !isDone && !isMissed && !isScheduled ? "opacity-65" : ""
                }`}
                style={{
                  backgroundColor: tileBackground,
                  borderColor: tileBorder,
                }}
              >
                <span
                  className="w-7 h-7 rounded-full border flex items-center justify-center shrink-0 relative"
                  style={{
                    backgroundColor: isDone
                      ? `color-mix(in srgb, ${habit.color} 22%, var(--bg-surface))`
                      : "var(--bg-surface-subtle)",
                    borderColor: isDone
                      ? `color-mix(in srgb, ${habit.color} 55%, var(--border-subtle))`
                      : "var(--border-subtle)",
                  }}
                >
                  <HabitIcon
                    name={habit.icon}
                    className="w-3.5 h-3.5 transition-opacity"
                    style={{
                      color: isMissed ? "var(--text-muted)" : habit.color,
                      opacity: isMissed ? 0.55 : 1,
                    }}
                  />
                  {isDone && (
                    <span
                      className="pointer-events-none absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full flex items-center justify-center border"
                      style={{
                        backgroundColor: habit.color,
                        borderColor: "var(--bg-canvas)",
                        color: "#ffffff",
                      }}
                      aria-hidden="true"
                    >
                      <Check className="w-2 h-2 stroke-[3]" />
                    </span>
                  )}
                  {isMissed && (
                    <span
                      className="pointer-events-none absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full flex items-center justify-center border"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        color: "var(--text-muted)",
                      }}
                      aria-hidden="true"
                    >
                      <X className="w-2 h-2 stroke-[2.5]" />
                    </span>
                  )}
                </span>

                <span
                  className={`text-[11px] font-semibold leading-tight line-clamp-2 whitespace-normal break-words ${
                    isMissed ? "line-through opacity-70" : ""
                  }`}
                  style={{ color: "var(--text-primary)" }}
                >
                  {habit.title}
                </span>
              </button>
            );
          }

          return (
            <button
              key={habit.id}
              ref={(el) => {
                buttonRefs.current[habit.id] = el;
              }}
              type="button"
              onClick={() => handleTileClick(habit.id)}
              aria-haspopup="dialog"
              aria-expanded={isOpen}
              aria-label={`${habit.title} — ${streak} day streak, ${
                isDone ? "checked" : isMissed ? "dismissed" : "pending"
              }`}
              title={`${habit.title} (${streak}d streak)`}
              className={`relative shrink-0 w-11 h-11 rounded-full border flex items-center justify-center transition-transform duration-150 active:scale-95 cursor-pointer ${
                !isDone && !isMissed && !isScheduled ? "opacity-65" : ""
              }`}
              style={{
                backgroundColor: tileBackground,
                borderColor: tileBorder,
                boxShadow: isOpen
                  ? `0 0 0 2px color-mix(in srgb, ${habit.color} 22%, transparent)`
                  : undefined,
              }}
            >
              <HabitIcon
                name={habit.icon}
                className="w-[18px] h-[18px] transition-opacity"
                style={{
                  color: isMissed ? "var(--text-muted)" : habit.color,
                  opacity: isMissed ? 0.55 : 1,
                }}
              />

              {/* Subtle bottom-right indicator when dismissed so state is not color-only */}
              {isMissed && (
                <span
                  className="pointer-events-none absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full flex items-center justify-center border"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    color: "var(--text-muted)",
                  }}
                  aria-hidden="true"
                >
                  <X className="w-2 h-2 stroke-[2.5]" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Mini Interactive Popover */}
      {activeHabit && (() => {
        const isDone = Boolean(activeHabit.completions?.[selectedDateKey]);
        const isMissed =
          !isDone && Boolean(activeHabit.missedDates?.[selectedDateKey]);
        const streak = computeHabitStreak(activeHabit, todayKey);
        const statusLabel = isDone
          ? "Checked"
          : isMissed
            ? "Dismissed"
            : "Pending";

        return (
          <div
            role="dialog"
            aria-label={`${activeHabit.title} quick actions`}
            className="absolute top-full mt-1.5 z-30 w-64 max-w-full rounded-xl border p-3 space-y-2.5"
            style={{
              left: `${popoverLeft}px`,
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {/* Title + Streak Line */}
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
                style={{
                  backgroundColor: `color-mix(in srgb, ${activeHabit.color} 14%, var(--bg-surface))`,
                  borderColor: `color-mix(in srgb, ${activeHabit.color} 28%, var(--border-subtle))`,
                }}
              >
                <HabitIcon
                  name={activeHabit.icon}
                  className="w-4 h-4"
                  style={{ color: activeHabit.color }}
                />
              </div>

              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => {
                    const id = activeHabit.id;
                    setOpenHabitId(null);
                    onOpenHabitDetail(id);
                  }}
                  className="text-left text-sm font-semibold leading-snug line-clamp-2 hover:underline cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                  title="Open habit details"
                >
                  {activeHabit.title}
                </button>
                <div
                  className="text-[11px] font-mono tabular-nums mt-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  {streak}d streak · {statusLabel}
                </div>
              </div>
            </div>

            {/* 7-Day Compact Mini Calendar */}
            <div className="grid grid-cols-7 gap-1 pt-0.5">
              {Array.from({ length: 7 }, (_, idx) => {
                const dayKey = addDaysToKey(selectedDateKey, idx - 6);
                const dayDate = parseLocalDateKey(dayKey);
                const dayLetter = WEEKDAY_INITIALS[dayDate.getDay()];
                const dayDone = Boolean(activeHabit.completions?.[dayKey]);
                const dayMissed =
                  !dayDone && Boolean(activeHabit.missedDates?.[dayKey]);
                const isSelectedDay = dayKey === selectedDateKey;
                const nextDayStatus: "done" | "missed" | "empty" = dayDone
                  ? "missed"
                  : dayMissed
                    ? "empty"
                    : "done";

                return (
                  <button
                    key={dayKey}
                    type="button"
                    onClick={() =>
                      onSetHabitStatus(activeHabit.id, dayKey, nextDayStatus)
                    }
                    title={`${formatDaySlashMonth(dayKey)} — ${
                      dayDone ? "Checked" : dayMissed ? "Dismissed" : "Pending"
                    } (click to cycle)`}
                    aria-label={`${formatDaySlashMonth(dayKey)}: ${
                      dayDone ? "Checked" : dayMissed ? "Dismissed" : "Pending"
                    }`}
                    className="flex flex-col items-center gap-1 cursor-pointer group"
                  >
                    <span
                      className="text-[9px] font-medium leading-none"
                      style={{
                        color: isSelectedDay
                          ? "var(--text-primary)"
                          : "var(--text-muted)",
                      }}
                    >
                      {dayLetter}
                    </span>
                    <span
                      className="w-6 h-6 rounded-md border flex items-center justify-center transition-transform group-active:scale-95"
                      style={{
                        backgroundColor: dayDone
                          ? activeHabit.color
                          : dayMissed
                            ? "rgba(217, 119, 6, 0.14)"
                            : "var(--bg-surface)",
                        borderColor: dayDone
                          ? activeHabit.color
                          : dayMissed
                            ? "rgba(217, 119, 6, 0.45)"
                            : isSelectedDay
                              ? "var(--border-strong)"
                              : "var(--border-subtle)",
                        boxShadow: isSelectedDay
                          ? `0 0 0 1.5px color-mix(in srgb, ${activeHabit.color} 45%, transparent)`
                          : undefined,
                        color: dayDone
                          ? "#ffffff"
                          : dayMissed
                            ? "var(--warning)"
                            : "transparent",
                      }}
                    >
                      {dayDone ? (
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      ) : dayMissed ? (
                        <X className="w-3 h-3 stroke-[2.2]" />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Check / Dismiss Actions */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onSetHabitStatus(
                    activeHabit.id,
                    selectedDateKey,
                    isDone ? "empty" : "done",
                  );
                  setOpenHabitId(null);
                }}
                className="h-9 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer hover:opacity-95"
                style={{
                  backgroundColor: isDone
                    ? `color-mix(in srgb, ${activeHabit.color} 20%, var(--bg-surface))`
                    : "var(--bg-surface)",
                  borderColor: isDone
                    ? activeHabit.color
                    : "var(--border-subtle)",
                  color: isDone ? activeHabit.color : "var(--text-primary)",
                }}
              >
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{isDone ? "Checked" : "Check"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSetHabitStatus(
                    activeHabit.id,
                    selectedDateKey,
                    isMissed ? "empty" : "missed",
                  );
                  setOpenHabitId(null);
                }}
                className="h-9 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: isMissed
                    ? "rgba(217, 119, 6, 0.12)"
                    : "var(--bg-surface)",
                  borderColor: isMissed
                    ? "rgba(217, 119, 6, 0.45)"
                    : "var(--border-subtle)",
                  color: isMissed ? "var(--warning)" : "var(--text-secondary)",
                }}
              >
                <X className="w-3.5 h-3.5 shrink-0" />
                <span>{isMissed ? "Dismissed" : "Dismiss"}</span>
              </button>
            </div>
          </div>
        );
      })()}
    </section>
  );
};
