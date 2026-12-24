import React, { useMemo, useState } from "react";
import { Check, Flame, Trophy, X } from "lucide-react";
import { Habit } from "../../types";
import { getContrastTextColor } from "../../utils/color";
import {
  addDaysToKey,
  computeHabitAdherence,
  computeHabitLongestStreak,
  computeHabitStreak,
  getDayOfWeek,
  getHabitWeekProgress,
  getRecentDateKeys,
  isHabitScheduledOnDay,
  parseLocalDateKey,
} from "../../utils/date";

interface HabitDetailAnalyticsProps {
  habit: Habit;
  accentColor: string;
  todayKey: string;
  onCycleDay: (dateKey: string) => void;
}

type HistoryRange = 30 | 90 | 180;

const WEEKDAY_HEADERS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export const HabitDetailAnalytics: React.FC<HabitDetailAnalyticsProps> = ({
  habit,
  accentColor,
  todayKey,
  onCycleDay,
}) => {
  const [historyRange, setHistoryRange] = useState<HistoryRange>(30);

  const recent30 = useMemo(() => getRecentDateKeys(30), []);
  const rangeKeys = useMemo(() => getRecentDateKeys(historyRange), [historyRange]);

  const stats = useMemo(() => {
    const streak = computeHabitStreak(habit, todayKey);
    const longestStreak = computeHabitLongestStreak(habit, todayKey);
    const adherence30 = computeHabitAdherence(habit, recent30);
    const week = getHabitWeekProgress(habit, todayKey);
    const total = Object.keys(habit.completions).filter(
      (k) => habit.completions[k],
    ).length;
    const missedTotal = Object.keys(habit.missedDates ?? {}).filter(
      (k) => habit.missedDates?.[k] && !habit.completions[k],
    ).length;
    return {
      streak,
      longestStreak,
      adherence30,
      week,
      total,
      missedTotal,
    };
  }, [habit, todayKey, recent30]);

  // Build aligned Sun–Sat calendar rows for the selected range
  const calendarWeeks = useMemo(() => {
    if (rangeKeys.length === 0) return [];
    const firstKey = rangeKeys[0];
    const lastKey = rangeKeys[rangeKeys.length - 1];
    const leadingBlanks = getDayOfWeek(firstKey); // 0 = Sun
    const trailingBlanks = 6 - getDayOfWeek(lastKey);

    const cells: Array<{ key: string | null; monthLabel?: string }> = [];
    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({ key: null });
    }
    let lastMonth = -1;
    for (const key of rangeKeys) {
      const d = parseLocalDateKey(key);
      const m = d.getMonth();
      const showMonth = m !== lastMonth;
      lastMonth = m;
      cells.push({
        key,
        monthLabel: showMonth
          ? d.toLocaleDateString(undefined, { month: "short" })
          : undefined,
      });
    }
    for (let i = 0; i < trailingBlanks; i++) {
      cells.push({ key: null });
    }

    const weeks: Array<typeof cells> = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }
    return weeks;
  }, [rangeKeys]);

  const contrastFg = getContrastTextColor(accentColor);

  return (
    <div className="pt-2 space-y-6">
      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div
          className="p-3 rounded-xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Current Streak
          </div>
          <div className="mt-1 flex items-center gap-1.5 font-mono tabular-nums text-lg font-bold">
            <Flame className="w-4 h-4" style={{ color: accentColor }} />
            <span>{stats.streak}d</span>
          </div>
        </div>

        <div
          className="p-3 rounded-xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Longest Streak
          </div>
          <div className="mt-1 flex items-center gap-1.5 font-mono tabular-nums text-lg font-bold">
            <Trophy className="w-4 h-4" style={{ color: accentColor }} />
            <span>{stats.longestStreak}d</span>
          </div>
        </div>

        <div
          className="p-3 rounded-xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            30d Adherence
          </div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold">
            {stats.adherence30.percent}%
          </div>
        </div>

        <div
          className="p-3 rounded-xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            This Week
          </div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold">
            {stats.week.done}
            <span
              className="text-xs font-medium ml-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              /{stats.week.target}
            </span>
          </div>
        </div>

        <div
          className="p-3 rounded-xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Total Logged
          </div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold">
            {stats.total}
          </div>
        </div>

        <div
          className="p-3 rounded-xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Missed / Paused
          </div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold">
            {stats.missedTotal}
          </div>
        </div>
      </div>

      {/* Sun–Sat Calendar Grid with Range Toggle */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            History · Tap any day to cycle
          </div>
          <div
            className="inline-flex items-center h-7 p-0.5 rounded-lg border"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {([30, 90, 180] as HistoryRange[]).map((days) => {
              const active = historyRange === days;
              return (
                <button
                  key={days}
                  type="button"
                  onClick={() => setHistoryRange(days)}
                  className="h-full px-2 rounded-md text-[11px] font-mono font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {days}D
                </button>
              );
            })}
          </div>
        </div>

        {historyRange === 30 ? (
          <div
            className="p-3.5 rounded-xl border space-y-2"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {WEEKDAY_HEADERS.map((wd) => (
                <div
                  key={wd}
                  className="text-[10px] font-mono uppercase font-semibold pb-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  {wd}
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              {calendarWeeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-cols-7 gap-1.5">
                  {week.map((cell, cIdx) => {
                    if (!cell.key) {
                      return <div key={`blank-${wIdx}-${cIdx}`} className="h-11" />;
                    }
                    const key = cell.key;
                    const done = Boolean(habit.completions[key]);
                    const missed = !done && Boolean(habit.missedDates?.[key]);
                    const scheduled = isHabitScheduledOnDay(habit, key);
                    const isToday = key === todayKey;
                    const statusLabel = done
                      ? "Done"
                      : missed
                        ? "Missed"
                        : scheduled
                          ? "Not logged"
                          : "Rest day";

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onCycleDay(key)}
                        title={`${key} · ${statusLabel}`}
                        aria-label={`${habit.title} ${key}: ${statusLabel}`}
                        className="relative h-11 rounded-lg border flex flex-col items-center justify-center font-mono tabular-nums text-[11px] transition-transform active:scale-95 cursor-pointer"
                        style={{
                          backgroundColor: done
                            ? accentColor
                            : missed
                              ? "var(--bg-surface-subtle)"
                              : scheduled
                                ? "var(--bg-canvas)"
                                : "transparent",
                          borderStyle: !done && !missed && !scheduled ? "dashed" : "solid",
                          borderColor: isToday
                            ? "var(--accent)"
                            : done
                              ? accentColor
                              : "var(--border-subtle)",
                          color: done ? contrastFg : "var(--text-muted)",
                          opacity: done || missed || scheduled ? 1 : 0.55,
                        }}
                      >
                        {cell.monthLabel && (
                          <span
                            className="text-[8px] uppercase leading-none font-bold mb-0.5 opacity-85"
                          >
                            {cell.monthLabel}
                          </span>
                        )}
                        {done ? (
                          <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                        ) : missed ? (
                          <X className="w-3.5 h-3.5 stroke-[2.25]" />
                        ) : (
                          <span>{key.slice(-2)}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div
            className="p-3.5 rounded-xl border overflow-x-auto space-y-2"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex gap-1 min-w-max">
              <div className="flex flex-col gap-1 pr-1.5 pt-4">
                {WEEKDAY_HEADERS.map((wd, idx) => (
                  <div
                    key={wd}
                    className="h-3.5 text-[9px] font-mono leading-[14px]"
                    style={{
                      color: idx % 2 === 1 ? "var(--text-muted)" : "transparent",
                    }}
                  >
                    {wd}
                  </div>
                ))}
              </div>
              {calendarWeeks.map((week, wIdx) => {
                const labelCell = week.find((c) => c.monthLabel);
                return (
                  <div key={wIdx} className="flex flex-col gap-1">
                    <div
                      className="h-3 text-[9px] font-mono uppercase whitespace-nowrap"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {labelCell?.monthLabel ?? ""}
                    </div>
                    {week.map((cell, cIdx) => {
                      if (!cell.key) {
                        return (
                          <div
                            key={`b-${wIdx}-${cIdx}`}
                            className="w-3.5 h-3.5 rounded-[3px]"
                          />
                        );
                      }
                      const key = cell.key;
                      const done = Boolean(habit.completions[key]);
                      const missed = !done && Boolean(habit.missedDates?.[key]);
                      const scheduled = isHabitScheduledOnDay(habit, key);
                      const isToday = key === todayKey;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => onCycleDay(key)}
                          title={`${key}${
                            done ? " · Done" : missed ? " · Missed" : ""
                          }`}
                          aria-label={`${habit.title} ${key}`}
                          className="w-3.5 h-3.5 rounded-[3px] border transition-transform hover:scale-125 cursor-pointer"
                          style={{
                            backgroundColor: done
                              ? accentColor
                              : missed
                                ? "var(--bg-surface-hover)"
                                : scheduled
                                  ? "var(--bg-canvas)"
                                  : "transparent",
                            borderColor: isToday
                              ? "var(--accent)"
                              : done
                                ? accentColor
                                : "var(--border-subtle)",
                            opacity: done || missed || scheduled ? 1 : 0.4,
                          }}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tiny State Legend */}
        <div
          className="flex flex-wrap items-center gap-3 text-[10.5px]"
          style={{ color: "var(--text-muted)" }}
        >
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3 h-3 rounded-[3px] inline-block"
              style={{ backgroundColor: accentColor }}
            />
            Done
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3 h-3 rounded-[3px] border inline-flex items-center justify-center"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <X className="w-2 h-2" />
            </span>
            Missed / Paused
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3 h-3 rounded-[3px] border border-dashed inline-block"
              style={{ borderColor: "var(--border-subtle)" }}
            />
            Rest day
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3 h-3 rounded-[3px] border inline-block"
              style={{
                borderColor: "var(--accent)",
                backgroundColor: "var(--accent-soft)",
              }}
            />
            Today ({addDaysToKey(todayKey, 0).slice(-2)})
          </span>
        </div>
      </div>
    </div>
  );
};
