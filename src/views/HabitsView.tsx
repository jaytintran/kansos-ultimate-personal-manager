import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  GripVertical,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  Rows3,
  Table2,
  X,
} from "lucide-react";
import { HabitIcon } from "../components/IconLibrary";
import { useWorkspace } from "../context/WorkspaceContext";
import { DetailSheetTarget, Habit } from "../types";
import {
  addDaysToKey,
  computeHabitStreak,
  formatDaySlashMonth,
  getDayAbbrev,
  getTodayKey,
  isHabitScheduledOnDay,
} from "../utils/date";
import { VIEW_PREFERENCE_SYNC_EVENT } from "../utils/viewPreferences";
import {
  consumePendingDomainJump,
  DOMAIN_JUMP_EVENT,
  type DomainJumpPayload,
} from "../lib/crossViewBacklinks";
import { focusAndPulseSearchTarget } from "../lib/searchDomHighlight";

type HabitsViewMode = "matrix" | "cards";
type HabitsRange = "7d" | "14d" | "1m";
type MobileMatrixLayout = "stacked" | "compact";

const VIEW_MODE_KEY = "kanso_habits_view_mode_v1";
const RANGE_KEY = "kanso_habits_range_v1";
const MOBILE_MATRIX_LAYOUT_KEY = "kanso_habits_mobile_matrix_layout_v1";

interface HabitsViewProps {
  onOpenDetail: (target: DetailSheetTarget) => void;
}

function getDateRange(
  range: HabitsRange,
  offsetSteps: number,
  todayKey: string,
): string[] {
  const days = range === "7d" ? 7 : range === "14d" ? 14 : 30;
  const endKey = addDaysToKey(todayKey, offsetSteps * days);
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    keys.push(addDaysToKey(endKey, -i));
  }
  return keys;
}

export const HabitsView: React.FC<HabitsViewProps> = ({ onOpenDetail }) => {
  const {
    workspace,
    toggleHabitCompletion,
    setHabitDayStatus,
    cycleHabitDayStatus,
    reorderHabits,
  } = useWorkspace();
  const todayKey = getTodayKey();

  const [viewMode, setViewMode] = useState<HabitsViewMode>(() => {
    try {
      const saved = localStorage.getItem(
        VIEW_MODE_KEY,
      ) as HabitsViewMode | null;
      return saved === "cards" ? "cards" : "matrix";
    } catch {
      return "matrix";
    }
  });

  const [range, setRange] = useState<HabitsRange>(() => {
    try {
      const saved = localStorage.getItem(RANGE_KEY) as HabitsRange | null;
      return saved === "14d" || saved === "1m" ? saved : "7d";
    } catch {
      return "7d";
    }
  });

  const [mobileMatrixLayout, setMobileMatrixLayout] =
    useState<MobileMatrixLayout>(() => {
      try {
        const saved = localStorage.getItem(
          MOBILE_MATRIX_LAYOUT_KEY,
        ) as MobileMatrixLayout | null;
        return saved === "compact" ? "compact" : "stacked";
      } catch {
        return "stacked";
      }
    });

  const [matrixOffset, setMatrixOffset] = useState(0);
  const [cardOffsets, setCardOffsets] = useState<Record<string, number>>({});

  // Drag & drop state across Matrix rows and Cards
  const activeDragHabitIdRef = useRef<string | null>(null);
  const habitElRefs = useRef<Map<string, HTMLElement>>(new Map());
  const cardsGridRef = useRef<HTMLDivElement>(null);
  const [draggingHabitId, setDraggingHabitId] = useState<string | null>(null);
  const [habitDropTarget, setHabitDropTarget] = useState<{
    habitId: string;
    position: "before" | "after";
  } | null>(null);

  const clearHabitDragState = useCallback(() => {
    activeDragHabitIdRef.current = null;
    setDraggingHabitId(null);
    setHabitDropTarget(null);
  }, []);

  useEffect(() => {
    window.addEventListener("dragend", clearHabitDragState);
    window.addEventListener("drop", clearHabitDragState);
    return () => {
      window.removeEventListener("dragend", clearHabitDragState);
      window.removeEventListener("drop", clearHabitDragState);
    };
  }, [clearHabitDragState]);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_MODE_KEY, viewMode);
    } catch {
      // Ignore
    }
  }, [viewMode]);

  useEffect(() => {
    try {
      localStorage.setItem(RANGE_KEY, range);
    } catch {
      // Ignore
    }
    setMatrixOffset(0);
    setCardOffsets({});
  }, [range]);

  useEffect(() => {
    try {
      localStorage.setItem(MOBILE_MATRIX_LAYOUT_KEY, mobileMatrixLayout);
    } catch {
      // Ignore
    }
  }, [mobileMatrixLayout]);

  useEffect(() => {
    const onSynced = () => {
      try {
        const nextMode = localStorage.getItem(VIEW_MODE_KEY) as HabitsViewMode | null;
        setViewMode(nextMode === "cards" ? "cards" : "matrix");
        const nextRange = localStorage.getItem(RANGE_KEY) as HabitsRange | null;
        setRange(nextRange === "14d" || nextRange === "1m" ? nextRange : "7d");
      } catch {
        // Ignore
      }
    };
    window.addEventListener(VIEW_PREFERENCE_SYNC_EVENT, onSynced);
    return () => {
      window.removeEventListener(VIEW_PREFERENCE_SYNC_EVENT, onSynced);
    };
  }, []);

  useEffect(() => {
    const applyJump = (payload: DomainJumpPayload | null) => {
      if (!payload || payload.viewId !== "habits") return;
      focusAndPulseSearchTarget(payload.sourceId);
    };
    applyJump(consumePendingDomainJump("habits"));
    const onJump = (e: Event) => {
      const detail = (e as CustomEvent<DomainJumpPayload>).detail;
      if (detail?.viewId === "habits") {
        consumePendingDomainJump("habits");
        applyJump(detail);
      }
    };
    window.addEventListener(DOMAIN_JUMP_EVENT, onJump);
    return () => window.removeEventListener(DOMAIN_JUMP_EVENT, onJump);
  }, []);

  const activeHabits = useMemo(() => workspace.habits, [workspace.habits]);

  const isSingleColumnCards = useCallback(() => {
    if (viewMode === "matrix") return true;
    const grid = cardsGridRef.current;
    if (grid) {
      const cols = getComputedStyle(grid)
        .gridTemplateColumns.split(" ")
        .filter(Boolean).length;
      if (cols > 0) return cols === 1;
    }
    return typeof window !== "undefined" ? window.innerWidth < 768 : false;
  }, [viewMode]);

  const resolveHabitTouchDrop = useCallback(
    (
      clientX: number,
      clientY: number,
      activeHabitId: string,
    ): { habitId: string; position: "before" | "after" } | null => {
      const singleCol = viewMode === "matrix" || isSingleColumnCards();
      for (const habit of activeHabits) {
        if (habit.id === activeHabitId) continue;
        const el = habitElRefs.current.get(habit.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          return {
            habitId: habit.id,
            position: singleCol
              ? clientY < rect.top + rect.height / 2
                ? "before"
                : "after"
              : clientX < rect.left + rect.width / 2
                ? "before"
                : "after",
          };
        }
      }
      return null;
    },
    [activeHabits, viewMode, isSingleColumnCards],
  );

  const matrixKeys = useMemo(
    () => getDateRange(range, matrixOffset, todayKey),
    [range, matrixOffset, todayKey],
  );

  const matrixRangeLabel = `${formatDaySlashMonth(matrixKeys[0])} – ${formatDaySlashMonth(
    matrixKeys[matrixKeys.length - 1],
  )}`;

  return (
    <div className="h-full flex-1 min-h-0 flex flex-col overflow-hidden overscroll-none lg:block lg:h-auto lg:overflow-visible">
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-none lg:overflow-visible">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-0 pb-20 space-y-5">
          {/* Header */}
          <header
            className="sticky top-0 z-20 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 pt-4 sm:pt-5 pb-3 border-b bg-[var(--bg-canvas)] flex flex-wrap items-center justify-between gap-3"
            style={{ borderColor: "var(--border-subtle)" }}
          >
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight">
            Habits
          </h1>
          <span
            className="text-xs font-mono tabular-nums shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            {activeHabits.length} active
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Time Range Switcher: 7D / 14D / 1M */}
          <div
            className="inline-flex items-center h-8 p-0.5 rounded-lg border"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {(
              [
                { id: "7d", label: "7D" },
                { id: "14d", label: "14D" },
                { id: "1m", label: "1M" },
              ] as { id: HabitsRange; label: string }[]
            ).map((opt) => {
              const active = range === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRange(opt.id)}
                  className="h-full px-2 rounded-md text-xs tabular-nums font-semibold transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* View Mode Toggle: Matrix vs Cards (available on desktop & mobile) */}
          <div
            className="inline-flex items-center h-8 p-0.5 rounded-lg border"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => setViewMode("matrix")}
              className="h-full px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1"
              style={{
                backgroundColor:
                  viewMode === "matrix" ? "var(--accent-soft)" : "transparent",
                color:
                  viewMode === "matrix" ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Matrix</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className="h-full px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1"
              style={{
                backgroundColor:
                  viewMode === "cards" ? "var(--accent-soft)" : "transparent",
                color:
                  viewMode === "cards" ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Cards</span>
            </button>
          </div>

          {/* New Habit */}
          <button
            type="button"
            onClick={() => onOpenDetail({ mode: "habit" })}
            className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Habit</span>
          </button>
        </div>
      </header>

      {activeHabits.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed py-14 px-4 text-center space-y-2"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <Flame className="w-7 h-7 mx-auto opacity-50" />
          <p className="text-sm font-medium">No habits tracked yet</p>
          <p className="text-xs">
            Create your first habit to build daily consistency and streaks.
          </p>
        </div>
      ) : viewMode === "matrix" ? (
        /* ================= MATRIX VIEW ================= */
        <div
          className="rounded-2xl border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Matrix Week / Range Navigation Bar + Mobile Layout Switcher */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 border-b"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="text-xs font-semibold whitespace-nowrap"
                style={{ color: "var(--text-secondary)" }}
              >
                Consistency Matrix
              </span>

              {/* Mobile-only layout switcher: Stacked Rows vs Compact Matrix */}
              <div
                className="sm:hidden inline-flex items-center h-7 p-0.5 rounded-lg border shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                role="group"
                aria-label="Mobile matrix layout"
              >
                <button
                  type="button"
                  onClick={() => setMobileMatrixLayout("stacked")}
                  aria-pressed={mobileMatrixLayout === "stacked"}
                  className="h-full px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor:
                      mobileMatrixLayout === "stacked"
                        ? "var(--accent-soft)"
                        : "transparent",
                    color:
                      mobileMatrixLayout === "stacked"
                        ? "var(--accent)"
                        : "var(--text-muted)",
                  }}
                >
                  <Rows3 className="w-3 h-3" />
                  <span>Stacked</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMatrixLayout("compact")}
                  aria-pressed={mobileMatrixLayout === "compact"}
                  className="h-full px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor:
                      mobileMatrixLayout === "compact"
                        ? "var(--accent-soft)"
                        : "transparent",
                    color:
                      mobileMatrixLayout === "compact"
                        ? "var(--accent)"
                        : "var(--text-muted)",
                  }}
                >
                  <Table2 className="w-3 h-3" />
                  <span>Compact</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMatrixOffset((o) => o - 1)}
                className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                aria-label="Previous period"
              >
                <ChevronLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setMatrixOffset(0)}
                className="h-9 sm:h-7 px-2.5 rounded-lg border text-xs font-mono tabular-nums font-medium whitespace-nowrap"
                style={{
                  backgroundColor:
                    matrixOffset === 0
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                  borderColor:
                    matrixOffset === 0
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  color:
                    matrixOffset === 0
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
                title="Jump to current period"
              >
                {matrixRangeLabel}
              </button>
              <button
                type="button"
                disabled={matrixOffset >= 0}
                onClick={() => setMatrixOffset((o) => Math.min(0, o + 1))}
                className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg border disabled:opacity-35"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                aria-label="Next period"
              >
                <ChevronRight className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>

          {/* MOBILE OPTION A: STACKED ROWS (Zero horizontal cutoff) */}
          {mobileMatrixLayout === "stacked" && (
            <div
              className="sm:hidden divide-y"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {activeHabits.map((habit) => {
                const streak = computeHabitStreak(habit, todayKey);
                const isBeingDragged = draggingHabitId === habit.id;
                const isDropTarget = habitDropTarget?.habitId === habit.id;
                const rowShadow = isDropTarget
                  ? habitDropTarget.position === "before"
                    ? "inset 0 2.5px 0 var(--accent)"
                    : "inset 0 -2.5px 0 var(--accent)"
                  : undefined;

                return (
                  <div
                    key={habit.id}
                    data-search-target-id={habit.id}
                    ref={(el) => {
                      if (el) habitElRefs.current.set(habit.id, el);
                      else habitElRefs.current.delete(habit.id);
                    }}
                    className={`px-3.5 py-3 space-y-2.5 transition-colors ${
                      isBeingDragged
                        ? "opacity-45 bg-[var(--accent-soft)]"
                        : ""
                    }`}
                    style={{ boxShadow: rowShadow }}
                  >
                    {/* Top Line: Drag handle + Icon + Full Title + Streak + Edit */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <div
                          role="button"
                          tabIndex={0}
                          aria-label={`Reorder ${habit.title}`}
                          title="Drag to reorder"
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => {
                            if (e.pointerType === "mouse") return;
                            if (activeHabits.length <= 1) return;
                            e.stopPropagation();
                            e.currentTarget.setPointerCapture(e.pointerId);
                            activeDragHabitIdRef.current = habit.id;
                            setDraggingHabitId(habit.id);
                            setHabitDropTarget(null);
                          }}
                          onPointerMove={(e) => {
                            if (
                              e.pointerType === "mouse" ||
                              draggingHabitId !== habit.id
                            ) {
                              return;
                            }
                            setHabitDropTarget(
                              resolveHabitTouchDrop(
                                e.clientX,
                                e.clientY,
                                habit.id,
                              ),
                            );
                          }}
                          onPointerUp={(e) => {
                            if (e.pointerType === "mouse") return;
                            e.stopPropagation();
                            if (draggingHabitId === habit.id) {
                              const resolved =
                                resolveHabitTouchDrop(
                                  e.clientX,
                                  e.clientY,
                                  habit.id,
                                ) ?? habitDropTarget;
                              clearHabitDragState();
                              if (resolved && resolved.habitId !== habit.id) {
                                reorderHabits(
                                  habit.id,
                                  resolved.habitId,
                                  resolved.position,
                                );
                              }
                            } else {
                              clearHabitDragState();
                            }
                          }}
                          onPointerCancel={clearHabitDragState}
                          className="touch-none select-none w-6 h-8 -ml-1.5 flex items-center justify-center rounded-md text-[var(--text-muted)] active:text-[var(--accent)] cursor-grab shrink-0"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            onOpenDetail({ mode: "habit", id: habit.id })
                          }
                          className="flex items-center gap-2 min-w-0 flex-1 text-left"
                        >
                          <span
                            className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: `${habit.color}1c`,
                              color: habit.color,
                            }}
                          >
                            <HabitIcon
                              name={habit.icon}
                              className="w-3.5 h-3.5"
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-semibold leading-snug break-words">
                              {habit.title}
                            </div>
                            {habit.purpose && (
                              <div
                                className="text-[11px] truncate"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {habit.purpose}
                              </div>
                            )}
                          </div>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className="inline-flex items-center gap-0.5 font-mono tabular-nums text-xs font-bold"
                          style={{
                            color:
                              streak > 0 ? habit.color : "var(--text-muted)",
                          }}
                        >
                          <Flame className="w-3.5 h-3.5" />
                          <span>{streak}d</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenDetail({ mode: "habit", id: habit.id })
                          }
                          className="h-9 w-9 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)]"
                          style={{ color: "var(--text-muted)" }}
                          aria-label={`Edit ${habit.title}`}
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Bottom Line: Full-Width Ergonomic Day Grid */}
                    <div
                      className={`grid ${
                        range === "1m"
                          ? "grid-cols-10 gap-1"
                          : "grid-cols-7 gap-1.5"
                      }`}
                    >
                      {matrixKeys.map((key) => {
                        const done = Boolean(habit.completions[key]);
                        const missed = !done && Boolean(habit.missedDates?.[key]);
                        const isToday = key === todayKey;
                        const scheduled = isHabitScheduledOnDay(habit, key);
                        const statusLabel = done
                          ? "Done"
                          : missed
                            ? "Missed"
                            : "Not logged";

                        return (
                          <div
                            key={key}
                            className="flex flex-col items-center gap-0.5 min-w-0"
                          >
                            {range === "7d" && (
                              <span
                                className="text-[9.5px] font-mono tabular-nums leading-tight"
                                style={{
                                  color: isToday
                                    ? "var(--accent)"
                                    : "var(--text-muted)",
                                  fontWeight: isToday ? 700 : 500,
                                }}
                              >
                                {getDayAbbrev(key).slice(0, 2)} {key.slice(-2)}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => cycleHabitDayStatus(habit.id, key)}
                              title={`${habit.title} · ${key} · ${statusLabel} (tap to cycle)`}
                              aria-label={`${habit.title} ${key}: ${statusLabel}`}
                              className={`w-full ${
                                range === "1m" ? "h-8 rounded-md" : "h-9 rounded-lg"
                              } border flex items-center justify-center transition-transform active:scale-90`}
                              style={{
                                backgroundColor: done
                                  ? habit.color
                                  : missed
                                    ? "var(--bg-surface-subtle)"
                                    : isToday
                                      ? "var(--accent-soft)"
                                      : scheduled
                                        ? "var(--bg-canvas)"
                                        : "transparent",
                                borderColor: done
                                  ? habit.color
                                  : isToday
                                    ? "var(--accent)"
                                    : "var(--border-subtle)",
                                opacity: done || missed || scheduled ? 1 : 0.45,
                              }}
                            >
                              {done ? (
                                <Check className="w-3.5 h-3.5 text-white stroke-[2.75]" />
                              ) : missed ? (
                                <X
                                  className="w-3.5 h-3.5 stroke-[2.25]"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              ) : range !== "7d" ? (
                                <span
                                  className="text-[10px] font-mono tabular-nums"
                                  style={{
                                    color: isToday
                                      ? "var(--accent)"
                                      : "var(--text-muted)",
                                  }}
                                >
                                  {key.slice(-2)}
                                </span>
                              ) : null}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* MOBILE OPTION B: COMPACT STICKY MATRIX (Narrow 112px Habit Column) */}
          {mobileMatrixLayout === "compact" && (
            <div className="sm:hidden overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr
                    className="border-b"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <th
                      className="sticky left-0 z-10 w-[112px] min-w-[112px] max-w-[112px] px-2 py-2 text-[11px] font-semibold border-r"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      Habit
                    </th>
                    {matrixKeys.map((key) => {
                      const isToday = key === todayKey;
                      return (
                        <th
                          key={key}
                          className="px-0.5 py-2 text-center font-mono tabular-nums min-w-[34px]"
                          style={{
                            backgroundColor: isToday
                              ? "var(--accent-soft)"
                              : "transparent",
                            color: isToday
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        >
                          <div className="text-[9px] uppercase leading-tight">
                            {getDayAbbrev(key).slice(0, 2)}
                          </div>
                          <div className="text-[10px] font-bold leading-tight">
                            {key.slice(-2)}
                          </div>
                        </th>
                      );
                    })}
                    <th
                      className="px-2 py-2 text-right text-[11px] font-semibold whitespace-nowrap"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Streak
                    </th>
                  </tr>
                </thead>
                <tbody
                  className="divide-y"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  {activeHabits.map((habit) => {
                    const streak = computeHabitStreak(habit, todayKey);
                    const isBeingDragged = draggingHabitId === habit.id;
                    const isDropTarget = habitDropTarget?.habitId === habit.id;
                    const rowShadow = isDropTarget
                      ? habitDropTarget.position === "before"
                        ? "inset 0 2.5px 0 var(--accent)"
                        : "inset 0 -2.5px 0 var(--accent)"
                      : undefined;

                    return (
                      <tr
                        key={habit.id}
                        data-search-target-id={habit.id}
                        ref={(el) => {
                          if (el) habitElRefs.current.set(habit.id, el);
                          else habitElRefs.current.delete(habit.id);
                        }}
                        className={
                          isBeingDragged
                            ? "opacity-45 bg-[var(--accent-soft)]"
                            : ""
                        }
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <td
                          className="sticky left-0 z-10 w-[112px] min-w-[112px] max-w-[112px] px-1.5 py-2 border-r"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            boxShadow: rowShadow,
                          }}
                        >
                          <div className="flex items-center gap-1 min-w-0">
                            <div
                              role="button"
                              tabIndex={0}
                              aria-label={`Reorder ${habit.title}`}
                              onClick={(e) => e.stopPropagation()}
                              onPointerDown={(e) => {
                                if (e.pointerType === "mouse") return;
                                if (activeHabits.length <= 1) return;
                                e.stopPropagation();
                                e.currentTarget.setPointerCapture(e.pointerId);
                                activeDragHabitIdRef.current = habit.id;
                                setDraggingHabitId(habit.id);
                                setHabitDropTarget(null);
                              }}
                              onPointerMove={(e) => {
                                if (
                                  e.pointerType === "mouse" ||
                                  draggingHabitId !== habit.id
                                ) {
                                  return;
                                }
                                setHabitDropTarget(
                                  resolveHabitTouchDrop(
                                    e.clientX,
                                    e.clientY,
                                    habit.id,
                                  ),
                                );
                              }}
                              onPointerUp={(e) => {
                                if (e.pointerType === "mouse") return;
                                e.stopPropagation();
                                if (draggingHabitId === habit.id) {
                                  const resolved =
                                    resolveHabitTouchDrop(
                                      e.clientX,
                                      e.clientY,
                                      habit.id,
                                    ) ?? habitDropTarget;
                                  clearHabitDragState();
                                  if (
                                    resolved &&
                                    resolved.habitId !== habit.id
                                  ) {
                                    reorderHabits(
                                      habit.id,
                                      resolved.habitId,
                                      resolved.position,
                                    );
                                  }
                                } else {
                                  clearHabitDragState();
                                }
                              }}
                              onPointerCancel={clearHabitDragState}
                              className="touch-none select-none w-4 h-7 flex items-center justify-center text-[var(--text-muted)] shrink-0"
                            >
                              <GripVertical className="w-3 h-3" />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenDetail({ mode: "habit", id: habit.id })
                              }
                              className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
                            >
                              <span
                                className="h-6 w-6 rounded-md flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: `${habit.color}1c`,
                                  color: habit.color,
                                }}
                              >
                                <HabitIcon
                                  name={habit.icon}
                                  className="w-3 h-3"
                                />
                              </span>
                              <span className="text-[11px] font-semibold leading-tight line-clamp-2 break-words">
                                {habit.title}
                              </span>
                            </button>
                          </div>
                        </td>

                        {matrixKeys.map((key) => {
                          const done = Boolean(habit.completions[key]);
                          const missed =
                            !done && Boolean(habit.missedDates?.[key]);
                          const isToday = key === todayKey;
                          const scheduled = isHabitScheduledOnDay(habit, key);
                          const statusLabel = done
                            ? "Done"
                            : missed
                              ? "Missed"
                              : "Not logged";
                          return (
                            <td
                              key={key}
                              className="p-0.5 text-center"
                              style={{
                                backgroundColor: isToday
                                  ? "var(--accent-soft)"
                                  : "transparent",
                                boxShadow: rowShadow,
                              }}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  cycleHabitDayStatus(habit.id, key)
                                }
                                aria-label={`${habit.title} ${key}: ${statusLabel}`}
                                className="mx-auto w-9 h-9 rounded-lg border flex items-center justify-center transition-transform active:scale-90"
                                style={{
                                  backgroundColor: done
                                    ? habit.color
                                    : missed
                                      ? "var(--bg-surface-subtle)"
                                      : scheduled
                                        ? "var(--bg-canvas)"
                                        : "transparent",
                                  borderColor: done
                                    ? habit.color
                                    : isToday
                                      ? "var(--accent)"
                                      : "var(--border-subtle)",
                                  opacity:
                                    done || missed || scheduled ? 1 : 0.4,
                                }}
                              >
                                {done ? (
                                  <Check className="w-3.5 h-3.5 text-white stroke-[2.75]" />
                                ) : missed ? (
                                  <X
                                    className="w-3.5 h-3.5 stroke-[2.25]"
                                    style={{ color: "var(--text-muted)" }}
                                  />
                                ) : null}
                              </button>
                            </td>
                          );
                        })}

                        <td
                          className="px-2 py-2 text-right whitespace-nowrap"
                          style={{ boxShadow: rowShadow }}
                        >
                          <span
                            className="inline-flex items-center gap-0.5 font-mono tabular-nums text-[11px] font-bold"
                            style={{
                              color:
                                streak > 0 ? habit.color : "var(--text-muted)",
                            }}
                          >
                            <Flame className="w-3 h-3" />
                            <span>{streak}d</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* DESKTOP MATRIX TABLE */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr
                  className="border-b"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <th
                    className="sticky left-0 z-10 px-4 py-3 text-xs font-semibold min-w-[180px]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-muted)",
                    }}
                  >
                    Habit
                  </th>
                  {matrixKeys.map((key) => {
                    const isToday = key === todayKey;
                    return (
                      <th
                        key={key}
                        className="px-1 py-2.5 text-center font-mono tabular-nums min-w-[38px]"
                        style={{
                          backgroundColor: isToday
                            ? "var(--accent-soft)"
                            : "transparent",
                          color: isToday
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      >
                        <div className="text-[10px] uppercase">
                          {getDayAbbrev(key).slice(0, 2)}
                        </div>
                        <div className="text-[11px] font-bold">
                          {key.slice(-2)}
                        </div>
                      </th>
                    );
                  })}
                  <th
                    className="px-3 py-3 text-right text-xs font-semibold whitespace-nowrap"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Streak
                  </th>
                </tr>
              </thead>
              <tbody
                className="divide-y"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {activeHabits.map((habit) => {
                  const streak = computeHabitStreak(habit, todayKey);
                  const isBeingDragged = draggingHabitId === habit.id;
                  const isDropTarget = habitDropTarget?.habitId === habit.id;
                  const rowShadow = isDropTarget
                    ? habitDropTarget.position === "before"
                      ? "inset 0 2.5px 0 var(--accent)"
                      : "inset 0 -2.5px 0 var(--accent)"
                    : undefined;

                  return (
                    <tr
                      key={habit.id}
                      data-search-target-id={habit.id}
                      ref={(el) => {
                        if (el) habitElRefs.current.set(habit.id, el);
                        else habitElRefs.current.delete(habit.id);
                      }}
                      draggable={activeHabits.length > 1}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          "application/x-kanso-habit-id",
                          habit.id,
                        );
                        e.dataTransfer.effectAllowed = "move";
                        activeDragHabitIdRef.current = habit.id;
                        setDraggingHabitId(habit.id);
                      }}
                      onDragEnd={clearHabitDragState}
                      onDragOver={(e) => {
                        if (
                          !e.dataTransfer.types.includes(
                            "application/x-kanso-habit-id",
                          )
                        ) {
                          return;
                        }
                        if (activeDragHabitIdRef.current === habit.id) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        const rect = e.currentTarget.getBoundingClientRect();
                        const position: "before" | "after" =
                          e.clientY < rect.top + rect.height / 2
                            ? "before"
                            : "after";
                        setHabitDropTarget((prev) =>
                          prev?.habitId === habit.id &&
                          prev.position === position
                            ? prev
                            : { habitId: habit.id, position },
                        );
                      }}
                      onDragLeave={(e) => {
                        if (
                          !e.currentTarget.contains(e.relatedTarget as Node)
                        ) {
                          setHabitDropTarget((prev) =>
                            prev?.habitId === habit.id ? null : prev,
                          );
                        }
                      }}
                      onDrop={(e) => {
                        if (
                          !e.dataTransfer.types.includes(
                            "application/x-kanso-habit-id",
                          )
                        ) {
                          return;
                        }
                        const draggedId =
                          e.dataTransfer.getData(
                            "application/x-kanso-habit-id",
                          ) || activeDragHabitIdRef.current;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const position: "before" | "after" =
                          e.clientY < rect.top + rect.height / 2
                            ? "before"
                            : "after";
                        clearHabitDragState();
                        if (!draggedId || draggedId === habit.id) return;
                        e.preventDefault();
                        reorderHabits(draggedId, habit.id, position);
                      }}
                      className={`group hover:bg-[var(--bg-surface-subtle)] transition-colors ${
                        isBeingDragged
                          ? "opacity-45 bg-[var(--accent-soft)]"
                          : ""
                      }`}
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      {/* Sticky Habit Name Column */}
                      <td
                        className="sticky left-0 z-10 px-4 py-2.5"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          boxShadow: rowShadow,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div
                              role="button"
                              tabIndex={0}
                              aria-label={`Reorder ${habit.title}`}
                              title="Drag to reorder"
                              onClick={(e) => e.stopPropagation()}
                              onPointerDown={(e) => {
                                if (e.pointerType === "mouse") return;
                                if (activeHabits.length <= 1) return;
                                e.stopPropagation();
                                e.currentTarget.setPointerCapture(e.pointerId);
                                activeDragHabitIdRef.current = habit.id;
                                setDraggingHabitId(habit.id);
                                setHabitDropTarget(null);
                              }}
                              onPointerMove={(e) => {
                                if (
                                  e.pointerType === "mouse" ||
                                  draggingHabitId !== habit.id
                                ) {
                                  return;
                                }
                                setHabitDropTarget(
                                  resolveHabitTouchDrop(
                                    e.clientX,
                                    e.clientY,
                                    habit.id,
                                  ),
                                );
                              }}
                              onPointerUp={(e) => {
                                if (e.pointerType === "mouse") return;
                                e.stopPropagation();
                                if (draggingHabitId === habit.id) {
                                  const resolved =
                                    resolveHabitTouchDrop(
                                      e.clientX,
                                      e.clientY,
                                      habit.id,
                                    ) ?? habitDropTarget;
                                  clearHabitDragState();
                                  if (
                                    resolved &&
                                    resolved.habitId !== habit.id
                                  ) {
                                    reorderHabits(
                                      habit.id,
                                      resolved.habitId,
                                      resolved.position,
                                    );
                                  }
                                } else {
                                  clearHabitDragState();
                                }
                              }}
                              onPointerCancel={clearHabitDragState}
                              className="touch-none select-none w-6 h-7 -ml-2 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] active:text-[var(--accent)] cursor-grab active:cursor-grabbing shrink-0"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                onOpenDetail({ mode: "habit", id: habit.id })
                              }
                              className="flex items-center gap-2.5 min-w-0 text-left hover:underline"
                            >
                              <span
                                className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: `${habit.color}1c`,
                                  color: habit.color,
                                }}
                              >
                                <HabitIcon
                                  name={habit.icon}
                                  className="w-3.5 h-3.5"
                                />
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs sm:text-sm font-semibold truncate">
                                  {habit.title}
                                </div>
                                {habit.purpose && (
                                  <div
                                    className="text-[11px] truncate max-w-[160px]"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {habit.purpose}
                                  </div>
                                )}
                              </div>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              onOpenDetail({ mode: "habit", id: habit.id })
                            }
                            className="h-7 w-7 flex items-center justify-center rounded-md sm:opacity-0 sm:group-hover:opacity-100 shrink-0"
                            style={{ color: "var(--text-muted)" }}
                            aria-label={`Edit ${habit.title}`}
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </div>
                      </td>

                      {/* Day Cells */}
                      {matrixKeys.map((key) => {
                        const done = Boolean(habit.completions[key]);
                        const missed = !done && Boolean(habit.missedDates?.[key]);
                        const isToday = key === todayKey;
                        const scheduled = isHabitScheduledOnDay(habit, key);
                        const statusLabel = done
                          ? "Done"
                          : missed
                            ? "Missed"
                            : "Not logged";
                        return (
                          <td
                            key={key}
                            className="p-1 text-center"
                            style={{
                              backgroundColor: isToday
                                ? "var(--accent-soft)"
                                : "transparent",
                              boxShadow: rowShadow,
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => cycleHabitDayStatus(habit.id, key)}
                              title={`${habit.title} · ${key} · ${statusLabel} (click to cycle)`}
                              aria-label={`${habit.title} ${key}: ${statusLabel}`}
                              className="mx-auto w-7 h-7 rounded-lg border flex items-center justify-center transition-transform active:scale-90"
                              style={{
                                backgroundColor: done
                                  ? habit.color
                                  : missed
                                    ? "var(--bg-surface-subtle)"
                                    : scheduled
                                      ? "var(--bg-canvas)"
                                      : "transparent",
                                borderColor: done
                                  ? habit.color
                                  : isToday
                                    ? "var(--accent)"
                                    : "var(--border-subtle)",
                                opacity: done || missed || scheduled ? 1 : 0.4,
                              }}
                            >
                              {done ? (
                                <Check className="w-3.5 h-3.5 text-white stroke-[2.75]" />
                              ) : missed ? (
                                <X
                                  className="w-3.5 h-3.5 stroke-[2.25]"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              ) : null}
                            </button>
                          </td>
                        );
                      })}

                      {/* Flame Streak Column */}
                      <td
                        className="px-3 py-2.5 text-right whitespace-nowrap"
                        style={{ boxShadow: rowShadow }}
                      >
                        <span
                          className="inline-flex items-center gap-1 font-mono tabular-nums text-xs font-bold"
                          style={{
                            color:
                              streak > 0 ? habit.color : "var(--text-muted)",
                          }}
                        >
                          <Flame className="w-3.5 h-3.5" />
                          <span>{streak}d</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ================= CARDS VIEW ================= */
        <div
          ref={cardsGridRef}
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {activeHabits.map((habit) => {
            const offset = cardOffsets[habit.id] ?? 0;
            const keys = getDateRange(range, offset, todayKey);
            const streak = computeHabitStreak(habit, todayKey);
            const doneToday = Boolean(habit.completions[todayKey]);
            const missedToday = !doneToday && Boolean(habit.missedDates?.[todayKey]);
            const rangeLabel = `${formatDaySlashMonth(keys[0])} – ${formatDaySlashMonth(
              keys[keys.length - 1],
            )}`;
            const isBeingDragged = draggingHabitId === habit.id;
            const isDropTarget = habitDropTarget?.habitId === habit.id;
            const singleCol = isSingleColumnCards();

            return (
              <article
                key={habit.id}
                data-search-target-id={habit.id}
                ref={(el) => {
                  if (el) habitElRefs.current.set(habit.id, el);
                  else habitElRefs.current.delete(habit.id);
                }}
                draggable={activeHabits.length > 1}
                onDragStart={(e) => {
                  e.dataTransfer.setData(
                    "application/x-kanso-habit-id",
                    habit.id,
                  );
                  e.dataTransfer.effectAllowed = "move";
                  activeDragHabitIdRef.current = habit.id;
                  setDraggingHabitId(habit.id);
                }}
                onDragEnd={clearHabitDragState}
                onDragOver={(e) => {
                  if (
                    !e.dataTransfer.types.includes(
                      "application/x-kanso-habit-id",
                    )
                  ) {
                    return;
                  }
                  if (activeDragHabitIdRef.current === habit.id) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  const rect = e.currentTarget.getBoundingClientRect();
                  const position: "before" | "after" = singleCol
                    ? e.clientY < rect.top + rect.height / 2
                      ? "before"
                      : "after"
                    : e.clientX < rect.left + rect.width / 2
                      ? "before"
                      : "after";
                  setHabitDropTarget((prev) =>
                    prev?.habitId === habit.id && prev.position === position
                      ? prev
                      : { habitId: habit.id, position },
                  );
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setHabitDropTarget((prev) =>
                      prev?.habitId === habit.id ? null : prev,
                    );
                  }
                }}
                onDrop={(e) => {
                  if (
                    !e.dataTransfer.types.includes(
                      "application/x-kanso-habit-id",
                    )
                  ) {
                    return;
                  }
                  const draggedId =
                    e.dataTransfer.getData("application/x-kanso-habit-id") ||
                    activeDragHabitIdRef.current;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const position: "before" | "after" = singleCol
                    ? e.clientY < rect.top + rect.height / 2
                      ? "before"
                      : "after"
                    : e.clientX < rect.left + rect.width / 2
                      ? "before"
                      : "after";
                  clearHabitDragState();
                  if (!draggedId || draggedId === habit.id) return;
                  e.preventDefault();
                  reorderHabits(draggedId, habit.id, position);
                }}
                className={`relative rounded-xl sm:rounded-2xl border p-3 sm:p-4 space-y-3 sm:space-y-4 flex flex-col justify-between transition-all duration-150 ${
                  activeHabits.length > 1
                    ? "cursor-grab active:cursor-grabbing"
                    : ""
                } ${isBeingDragged ? "opacity-45 scale-[0.98]" : ""} ${
                  isDropTarget
                    ? "ring-1 ring-[var(--accent)]/60 ring-offset-1 ring-offset-[var(--bg-canvas)]"
                    : ""
                }`}
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: isDropTarget
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                }}
              >
                {/* Insertion line indicator when reordering */}
                {isDropTarget && (
                  <div
                    aria-hidden="true"
                    className={
                      singleCol
                        ? `pointer-events-none absolute inset-x-2 h-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
                            habitDropTarget.position === "before"
                              ? "-top-1.5"
                              : "-bottom-1.5"
                          }`
                        : `pointer-events-none absolute top-1.5 bottom-1.5 w-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
                            habitDropTarget.position === "before"
                              ? "-left-1.5"
                              : "-right-1.5"
                          }`
                    }
                  />
                )}

                {/* Card Header */}
                <div className="flex items-start justify-between gap-2 sm:gap-3">
                  <div className="flex items-start gap-1.5 min-w-0 flex-1">
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={`Reorder ${habit.title}`}
                      title="Drag to reorder"
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => {
                        if (e.pointerType === "mouse") return;
                        if (activeHabits.length <= 1) return;
                        e.stopPropagation();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        activeDragHabitIdRef.current = habit.id;
                        setDraggingHabitId(habit.id);
                        setHabitDropTarget(null);
                      }}
                      onPointerMove={(e) => {
                        if (
                          e.pointerType === "mouse" ||
                          draggingHabitId !== habit.id
                        ) {
                          return;
                        }
                        setHabitDropTarget(
                          resolveHabitTouchDrop(e.clientX, e.clientY, habit.id),
                        );
                      }}
                      onPointerUp={(e) => {
                        if (e.pointerType === "mouse") return;
                        e.stopPropagation();
                        if (draggingHabitId === habit.id) {
                          const resolved =
                            resolveHabitTouchDrop(
                              e.clientX,
                              e.clientY,
                              habit.id,
                            ) ?? habitDropTarget;
                          clearHabitDragState();
                          if (resolved && resolved.habitId !== habit.id) {
                            reorderHabits(
                              habit.id,
                              resolved.habitId,
                              resolved.position,
                            );
                          }
                        } else {
                          clearHabitDragState();
                        }
                      }}
                      onPointerCancel={clearHabitDragState}
                      className="touch-none select-none w-6 h-7 sm:h-9 -ml-1.5 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] active:text-[var(--accent)] cursor-grab active:cursor-grabbing shrink-0"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenDetail({ mode: "habit", id: habit.id })
                      }
                      className="flex items-center gap-2 sm:gap-2.5 min-w-0 text-left hover:underline"
                    >
                      <span
                        className="h-7 w-7 sm:h-9 sm:w-9 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${habit.color}1c`,
                          color: habit.color,
                        }}
                      >
                        <HabitIcon
                          name={habit.icon}
                          className="w-3.5 h-3.5 sm:w-4.5 sm:h-4.5"
                        />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-sm font-medium leading-snug sm:font-display sm:text-base sm:font-bold sm:leading-normal truncate">
                          {habit.title}
                        </h2>
                        {habit.purpose && (
                          <p
                            className="text-[11px] sm:text-xs truncate"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {habit.purpose}
                          </p>
                        )}
                      </div>
                    </button>
                  </div>

                  {/* Top-Right Streak Counter */}
                  <span
                    className="inline-flex items-center gap-0.5 sm:gap-1 font-mono tabular-nums text-[11px] sm:text-xs font-semibold sm:font-bold shrink-0 mt-0.5 sm:mt-0"
                    style={{
                      color: streak > 0 ? habit.color : "var(--text-muted)",
                    }}
                  >
                    <Flame className="w-3 h-3 sm:w-4 sm:h-4" />
                    <span>{streak}d</span>
                  </span>
                </div>

                {/* Independent Per-Card Range Grid */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {rangeLabel}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCardOffsets((prev) => ({
                            ...prev,
                            [habit.id]: offset - 1,
                          }))
                        }
                        className="h-6 w-6 flex items-center justify-center rounded-md border"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                        aria-label="Previous range"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={offset >= 0}
                        onClick={() =>
                          setCardOffsets((prev) => ({
                            ...prev,
                            [habit.id]: Math.min(0, offset + 1),
                          }))
                        }
                        className="h-6 w-6 flex items-center justify-center rounded-md border disabled:opacity-35"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                        aria-label="Next range"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div
                    className={`grid gap-1.5 ${
                      range === "7d"
                        ? "grid-cols-7"
                        : range === "14d"
                          ? "grid-cols-7"
                          : "grid-cols-10"
                    }`}
                  >
                    {keys.map((key) => {
                      const done = Boolean(habit.completions[key]);
                      const missed = !done && Boolean(habit.missedDates?.[key]);
                      const isToday = key === todayKey;
                      const statusLabel = done
                        ? "Done"
                        : missed
                          ? "Missed"
                          : "Not logged";
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => cycleHabitDayStatus(habit.id, key)}
                          title={`${getDayAbbrev(key)} ${key} · ${statusLabel} (click to cycle)`}
                          aria-label={`${habit.title} ${key}: ${statusLabel}`}
                          className="h-8 sm:h-9 rounded-lg border flex flex-col items-center justify-center text-[10px] font-mono tabular-nums transition-colors"
                          style={{
                            backgroundColor: done
                              ? habit.color
                              : missed
                                ? "var(--bg-surface-subtle)"
                                : "var(--bg-canvas)",
                            borderColor: done
                              ? habit.color
                              : isToday
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                            color: done ? "#fff" : "var(--text-muted)",
                          }}
                        >
                          {done ? (
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          ) : missed ? (
                            <X className="w-3.5 h-3.5 stroke-[2.25]" />
                          ) : (
                            <span>{key.slice(-2)}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom-Right Dismiss + Check Today / Done Today Buttons */}
                <div
                  className="flex items-center justify-between gap-2 pt-1.5 sm:pt-2 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span
                    className="text-[11px] capitalize truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {habit.frequencyType}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setHabitDayStatus(
                          habit.id,
                          todayKey,
                          missedToday ? "empty" : "missed",
                        )
                      }
                      aria-pressed={missedToday}
                      title={
                        missedToday
                          ? "Clear missed status for today"
                          : "Dismiss today as missed (pauses streak)"
                      }
                      className="h-7 sm:h-8 px-2.5 rounded-lg sm:rounded-xl border text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: missedToday
                          ? "var(--bg-surface-subtle)"
                          : "transparent",
                        borderColor: missedToday
                          ? "var(--border-strong)"
                          : "var(--border-subtle)",
                        color: missedToday
                          ? "var(--text-primary)"
                          : "var(--text-muted)",
                      }}
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{missedToday ? "Dismissed" : "Dismiss"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleHabitCompletion(habit.id, todayKey)}
                      className="h-7 sm:h-8 px-2.5 sm:px-3 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: doneToday
                          ? habit.color
                          : "var(--bg-surface-subtle)",
                        color: doneToday ? "#fff" : "var(--text-primary)",
                      }}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{doneToday ? "Done Today" : "Check Today"}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
        </div>
      </div>
    </div>
  );
};
