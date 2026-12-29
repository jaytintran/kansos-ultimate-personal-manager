import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MobileNavDrawerTrigger } from "../components/MobileNavContext";
import {
  Archive,
  BarChart3,
  CalendarRange,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Flame,
  GripVertical,
  LayoutGrid,
  Link2,
  MoreHorizontal,
  Pause,
  Plus,
  Rows3,
  Search,
  SlidersHorizontal,
  Sun,
  Sunrise,
  Sunset,
  Table2,
  Trophy,
  Unlink2,
  X,
} from "lucide-react";
import { HabitIcon } from "../components/IconLibrary";
import { BottomSheet } from "../components/ui/BottomSheet";
import { CreateHabitModal } from "../components/habits/CreateHabitModal";
import {
  HabitsHeatmapMode,
  HabitsStatsMode,
  HabitsTodayMode,
} from "../components/habits/HabitsExtraModes";
import { useWorkspace } from "../context/WorkspaceContext";
import { DetailSheetTarget, Habit, HabitTimeOfDay } from "../types";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import { getContrastTextColor } from "../utils/color";
import {
  addDaysToKey,
  computeHabitAdherence,
  computeHabitLongestStreak,
  computeHabitStreak,
  formatDaySlashMonth,
  getDayAbbrev,
  getHabitFrequencyLabel,
  getHabitStatus,
  getHabitTimeOfDay,
  getHabitWeekProgress,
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

type HabitsViewMode = "cards" | "today" | "matrix" | "heatmap" | "stats";
type HabitsRange = "7d" | "14d" | "1m";
type MobileMatrixLayout = "stacked" | "compact";
type HabitFilterChip = "all" | "scheduled" | "incomplete" | "completed" | "archived";
type HabitSortMode = "manual" | "streak" | "adherence" | "name";

const VIEW_MODE_KEY = "kanso_habits_view_mode_v1";
const RANGE_KEY = "kanso_habits_range_v1";
const MOBILE_MATRIX_LAYOUT_KEY = "kanso_habits_mobile_matrix_layout_v1";
const GROUP_BY_ROUTINE_KEY = "kanso_habits_group_routine_v1";
const SYNC_CARDS_OFFSET_KEY = "kanso_habits_sync_cards_offset_v1";

const VALID_MODES: HabitsViewMode[] = ["cards", "today", "matrix", "heatmap", "stats"];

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

interface HabitsViewProps {
  onOpenDetail: (target: DetailSheetTarget) => void;
}

function parseSavedViewMode(raw: string | null): HabitsViewMode {
  if (raw && VALID_MODES.includes(raw as HabitsViewMode)) {
    return raw as HabitsViewMode;
  }
  return "cards";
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
      return parseSavedViewMode(localStorage.getItem(VIEW_MODE_KEY));
    } catch {
      return "cards";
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

  const [groupByRoutine, setGroupByRoutine] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GROUP_BY_ROUTINE_KEY) === "1";
    } catch {
      return false;
    }
  });

  const [syncCardOffsets, setSyncCardOffsets] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SYNC_CARDS_OFFSET_KEY) === "1";
    } catch {
      return false;
    }
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [filterChip, setFilterChip] = useState<HabitFilterChip>("all");
  const [sortMode, setSortMode] = useState<HabitSortMode>("manual");
  const [searchQuery, setSearchQuery] = useState("");
  const [matrixOffset, setMatrixOffset] = useState(0);
  const [cardOffsets, setCardOffsets] = useState<Record<string, number>>({});
  const [sharedCardOffset, setSharedCardOffset] = useState(0);
  const [hoveredColKey, setHoveredColKey] = useState<string | null>(null);
  const [hoveredRowId, setHoveredRowId] = useState<string | null>(null);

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

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 767px)").matches
      : false,
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const [mobileDisplayOpen, setMobileDisplayOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLDivElement | null>(null);

  useBackHandler(mobileDisplayOpen && isMobile, BACK_PRIORITY.SHEET, () => {
    setMobileDisplayOpen(false);
  });
  useBackHandler(
    filtersOpen,
    isMobile ? BACK_PRIORITY.SHEET : BACK_PRIORITY.POPOVER,
    () => {
      setFiltersOpen(false);
    },
  );

  useEffect(() => {
    if (!filtersOpen || isMobile) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        filtersRef.current &&
        !filtersRef.current.contains(e.target as Node)
      ) {
        setFiltersOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFiltersOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [filtersOpen, isMobile]);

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
    setSharedCardOffset(0);
  }, [range]);

  useEffect(() => {
    try {
      localStorage.setItem(MOBILE_MATRIX_LAYOUT_KEY, mobileMatrixLayout);
    } catch {
      // Ignore
    }
  }, [mobileMatrixLayout]);

  useEffect(() => {
    try {
      localStorage.setItem(GROUP_BY_ROUTINE_KEY, groupByRoutine ? "1" : "0");
    } catch {
      // Ignore
    }
  }, [groupByRoutine]);

  useEffect(() => {
    try {
      localStorage.setItem(SYNC_CARDS_OFFSET_KEY, syncCardOffsets ? "1" : "0");
    } catch {
      // Ignore
    }
  }, [syncCardOffsets]);

  useEffect(() => {
    const onSynced = () => {
      try {
        setViewMode(parseSavedViewMode(localStorage.getItem(VIEW_MODE_KEY)));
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

  const allHabits = workspace.habits;

  const nonArchivedHabits = useMemo(
    () => allHabits.filter((h) => getHabitStatus(h) !== "archived"),
    [allHabits],
  );

  const archivedCount = useMemo(
    () => allHabits.filter((h) => getHabitStatus(h) === "archived").length,
    [allHabits],
  );

  const matrixKeys = useMemo(
    () => getDateRange(range, matrixOffset, todayKey),
    [range, matrixOffset, todayKey],
  );

  const matrixRangeLabel = `${formatDaySlashMonth(matrixKeys[0])} – ${formatDaySlashMonth(
    matrixKeys[matrixKeys.length - 1],
  )}`;

  // Top Summary KPI strip metrics (across active/non-archived habits)
  const summaryStats = useMemo(() => {
    const activeOnly = nonArchivedHabits.filter((h) => getHabitStatus(h) === "active");
    const scheduledToday = activeOnly.filter((h) => isHabitScheduledOnDay(h, todayKey));
    const doneToday = scheduledToday.filter((h) => Boolean(h.completions[todayKey])).length;
    const todayTotal = scheduledToday.length;
    const todayPct = todayTotal > 0 ? Math.round((doneToday / todayTotal) * 100) : 0;

    let bestStreak = 0;
    let totalDonePeriod = 0;
    let totalTargetPeriod = 0;
    for (const h of activeOnly) {
      const s = computeHabitStreak(h, todayKey);
      if (s > bestStreak) bestStreak = s;
      const adh = computeHabitAdherence(h, matrixKeys);
      totalDonePeriod += adh.done;
      totalTargetPeriod += Math.max(adh.done, adh.target - adh.missed);
    }
    const periodAdherence =
      totalTargetPeriod > 0
        ? Math.min(100, Math.round((totalDonePeriod / totalTargetPeriod) * 100))
        : 0;

    return {
      activeCount: activeOnly.length,
      doneToday,
      todayTotal,
      todayPct,
      bestStreak,
      periodAdherence,
    };
  }, [nonArchivedHabits, todayKey, matrixKeys]);

  // Filtered + sorted list for display
  const displayedHabits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = allHabits.filter((h) => {
      const status = getHabitStatus(h);
      if (filterChip === "archived") {
        if (status !== "archived") return false;
      } else {
        if (status === "archived") return false;
        if (filterChip === "scheduled" && !isHabitScheduledOnDay(h, todayKey)) {
          return false;
        }
        if (filterChip === "incomplete" && h.completions[todayKey]) {
          return false;
        }
        if (filterChip === "completed" && !h.completions[todayKey]) {
          return false;
        }
      }
      if (q) {
        const hay = `${h.title} ${h.purpose ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === "manual") return filtered;
    const copy = [...filtered];
    if (sortMode === "streak") {
      copy.sort((a, b) => computeHabitStreak(b, todayKey) - computeHabitStreak(a, todayKey));
    } else if (sortMode === "adherence") {
      copy.sort(
        (a, b) =>
          computeHabitAdherence(b, matrixKeys).percent -
          computeHabitAdherence(a, matrixKeys).percent,
      );
    } else if (sortMode === "name") {
      copy.sort((a, b) => a.title.localeCompare(b.title));
    }
    return copy;
  }, [allHabits, filterChip, searchQuery, sortMode, todayKey, matrixKeys]);

  const canReorder =
    sortMode === "manual" &&
    !searchQuery.trim() &&
    filterChip === "all" &&
    !groupByRoutine &&
    displayedHabits.length > 1;

  const groupedHabits = useMemo(() => {
    if (!groupByRoutine) return null;
    return ROUTINE_ORDER.map((bucket) => ({
      bucket,
      meta: ROUTINE_META[bucket],
      items: displayedHabits.filter((h) => getHabitTimeOfDay(h) === bucket),
    })).filter((g) => g.items.length > 0);
  }, [groupByRoutine, displayedHabits]);

  // Matrix column totals
  const columnTotals = useMemo(() => {
    const totals: Record<string, { done: number; scheduled: number }> = {};
    for (const key of matrixKeys) {
      let done = 0;
      let scheduled = 0;
      for (const h of displayedHabits) {
        if (h.completions[key]) done++;
        if (isHabitScheduledOnDay(h, key)) scheduled++;
      }
      totals[key] = { done, scheduled };
    }
    return totals;
  }, [displayedHabits, matrixKeys]);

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
      for (const habit of displayedHabits) {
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
    [displayedHabits, viewMode, isSingleColumnCards],
  );

  const renderHabitCard = (habit: Habit) => {
    const offset = syncCardOffsets ? sharedCardOffset : (cardOffsets[habit.id] ?? 0);
    const keys = getDateRange(range, offset, todayKey);
    const periodLabel = `${formatDaySlashMonth(keys[0])} – ${formatDaySlashMonth(
      keys[keys.length - 1],
    )}`;
    const streak = computeHabitStreak(habit, todayKey);
    const bestStreak = computeHabitLongestStreak(habit, todayKey);
    const adherence = computeHabitAdherence(habit, keys);
    const week = getHabitWeekProgress(habit, todayKey);
    const doneToday = Boolean(habit.completions[todayKey]);
    const missedToday = !doneToday && Boolean(habit.missedDates?.[todayKey]);
    const status = getHabitStatus(habit);
    const contrastFg = getContrastTextColor(habit.color);
    const isBeingDragged = draggingHabitId === habit.id;
    const isDropTarget = habitDropTarget?.habitId === habit.id;
    const cardDropShadow = isDropTarget
      ? habitDropTarget.position === "before"
        ? "inset 3px 0 0 var(--accent)"
        : "inset -3px 0 0 var(--accent)"
      : undefined;

    const shiftOffset = (delta: number) => {
      if (syncCardOffsets) {
        setSharedCardOffset((prev) => Math.min(0, prev + delta));
      } else {
        setCardOffsets((prev) => ({
          ...prev,
          [habit.id]: Math.min(0, (prev[habit.id] ?? 0) + delta),
        }));
      }
    };

    const resetOffset = () => {
      if (syncCardOffsets) {
        setSharedCardOffset(0);
      } else {
        setCardOffsets((prev) => ({ ...prev, [habit.id]: 0 }));
      }
    };

    return (
      <div
        key={habit.id}
        data-search-target-id={habit.id}
        ref={(el) => {
          if (el) habitElRefs.current.set(habit.id, el);
          else habitElRefs.current.delete(habit.id);
        }}
        draggable={canReorder}
        onDragStart={(e) => {
          if (!canReorder) return;
          e.dataTransfer.setData("application/x-kanso-habit-id", habit.id);
          e.dataTransfer.effectAllowed = "move";
          activeDragHabitIdRef.current = habit.id;
          setDraggingHabitId(habit.id);
        }}
        onDragEnd={clearHabitDragState}
        onDragOver={(e) => {
          if (!canReorder) return;
          if (!e.dataTransfer.types.includes("application/x-kanso-habit-id")) return;
          if (activeDragHabitIdRef.current === habit.id) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          const rect = e.currentTarget.getBoundingClientRect();
          const singleCol = isSingleColumnCards();
          const position: "before" | "after" = singleCol
            ? e.clientY < rect.top + rect.height / 2
              ? "before"
              : "after"
            : e.clientX < rect.left + rect.width / 2
              ? "before"
              : "after";
          setHabitDropTarget({ habitId: habit.id, position });
        }}
        onDragLeave={() => {
          setHabitDropTarget((prev) => (prev?.habitId === habit.id ? null : prev));
        }}
        onDrop={(e) => {
          if (!canReorder) return;
          const draggedId =
            e.dataTransfer.getData("application/x-kanso-habit-id") ||
            activeDragHabitIdRef.current;
          if (!draggedId || draggedId === habit.id) return;
          e.preventDefault();
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          const singleCol = isSingleColumnCards();
          const position: "before" | "after" = singleCol
            ? e.clientY < rect.top + rect.height / 2
              ? "before"
              : "after"
            : e.clientX < rect.left + rect.width / 2
              ? "before"
              : "after";
          clearHabitDragState();
          reorderHabits(draggedId, habit.id, position);
        }}
        className={`group rounded-2xl border p-4 space-y-3 transition-all flex flex-col ${
          isBeingDragged ? "opacity-45 scale-[0.98]" : "hover:border-[var(--border-strong)]"
        }`}
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          boxShadow: cardDropShadow,
        }}
      >
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            {canReorder && (
              <div
                role="button"
                tabIndex={0}
                aria-label={`Reorder ${habit.title}`}
                title="Drag to reorder"
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => {
                  if (e.pointerType === "mouse") return;
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  activeDragHabitIdRef.current = habit.id;
                  setDraggingHabitId(habit.id);
                  setHabitDropTarget(null);
                }}
                onPointerMove={(e) => {
                  if (e.pointerType === "mouse" || draggingHabitId !== habit.id) return;
                  setHabitDropTarget(
                    resolveHabitTouchDrop(e.clientX, e.clientY, habit.id),
                  );
                }}
                onPointerUp={(e) => {
                  if (e.pointerType === "mouse") return;
                  e.stopPropagation();
                  if (draggingHabitId === habit.id) {
                    const resolved =
                      resolveHabitTouchDrop(e.clientX, e.clientY, habit.id) ??
                      habitDropTarget;
                    clearHabitDragState();
                    if (resolved && resolved.habitId !== habit.id) {
                      reorderHabits(habit.id, resolved.habitId, resolved.position);
                    }
                  } else {
                    clearHabitDragState();
                  }
                }}
                onPointerCancel={clearHabitDragState}
                className="touch-none select-none w-5 h-9 -ml-1 flex items-center justify-center rounded text-[var(--text-muted)] opacity-60 sm:opacity-35 sm:group-hover:opacity-100 cursor-grab active:cursor-grabbing shrink-0 transition-opacity"
              >
                <GripVertical className="w-3.5 h-3.5" />
              </div>
            )}

            <button
              type="button"
              onClick={() => onOpenDetail({ mode: "habit", id: habit.id })}
              className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer rounded-lg px-1 -mx-1 py-0.5 transition-colors hover:bg-[var(--bg-surface-subtle)]"
            >
              <span
                className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                style={{
                  backgroundColor: `${habit.color}1c`,
                  color: habit.color,
                }}
              >
                <HabitIcon name={habit.icon} className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-display text-sm font-semibold truncate">
                    {habit.title}
                  </span>
                  {status === "paused" && (
                    <Pause className="w-3 h-3 shrink-0 opacity-60" />
                  )}
                  {status === "archived" && (
                    <Archive className="w-3 h-3 shrink-0 opacity-60" />
                  )}
                </div>
                {habit.purpose ? (
                  <p
                    className="text-xs truncate mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {habit.purpose}
                  </p>
                ) : (
                  <p
                    className="text-[11px] font-mono mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {getHabitFrequencyLabel(habit)}
                  </p>
                )}
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={() => toggleHabitCompletion(habit.id, todayKey)}
            aria-pressed={doneToday}
            className="h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-all active:scale-95"
            style={{
              backgroundColor: doneToday
                ? habit.color
                : missedToday
                  ? "var(--bg-surface-subtle)"
                  : `${habit.color}16`,
              color: doneToday
                ? contrastFg
                : missedToday
                  ? "var(--text-muted)"
                  : habit.color,
              border: `1px solid ${
                doneToday ? habit.color : missedToday ? "var(--border-subtle)" : `${habit.color}40`
              }`,
            }}
          >
            {doneToday ? (
              <>
                <Check className="w-3 h-3 stroke-[3]" />
                <span>Done</span>
              </>
            ) : missedToday ? (
              <>
                <X className="w-3 h-3" />
                <span>Skipped</span>
              </>
            ) : (
              <span>Today</span>
            )}
          </button>
        </div>

        {/* Adherence Progress Bar + KPIs */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
            <div className="flex items-center gap-2.5">
              <span
                className="inline-flex items-center gap-0.5 font-bold"
                style={{ color: streak > 0 ? habit.color : "var(--text-muted)" }}
                title="Current streak"
              >
                <Flame className="w-3.5 h-3.5" />
                {streak}d
              </span>
              <span
                className="inline-flex items-center gap-0.5"
                style={{ color: "var(--text-muted)" }}
                title="Best streak"
              >
                <Trophy className="w-3 h-3 opacity-75" />
                {bestStreak}d
              </span>
              <span
                className="px-1.5 py-0.2 rounded text-[10px]"
                style={{
                  backgroundColor: week.met
                    ? `${habit.color}1c`
                    : "var(--bg-surface-subtle)",
                  color: week.met ? habit.color : "var(--text-muted)",
                }}
                title="This week progress"
              >
                {week.done}/{week.target} wk
              </span>
            </div>
            <span className="font-semibold" style={{ color: "var(--text-secondary)" }}>
              {adherence.percent}%
            </span>
          </div>
          <div
            className="h-1.5 w-full rounded-full overflow-hidden"
            style={{ backgroundColor: "var(--bg-surface-subtle)" }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${adherence.percent}%`,
                backgroundColor: habit.color,
              }}
            />
          </div>
        </div>

        {/* Mini Date Grid */}
        <div className="space-y-1.5 pt-0.5 mt-auto">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[10.5px] font-mono tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {getHabitFrequencyLabel(habit)} · {periodLabel}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => shiftOffset(-1)}
                className="h-6 w-6 rounded-md border flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
                aria-label="Previous period"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              {offset < 0 && (
                <button
                  type="button"
                  onClick={resetOffset}
                  className="h-6 px-1.5 rounded-md border text-[10px] font-mono font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    borderColor: "var(--accent)",
                    color: "var(--accent)",
                  }}
                >
                  Now
                </button>
              )}
              <button
                type="button"
                disabled={offset >= 0}
                onClick={() => shiftOffset(1)}
                className="h-6 w-6 rounded-md border flex items-center justify-center disabled:opacity-30 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
                aria-label="Next period"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div
            className={`grid ${
              range === "1m" ? "grid-cols-10 gap-1" : "grid-cols-7 gap-1.5"
            }`}
          >
            {keys.map((key) => {
              const done = Boolean(habit.completions[key]);
              const missed = !done && Boolean(habit.missedDates?.[key]);
              const isToday = key === todayKey;
              const scheduled = isHabitScheduledOnDay(habit, key);
              const statusLabel = done
                ? "Done"
                : missed
                  ? "Missed"
                  : scheduled
                    ? "Unlogged"
                    : "Rest day";

              return (
                <div key={key} className="flex flex-col items-center gap-0.5 min-w-0">
                  {range !== "1m" && (
                    <span
                      className="text-[9px] font-mono tabular-nums leading-none"
                      style={{
                        color: isToday ? "var(--accent)" : "var(--text-muted)",
                        fontWeight: isToday ? 700 : 500,
                      }}
                    >
                      {range === "7d" ? getDayAbbrev(key).slice(0, 2) : getDayAbbrev(key).slice(0, 1)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => cycleHabitDayStatus(habit.id, key)}
                    title={`${habit.title} · ${key} · ${statusLabel}`}
                    aria-label={`${habit.title} ${key}: ${statusLabel}`}
                    className={`w-full ${
                      range === "1m" ? "h-6 rounded-md" : "h-8 rounded-lg"
                    } border flex items-center justify-center transition-transform active:scale-90 cursor-pointer`}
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
                      borderStyle: !done && !missed && !scheduled ? "dashed" : "solid",
                      opacity: done || missed || scheduled ? 1 : 0.45,
                      color: done ? contrastFg : "var(--text-muted)",
                    }}
                  >
                    {done ? (
                      <Check
                        className={`${
                          range === "1m" ? "w-2.5 h-2.5" : "w-3.5 h-3.5"
                        } stroke-[2.75]`}
                      />
                    ) : missed ? (
                      <X
                        className={`${
                          range === "1m" ? "w-2.5 h-2.5" : "w-3.5 h-3.5"
                        } stroke-[2.25]`}
                      />
                    ) : (
                      <span
                        className={`${
                          range === "1m" ? "text-[9px]" : "text-[10px]"
                        } font-mono tabular-nums`}
                        style={{
                          color: isToday ? "var(--accent)" : "var(--text-muted)",
                        }}
                      >
                        {key.slice(-2)}
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderDesktopMatrixRows = (habitsList: Habit[]) =>
    habitsList.map((habit) => {
      const streak = computeHabitStreak(habit, todayKey);
      const adherence = computeHabitAdherence(habit, matrixKeys);
      const status = getHabitStatus(habit);
      const contrastFg = getContrastTextColor(habit.color);
      const isBeingDragged = draggingHabitId === habit.id;
      const isDropTarget = habitDropTarget?.habitId === habit.id;
      const isRowHovered = hoveredRowId === habit.id;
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
          draggable={canReorder}
          onMouseEnter={() => setHoveredRowId(habit.id)}
          onMouseLeave={() => setHoveredRowId((prev) => (prev === habit.id ? null : prev))}
          onDragStart={(e) => {
            if (!canReorder) return;
            e.dataTransfer.setData("application/x-kanso-habit-id", habit.id);
            e.dataTransfer.effectAllowed = "move";
            activeDragHabitIdRef.current = habit.id;
            setDraggingHabitId(habit.id);
          }}
          onDragEnd={clearHabitDragState}
          onDragOver={(e) => {
            if (!canReorder) return;
            if (!e.dataTransfer.types.includes("application/x-kanso-habit-id")) return;
            if (activeDragHabitIdRef.current === habit.id) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            const rect = e.currentTarget.getBoundingClientRect();
            const position: "before" | "after" =
              e.clientY < rect.top + rect.height / 2 ? "before" : "after";
            setHabitDropTarget({ habitId: habit.id, position });
          }}
          onDragLeave={() => {
            setHabitDropTarget((prev) => (prev?.habitId === habit.id ? null : prev));
          }}
          onDrop={(e) => {
            if (!canReorder) return;
            const draggedId =
              e.dataTransfer.getData("application/x-kanso-habit-id") ||
              activeDragHabitIdRef.current;
            if (!draggedId || draggedId === habit.id) return;
            e.preventDefault();
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const position: "before" | "after" =
              e.clientY < rect.top + rect.height / 2 ? "before" : "after";
            clearHabitDragState();
            reorderHabits(draggedId, habit.id, position);
          }}
          className={`transition-colors ${isBeingDragged ? "opacity-45" : ""}`}
          style={{
            backgroundColor: isRowHovered ? "var(--bg-surface-subtle)" : "transparent",
          }}
        >
          <td
            className="sticky left-0 z-10 px-3 py-2 border-r"
            style={{
              backgroundColor: isRowHovered
                ? "var(--bg-surface-subtle)"
                : "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              boxShadow: rowShadow,
            }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              {canReorder && (
                <GripVertical
                  className="w-3.5 h-3.5 shrink-0 opacity-35 hover:opacity-100 cursor-grab"
                  style={{ color: "var(--text-muted)" }}
                />
              )}
              <button
                type="button"
                onClick={() => onOpenDetail({ mode: "habit", id: habit.id })}
                className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer rounded-md px-1 -mx-1 py-0.5 transition-colors hover:bg-[var(--bg-surface-hover)]"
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
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[13px] font-semibold truncate">
                      {habit.title}
                    </span>
                    {status === "paused" && (
                      <Pause className="w-3 h-3 shrink-0 opacity-60" />
                    )}
                    {status === "archived" && (
                      <Archive className="w-3 h-3 shrink-0 opacity-60" />
                    )}
                  </div>
                  <div
                    className="text-[10px] font-mono truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {getHabitFrequencyLabel(habit)}
                  </div>
                </div>
              </button>
            </div>
          </td>

          {matrixKeys.map((key) => {
            const done = Boolean(habit.completions[key]);
            const missed = !done && Boolean(habit.missedDates?.[key]);
            const isToday = key === todayKey;
            const scheduled = isHabitScheduledOnDay(habit, key);
            const isColHovered = hoveredColKey === key;
            const statusLabel = done
              ? "Done"
              : missed
                ? "Missed"
                : scheduled
                  ? "Unlogged"
                  : "Rest day";

            return (
              <td
                key={key}
                onMouseEnter={() => setHoveredColKey(key)}
                onMouseLeave={() => setHoveredColKey((prev) => (prev === key ? null : prev))}
                className={range === "1m" ? "px-[2px] py-2 text-center" : "px-1 py-2 text-center"}
                style={{
                  backgroundColor: isToday
                    ? "var(--accent-soft)"
                    : isColHovered
                      ? "var(--bg-surface-hover)"
                      : "transparent",
                  boxShadow: rowShadow,
                }}
              >
                <button
                  type="button"
                  onClick={() => cycleHabitDayStatus(habit.id, key)}
                  title={`${habit.title} · ${key} · ${statusLabel}`}
                  aria-label={`${habit.title} ${key}: ${statusLabel}`}
                  className={`mx-auto ${
                    range === "1m"
                      ? "w-5 h-5 rounded-[5px]"
                      : range === "14d"
                        ? "w-7 h-7 rounded-lg"
                        : "w-8 h-8 rounded-lg"
                  } border flex items-center justify-center transition-transform active:scale-90 cursor-pointer`}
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
                    borderStyle: !done && !missed && !scheduled ? "dashed" : "solid",
                    opacity: done || missed || scheduled ? 1 : 0.4,
                    color: done ? contrastFg : "var(--text-muted)",
                  }}
                >
                  {done ? (
                    <Check
                      className={
                        range === "1m"
                          ? "w-3 h-3 stroke-[3]"
                          : "w-3.5 h-3.5 stroke-[2.75]"
                      }
                    />
                  ) : missed ? (
                    <X
                      className={
                        range === "1m"
                          ? "w-2.5 h-2.5 stroke-[2.5]"
                          : "w-3.5 h-3.5 stroke-[2.25]"
                      }
                    />
                  ) : null}
                </button>
              </td>
            );
          })}

          <td
            className="px-2.5 py-2 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap border-l"
            style={{
              borderColor: "var(--border-subtle)",
              color:
                adherence.percent >= 80
                  ? habit.color
                  : adherence.percent >= 50
                    ? "var(--text-secondary)"
                    : "var(--text-muted)",
              boxShadow: rowShadow,
            }}
          >
            {adherence.percent}%
          </td>

          <td
            className="px-3 py-2 text-right whitespace-nowrap"
            style={{ boxShadow: rowShadow }}
          >
            <span
              className="inline-flex items-center gap-0.5 font-mono tabular-nums text-xs font-bold"
              style={{ color: streak > 0 ? habit.color : "var(--text-muted)" }}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{streak}d</span>
            </span>
          </td>
        </tr>
      );
    });

  const filterChips: { id: HabitFilterChip; label: string }[] = [
    { id: "all", label: `All (${nonArchivedHabits.length})` },
    { id: "scheduled", label: "Scheduled Today" },
    { id: "incomplete", label: "Incomplete" },
    { id: "completed", label: "Completed" },
    ...(archivedCount > 0 ? [{ id: "archived" as const, label: `Archived (${archivedCount})` }] : []),
  ];

  const modeTabs: {
    id: HabitsViewMode;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "cards", label: "Cards", icon: LayoutGrid },
    { id: "today", label: "Today", icon: CheckSquare },
    { id: "matrix", label: "Matrix", icon: Table2 },
    { id: "heatmap", label: "Heatmap", icon: CalendarRange },
    { id: "stats", label: "Stats", icon: BarChart3 },
  ];

  const showRangeSwitcher = viewMode === "cards" || viewMode === "matrix";

  return (
    <div className="h-full flex-1 min-h-0 flex flex-col overflow-hidden overscroll-none lg:block lg:h-auto lg:overflow-visible">
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-none lg:overflow-visible">
        {/* Header — full-bleed edge-to-edge */}
        <header
          data-view-header="true"
          className="sticky top-0 z-20 w-full border-b bg-[var(--bg-canvas)]"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MobileNavDrawerTrigger />
              <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight truncate">
                Habits
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Mobile-only Display Sheet Trigger (tucks 5 Display Modes + 7D/14D/1M) */}
              <div className="relative md:hidden">
                <button
                  type="button"
                  onClick={() => {
                    setMobileDisplayOpen((prev) => !prev);
                    setFiltersOpen(false);
                  }}
                  aria-expanded={mobileDisplayOpen}
                  aria-haspopup="dialog"
                  aria-label="Display options"
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    backgroundColor: mobileDisplayOpen
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                    borderColor: mobileDisplayOpen
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: mobileDisplayOpen
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>Display</span>
                </button>
              </div>

              {showRangeSwitcher && (
                <div
                  className="hidden md:inline-flex items-center h-8 p-0.5 rounded-lg border"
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
                        className="h-full px-2 rounded-md text-xs tabular-nums font-semibold transition-colors cursor-pointer"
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
              )}

              {/* 5 Display Mode Switcher (Desktop) */}
              <div
                className="hidden md:inline-flex items-center h-8 p-0.5 rounded-lg border overflow-x-auto max-w-full"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {modeTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = viewMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setViewMode(tab.id)}
                      title={tab.label}
                      aria-pressed={active}
                      className="h-full px-2 sm:px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? "var(--accent-soft)" : "transparent",
                        color: active ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden md:inline">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>New Habit</span>
              </button>
            </div>
          </div>
        </header>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-20 space-y-4">

          {allHabits.length === 0 ? (
            <div
              className="rounded-2xl border border-dashed py-16 px-4 text-center space-y-3"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <Flame className="w-8 h-8 mx-auto opacity-50" />
              <div className="space-y-1">
                <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                  No habits tracked yet
                </p>
                <p className="text-xs">
                  Start with a quick template or create a custom daily routine.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Habit</span>
              </button>
            </div>
          ) : (
            <>
              {/* Compact Single-Row Summary KPI Strip */}
              <div
                className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center gap-3 min-w-[200px] flex-1">
                  <div className="text-xs whitespace-nowrap">
                    <span style={{ color: "var(--text-muted)" }}>Today: </span>
                    <span className="font-mono font-bold tabular-nums">
                      {summaryStats.doneToday}/{summaryStats.todayTotal}
                    </span>
                  </div>
                  <div
                    className="h-1.5 flex-1 max-w-[180px] rounded-full overflow-hidden"
                    style={{ backgroundColor: "var(--bg-surface-subtle)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${summaryStats.todayPct}%`,
                        backgroundColor: "var(--accent)",
                      }}
                    />
                  </div>
                  <span
                    className="text-[11px] font-mono tabular-nums font-semibold"
                    style={{ color: "var(--accent)" }}
                  >
                    {summaryStats.todayPct}%
                  </span>
                </div>

                <div className="flex items-center gap-4 text-xs">
                  <div className="inline-flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                    <span style={{ color: "var(--text-muted)" }}>Best Active:</span>
                    <span className="font-mono font-bold tabular-nums">
                      {summaryStats.bestStreak}d
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1.5">
                    <span style={{ color: "var(--text-muted)" }}>
                      {range.toUpperCase()} Adherence:
                    </span>
                    <span className="font-mono font-bold tabular-nums">
                      {summaryStats.periodAdherence}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Search, Filters Popover, Group & Sync Dates Toolbar */}
              {(() => {
                const activeFilterCount =
                  (filterChip !== "all" ? 1 : 0) +
                  (sortMode !== "manual" ? 1 : 0);
                const sortOptions: { id: HabitSortMode; label: string }[] = [
                  { id: "manual", label: "Manual Order" },
                  { id: "streak", label: "Streak" },
                  { id: "adherence", label: "Adherence" },
                  { id: "name", label: "Name" },
                ];

                return (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-1 min-w-0 sm:flex-none">
                      {/* Search */}
                      <div className="relative flex-1 min-w-0 sm:flex-none sm:w-64">
                        <Search
                          className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                          style={{ color: "var(--text-muted)" }}
                        />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search habits..."
                          aria-label="Search habits"
                          className="w-full h-8 pl-8 pr-7 rounded-lg border text-xs outline-none focus:border-[var(--accent)] placeholder:opacity-55"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery("")}
                            aria-label="Clear search"
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      {/* Filters Popover (Status + Sort) */}
                      <div className="relative shrink-0" ref={filtersRef}>
                        <button
                          type="button"
                          onClick={() => {
                            setFiltersOpen((v) => !v);
                            setMobileDisplayOpen(false);
                          }}
                          aria-expanded={filtersOpen}
                          aria-haspopup="dialog"
                          className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            backgroundColor:
                              filtersOpen || activeFilterCount > 0
                                ? "var(--accent-soft)"
                                : "var(--bg-surface)",
                            borderColor:
                              filtersOpen || activeFilterCount > 0
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                            color:
                              filtersOpen || activeFilterCount > 0
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                          }}
                        >
                          <Filter className="w-3.5 h-3.5 shrink-0" />
                          <span>Filters</span>
                          {activeFilterCount > 0 && (
                            <span
                              className="h-4 min-w-[16px] px-1 rounded-full text-[10px] font-mono tabular-nums font-semibold inline-flex items-center justify-center"
                              style={{
                                backgroundColor: "var(--accent)",
                                color: "var(--accent-fg)",
                              }}
                            >
                              {activeFilterCount}
                            </span>
                          )}
                        </button>

                        {filtersOpen && !isMobile && (
                          <div
                            role="dialog"
                            aria-label="Habit filters"
                            className="absolute right-0 sm:left-0 sm:right-auto top-full mt-1.5 z-40 w-[264px] rounded-xl border p-3 space-y-3"
                            style={{
                              backgroundColor: "var(--bg-elevated)",
                              borderColor: "var(--border-strong)",
                              boxShadow: "var(--shadow-popover)",
                            }}
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className="text-[10.5px] font-semibold uppercase tracking-wider"
                                style={{ color: "var(--text-muted)" }}
                              >
                                Filters
                              </span>
                              {activeFilterCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFilterChip("all");
                                    setSortMode("manual");
                                  }}
                                  className="text-[11px] font-medium hover:underline cursor-pointer"
                                  style={{ color: "var(--accent)" }}
                                >
                                  Reset all
                                </button>
                              )}
                            </div>

                            <div className="space-y-1.5">
                              <div
                                className="text-[10.5px] font-semibold uppercase tracking-wider"
                                style={{ color: "var(--text-muted)" }}
                              >
                                Status
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {filterChips.map((chip) => {
                                  const active = filterChip === chip.id;
                                  return (
                                    <button
                                      key={chip.id}
                                      type="button"
                                      onClick={() => setFilterChip(chip.id)}
                                      aria-pressed={active}
                                      className="h-7 px-2.5 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                                      style={{
                                        backgroundColor: active
                                          ? "var(--accent-soft)"
                                          : "var(--bg-surface)",
                                        borderColor: active
                                          ? "var(--accent)"
                                          : "var(--border-subtle)",
                                        color: active
                                          ? "var(--accent)"
                                          : "var(--text-secondary)",
                                      }}
                                    >
                                      {chip.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div
                              className="space-y-1.5 pt-2.5 border-t"
                              style={{ borderColor: "var(--border-subtle)" }}
                            >
                              <div
                                className="text-[10.5px] font-semibold uppercase tracking-wider"
                                style={{ color: "var(--text-muted)" }}
                              >
                                Sort
                              </div>
                              <div className="grid grid-cols-2 gap-1.5">
                                {sortOptions.map((opt) => {
                                  const active = sortMode === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => setSortMode(opt.id)}
                                      aria-pressed={active}
                                      className="h-8 px-2.5 rounded-lg border text-[11.5px] font-medium text-left transition-colors cursor-pointer truncate"
                                      style={{
                                        backgroundColor: active
                                          ? "var(--accent-soft)"
                                          : "var(--bg-surface)",
                                        borderColor: active
                                          ? "var(--accent)"
                                          : "var(--border-subtle)",
                                        color: active
                                          ? "var(--accent)"
                                          : "var(--text-secondary)",
                                      }}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {(viewMode === "cards" || viewMode === "matrix") && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Group by Routine toggle (for Cards & Matrix) */}
                        <button
                          type="button"
                          onClick={() => setGroupByRoutine((v) => !v)}
                          aria-pressed={groupByRoutine}
                          className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                          style={{
                            backgroundColor: groupByRoutine
                              ? "var(--accent-soft)"
                              : "var(--bg-surface)",
                            borderColor: groupByRoutine
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: groupByRoutine
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Group</span>
                        </button>

                        {/* Sync all cards offset toggle */}
                        {viewMode === "cards" && (
                          <button
                            type="button"
                            onClick={() => setSyncCardOffsets((v) => !v)}
                            aria-pressed={syncCardOffsets}
                            title="Sync date navigation across all habit cards"
                            className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              backgroundColor: syncCardOffsets
                                ? "var(--accent-soft)"
                                : "var(--bg-surface)",
                              borderColor: syncCardOffsets
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: syncCardOffsets
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          >
                            {syncCardOffsets ? (
                              <Link2 className="w-3.5 h-3.5" />
                            ) : (
                              <Unlink2 className="w-3.5 h-3.5" />
                            )}
                            <span className="hidden sm:inline">Sync Dates</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {displayedHabits.length === 0 ? (
                <div
                  className="rounded-2xl border border-dashed py-12 px-4 text-center text-xs"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  No habits match the current filter.
                </div>
              ) : viewMode === "today" ? (
                <HabitsTodayMode
                  habits={displayedHabits}
                  todayKey={todayKey}
                  onToggleDone={(id) => toggleHabitCompletion(id, todayKey)}
                  onSetDayStatus={(id, status) => setHabitDayStatus(id, todayKey, status)}
                  onOpenDetail={(id) => onOpenDetail({ mode: "habit", id })}
                />
              ) : viewMode === "heatmap" ? (
                <HabitsHeatmapMode
                  habits={displayedHabits}
                  todayKey={todayKey}
                  onCycleDay={cycleHabitDayStatus}
                  onOpenDetail={(id) => onOpenDetail({ mode: "habit", id })}
                />
              ) : viewMode === "stats" ? (
                <HabitsStatsMode
                  habits={displayedHabits}
                  todayKey={todayKey}
                  onToggleToday={(id) => toggleHabitCompletion(id, todayKey)}
                  onOpenDetail={(id) => onOpenDetail({ mode: "habit", id })}
                />
              ) : viewMode === "cards" ? (
                /* ================= CARDS VIEW ================= */
                groupedHabits ? (
                  <div className="space-y-5">
                    {groupedHabits.map(({ bucket, meta, items }) => {
                      const Icon = meta.icon;
                      return (
                        <section key={bucket} className="space-y-2.5">
                          <div
                            className="flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{meta.label}</span>
                            <span className="font-mono text-[11px] opacity-75">
                              {items.length}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                            {items.map(renderHabitCard)}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                ) : (
                  <div
                    ref={cardsGridRef}
                    className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"
                  >
                    {displayedHabits.map(renderHabitCard)}
                  </div>
                )
              ) : (
                /* ================= MATRIX VIEW ================= */
                <div
                  className="rounded-2xl border overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {/* Matrix Navigation Bar */}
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
                          className="h-full px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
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
                          className="h-full px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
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
                        className="h-8 w-8 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg border cursor-pointer hover:bg-[var(--bg-surface-hover)]"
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
                        className="h-8 sm:h-7 px-2.5 rounded-lg border text-xs font-mono tabular-nums font-medium whitespace-nowrap cursor-pointer"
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
                      >
                        {matrixRangeLabel}
                      </button>
                      <button
                        type="button"
                        disabled={matrixOffset >= 0}
                        onClick={() => setMatrixOffset((o) => Math.min(0, o + 1))}
                        className="h-8 w-8 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg border disabled:opacity-35 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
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

                  {/* MOBILE STACKED ROWS */}
                  {mobileMatrixLayout === "stacked" && (
                    <div
                      className="sm:hidden divide-y"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      {displayedHabits.map((habit) => {
                        const streak = computeHabitStreak(habit, todayKey);
                        const adherence = computeHabitAdherence(habit, matrixKeys);
                        const contrastFg = getContrastTextColor(habit.color);

                        return (
                          <div
                            key={habit.id}
                            data-search-target-id={habit.id}
                            className="px-3.5 py-3 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenDetail({ mode: "habit", id: habit.id })}
                                className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer rounded-md"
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
                                <div className="min-w-0 flex-1">
                                  <div className="text-[13px] font-semibold leading-snug truncate">
                                    {habit.title}
                                  </div>
                                  <div
                                    className="text-[10.5px] font-mono"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {adherence.percent}% · {getHabitFrequencyLabel(habit)}
                                  </div>
                                </div>
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                <span
                                  className="inline-flex items-center gap-0.5 font-mono tabular-nums text-xs font-bold"
                                  style={{
                                    color: streak > 0 ? habit.color : "var(--text-muted)",
                                  }}
                                >
                                  <Flame className="w-3.5 h-3.5" />
                                  {streak}d
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onOpenDetail({ mode: "habit", id: habit.id })}
                                  className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                  style={{ color: "var(--text-muted)" }}
                                  aria-label={`Edit ${habit.title}`}
                                >
                                  <MoreHorizontal className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            <div
                              className={`grid ${
                                range === "1m" ? "grid-cols-10 gap-1" : "grid-cols-7 gap-1.5"
                              }`}
                            >
                              {matrixKeys.map((key) => {
                                const done = Boolean(habit.completions[key]);
                                const missed = !done && Boolean(habit.missedDates?.[key]);
                                const isToday = key === todayKey;
                                const scheduled = isHabitScheduledOnDay(habit, key);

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
                                      className={`w-full ${
                                        range === "1m" ? "h-7 rounded-md" : "h-9 rounded-lg"
                                      } border flex items-center justify-center transition-transform active:scale-90 cursor-pointer`}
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
                                        borderStyle:
                                          !done && !missed && !scheduled ? "dashed" : "solid",
                                        opacity: done || missed || scheduled ? 1 : 0.45,
                                        color: done ? contrastFg : "var(--text-muted)",
                                      }}
                                    >
                                      {done ? (
                                        <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                                      ) : missed ? (
                                        <X className="w-3.5 h-3.5 stroke-[2.25]" />
                                      ) : range !== "7d" ? (
                                        <span className="text-[9.5px] font-mono tabular-nums">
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

                  {/* MOBILE COMPACT TABLE */}
                  {mobileMatrixLayout === "compact" && (
                    <div className="sm:hidden overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr
                            className="border-b"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            <th
                              className="sticky left-0 z-10 w-[112px] min-w-[112px] px-2 py-2 text-[11px] font-semibold border-r"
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
                                  className="px-0.5 py-2 text-center font-mono tabular-nums min-w-[32px]"
                                  style={{
                                    backgroundColor: isToday
                                      ? "var(--accent-soft)"
                                      : "transparent",
                                    color: isToday
                                      ? "var(--accent)"
                                      : "var(--text-muted)",
                                  }}
                                >
                                  <div className="text-[9px] uppercase">
                                    {getDayAbbrev(key).slice(0, 2)}
                                  </div>
                                  <div className="text-[10px] font-bold">
                                    {key.slice(-2)}
                                  </div>
                                </th>
                              );
                            })}
                            <th
                              className="px-2 py-2 text-right text-[10px] font-semibold"
                              style={{ color: "var(--text-muted)" }}
                            >
                              %
                            </th>
                          </tr>
                        </thead>
                        <tbody
                          className="divide-y"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          {displayedHabits.map((habit) => {
                            const adherence = computeHabitAdherence(habit, matrixKeys);
                            const contrastFg = getContrastTextColor(habit.color);
                            return (
                              <tr key={habit.id}>
                                <td
                                  className="sticky left-0 z-10 w-[112px] min-w-[112px] px-2 py-2 border-r"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  <button
                                    type="button"
                                    onClick={() => onOpenDetail({ mode: "habit", id: habit.id })}
                                    className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
                                  >
                                    <span
                                      className="h-5 w-5 rounded flex items-center justify-center shrink-0"
                                      style={{
                                        backgroundColor: `${habit.color}1c`,
                                        color: habit.color,
                                      }}
                                    >
                                      <HabitIcon name={habit.icon} className="w-3 h-3" />
                                    </span>
                                    <span className="text-[11px] font-semibold truncate">
                                      {habit.title}
                                    </span>
                                  </button>
                                </td>
                                {matrixKeys.map((key) => {
                                  const done = Boolean(habit.completions[key]);
                                  const missed = !done && Boolean(habit.missedDates?.[key]);
                                  const scheduled = isHabitScheduledOnDay(habit, key);
                                  const isToday = key === todayKey;
                                  return (
                                    <td
                                      key={key}
                                      className="p-0.5 text-center"
                                      style={{
                                        backgroundColor: isToday
                                          ? "var(--accent-soft)"
                                          : "transparent",
                                      }}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => cycleHabitDayStatus(habit.id, key)}
                                        className="mx-auto w-7 h-7 rounded-md border flex items-center justify-center cursor-pointer"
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
                                          borderStyle:
                                            !done && !missed && !scheduled ? "dashed" : "solid",
                                          color: done ? contrastFg : "var(--text-muted)",
                                        }}
                                      >
                                        {done ? (
                                          <Check className="w-3 h-3 stroke-[2.75]" />
                                        ) : missed ? (
                                          <X className="w-3 h-3" />
                                        ) : null}
                                      </button>
                                    </td>
                                  );
                                })}
                                <td className="px-2 py-2 text-right font-mono text-[10.5px] font-semibold">
                                  {adherence.percent}%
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
                            className="sticky left-0 z-10 px-4 py-2.5 text-xs font-semibold min-w-[190px] border-r"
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
                            const isColHovered = hoveredColKey === key;
                            return (
                              <th
                                key={key}
                                onMouseEnter={() => setHoveredColKey(key)}
                                onMouseLeave={() =>
                                  setHoveredColKey((prev) => (prev === key ? null : prev))
                                }
                                className={
                                  range === "1m"
                                    ? "px-[2px] py-2 text-center font-mono tabular-nums min-w-[26px]"
                                    : "px-1 py-2 text-center font-mono tabular-nums min-w-[38px]"
                                }
                                style={{
                                  backgroundColor: isToday
                                    ? "var(--accent-soft)"
                                    : isColHovered
                                      ? "var(--bg-surface-hover)"
                                      : "transparent",
                                  color: isToday ? "var(--accent)" : "var(--text-muted)",
                                }}
                              >
                                <div className={range === "1m" ? "text-[8px] uppercase" : "text-[10px] uppercase"}>
                                  {range === "1m"
                                    ? getDayAbbrev(key).slice(0, 1)
                                    : getDayAbbrev(key).slice(0, 2)}
                                </div>
                                <div className={range === "1m" ? "text-[10px] font-bold" : "text-[11px] font-bold"}>
                                  {key.slice(-2)}
                                </div>
                              </th>
                            );
                          })}
                          <th
                            className="px-2.5 py-2.5 text-right text-xs font-semibold whitespace-nowrap border-l"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-muted)",
                            }}
                          >
                            Rate
                          </th>
                          <th
                            className="px-3 py-2.5 text-right text-xs font-semibold whitespace-nowrap"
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
                        {groupedHabits
                          ? groupedHabits.map(({ bucket, meta, items }) => {
                              const Icon = meta.icon;
                              return (
                                <React.Fragment key={bucket}>
                                  <tr
                                    style={{
                                      backgroundColor: "var(--bg-surface-subtle)",
                                    }}
                                  >
                                    <td
                                      colSpan={matrixKeys.length + 3}
                                      className="px-4 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      <span className="inline-flex items-center gap-1.5">
                                        <Icon className="w-3 h-3" />
                                        {meta.label} · {items.length}
                                      </span>
                                    </td>
                                  </tr>
                                  {renderDesktopMatrixRows(items)}
                                </React.Fragment>
                              );
                            })
                          : renderDesktopMatrixRows(displayedHabits)}
                      </tbody>
                      {/* Bottom Daily Totals Row */}
                      <tfoot>
                        <tr
                          className="border-t font-mono tabular-nums text-[10px]"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-muted)",
                          }}
                        >
                          <td
                            className="sticky left-0 z-10 px-4 py-2 font-sans font-semibold text-[11px] border-r"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            Daily total
                          </td>
                          {matrixKeys.map((key) => {
                            const t = columnTotals[key] ?? { done: 0, scheduled: 0 };
                            const isToday = key === todayKey;
                            const allDone = t.scheduled > 0 && t.done >= t.scheduled;
                            return (
                              <td
                                key={key}
                                className={range === "1m" ? "px-0 py-2 text-center text-[9px]" : "px-1 py-2 text-center"}
                                style={{
                                  backgroundColor: isToday
                                    ? "var(--accent-soft)"
                                    : "transparent",
                                  color: allDone
                                    ? "var(--accent)"
                                    : "var(--text-muted)",
                                  fontWeight: allDone || isToday ? 700 : 500,
                                }}
                                title={`${t.done} done of ${t.scheduled} scheduled`}
                              >
                                {range === "1m" ? t.done : `${t.done}/${t.scheduled}`}
                              </td>
                            );
                          })}
                          <td
                            colSpan={2}
                            className="px-3 py-2 text-right font-sans text-[11px] border-l"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            Avg {summaryStats.periodAdherence}%
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* State Legend */}
                  <div
                    className="px-4 py-2 border-t flex flex-wrap items-center gap-4 text-[10.5px]"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-3 h-3 rounded-[3px] flex items-center justify-center"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        <Check className="w-2 h-2 stroke-[3]" />
                      </span>
                      Done
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-3 h-3 rounded-[3px] border flex items-center justify-center"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <X className="w-2 h-2" />
                      </span>
                      Missed / Paused
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-3 h-3 rounded-[3px] border border-dashed opacity-60"
                        style={{ borderColor: "var(--border-strong)" }}
                      />
                      Rest Day
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-3 h-3 rounded-[3px] border"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                      Unlogged
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {isMobile && (
        <BottomSheet
          isOpen={mobileDisplayOpen}
          onClose={() => setMobileDisplayOpen(false)}
          title="Display"
          ariaLabel="Habits display options"
        >
          <div className="p-4 space-y-4">
            <div className="space-y-2">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                View Mode
              </div>
              <div className="grid grid-cols-2 gap-2">
                {modeTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = viewMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setViewMode(tab.id);
                        setMobileDisplayOpen(false);
                      }}
                      className="h-10 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: active ? "var(--accent)" : "var(--text-secondary)",
                      }}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {showRangeSwitcher && (
              <div
                className="space-y-2 pt-3 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Range
                </div>
                <div
                  className="grid grid-cols-3 p-1 rounded-xl border gap-1"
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
                        aria-pressed={active}
                        onClick={() => {
                          setRange(opt.id);
                          setMobileDisplayOpen(false);
                        }}
                        className="h-9 rounded-lg text-xs tabular-nums font-semibold transition-colors cursor-pointer"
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
              </div>
            )}
          </div>
        </BottomSheet>
      )}

      {isMobile && (() => {
        const activeFilterCount =
          (filterChip !== "all" ? 1 : 0) + (sortMode !== "manual" ? 1 : 0);
        const sortOptions: { id: HabitSortMode; label: string }[] = [
          { id: "manual", label: "Manual Order" },
          { id: "streak", label: "Streak" },
          { id: "adherence", label: "Adherence" },
          { id: "name", label: "Name" },
        ];
        return (
          <BottomSheet
            isOpen={filtersOpen}
            onClose={() => setFiltersOpen(false)}
            title="Filters"
            ariaLabel="Habit filters"
            headerActions={
              activeFilterCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setFilterChip("all");
                    setSortMode("manual");
                  }}
                  className="px-2 h-8 rounded-md text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  Reset all
                </button>
              ) : undefined
            }
          >
            <div className="p-4 space-y-4">
              <div className="space-y-2">
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Status
                </div>
                <div className="flex flex-wrap gap-2">
                  {filterChips.map((chip) => {
                    const active = filterChip === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setFilterChip(chip.id)}
                        aria-pressed={active}
                        className="h-9 px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active ? "var(--accent)" : "var(--text-secondary)",
                        }}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="space-y-2 pt-3 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Sort
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {sortOptions.map((opt) => {
                    const active = sortMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSortMode(opt.id)}
                        aria-pressed={active}
                        className="h-10 px-3 rounded-xl border text-xs font-medium text-left transition-colors cursor-pointer truncate"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active ? "var(--accent)" : "var(--text-secondary)",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </BottomSheet>
        );
      })()}

      <CreateHabitModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
};
