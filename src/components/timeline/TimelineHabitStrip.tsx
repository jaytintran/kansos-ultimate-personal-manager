import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronRight, X } from "lucide-react";
import { Habit, TimelineHabitDisplayMode } from "../../types";
import {
  addDaysToKey,
  computeHabitStreak,
  formatDaySlashMonth,
  isHabitScheduledOnDay,
  parseLocalDateKey,
} from "../../utils/date";
import { useTimelineLocalPrefs } from "../../utils/timelineLocalPrefs";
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
  displayMode?: TimelineHabitDisplayMode;
}

const POPOVER_WIDTH = 256;
const WEEKDAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"] as const;
const LONG_PRESS_MS = 450;

function getNextCycleStatus(
  isDone: boolean,
  isMissed: boolean,
): "done" | "missed" | "empty" {
  return isDone ? "missed" : isMissed ? "empty" : "done";
}

interface TapOrLongPressHandlers {
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onPointerLeave: () => void;
  onClick: (e: React.MouseEvent<HTMLElement>) => void;
  onContextMenu: (e: React.MouseEvent<HTMLElement>) => void;
}

function useTapOrLongPress(): (
  onTap: () => void,
  onLongPress: () => void,
) => TapOrLongPressHandlers {
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  return useCallback(
    (onTap: () => void, onLongPress: () => void): TapOrLongPressHandlers => ({
      onPointerDown: (e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        clearTimer();
        longPressFiredRef.current = false;
        startPosRef.current = { x: e.clientX, y: e.clientY };
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          startPosRef.current = null;
          longPressFiredRef.current = true;
          onLongPress();
        }, LONG_PRESS_MS);
      },
      onPointerMove: (e) => {
        if (!startPosRef.current || timerRef.current === null) return;
        const dx = Math.abs(e.clientX - startPosRef.current.x);
        const dy = Math.abs(e.clientY - startPosRef.current.y);
        if (dx > 8 || dy > 8) {
          clearTimer();
        }
      },
      onPointerUp: clearTimer,
      onPointerCancel: clearTimer,
      onPointerLeave: clearTimer,
      onClick: (e) => {
        if (longPressFiredRef.current) {
          longPressFiredRef.current = false;
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        onTap();
      },
      onContextMenu: (e) => {
        e.preventDefault();
        clearTimer();
        onLongPress();
      },
    }),
    [clearTimer],
  );
}

export const TimelineHabitStrip: React.FC<TimelineHabitStripProps> = ({
  habits,
  selectedDateKey,
  todayKey,
  onSetHabitStatus,
  onOpenHabitDetail,
  displayMode,
}) => {
  const [timelinePrefs] = useTimelineLocalPrefs();
  const habitDisplayMode = displayMode ?? timelinePrefs.habitDisplayMode;
  const [openHabitId, setOpenHabitId] = useState<string | null>(null);
  const [popoverLeft, setPopoverLeft] = useState<number>(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const makeTapOrLongPress = useTapOrLongPress();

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
  }, [selectedDateKey, habitDisplayMode]);

  useEffect(() => {
    if (!openHabitId || habitDisplayMode !== "circles") return;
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
  }, [openHabitId, habitDisplayMode, habits, updatePopoverPosition]);

  if (habits.length === 0 || habitDisplayMode === "hidden") return null;

  const handleTileClick = (habitId: string) => {
    if (openHabitId === habitId) {
      setOpenHabitId(null);
      return;
    }
    updatePopoverPosition(habitId);
    setOpenHabitId(habitId);
  };

  const getHabitVisualState = (habit: Habit) => {
    const isDone = Boolean(habit.completions?.[selectedDateKey]);
    const isMissed = !isDone && Boolean(habit.missedDates?.[selectedDateKey]);
    const isScheduled = isHabitScheduledOnDay(habit, selectedDateKey);
    const streak = computeHabitStreak(habit, todayKey);
    const isDimmed = !isDone && !isMissed && !isScheduled;

    const tileBackground = isDone
      ? `color-mix(in srgb, ${habit.color} 14%, var(--bg-surface))`
      : isMissed
        ? "var(--bg-surface-subtle)"
        : "var(--bg-surface)";

    const tileBorder = isDone
      ? `color-mix(in srgb, ${habit.color} 58%, var(--border-strong))`
      : isMissed
        ? "rgba(217, 119, 6, 0.45)"
        : "var(--border-subtle)";

    return {
      isDone,
      isMissed,
      isScheduled,
      streak,
      isDimmed,
      tileBackground,
      tileBorder,
    };
  };

  const weekDays = Array.from({ length: 7 }, (_, idx) => {
    const dayKey = addDaysToKey(selectedDateKey, idx - 6);
    const dayDate = parseLocalDateKey(dayKey);
    return {
      dayKey,
      letter: WEEKDAY_INITIALS[dayDate.getDay()],
      isSelectedDay: dayKey === selectedDateKey,
    };
  });

  return (
    <section ref={containerRef} aria-label="Daily habits" className="relative">
      {habitDisplayMode === "checklist" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {habits.map((habit) => {
            const {
              isDone,
              isMissed,
              streak,
              isDimmed,
              tileBackground,
              tileBorder,
            } = getHabitVisualState(habit);
            const nextStatus = getNextCycleStatus(isDone, isMissed);
            const pressHandlers = makeTapOrLongPress(
              () => onSetHabitStatus(habit.id, selectedDateKey, nextStatus),
              () => onOpenHabitDetail(habit.id),
            );

            return (
              <div
                key={habit.id}
                className={`min-h-[44px] rounded-xl border flex items-center gap-1.5 pl-2.5 pr-1 py-1 transition-colors ${
                  isDimmed ? "opacity-65" : ""
                }`}
                style={{
                  backgroundColor: tileBackground,
                  borderColor: tileBorder,
                }}
              >
                <button
                  type="button"
                  {...pressHandlers}
                  aria-label={`${habit.title} — ${
                    isDone ? "checked" : isMissed ? "dismissed" : "pending"
                  }. Tap to cycle status, hold for details.`}
                  title={`${habit.title}${streak > 0 ? ` (${streak}d streak)` : ""} — Tap to cycle Check → Dismiss → Pending`}
                  className="flex-1 min-w-0 min-h-[36px] flex items-center gap-2.5 text-left cursor-pointer active:scale-[0.99] transition-transform duration-150"
                >
                  <span
                    className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors"
                    style={{
                      backgroundColor: isDone
                        ? habit.color
                        : isMissed
                          ? "rgba(217, 119, 6, 0.14)"
                          : "var(--bg-surface-subtle)",
                      borderColor: isDone
                        ? habit.color
                        : isMissed
                          ? "rgba(217, 119, 6, 0.45)"
                          : "var(--border-strong)",
                      color: isDone
                        ? "#ffffff"
                        : isMissed
                          ? "var(--warning)"
                          : "transparent",
                    }}
                    aria-hidden="true"
                  >
                    {isDone ? (
                      <Check className="w-3 h-3 stroke-[2.75]" />
                    ) : isMissed ? (
                      <X className="w-3 h-3 stroke-[2.5]" />
                    ) : null}
                  </span>

                  <HabitIcon
                    name={habit.icon}
                    className="w-4 h-4 shrink-0"
                    style={{
                      color: isMissed ? "var(--text-muted)" : habit.color,
                      opacity: isMissed ? 0.55 : 1,
                    }}
                  />

                  <span
                    className={`flex-1 min-w-0 text-[13px] font-medium leading-snug truncate ${
                      isMissed ? "line-through opacity-70" : ""
                    }`}
                    style={{ color: "var(--text-primary)" }}
                  >
                    {habit.title}
                  </span>

                  {streak > 0 && (
                    <span
                      className="text-[11px] font-mono tabular-nums shrink-0"
                      style={{
                        color: isDone ? habit.color : "var(--text-muted)",
                      }}
                    >
                      {streak}d
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onOpenHabitDetail(habit.id)}
                  aria-label={`Open ${habit.title} details`}
                  title="Habit details"
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {habitDisplayMode === "week-matrix" && (
        <div
          className="rounded-xl border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Compact Weekday Column Alignment Strip */}
          <div
            className="flex items-center justify-between gap-2 px-2.5 sm:px-3 py-1.5 border-b"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
            aria-hidden="true"
          >
            <div className="flex-1 min-w-0" />
            <div className="flex items-center gap-1 shrink-0">
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {weekDays.map((d) => (
                  <span
                    key={d.dayKey}
                    className="w-6 sm:w-7 text-center text-[10px] font-mono font-semibold leading-none"
                    style={{
                      color: d.isSelectedDay
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                  >
                    {d.letter}
                  </span>
                ))}
              </div>
              <span className="w-9 sm:w-7 shrink-0" />
            </div>
          </div>

          <div
            className="divide-y"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {habits.map((habit) => {
              const { isDone, isMissed, streak, isDimmed } =
                getHabitVisualState(habit);
              const nextSelectedStatus = getNextCycleStatus(isDone, isMissed);
              const pressHandlers = makeTapOrLongPress(
                () =>
                  onSetHabitStatus(
                    habit.id,
                    selectedDateKey,
                    nextSelectedStatus,
                  ),
                () => onOpenHabitDetail(habit.id),
              );

              return (
                <div
                  key={habit.id}
                  className={`flex items-center justify-between gap-2 px-2.5 sm:px-3 py-1.5 min-h-[44px] transition-colors hover:bg-[var(--bg-surface-subtle)]/45 ${
                    isDimmed ? "opacity-65" : ""
                  }`}
                >
                  <button
                    type="button"
                    {...pressHandlers}
                    aria-label={`${habit.title} — ${
                      isDone ? "checked" : isMissed ? "dismissed" : "pending"
                    }. Tap to cycle selected day, hold for details.`}
                    title={`${habit.title}${streak > 0 ? ` (${streak}d streak)` : ""} — Tap to cycle ${formatDaySlashMonth(selectedDateKey)}`}
                    className="flex-1 min-w-0 min-h-[34px] flex items-center gap-2 text-left cursor-pointer"
                  >
                    <HabitIcon
                      name={habit.icon}
                      className="w-4 h-4 shrink-0"
                      style={{
                        color: isMissed ? "var(--text-muted)" : habit.color,
                        opacity: isMissed ? 0.55 : 1,
                      }}
                    />
                    <span
                      className={`flex-1 min-w-0 text-xs sm:text-[13px] font-medium truncate ${
                        isMissed ? "line-through opacity-70" : ""
                      }`}
                      style={{ color: "var(--text-primary)" }}
                    >
                      {habit.title}
                    </span>
                    {streak > 0 && (
                      <span
                        className="hidden sm:inline text-[11px] font-mono tabular-nums shrink-0"
                        style={{
                          color: isDone ? habit.color : "var(--text-muted)",
                        }}
                      >
                        {streak}d
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                      {weekDays.map((d) => {
                        const dayDone = Boolean(habit.completions?.[d.dayKey]);
                        const dayMissed =
                          !dayDone && Boolean(habit.missedDates?.[d.dayKey]);
                        const nextDayStatus = getNextCycleStatus(
                          dayDone,
                          dayMissed,
                        );

                        return (
                          <button
                            key={d.dayKey}
                            type="button"
                            onClick={() =>
                              onSetHabitStatus(
                                habit.id,
                                d.dayKey,
                                nextDayStatus,
                              )
                            }
                            aria-label={`${habit.title} on ${formatDaySlashMonth(d.dayKey)}: ${
                              dayDone
                                ? "Checked"
                                : dayMissed
                                  ? "Dismissed"
                                  : "Pending"
                            }`}
                            title={`${habit.title} · ${formatDaySlashMonth(d.dayKey)} — ${
                              dayDone
                                ? "Checked"
                                : dayMissed
                                  ? "Dismissed"
                                  : "Pending"
                            }`}
                            className="relative before:content-[''] before:absolute before:-inset-1.5 sm:before:inset-0 w-6 h-6 sm:w-7 sm:h-7 rounded-md border flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                            style={{
                              backgroundColor: dayDone
                                ? habit.color
                                : dayMissed
                                  ? "rgba(217, 119, 6, 0.14)"
                                  : "var(--bg-canvas)",
                              borderColor: dayDone
                                ? habit.color
                                : dayMissed
                                  ? "rgba(217, 119, 6, 0.45)"
                                  : d.isSelectedDay
                                    ? "var(--border-strong)"
                                    : "var(--border-subtle)",
                              boxShadow: d.isSelectedDay
                                ? `0 0 0 1.5px color-mix(in srgb, ${habit.color} 42%, transparent)`
                                : undefined,
                              color: dayDone
                                ? "#ffffff"
                                : dayMissed
                                  ? "var(--warning)"
                                  : "transparent",
                            }}
                          >
                            {dayDone ? (
                              <Check className="w-3 h-3 stroke-[2.75]" />
                            ) : dayMissed ? (
                              <X className="w-3 h-3 stroke-[2.2]" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenHabitDetail(habit.id)}
                      aria-label={`Open ${habit.title} details`}
                      title="Habit details"
                      className="w-9 h-9 sm:w-7 sm:h-7 rounded-md flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {habitDisplayMode === "split-chips" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {habits.map((habit) => {
            const {
              isDone,
              isMissed,
              streak,
              isDimmed,
              tileBackground,
              tileBorder,
            } = getHabitVisualState(habit);
            const nextStatus = getNextCycleStatus(isDone, isMissed);
            const pressHandlers = makeTapOrLongPress(
              () => onSetHabitStatus(habit.id, selectedDateKey, nextStatus),
              () => onOpenHabitDetail(habit.id),
            );
            const metaText =
              streak > 0
                ? `${streak}d streak · ${
                    isDone ? "Checked" : isMissed ? "Dismissed" : "Pending"
                  }`
                : isDone
                  ? "Checked"
                  : isMissed
                    ? "Dismissed"
                    : "Pending";

            return (
              <div
                key={habit.id}
                className={`min-h-[46px] rounded-xl border flex items-stretch overflow-hidden transition-colors ${
                  isDimmed ? "opacity-65" : ""
                }`}
                style={{
                  backgroundColor: tileBackground,
                  borderColor: tileBorder,
                }}
              >
                <button
                  type="button"
                  {...pressHandlers}
                  aria-label={`${habit.title} — ${metaText}. Tap to cycle status, hold for details.`}
                  title={`${habit.title} (${metaText}) — Tap to cycle, hold for details`}
                  className="flex-1 min-w-0 px-2.5 py-1.5 flex items-center gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)]/45 cursor-pointer"
                >
                  <span
                    className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: isDone
                        ? `color-mix(in srgb, ${habit.color} 20%, var(--bg-surface))`
                        : "var(--bg-surface-subtle)",
                      borderColor: isDone
                        ? `color-mix(in srgb, ${habit.color} 50%, var(--border-subtle))`
                        : "var(--border-subtle)",
                    }}
                  >
                    <HabitIcon
                      name={habit.icon}
                      className="w-3.5 h-3.5"
                      style={{
                        color: isMissed ? "var(--text-muted)" : habit.color,
                        opacity: isMissed ? 0.55 : 1,
                      }}
                    />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-[12.5px] font-semibold leading-tight truncate ${
                        isMissed ? "line-through opacity-70" : ""
                      }`}
                      style={{ color: "var(--text-primary)" }}
                    >
                      {habit.title}
                    </span>
                    <span
                      className="block text-[10.5px] font-mono tabular-nums leading-tight mt-0.5 truncate"
                      style={{
                        color: isDone
                          ? habit.color
                          : isMissed
                            ? "var(--warning)"
                            : "var(--text-muted)",
                      }}
                    >
                      {metaText}
                    </span>
                  </span>
                </button>

                <div
                  className="flex items-stretch shrink-0 border-l"
                  style={{ borderColor: tileBorder }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onSetHabitStatus(
                        habit.id,
                        selectedDateKey,
                        isDone ? "empty" : "done",
                      )
                    }
                    aria-label={
                      isDone
                        ? `Uncheck ${habit.title}`
                        : `Check ${habit.title}`
                    }
                    aria-pressed={isDone}
                    title={isDone ? "Uncheck" : "Check"}
                    className="w-10 min-h-[44px] flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: isDone
                        ? `color-mix(in srgb, ${habit.color} 22%, var(--bg-surface))`
                        : "transparent",
                      color: isDone ? habit.color : "var(--text-secondary)",
                    }}
                  >
                    <Check className="w-4 h-4 stroke-[2.5]" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onSetHabitStatus(
                        habit.id,
                        selectedDateKey,
                        isMissed ? "empty" : "missed",
                      )
                    }
                    aria-label={
                      isMissed
                        ? `Clear dismissed state for ${habit.title}`
                        : `Dismiss ${habit.title}`
                    }
                    aria-pressed={isMissed}
                    title={isMissed ? "Clear dismiss" : "Dismiss"}
                    className="w-10 min-h-[44px] flex items-center justify-center border-l transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      borderColor: tileBorder,
                      backgroundColor: isMissed
                        ? "rgba(217, 119, 6, 0.14)"
                        : "transparent",
                      color: isMissed ? "var(--warning)" : "var(--text-muted)",
                    }}
                  >
                    <X className="w-3.5 h-3.5 stroke-[2.25]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenHabitDetail(habit.id)}
                    aria-label={`Open ${habit.title} details`}
                    title="Habit details"
                    className="w-8 min-h-[44px] flex items-center justify-center border-l transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      borderColor: tileBorder,
                      color: "var(--text-muted)",
                    }}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(habitDisplayMode === "circles" || habitDisplayMode === "cards") && (
        <div
          className="flex items-stretch gap-2 overflow-x-auto pt-1 pb-1.5 px-0.5 no-scrollbar"
          onScroll={() => {
            if (openHabitId) updatePopoverPosition(openHabitId);
          }}
        >
          {habits.map((habit) => {
            const {
              isDone,
              isMissed,
              streak,
              isDimmed,
              tileBackground,
              tileBorder,
            } = getHabitVisualState(habit);
            const isOpen = openHabitId === habit.id;

            if (habitDisplayMode === "cards") {
              const nextStatus = getNextCycleStatus(isDone, isMissed);
              const pressHandlers = makeTapOrLongPress(
                () => onSetHabitStatus(habit.id, selectedDateKey, nextStatus),
                () => onOpenHabitDetail(habit.id),
              );

              return (
                <button
                  key={habit.id}
                  type="button"
                  {...pressHandlers}
                  aria-label={`${habit.title} — ${
                    isDone ? "checked" : isMissed ? "dismissed" : "pending"
                  }. Click to cycle status, hold for details.`}
                  title={`${habit.title} (${streak}d streak) — Click to cycle Check → Dismiss → Pending`}
                  className={`relative shrink-0 w-auto max-w-[260px] rounded-xl border px-2.5 py-1.5 flex items-center gap-2 text-left transition-transform duration-150 active:scale-[0.98] cursor-pointer ${
                    isDimmed ? "opacity-65" : ""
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

            const circleBorder = isOpen
              ? habit.color
              : isDone
                ? `color-mix(in srgb, ${habit.color} 68%, var(--border-strong))`
                : isMissed
                  ? "rgba(217, 119, 6, 0.45)"
                  : "var(--border-subtle)";

            const circleBackground = isDone
              ? `color-mix(in srgb, ${habit.color} 18%, var(--bg-surface))`
              : isMissed
                ? "var(--bg-surface-subtle)"
                : "var(--bg-surface)";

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
                  isDimmed ? "opacity-65" : ""
                }`}
                style={{
                  backgroundColor: circleBackground,
                  borderColor: circleBorder,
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
      )}

      {/* Mini Interactive Popover (Circles mode) */}
      {habitDisplayMode === "circles" &&
        activeHabit &&
        (() => {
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
                {weekDays.map((d) => {
                  const dayDone = Boolean(activeHabit.completions?.[d.dayKey]);
                  const dayMissed =
                    !dayDone && Boolean(activeHabit.missedDates?.[d.dayKey]);
                  const nextDayStatus = getNextCycleStatus(dayDone, dayMissed);

                  return (
                    <button
                      key={d.dayKey}
                      type="button"
                      onClick={() =>
                        onSetHabitStatus(
                          activeHabit.id,
                          d.dayKey,
                          nextDayStatus,
                        )
                      }
                      title={`${formatDaySlashMonth(d.dayKey)} — ${
                        dayDone ? "Checked" : dayMissed ? "Dismissed" : "Pending"
                      } (click to cycle)`}
                      aria-label={`${formatDaySlashMonth(d.dayKey)}: ${
                        dayDone ? "Checked" : dayMissed ? "Dismissed" : "Pending"
                      }`}
                      className="flex flex-col items-center justify-center min-h-[40px] gap-1 cursor-pointer group"
                    >
                      <span
                        className="text-[9px] font-medium leading-none"
                        style={{
                          color: d.isSelectedDay
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                        }}
                      >
                        {d.letter}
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
                              : d.isSelectedDay
                                ? "var(--border-strong)"
                                : "var(--border-subtle)",
                          boxShadow: d.isSelectedDay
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
