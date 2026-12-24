import React, { useMemo, useState } from "react";
import {
  Archive,
  Check,
  Clock,
  EyeOff,
  Flame,
  Pause,
  Sun,
  Sunrise,
  Sunset,
  Trophy,
  X,
} from "lucide-react";
import { HabitIcon } from "../IconLibrary";
import { Habit, HabitTimeOfDay } from "../../types";
import { getContrastTextColor } from "../../utils/color";
import {
  addDaysToKey,
  computeHabitAdherence,
  computeHabitLongestStreak,
  computeHabitStreak,
  getDayOfWeek,
  getHabitFrequencyLabel,
  getHabitStatus,
  getHabitTimeOfDay,
  getHabitWeekProgress,
  getRecentDateKeys,
  isHabitScheduledOnDay,
  parseLocalDateKey,
} from "../../utils/date";

const ROUTINE_ORDER: HabitTimeOfDay[] = ["morning", "afternoon", "evening", "anytime"];
const ROUTINE_META: Record<
  HabitTimeOfDay,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  morning: { label: "Morning", icon: Sunrise },
  afternoon: { label: "Afternoon", icon: Sun },
  evening: { label: "Evening", icon: Sunset },
  anytime: { label: "Anytime", icon: Clock },
};

/* ================= TODAY (FOCUS CHECKLIST) MODE ================= */
interface HabitsTodayModeProps {
  habits: Habit[];
  todayKey: string;
  onToggleDone: (habitId: string) => void;
  onSetDayStatus: (habitId: string, status: "empty" | "done" | "missed") => void;
  onOpenDetail: (habitId: string) => void;
}

export const HabitsTodayMode: React.FC<HabitsTodayModeProps> = ({
  habits,
  todayKey,
  onToggleDone,
  onSetDayStatus,
  onOpenDetail,
}) => {
  const [hideCompleted, setHideCompleted] = useState(false);

  const scheduledToday = useMemo(
    () => habits.filter((h) => isHabitScheduledOnDay(h, todayKey)),
    [habits, todayKey],
  );
  const doneCount = useMemo(
    () => scheduledToday.filter((h) => Boolean(h.completions[todayKey])).length,
    [scheduledToday, todayKey],
  );
  const totalCount = scheduledToday.length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const grouped = useMemo(() => {
    const visible = hideCompleted
      ? habits.filter((h) => !h.completions[todayKey])
      : habits;
    return ROUTINE_ORDER.map((bucket) => ({
      bucket,
      meta: ROUTINE_META[bucket],
      items: visible.filter((h) => getHabitTimeOfDay(h) === bucket),
    })).filter((g) => g.items.length > 0);
  }, [habits, hideCompleted, todayKey]);

  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <div className="space-y-4">
      {/* Daily Focus Ring Banner */}
      <div
        className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-4"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-4">
          <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
            <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
              <circle
                cx="28"
                cy="28"
                r={radius}
                fill="none"
                stroke="var(--bg-surface-subtle)"
                strokeWidth="5"
              />
              <circle
                cx="28"
                cy="28"
                r={radius}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-300"
              />
            </svg>
            <span className="absolute text-xs font-mono font-bold tabular-nums">
              {pct}%
            </span>
          </div>
          <div>
            <div className="font-display text-base font-semibold">
              {doneCount === totalCount && totalCount > 0
                ? "All scheduled habits done!"
                : `${doneCount} of ${totalCount} scheduled done today`}
            </div>
            <div className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              {totalCount - doneCount > 0
                ? `${totalCount - doneCount} remaining for ${todayKey}`
                : "Great momentum — keep your streaks alive."}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setHideCompleted((v) => !v)}
          aria-pressed={hideCompleted}
          className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
          style={{
            backgroundColor: hideCompleted ? "var(--accent-soft)" : "transparent",
            borderColor: hideCompleted ? "var(--accent)" : "var(--border-subtle)",
            color: hideCompleted ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <EyeOff className="w-3.5 h-3.5" />
          <span>{hideCompleted ? "Showing Remaining" : "Hide Completed"}</span>
        </button>
      </div>

      {/* Routine Sections */}
      {grouped.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed py-12 px-4 text-center text-xs"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          {hideCompleted ? "Everything is checked off for today." : "No matching habits."}
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map(({ bucket, meta, items }) => {
            const Icon = meta.icon;
            return (
              <section key={bucket} className="space-y-2">
                <div
                  className="flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{meta.label}</span>
                  <span className="font-mono text-[11px] opacity-75">
                    {items.filter((h) => h.completions[todayKey]).length}/{items.length}
                  </span>
                </div>

                <div
                  className="rounded-2xl border divide-y overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {items.map((habit) => {
                    const done = Boolean(habit.completions[todayKey]);
                    const missed = !done && Boolean(habit.missedDates?.[todayKey]);
                    const streak = computeHabitStreak(habit, todayKey);
                    const status = getHabitStatus(habit);
                    const scheduled = isHabitScheduledOnDay(habit, todayKey);
                    const week = getHabitWeekProgress(habit, todayKey);
                    const contrastFg = getContrastTextColor(habit.color);

                    return (
                      <div
                        key={habit.id}
                        data-search-target-id={habit.id}
                        className="px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 transition-colors hover:bg-[var(--bg-surface-subtle)]"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onToggleDone(habit.id)}
                            aria-label={done ? `Unmark ${habit.title}` : `Complete ${habit.title}`}
                            className="h-9 w-9 rounded-xl border-2 flex items-center justify-center shrink-0 transition-transform active:scale-90 cursor-pointer"
                            style={{
                              backgroundColor: done ? habit.color : "transparent",
                              borderColor: done
                                ? habit.color
                                : missed
                                  ? "var(--border-strong)"
                                  : `${habit.color}88`,
                              color: done ? contrastFg : habit.color,
                            }}
                          >
                            {done ? (
                              <Check className="w-4 h-4 stroke-[3]" />
                            ) : missed ? (
                              <X className="w-4 h-4" style={{ color: "var(--text-muted)" }} />
                            ) : (
                              <HabitIcon name={habit.icon} className="w-4 h-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenDetail(habit.id)}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`text-sm font-semibold truncate transition-opacity ${
                                  done ? "opacity-60 line-through" : ""
                                }`}
                              >
                                {habit.title}
                              </span>
                              {!scheduled && (
                                <span
                                  className="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0"
                                  style={{
                                    backgroundColor: "var(--bg-surface-subtle)",
                                    color: "var(--text-muted)",
                                  }}
                                >
                                  Rest
                                </span>
                              )}
                              {status === "paused" && (
                                <Pause className="w-3 h-3 shrink-0 opacity-60" />
                              )}
                              {status === "archived" && (
                                <Archive className="w-3 h-3 shrink-0 opacity-60" />
                              )}
                            </div>
                            <div
                              className="text-xs truncate flex items-center gap-2 mt-0.5"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {habit.purpose && <span className="truncate">{habit.purpose}</span>}
                              <span className="font-mono text-[10.5px] shrink-0">
                                {getHabitFrequencyLabel(habit)} · {week.done}/{week.target} wk
                              </span>
                            </div>
                          </button>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className="inline-flex items-center gap-1 font-mono tabular-nums text-xs font-bold"
                            style={{ color: streak > 0 ? habit.color : "var(--text-muted)" }}
                          >
                            <Flame className="w-3.5 h-3.5" />
                            <span>{streak}d</span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onSetDayStatus(habit.id, missed ? "empty" : "missed")
                            }
                            aria-pressed={missed}
                            title={missed ? "Clear missed" : "Skip / Mark missed today"}
                            className="h-8 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              backgroundColor: missed
                                ? "var(--bg-surface-subtle)"
                                : "transparent",
                              borderColor: missed
                                ? "var(--border-strong)"
                                : "var(--border-subtle)",
                              color: missed
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                            }}
                          >
                            <X className="w-3 h-3" />
                            <span className="hidden sm:inline">
                              {missed ? "Skipped" : "Skip"}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ================= HEATMAP (YEAR / QUARTER) MODE ================= */
interface HabitsHeatmapModeProps {
  habits: Habit[];
  todayKey: string;
  onCycleDay: (habitId: string, dateKey: string) => void;
  onOpenDetail: (habitId: string) => void;
}

export const HabitsHeatmapMode: React.FC<HabitsHeatmapModeProps> = ({
  habits,
  todayKey,
  onCycleDay,
  onOpenDetail,
}) => {
  const [weeksCount, setWeeksCount] = useState<16 | 26 | 52>(26);

  const weeks = useMemo(() => {
    const endDow = getDayOfWeek(todayKey); // 0..6
    const totalDays = weeksCount * 7 - (6 - endDow);
    const startKey = addDaysToKey(todayKey, -(totalDays - 1));
    const list: Array<Array<{ key: string | null; monthLabel?: string }>> = [];
    let cursor = startKey;
    let lastMonth = -1;

    for (let w = 0; w < weeksCount; w++) {
      const col: Array<{ key: string | null; monthLabel?: string }> = [];
      for (let d = 0; d < 7; d++) {
        if (cursor > todayKey) {
          col.push({ key: null });
        } else {
          const parsed = parseLocalDateKey(cursor);
          const m = parsed.getMonth();
          const showMonth = m !== lastMonth;
          if (showMonth) lastMonth = m;
          col.push({
            key: cursor,
            monthLabel: showMonth
              ? parsed.toLocaleDateString(undefined, { month: "short" })
              : undefined,
          });
        }
        cursor = addDaysToKey(cursor, 1);
      }
      list.push(col);
    }
    return list;
  }, [todayKey, weeksCount]);

  const flatDateKeys = useMemo(
    () =>
      weeks.flatMap((w) => w.map((c) => c.key).filter((k): k is string => Boolean(k))),
    [weeks],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
          Contribution Heatmap · Tap any square to cycle status
        </span>
        <div
          className="inline-flex items-center h-7 p-0.5 rounded-lg border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {([
            { v: 16, label: "16W" },
            { v: 26, label: "6M" },
            { v: 52, label: "1Y" },
          ] as { v: 16 | 26 | 52; label: string }[]).map((opt) => {
            const active = weeksCount === opt.v;
            return (
              <button
                key={opt.v}
                type="button"
                onClick={() => setWeeksCount(opt.v)}
                className="h-full px-2.5 rounded-md text-[11px] font-mono font-semibold cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-3">
        {habits.map((habit) => {
          const streak = computeHabitStreak(habit, todayKey);
          const adherence = computeHabitAdherence(habit, flatDateKeys);
          return (
            <div
              key={habit.id}
              data-search-target-id={habit.id}
              className="rounded-2xl border p-4 space-y-3"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onOpenDetail(habit.id)}
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                >
                  <span
                    className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${habit.color}1c`,
                      color: habit.color,
                    }}
                  >
                    <HabitIcon name={habit.icon} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{habit.title}</div>
                    <div
                      className="text-[11px] font-mono"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {getHabitFrequencyLabel(habit)} · {adherence.done} logged · {adherence.percent}%
                    </div>
                  </div>
                </button>
                <span
                  className="inline-flex items-center gap-1 font-mono tabular-nums text-xs font-bold shrink-0"
                  style={{ color: streak > 0 ? habit.color : "var(--text-muted)" }}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>{streak}d</span>
                </span>
              </div>

              <div className="overflow-x-auto pb-1">
                <div className="flex gap-1 min-w-max">
                  {weeks.map((week, wIdx) => {
                    const monthLabel = week.find((c) => c.monthLabel)?.monthLabel;
                    return (
                      <div key={wIdx} className="flex flex-col gap-1">
                        <span
                          className="h-3 text-[9px] font-mono uppercase whitespace-nowrap leading-none"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {monthLabel ?? ""}
                        </span>
                        {week.map((cell, dIdx) => {
                          if (!cell.key) {
                            return (
                              <div
                                key={`e-${wIdx}-${dIdx}`}
                                className="w-3 h-3 rounded-[2.5px]"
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
                              onClick={() => onCycleDay(habit.id, key)}
                              title={`${habit.title} · ${key}${
                                done ? " · Done" : missed ? " · Missed" : ""
                              }`}
                              aria-label={`${habit.title} ${key}`}
                              className="w-3 h-3 rounded-[2.5px] border transition-transform hover:scale-125 cursor-pointer"
                              style={{
                                backgroundColor: done
                                  ? habit.color
                                  : missed
                                    ? "var(--bg-surface-hover)"
                                    : scheduled
                                      ? "var(--bg-canvas)"
                                      : "transparent",
                                borderColor: isToday
                                  ? "var(--accent)"
                                  : done
                                    ? habit.color
                                    : "var(--border-subtle)",
                                opacity: done || missed || scheduled ? 1 : 0.35,
                              }}
                            />
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ================= STATS / LEADERBOARD TABLE MODE ================= */
interface HabitsStatsModeProps {
  habits: Habit[];
  todayKey: string;
  onToggleToday: (habitId: string) => void;
  onOpenDetail: (habitId: string) => void;
}

export const HabitsStatsMode: React.FC<HabitsStatsModeProps> = ({
  habits,
  todayKey,
  onToggleToday,
  onOpenDetail,
}) => {
  const recent7 = useMemo(() => getRecentDateKeys(7), []);
  const recent14 = useMemo(() => getRecentDateKeys(14), []);
  const recent30 = useMemo(() => getRecentDateKeys(30), []);

  const rows = useMemo(
    () =>
      habits.map((habit) => {
        const streak = computeHabitStreak(habit, todayKey);
        const bestStreak = computeHabitLongestStreak(habit, todayKey);
        const adh7 = computeHabitAdherence(habit, recent7).percent;
        const adh30 = computeHabitAdherence(habit, recent30).percent;
        const total = Object.keys(habit.completions).filter(
          (k) => habit.completions[k],
        ).length;
        const doneToday = Boolean(habit.completions[todayKey]);
        return { habit, streak, bestStreak, adh7, adh30, total, doneToday };
      }),
    [habits, todayKey, recent7, recent30],
  );

  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left min-w-[680px]">
          <thead>
            <tr
              className="border-b text-[11px] font-semibold uppercase tracking-wider"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <th className="px-4 py-2.5">Habit</th>
              <th className="px-3 py-2.5">Last 14 Days</th>
              <th className="px-3 py-2.5 text-right">7d %</th>
              <th className="px-3 py-2.5 text-right">30d %</th>
              <th className="px-3 py-2.5 text-right">Streak</th>
              <th className="px-3 py-2.5 text-right">Best</th>
              <th className="px-3 py-2.5 text-right">Total</th>
              <th className="px-4 py-2.5 text-right">Today</th>
            </tr>
          </thead>
          <tbody
            className="divide-y"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {rows.map(({ habit, streak, bestStreak, adh7, adh30, total, doneToday }) => {
              const contrastFg = getContrastTextColor(habit.color);
              return (
                <tr
                  key={habit.id}
                  data-search-target-id={habit.id}
                  className="hover:bg-[var(--bg-surface-subtle)] transition-colors"
                >
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(habit.id)}
                      className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                    >
                      <span
                        className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${habit.color}1c`,
                          color: habit.color,
                        }}
                      >
                        <HabitIcon name={habit.icon} className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{habit.title}</div>
                        <div
                          className="text-[10.5px] font-mono"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {getHabitFrequencyLabel(habit)}
                        </div>
                      </div>
                    </button>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-end gap-[3px] h-5">
                      {recent14.map((key) => {
                        const done = Boolean(habit.completions[key]);
                        const missed = !done && Boolean(habit.missedDates?.[key]);
                        const scheduled = isHabitScheduledOnDay(habit, key);
                        return (
                          <span
                            key={key}
                            title={`${key}${done ? " · Done" : missed ? " · Missed" : ""}`}
                            className="w-1.5 rounded-sm transition-all"
                            style={{
                              height: done ? "18px" : missed ? "8px" : "4px",
                              backgroundColor: done
                                ? habit.color
                                : missed
                                  ? "var(--border-strong)"
                                  : scheduled
                                    ? "var(--bg-surface-hover)"
                                    : "transparent",
                            }}
                          />
                        );
                      })}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-xs font-semibold">
                    {adh7}%
                  </td>
                  <td className="px-3 py-3 text-right">
                    <div className="inline-flex items-center gap-2 justify-end">
                      <div
                        className="w-12 h-1.5 rounded-full overflow-hidden"
                        style={{ backgroundColor: "var(--bg-surface-subtle)" }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${adh30}%`,
                            backgroundColor: habit.color,
                          }}
                        />
                      </div>
                      <span className="font-mono tabular-nums text-xs font-semibold w-8 text-right">
                        {adh30}%
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <span
                      className="inline-flex items-center gap-1 font-mono tabular-nums text-xs font-bold"
                      style={{ color: streak > 0 ? habit.color : "var(--text-muted)" }}
                    >
                      <Flame className="w-3.5 h-3.5" />
                      {streak}d
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <span
                      className="inline-flex items-center gap-1 font-mono tabular-nums text-xs"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <Trophy className="w-3 h-3 opacity-70" />
                      {bestStreak}d
                    </span>
                  </td>
                  <td
                    className="px-3 py-3 text-right font-mono tabular-nums text-xs"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {total}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onToggleToday(habit.id)}
                      className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-opacity"
                      style={{
                        backgroundColor: doneToday
                          ? habit.color
                          : "var(--bg-surface-subtle)",
                        color: doneToday ? contrastFg : "var(--text-primary)",
                      }}
                    >
                      <Check className="w-3 h-3" />
                      <span>{doneToday ? "Done" : "Check"}</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
