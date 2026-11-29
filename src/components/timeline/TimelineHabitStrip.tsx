import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { Habit } from "../../types";
import {
  computeHabitStreak,
  formatDaySlashMonth,
  isHabitScheduledOnDay,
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

const FlameStreakBadge: React.FC<{ streak: number }> = ({ streak }) => {
  const active = streak > 0;
  const label = streak > 99 ? "99+" : String(streak);

  return (
    <span
      className="pointer-events-none absolute -top-2 -right-2 z-10 inline-flex items-center justify-center w-[22px] h-[22px] select-none"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        className="w-full h-full drop-shadow-[0_1px_1px_rgba(0,0,0,0.18)]"
      >
        <path
          d="M12.3 1.7c.3 2.5-.8 4.4-2.2 5.9-1.1 1.2-2.2 2.4-2.2 4.1 0 .8.3 1.5.7 2-.2-.9 0-1.9.8-2.6.5 1.1 1.4 1.7 2.4 1.9-.2-1.5.5-2.9 1.6-4.1.9 1.3 2.2 2.5 2.7 4.2.5 1.8.2 3.8-.8 5.4-1 1.5-2.7 2.5-4.7 2.5-3.3 0-5.8-2.5-5.8-6.1 0-3.1 1.9-5.9 4.1-8.2 1.4-1.5 2.7-2.9 3.4-5Z"
          fill={active ? "#ea580c" : "var(--bg-elevated)"}
          stroke={active ? "var(--bg-canvas)" : "var(--border-strong)"}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="absolute inset-x-0 bottom-[2px] flex items-center justify-center font-mono tabular-nums font-bold leading-none tracking-tighter"
        style={{
          fontSize: label.length >= 3 ? "7.5px" : "9px",
          color: active ? "#ffffff" : "var(--text-muted)",
        }}
      >
        {label}
      </span>
    </span>
  );
};

export const TimelineHabitStrip: React.FC<TimelineHabitStripProps> = ({
  habits,
  selectedDateKey,
  todayKey,
  onSetHabitStatus,
  onOpenHabitDetail,
}) => {
  const [openHabitId, setOpenHabitId] = useState<string | null>(null);
  const [popoverLeft, setPopoverLeft] = useState<number>(0);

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
      {/* Quiet Header Row */}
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
      </div>

      {/* Horizontal Rounded-Square Habit Strip */}
      <div
        className="flex items-center gap-2.5 overflow-x-auto pt-2 pb-1.5 pr-2.5 pl-0.5 no-scrollbar"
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
              : "var(--border-subtle)";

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
              className={`relative shrink-0 w-11 h-11 rounded-xl border flex items-center justify-center transition-transform duration-150 active:scale-95 cursor-pointer ${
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
                  className="pointer-events-none absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full flex items-center justify-center border"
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

              <FlameStreakBadge streak={streak} />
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
