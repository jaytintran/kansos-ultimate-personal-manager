import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Calendar,
  CalendarOff,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CornerDownLeft,
  ExternalLink,
  PanelRight,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import type { Entry } from "../../types";
import { getTodayKey } from "../../utils/date";
import {
  addDaysToDateKey,
  AutofocusPlannerBlockStyle,
  AutofocusPlannerNoDurationStyle,
  AutofocusPlannerTab,
  computeDayRailLayout,
  formatMinutesLabel,
  formatPlannerDayHeading,
  getEntryDurationMinutes,
  getEntryScheduledDayKey,
  getIsoMinutesInDay,
  isEntryAllDayScheduled,
  makeAllDayDateIso,
  makeLocalDateTimeIso,
  PLANNER_BLOCK_STYLE_OPTIONS,
  PLANNER_MAX_WIDTH,
  PLANNER_MIN_WIDTH,
  PLANNER_MINUTE_PX,
  PLANNER_NO_DURATION_STYLE_OPTIONS,
  PLANNER_RAIL_HEIGHT_PX,
  PLANNER_SNAP_MINUTES,
  PLANNER_TOTAL_MINUTES,
  snapMinutes,
} from "../../lib/autofocusPlannerUtils";

export type PlannerExternalDropHover =
  | { kind: "planner-slot"; dateKey: string; minutes: number }
  | { kind: "planner-allday"; dateKey: string }
  | { kind: "planner-day"; dateKey: string }
  | { kind: "planner-blocked" }
  | null;

export interface PendingDayDropPrompt {
  entryId: string;
  dateKey: string;
}

interface FocusAutofocusPlannerDrawerProps {
  entries: Entry[];
  timeFormat: "12h" | "24h";
  width: number;
  activeTab: AutofocusPlannerTab;
  onChangeWidth: (width: number) => void;
  onChangeTab: (tab: AutofocusPlannerTab) => void;
  onClose: () => void;
  onUpdateEntry: (id: string, patch: Partial<Entry>) => void;
  onOpenEntry?: (entry: Entry) => void;
  onJumpToTimelineDate?: (dateKey: string) => void;
  draggingEntry: Entry | null;
  draggingEligible: boolean;
  externalDropHover: PlannerExternalDropHover;
  pendingDayPrompt: PendingDayDropPrompt | null;
  onCancelDayPrompt: () => void;
  onCommitDayPrompt: (
    entryId: string,
    dateKey: string,
    timeMinutes: number | null,
    durationMinutes: number | null,
  ) => void;
  selectedDateKey: string;
  onChangeDateKey: (dateKey: string) => void;
  variant?: "docked" | "peek";
  onPinOpen?: () => void;
  blockStyle?: AutofocusPlannerBlockStyle;
  noDurationStyle?: AutofocusPlannerNoDurationStyle;
  onChangeBlockStyle?: (style: AutofocusPlannerBlockStyle) => void;
  onChangeNoDurationStyle?: (style: AutofocusPlannerNoDurationStyle) => void;
  showCompleted?: boolean;
  onChangeShowCompleted?: (next: boolean) => void;
  onToggleCompleteEntry?: (entry: Entry) => void;
  onReenterEntry?: (entry: Entry) => void;
  onDeleteEntry?: (entry: Entry) => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const QUICK_DURATIONS: Array<{ label: string; value: number | null }> = [
  { label: "Open", value: null },
  { label: "15m", value: 15 },
  { label: "30m", value: 30 },
  { label: "45m", value: 45 },
  { label: "1h", value: 60 },
  { label: "1.5h", value: 90 },
  { label: "2h", value: 120 },
];
const QUICK_TIMES = [
  { label: "09:00", mins: 9 * 60 },
  { label: "11:00", mins: 11 * 60 },
  { label: "14:00", mins: 14 * 60 },
  { label: "17:00", mins: 17 * 60 },
];

type BlockInteraction = {
  entryId: string;
  mode: "move" | "resize-start" | "resize-end";
  startClientY: number;
  origStartMin: number;
  origEndMin: number;
  origHasDuration: boolean;
  previewStartMin: number;
  previewEndMin: number;
  previewHasDuration: boolean;
  moved: boolean;
};

function isPlannerVisibleEntry(e: Entry, includeCompleted: boolean): boolean {
  if (e.archived) return false;
  if (!e.scheduledAt) return false;
  if (e.source === "autofocus") {
    if (e.autofocusResolution === "dismissed" || e.autofocusBucket === "dismissed") {
      return false;
    }
    if (!includeCompleted && e.completed) return false;
    return (e.autofocusType ?? "t") === "t";
  }
  if (!includeCompleted && e.completed) return false;
  return e.type === "task" || e.type === "timeblock" || e.type === "event";
}

function canToggleCompleteInPlanner(e: Entry): boolean {
  if (e.source === "autofocus") {
    return (e.autofocusType ?? "t") === "t";
  }
  return e.type === "task" || e.type === "timeblock";
}

type PlannerContextMenuState = {
  entryId: string;
  dayKey: string;
  x: number;
  y: number;
};

export const FocusAutofocusPlannerDrawer: React.FC<
  FocusAutofocusPlannerDrawerProps
> = ({
  entries,
  timeFormat,
  width,
  activeTab,
  onChangeWidth,
  onChangeTab,
  onClose,
  onUpdateEntry,
  onOpenEntry,
  onJumpToTimelineDate,
  draggingEntry,
  draggingEligible,
  externalDropHover,
  pendingDayPrompt,
  onCancelDayPrompt,
  onCommitDayPrompt,
  selectedDateKey,
  onChangeDateKey,
  variant = "docked",
  onPinOpen,
  blockStyle = "crisp-card",
  noDurationStyle = "time-pin",
  onChangeBlockStyle,
  onChangeNoDurationStyle,
  showCompleted = true,
  onChangeShowCompleted,
  onToggleCompleteEntry,
  onReenterEntry,
  onDeleteEntry,
}) => {
  const todayKey = getTodayKey();
  const railScrollRef = useRef<HTMLDivElement | null>(null);
  const autoScrolledKeyRef = useRef<string | null>(null);
  const suppressClickRef = useRef(false);
  const suppressClickTimerRef = useRef<number | null>(null);
  const displayPopoverRef = useRef<HTMLDivElement | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const [displayPopoverOpen, setDisplayPopoverOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<PlannerContextMenuState | null>(null);
  const [visibleDayCount, setVisibleDayCount] = useState(10);
  const [interaction, setInteraction] = useState<BlockInteraction | null>(null);
  const [promptTimeStr, setPromptTimeStr] = useState("");
  const [promptDuration, setPromptDuration] = useState<number | null>(null);

  // Clean up stray click-suppression timer on unmount
  useEffect(() => {
    return () => {
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current);
      }
    };
  }, []);

  // Close Display popover on outside click / Escape
  useEffect(() => {
    if (!displayPopoverOpen) return;
    const onPointerDown = (ev: PointerEvent) => {
      if (
        displayPopoverRef.current &&
        ev.target instanceof Node &&
        !displayPopoverRef.current.contains(ev.target)
      ) {
        setDisplayPopoverOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setDisplayPopoverOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [displayPopoverOpen]);

  // Close right-click context menu on outside click / Escape / scroll
  useEffect(() => {
    if (!contextMenu) return;
    const onPointerDown = (ev: PointerEvent) => {
      if (
        contextMenuRef.current &&
        ev.target instanceof Node &&
        contextMenuRef.current.contains(ev.target)
      ) {
        return;
      }
      setContextMenu(null);
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setContextMenu(null);
    };
    const onScroll = () => setContextMenu(null);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [contextMenu]);

  const openContextMenu = (
    e: React.MouseEvent,
    entry: Entry,
    dayKey: string,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 224;
    const menuHeight = 260;
    const x =
      typeof window !== "undefined"
        ? Math.max(8, Math.min(e.clientX, window.innerWidth - menuWidth - 8))
        : e.clientX;
    const y =
      typeof window !== "undefined"
        ? Math.max(8, Math.min(e.clientY, window.innerHeight - menuHeight - 8))
        : e.clientY;
    setContextMenu({ entryId: entry.id, dayKey, x, y });
  };

  // Reset inline prompt inputs whenever a new day drop happens
  useEffect(() => {
    if (!pendingDayPrompt) return;
    const entry = entries.find((e) => e.id === pendingDayPrompt.entryId);
    setPromptTimeStr("");
    setPromptDuration(entry ? getEntryDurationMinutes(entry) : null);
  }, [pendingDayPrompt, entries]);

  // All entries relevant to the planner (both Autofocus [t] and Timeline tasks/events/timeblocks)
  const plannerEntriesByDay = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const e of entries) {
      if (!isPlannerVisibleEntry(e, showCompleted)) continue;
      const dayKey = getEntryScheduledDayKey(e);
      if (!dayKey) continue;
      const list = map.get(dayKey);
      if (list) list.push(e);
      else map.set(dayKey, [e]);
    }
    return map;
  }, [entries, showCompleted]);

  const selectedDayEntries = plannerEntriesByDay.get(selectedDateKey) ?? [];
  const selectedDayAllDay = useMemo(
    () =>
      selectedDayEntries
        .filter((e) => isEntryAllDayScheduled(e))
        .sort((a, b) => a.title.localeCompare(b.title)),
    [selectedDayEntries],
  );
  const selectedDayBlocks = useMemo(
    () => computeDayRailLayout(selectedDayEntries),
    [selectedDayEntries],
  );

  // Live current-time line for Today
  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  useEffect(() => {
    const id = window.setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Auto-scroll 24h rail when tab opens or date changes
  useEffect(() => {
    if (activeTab !== "day") return;
    const scroller = railScrollRef.current;
    if (!scroller) return;
    if (autoScrolledKeyRef.current === selectedDateKey) return;
    autoScrolledKeyRef.current = selectedDateKey;
    let targetMin = 8 * 60;
    if (selectedDateKey === todayKey) {
      targetMin = Math.max(0, nowMinutes - 90);
    } else if (selectedDayBlocks.length > 0) {
      targetMin = Math.max(0, selectedDayBlocks[0].startMin - 60);
    }
    scroller.scrollTop = targetMin * PLANNER_MINUTE_PX;
  }, [activeTab, selectedDateKey, todayKey, nowMinutes, selectedDayBlocks]);

  // Global pointer listeners for block move / top-resize / bottom-resize
  useEffect(() => {
    if (!interaction) return;
    const onMove = (ev: PointerEvent) => {
      const deltaY = ev.clientY - interaction.startClientY;
      const deltaMin = Math.round(deltaY / PLANNER_MINUTE_PX / PLANNER_SNAP_MINUTES) * PLANNER_SNAP_MINUTES;
      const moved = interaction.moved || Math.abs(deltaY) >= 3;

      if (interaction.mode === "move") {
        const span = interaction.origHasDuration
          ? Math.max(PLANNER_SNAP_MINUTES, interaction.origEndMin - interaction.origStartMin)
          : 0;
        const maxStart = interaction.origHasDuration
          ? PLANNER_TOTAL_MINUTES - span
          : PLANNER_TOTAL_MINUTES - PLANNER_SNAP_MINUTES;
        const nextStart = Math.max(
          0,
          Math.min(maxStart, snapMinutes(interaction.origStartMin + deltaMin)),
        );
        const nextEnd = interaction.origHasDuration ? nextStart + span : nextStart;
        setInteraction((prev) =>
          prev
            ? {
                ...prev,
                previewStartMin: nextStart,
                previewEndMin: nextEnd,
                moved,
              }
            : null,
        );
      } else if (interaction.mode === "resize-end") {
        const nextEnd = Math.max(
          interaction.origStartMin + PLANNER_SNAP_MINUTES,
          Math.min(PLANNER_TOTAL_MINUTES, snapMinutes(
            (interaction.origHasDuration ? interaction.origEndMin : interaction.origStartMin + 15) + deltaMin,
          )),
        );
        setInteraction((prev) =>
          prev
            ? {
                ...prev,
                previewEndMin: Math.max(prev.origStartMin + PLANNER_SNAP_MINUTES, nextEnd),
                previewHasDuration: true,
                moved: true,
              }
            : null,
        );
      } else if (interaction.mode === "resize-start") {
        const anchorEnd = interaction.origHasDuration
          ? interaction.origEndMin
          : Math.min(PLANNER_TOTAL_MINUTES, interaction.origStartMin + 30);
        const nextStart = Math.max(
          0,
          Math.min(anchorEnd - PLANNER_SNAP_MINUTES, snapMinutes(interaction.origStartMin + deltaMin)),
        );
        setInteraction((prev) =>
          prev
            ? {
                ...prev,
                previewStartMin: nextStart,
                previewEndMin: anchorEnd,
                previewHasDuration: true,
                moved: true,
              }
            : null,
        );
      }
    };

    const onUp = () => {
      const current = interaction;
      setInteraction(null);
      if (!current.moved) return;

      // Suppress the browser's follow-up click event so dragging/resizing never opens detail modal
      suppressClickRef.current = true;
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current);
      }
      suppressClickTimerRef.current = window.setTimeout(() => {
        suppressClickRef.current = false;
        suppressClickTimerRef.current = null;
      }, 280);

      const patch: Partial<Entry> = {
        scheduledAt: makeLocalDateTimeIso(selectedDateKey, current.previewStartMin),
        scheduledAllDay: false,
      };
      if (current.previewHasDuration) {
        const dur = Math.max(
          PLANNER_SNAP_MINUTES,
          current.previewEndMin - current.previewStartMin,
        );
        patch.durationMinutes = dur;
        patch.endAt = makeLocalDateTimeIso(
          selectedDateKey,
          Math.min(PLANNER_TOTAL_MINUTES - 1, current.previewStartMin + dur),
        );
      } else {
        patch.endAt = null;
        patch.durationMinutes = null;
      }
      onUpdateEntry(current.entryId, patch);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [interaction, onUpdateEntry, selectedDateKey]);

  // Resizable left-edge divider handler
  const handleStartResizePane = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = width;
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(
        PLANNER_MIN_WIDTH,
        Math.min(PLANNER_MAX_WIDTH, startWidth + (startX - ev.clientX)),
      );
      onChangeWidth(next);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const dayList = useMemo(
    () => Array.from({ length: visibleDayCount }, (_, i) => addDaysToDateKey(todayKey, i)),
    [todayKey, visibleDayCount],
  );

  const isSelectedToday = selectedDateKey === todayKey;
  const isBlockedDrag =
    Boolean(draggingEntry && !draggingEligible && externalDropHover?.kind === "planner-blocked");

  const handleUnschedule = (e: React.MouseEvent, entryId: string) => {
    e.stopPropagation();
    onUpdateEntry(entryId, {
      scheduledAt: null,
      endAt: null,
      scheduledAllDay: false,
    });
  };

  const parseTimeInputToMinutes = (raw: string): number | null => {
    if (!raw || !raw.includes(":")) return null;
    const [hh, mm] = raw.split(":").map((n) => parseInt(n, 10));
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
    return Math.max(0, Math.min(PLANNER_TOTAL_MINUTES - 1, hh * 60 + mm));
  };

  const promptedEntry = pendingDayPrompt
    ? entries.find((e) => e.id === pendingDayPrompt.entryId) ?? null
    : null;

  const isPeek = variant === "peek";

  return (
    <aside
      data-af-planner-drawer="true"
      data-af-planner-tab={activeTab}
      data-af-planner-variant={variant}
      className={
        isPeek
          ? "hidden lg:flex flex-col fixed top-0 right-0 bottom-0 z-40 border-l h-dvh overflow-hidden animate-in slide-in-from-right duration-150"
          : "relative hidden lg:flex flex-col shrink-0 border-l h-dvh sticky top-0 z-20 overflow-hidden"
      }
      style={{
        width,
        backgroundColor: "var(--bg-surface)",
        borderColor:
          draggingEntry && draggingEligible && externalDropHover
            ? "var(--accent)"
            : "var(--border-subtle)",
        boxShadow: isPeek ? "var(--shadow-popover, -8px 0 32px rgba(0,0,0,0.18))" : "none",
      }}
      aria-label={isPeek ? "Autofocus Planner Auto-Peek Drawer" : "Autofocus Planner Sidebar"}
    >
      {/* Left Resizable Divider Handle */}
      <div
        onPointerDown={handleStartResizePane}
        title="Drag to resize Planner width"
        className="absolute left-0 top-0 bottom-0 w-1.5 -ml-0.5 cursor-col-resize z-30 hover:bg-[var(--accent)]/35 transition-colors"
      />

      {/* Drawer Header */}
      <div
        className="relative shrink-0 px-3 py-2.5 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="inline-flex p-0.5 rounded-lg border"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
          role="tablist"
          aria-label="Planner view mode"
        >
          {(
            [
              { id: "day", label: "Scheduler" },
              { id: "days", label: "Planner" },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeTab(t.id)}
                className="h-6 px-2.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--bg-surface)" : "transparent",
                  color: active ? "var(--text-primary)" : "var(--text-muted)",
                  boxShadow: active ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isPeek && onPinOpen && (
            <button
              type="button"
              onClick={onPinOpen}
              title="Pin Planner sidebar open"
              className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--accent-soft)] cursor-pointer transition-colors"
              style={{ color: "var(--accent)" }}
            >
              <PanelRight className="w-3 h-3" />
              <span>Dock</span>
            </button>
          )}
          {/* Display style popover button */}
          <div ref={displayPopoverRef}>
            <button
              type="button"
              onClick={() => setDisplayPopoverOpen((o) => !o)}
              aria-haspopup="dialog"
              aria-expanded={displayPopoverOpen}
              aria-label="Planner display styles"
              title="Display styles (blocks & no-duration tasks)"
              className="h-6 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors hover:bg-[var(--bg-canvas)]"
              style={{
                backgroundColor: displayPopoverOpen
                  ? "var(--accent-soft)"
                  : "transparent",
                color: displayPopoverOpen
                  ? "var(--accent)"
                  : "var(--text-secondary)",
              }}
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span className="hidden sm:inline">Display</span>
            </button>

            {displayPopoverOpen && (
              <div
                role="dialog"
                aria-label="Planner display options"
                className="absolute right-2.5 top-[calc(100%+4px)] z-50 w-[264px] max-w-[calc(100%-20px)] max-h-[calc(100dvh-64px)] overflow-y-auto rounded-xl border p-2 space-y-2.5"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover, 0 12px 32px rgba(0,0,0,0.22))",
                }}
              >
                {/* Show / Hide completed items toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={showCompleted}
                  onClick={() => onChangeShowCompleted?.(!showCompleted)}
                  className="w-full px-1.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                >
                  <span className="min-w-0">
                    <span
                      className="block text-[11px] font-medium leading-tight"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Show completed items
                    </span>
                    <span
                      className="block text-[10px] leading-tight"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {showCompleted
                        ? "Shown muted with strikethrough"
                        : "Hidden from Scheduler & Planner"}
                    </span>
                  </span>
                  <span
                    className="w-7 h-4 rounded-full p-0.5 transition-colors shrink-0 flex items-center"
                    style={{
                      backgroundColor: showCompleted
                        ? "var(--accent)"
                        : "var(--border-strong)",
                    }}
                  >
                    <span
                      className={`w-3 h-3 rounded-full bg-white shadow-xs transition-transform ${
                        showCompleted ? "translate-x-3" : "translate-x-0"
                      }`}
                    />
                  </span>
                </button>

                <div
                  className="h-px"
                  style={{ backgroundColor: "var(--border-subtle)" }}
                />

                {/* Section 1: General Task Block Styles */}
                <div className="space-y-1">
                  <div
                    className="px-1.5 pt-0.5 text-[10px] font-mono uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Task Block Style
                  </div>
                  <div className="space-y-0.5">
                    {PLANNER_BLOCK_STYLE_OPTIONS.map((opt) => {
                      const active = blockStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeBlockStyle?.(opt.id)}
                          className="w-full px-1.5 py-1.5 rounded-lg flex items-center gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          {/* Mini visual swatch */}
                          <span className="w-8 h-5 shrink-0 flex items-center justify-center">
                            {opt.id === "crisp-card" && (
                              <span
                                className="w-7 h-4 rounded-[3px] border"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "var(--border-subtle)",
                                  borderLeftWidth: 3,
                                  borderLeftColor: "var(--accent)",
                                }}
                              />
                            )}
                            {opt.id === "soft-tint" && (
                              <span
                                className="w-7 h-4 rounded-md"
                                style={{
                                  backgroundColor: "color-mix(in srgb, var(--accent) 22%, var(--bg-surface))",
                                }}
                              />
                            )}
                            {opt.id === "outlined-ticket" && (
                              <span
                                className="w-7 h-4 rounded-[3px] border flex items-center pl-1"
                                style={{
                                  backgroundColor: "transparent",
                                  borderColor: "var(--accent)",
                                }}
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-full"
                                  style={{ backgroundColor: "var(--accent)" }}
                                />
                              </span>
                            )}
                            {opt.id === "solid-accent" && (
                              <span
                                className="w-7 h-4 rounded-[4px]"
                                style={{ backgroundColor: "var(--accent)" }}
                              />
                            )}
                            {opt.id === "left-dot" && (
                              <span className="w-7 h-4 flex items-start gap-1 pt-0.5 pl-0.5">
                                <span className="flex flex-col items-center">
                                  <span
                                    className="w-1.5 h-1.5 rounded-full"
                                    style={{ backgroundColor: "var(--accent)" }}
                                  />
                                  <span
                                    className="w-[1.5px] h-2"
                                    style={{ backgroundColor: "color-mix(in srgb, var(--accent) 55%, transparent)" }}
                                  />
                                </span>
                                <span
                                  className="w-4 h-1 rounded-full mt-0.5"
                                  style={{ backgroundColor: "var(--text-muted)" }}
                                />
                              </span>
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className="block text-[11px] font-medium leading-tight truncate"
                              style={{
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-primary)",
                              }}
                            >
                              {opt.label}
                            </span>
                            <span
                              className="block text-[10px] leading-tight truncate"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {opt.hint}
                            </span>
                          </span>
                          {active && (
                            <Check
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: "var(--accent)" }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  className="h-px"
                  style={{ backgroundColor: "var(--border-subtle)" }}
                />

                {/* Section 2: No-Duration / Open-Ended Treatments */}
                <div className="space-y-1">
                  <div
                    className="px-1.5 text-[10px] font-mono uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    No-Duration Tasks
                  </div>
                  <div className="space-y-0.5">
                    {PLANNER_NO_DURATION_STYLE_OPTIONS.map((opt) => {
                      const active = noDurationStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeNoDurationStyle?.(opt.id)}
                          className="w-full px-1.5 py-1.5 rounded-lg flex items-center gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <span className="w-8 h-5 shrink-0 flex items-center justify-center">
                            {opt.id === "time-pin" && (
                              <span className="w-7 flex items-center">
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: "var(--accent)" }}
                                />
                                <span
                                  className="ml-0.5 h-3 flex-1 rounded-full border"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "color-mix(in srgb, var(--accent) 55%, var(--border-subtle))",
                                  }}
                                />
                              </span>
                            )}
                            {opt.id === "guide-line" && (
                              <span className="w-7 flex items-center">
                                <span
                                  className="h-[1.5px] w-full relative"
                                  style={{ backgroundColor: "var(--accent)" }}
                                >
                                  <span
                                    className="absolute left-0.5 -top-[5px] w-4 h-2.5 rounded-full"
                                    style={{ backgroundColor: "var(--accent)" }}
                                  />
                                </span>
                              </span>
                            )}
                            {opt.id === "notched-ticket" && (
                              <span
                                className="w-7 h-4 rounded-[2px] border relative flex items-center justify-center"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "color-mix(in srgb, var(--accent) 60%, var(--border-subtle))",
                                }}
                              >
                                <span
                                  className="w-1 h-2 rounded-r-full absolute -left-[1px]"
                                  style={{ backgroundColor: "var(--bg-elevated)" }}
                                />
                                <span
                                  className="w-3.5 h-0.5 rounded-full"
                                  style={{ backgroundColor: "var(--accent)" }}
                                />
                              </span>
                            )}
                            {opt.id === "hollow-dashed" && (
                              <span
                                className="w-7 h-4 rounded-[4px] border border-dashed"
                                style={{
                                  backgroundColor: "transparent",
                                  borderColor: "var(--accent)",
                                }}
                              />
                            )}
                            {opt.id === "bookmark-ribbon" && (
                              <span
                                className="w-7 h-3.5 relative"
                                style={{
                                  backgroundColor: "color-mix(in srgb, var(--accent) 26%, var(--bg-surface))",
                                  borderLeft: "2.5px solid var(--accent)",
                                  clipPath:
                                    "polygon(0 0, 100% 0, calc(100% - 5px) 50%, 100% 100%, 0 100%)",
                                }}
                              />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className="block text-[11px] font-medium leading-tight truncate"
                              style={{
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-primary)",
                              }}
                            >
                              {opt.label}
                            </span>
                            <span
                              className="block text-[10px] leading-tight truncate"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {opt.hint}
                            </span>
                          </span>
                          {active && (
                            <Check
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: "var(--accent)" }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {onJumpToTimelineDate && (
            <button
              type="button"
              onClick={() => onJumpToTimelineDate(selectedDateKey)}
              title="Open this date in Timeline"
              className="h-6 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-canvas)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <ExternalLink className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={isPeek ? "Dismiss Planner preview" : "Collapse Planner sidebar"}
            title={isPeek ? "Dismiss preview" : "Collapse Planner"}
            className="h-6 w-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-canvas)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* TAB A: Full 24h Day Time-Blocks Rail */}
      {activeTab === "day" && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Date switcher bar */}
          <div
            className="shrink-0 px-2.5 py-2 border-b flex items-center justify-between gap-1.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={() => onChangeDateKey(addDaysToDateKey(selectedDateKey, -1))}
              aria-label="Previous day"
              className="h-6 w-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onChangeDateKey(todayKey)}
              className="px-2 py-0.5 rounded-md text-xs font-semibold truncate cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
              style={{
                color: isSelectedToday ? "var(--accent)" : "var(--text-primary)",
                backgroundColor: isSelectedToday
                  ? "var(--accent-soft)"
                  : "transparent",
              }}
              title="Click to jump to Today"
            >
              {formatPlannerDayHeading(selectedDateKey)}
            </button>

            <button
              type="button"
              onClick={() => onChangeDateKey(addDaysToDateKey(selectedDateKey, 1))}
              aria-label="Next day"
              className="h-6 w-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* All Day | Anytime drop tray */}
          <div
            data-af-planner-allday={selectedDateKey}
            className="shrink-0 px-2.5 py-2 border-b space-y-1 transition-colors"
            style={{
              borderColor:
                externalDropHover?.kind === "planner-allday" &&
                externalDropHover.dateKey === selectedDateKey
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              backgroundColor:
                externalDropHover?.kind === "planner-allday" &&
                externalDropHover.dateKey === selectedDateKey
                  ? "var(--accent-soft)"
                  : "var(--bg-canvas)",
            }}
          >
            <div className="flex items-center justify-between">
              <span
                className="text-[10px] font-mono uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                All Day | Anytime
              </span>
              <span
                className="text-[10px] font-mono tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {selectedDayAllDay.length}
              </span>
            </div>
            {selectedDayAllDay.length === 0 ? (
              <div
                className="text-[11px] py-0.5"
                style={{ color: "var(--text-muted)" }}
              >
                Drop a [t] task here for no specific time
              </div>
            ) : (
              <div className="space-y-1 max-h-24 overflow-y-auto">
                {selectedDayAllDay.map((item) => {
                  const isAf = item.source === "autofocus";
                  const isDone = Boolean(item.completed);
                  return (
                    <div
                      key={item.id}
                      onClick={() => onOpenEntry?.(item)}
                      onContextMenu={(e) => openContextMenu(e, item, selectedDateKey)}
                      className={`group px-2 py-1 rounded-lg border text-[11px] flex items-center justify-between gap-1.5 cursor-pointer hover:border-[var(--accent)] ${
                        isDone ? "opacity-65" : ""
                      }`}
                      style={{
                        backgroundColor: isDone
                          ? "var(--bg-surface-subtle)"
                          : "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: isDone
                          ? "var(--text-muted)"
                          : "var(--text-primary)",
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <span
                          className="font-mono text-[9px] font-bold shrink-0"
                          style={{
                            color: isDone
                              ? "var(--text-muted)"
                              : isAf
                                ? "var(--accent)"
                                : "var(--color-entity-blue)",
                          }}
                        >
                          {isAf ? "[t]" : item.type.slice(0, 2).toUpperCase()}
                        </span>
                        <span className={`truncate ${isDone ? "line-through" : ""}`}>
                          {item.title || "Untitled"}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleUnschedule(e, item.id)}
                        title="Unschedule"
                        className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Scrollable 24-hour 15-minute snap grid */}
          <div
            ref={railScrollRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain relative"
            style={{ backgroundColor: "var(--bg-canvas)" }}
          >
            <div
              data-af-planner-rail={selectedDateKey}
              className="relative select-none"
              style={{ height: PLANNER_RAIL_HEIGHT_PX }}
            >
              {/* Hourly lines + 15m tick lines */}
              {HOURS.map((hour) => {
                const topPx = hour * 60 * PLANNER_MINUTE_PX;
                return (
                  <div
                    key={hour}
                    className="absolute left-0 right-0 pointer-events-none"
                    style={{ top: topPx, height: 60 * PLANNER_MINUTE_PX }}
                  >
                    <div
                      className="absolute left-0 right-0 top-0 border-t flex items-start"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <span
                        className="w-11 pr-1.5 pt-0.5 text-right text-[10px] font-mono tabular-nums shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {formatMinutesLabel(hour * 60, timeFormat)}
                      </span>
                    </div>
                    {[15, 30, 45].map((q) => (
                      <div
                        key={q}
                        className="absolute left-11 right-0 border-t border-dashed"
                        style={{
                          top: q * PLANNER_MINUTE_PX,
                          borderColor:
                            q === 30
                              ? "color-mix(in srgb, var(--border-subtle) 75%, transparent)"
                              : "color-mix(in srgb, var(--border-subtle) 35%, transparent)",
                        }}
                      />
                    ))}
                  </div>
                );
              })}

              {/* Current-time indicator line */}
              {isSelectedToday && (
                <div
                  className="absolute left-10 right-1 z-20 pointer-events-none flex items-center"
                  style={{ top: nowMinutes * PLANNER_MINUTE_PX - 1 }}
                >
                  <span
                    className="w-2 h-2 rounded-full -ml-1 shrink-0"
                    style={{ backgroundColor: "var(--danger)" }}
                  />
                  <div
                    className="flex-1 h-[1.5px]"
                    style={{ backgroundColor: "var(--danger)" }}
                  />
                </div>
              )}

              {/* Live external drag snap indicator */}
              {draggingEntry &&
                draggingEligible &&
                externalDropHover?.kind === "planner-slot" &&
                externalDropHover.dateKey === selectedDateKey && (() => {
                  const previewDur = getEntryDurationMinutes(draggingEntry);
                  const hPx = previewDur
                    ? Math.max(18, previewDur * PLANNER_MINUTE_PX)
                    : 24;
                  return (
                    <div
                      className="absolute left-12 right-2 z-20 pointer-events-none rounded-md px-2 py-0.5 flex items-center justify-between text-[10px] font-semibold"
                      style={{
                        top: externalDropHover.minutes * PLANNER_MINUTE_PX,
                        height: hPx,
                        backgroundColor: "var(--accent-soft)",
                        border: previewDur
                          ? "1.5px solid var(--accent)"
                          : "1.5px dashed var(--accent)",
                        color: "var(--accent)",
                      }}
                    >
                      <span className="truncate">
                        {formatMinutesLabel(externalDropHover.minutes, timeFormat)}{" "}
                        · {draggingEntry.title || "Task"}
                      </span>
                      <span className="font-mono shrink-0 ml-1">
                        {previewDur ? `${previewDur}m` : "Open"}
                      </span>
                    </div>
                  );
                })()}

              {/* Scheduled blocks & no-duration open-ended markers */}
              {selectedDayBlocks.map((block) => {
                const active = interaction?.entryId === block.entry.id;
                const startMin = active ? interaction.previewStartMin : block.startMin;
                const endMin = active ? interaction.previewEndMin : block.endMin;
                const hasDuration = active
                  ? interaction.previewHasDuration
                  : block.hasDuration;
                const topPx = startMin * PLANNER_MINUTE_PX;
                const isNoDuration = !hasDuration;
                const heightPx = isNoDuration
                  ? noDurationStyle === "notched-ticket"
                    ? 34
                    : noDurationStyle === "hollow-dashed"
                      ? 28
                      : noDurationStyle === "guide-line"
                        ? 22
                        : 24
                  : Math.max(18, (endMin - startMin) * PLANNER_MINUTE_PX);

                const isSolidTimed = !isNoDuration && blockStyle === "solid-accent";
                const isLeftDotTimed = !isNoDuration && blockStyle === "left-dot";
                const isAf = block.entry.source === "autofocus";
                const accentVar = isAf
                  ? "var(--accent)"
                  : block.entry.type === "event"
                    ? "var(--color-entity-blue)"
                    : "var(--warning)";
                const colWidthPct = 100 / block.totalCols;
                const leftOffset = `calc(46px + (100% - 54px) * ${
                  (block.col * colWidthPct) / 100
                })`;
                const widthCalc = `calc((100% - 54px) * ${colWidthPct / 100} - ${
                  block.totalCols > 1 ? 3 : 0
                }px)`;

                const startInteractive = (
                  e: React.PointerEvent,
                  mode: BlockInteraction["mode"],
                ) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  e.preventDefault();
                  setInteraction({
                    entryId: block.entry.id,
                    mode,
                    startClientY: e.clientY,
                    origStartMin: block.startMin,
                    origEndMin: block.hasDuration
                      ? block.endMin
                      : block.startMin,
                    origHasDuration: block.hasDuration,
                    previewStartMin: block.startMin,
                    previewEndMin: block.hasDuration
                      ? block.endMin
                      : block.startMin,
                    previewHasDuration: block.hasDuration,
                    moved: false,
                  });
                };

                const handleBlockClick = (e: React.MouseEvent) => {
                  e.stopPropagation();
                  if (suppressClickRef.current) {
                    suppressClickRef.current = false;
                    return;
                  }
                  onOpenEntry?.(block.entry);
                };

                const unscheduleBtn = (invertColor = false) => (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => handleUnschedule(e, block.entry.id)}
                    title="Unschedule"
                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded cursor-pointer shrink-0 transition-opacity hover:bg-black/10"
                    style={{
                      color: invertColor
                        ? "rgba(255,255,255,0.9)"
                        : "var(--text-muted)",
                    }}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                );

                const resizeHandles = (barColor: string, showAlways = false) => (
                  <>
                    <div
                      onPointerDown={(e) => startInteractive(e, "resize-start")}
                      onClick={(e) => e.stopPropagation()}
                      className="absolute top-0 left-0 right-0 h-1.5 cursor-ns-resize z-20"
                    />
                    <div
                      onPointerDown={(e) => startInteractive(e, "resize-end")}
                      onClick={(e) => e.stopPropagation()}
                      className="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize z-20 flex items-end justify-center pb-0.5"
                    >
                      <span
                        className={`w-6 h-0.5 rounded-full transition-opacity ${
                          showAlways
                            ? "opacity-55 group-hover:opacity-100"
                            : "opacity-0 group-hover:opacity-75"
                        }`}
                        style={{ backgroundColor: barColor }}
                      />
                    </div>
                  </>
                );

                const blockTitle = hasDuration
                  ? `${formatMinutesLabel(startMin, timeFormat)}–${formatMinutesLabel(endMin, timeFormat)} (${endMin - startMin}m) · Drag to move, edges to resize`
                  : `${formatMinutesLabel(startMin, timeFormat)} · Open-ended (no duration) — drag bottom edge to give it a duration`;

                const isCompleted = Boolean(block.entry.completed);

                // -------- COMPLETED MUTED BOX WITH STRIKETHROUGH --------
                if (isCompleted) {
                  return (
                    <div
                      key={block.entry.id}
                      onPointerDown={(e) => startInteractive(e, "move")}
                      onClick={handleBlockClick}
                      onContextMenu={(e) =>
                        openContextMenu(e, block.entry, selectedDateKey)
                      }
                      title={`${blockTitle} · Completed (right-click to restore)`}
                      className={`group absolute rounded-md border overflow-hidden cursor-grab active:cursor-grabbing opacity-65 transition-shadow ${
                        active ? "z-30 shadow-md" : "z-10 hover:z-20"
                      }`}
                      style={{
                        top: topPx,
                        height: isNoDuration ? 24 : heightPx,
                        left: leftOffset,
                        width: widthCalc,
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                        borderLeftWidth: 3,
                        borderLeftColor: "var(--border-strong)",
                      }}
                    >
                      <div className="px-2 py-0.5 h-full flex items-start justify-between gap-1 min-w-0">
                        <div className="min-w-0 flex-1 leading-tight pt-0.5">
                          <div
                            className="text-[11px] font-medium truncate line-through"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {block.entry.title || "Untitled"}
                          </div>
                          {!isNoDuration && heightPx >= 30 && (
                            <div
                              className="text-[9.5px] font-mono tabular-nums truncate"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {formatMinutesLabel(startMin, timeFormat)} · {endMin - startMin}m
                            </div>
                          )}
                        </div>
                        {unscheduleBtn()}
                      </div>
                      {resizeHandles("var(--border-strong)")}
                    </div>
                  );
                }

                // -------- NO-DURATION / OPEN-ENDED TREATMENTS --------
                if (isNoDuration) {
                  if (noDurationStyle === "guide-line") {
                    return (
                      <div
                        key={block.entry.id}
                        onPointerDown={(e) => startInteractive(e, "move")}
                        onClick={handleBlockClick}
                        onContextMenu={(e) =>
                          openContextMenu(e, block.entry, selectedDateKey)
                        }
                        title={blockTitle}
                        className={`group absolute cursor-grab active:cursor-grabbing flex items-center ${
                          active ? "z-30" : "z-10 hover:z-20"
                        }`}
                        style={{
                          top: topPx - 10,
                          height: 22,
                          left: leftOffset,
                          width: widthCalc,
                        }}
                      >
                        <div
                          className="absolute left-0 right-0 top-1/2 h-[1.5px] -translate-y-1/2 pointer-events-none"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${accentVar} 70%, transparent)`,
                          }}
                        />
                        <div
                          className="relative z-10 max-w-full inline-flex items-center gap-1 px-2 h-5 rounded-full border text-[10.5px] font-semibold shadow-sm"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: `color-mix(in srgb, ${accentVar} 65%, var(--border-subtle))`,
                            color: "var(--text-primary)",
                          }}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: accentVar }}
                          />
                          <span
                            className="font-mono text-[9.5px] tabular-nums shrink-0"
                            style={{ color: accentVar }}
                          >
                            {formatMinutesLabel(startMin, timeFormat)}
                          </span>
                          <span className="truncate">
                            {block.entry.title || "Untitled"}
                          </span>
                          {unscheduleBtn()}
                        </div>
                        {resizeHandles(accentVar)}
                      </div>
                    );
                  }

                  if (noDurationStyle === "time-pin") {
                    return (
                      <div
                        key={block.entry.id}
                        onPointerDown={(e) => startInteractive(e, "move")}
                        onClick={handleBlockClick}
                        onContextMenu={(e) =>
                          openContextMenu(e, block.entry, selectedDateKey)
                        }
                        title={blockTitle}
                        className={`group absolute cursor-grab active:cursor-grabbing flex items-center gap-1 ${
                          active ? "z-30" : "z-10 hover:z-20"
                        }`}
                        style={{
                          top: topPx - 4,
                          height: 24,
                          left: leftOffset,
                          width: widthCalc,
                        }}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0 -ml-1 ring-2"
                          style={{
                            backgroundColor: accentVar,
                            ["--tw-ring-color" as string]: "var(--bg-canvas)",
                          }}
                        />
                        <div
                          className="flex-1 min-w-0 h-6 px-2 rounded-full border flex items-center justify-between gap-1 transition-shadow group-hover:shadow-sm"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: `color-mix(in srgb, ${accentVar} 50%, var(--border-subtle))`,
                          }}
                        >
                          <div className="min-w-0 flex items-center gap-1.5">
                            <span
                              className="text-[10.5px] font-semibold truncate"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {block.entry.title || "Untitled"}
                            </span>
                            <span
                              className="text-[9.5px] font-mono tabular-nums shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {formatMinutesLabel(startMin, timeFormat)}
                            </span>
                          </div>
                          {unscheduleBtn()}
                        </div>
                        {resizeHandles(accentVar)}
                      </div>
                    );
                  }

                  if (noDurationStyle === "notched-ticket") {
                    return (
                      <div
                        key={block.entry.id}
                        onPointerDown={(e) => startInteractive(e, "move")}
                        onClick={handleBlockClick}
                        onContextMenu={(e) =>
                          openContextMenu(e, block.entry, selectedDateKey)
                        }
                        title={blockTitle}
                        className={`group absolute rounded-[5px] border cursor-grab active:cursor-grabbing transition-shadow ${
                          active ? "z-30 shadow-lg" : "z-10 hover:z-20"
                        }`}
                        style={{
                          top: topPx,
                          height: heightPx,
                          left: leftOffset,
                          width: widthCalc,
                          backgroundColor: "var(--bg-surface)",
                          borderColor: `color-mix(in srgb, ${accentVar} 55%, var(--border-subtle))`,
                          borderLeft: `3px solid ${accentVar}`,
                        }}
                      >
                        {/* Subtle right semicircular ticket notch */}
                        <span
                          aria-hidden="true"
                          className="absolute right-[-4px] top-1/2 -translate-y-1/2 w-2 h-3 rounded-l-full border border-r-0 pointer-events-none"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: `color-mix(in srgb, ${accentVar} 55%, var(--border-subtle))`,
                          }}
                        />
                        <div className="px-2 py-0.5 h-full flex items-center justify-between gap-1 min-w-0">
                          <div className="min-w-0 leading-tight">
                            <div
                              className="text-[11px] font-semibold truncate"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {block.entry.title || "Untitled"}
                            </div>
                            <div
                              className="text-[9px] font-mono tabular-nums flex items-center gap-1"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <span>{formatMinutesLabel(startMin, timeFormat)}</span>
                              <span>·</span>
                              <span style={{ color: accentVar }}>Any length</span>
                            </div>
                          </div>
                          <div className="pr-1">{unscheduleBtn()}</div>
                        </div>
                        {resizeHandles(accentVar, true)}
                      </div>
                    );
                  }

                  if (noDurationStyle === "hollow-dashed") {
                    return (
                      <div
                        key={block.entry.id}
                        onPointerDown={(e) => startInteractive(e, "move")}
                        onClick={handleBlockClick}
                        onContextMenu={(e) =>
                          openContextMenu(e, block.entry, selectedDateKey)
                        }
                        title={blockTitle}
                        className={`group absolute rounded-md border border-dashed cursor-grab active:cursor-grabbing transition-shadow ${
                          active ? "z-30 shadow-md" : "z-10 hover:z-20"
                        }`}
                        style={{
                          top: topPx,
                          height: heightPx,
                          left: leftOffset,
                          width: widthCalc,
                          backgroundColor: "transparent",
                          borderWidth: 1.5,
                          borderColor: `color-mix(in srgb, ${accentVar} 65%, transparent)`,
                        }}
                      >
                        <div className="px-2 h-full flex items-center justify-between gap-1 min-w-0">
                          <div className="min-w-0 flex items-center gap-1.5">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0 border"
                              style={{ borderColor: accentVar }}
                            />
                            <span
                              className="text-[10.5px] font-semibold truncate"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {block.entry.title || "Untitled"}
                            </span>
                            <span
                              className="text-[9.5px] font-mono tabular-nums shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {formatMinutesLabel(startMin, timeFormat)}
                            </span>
                          </div>
                          {unscheduleBtn()}
                        </div>
                        {resizeHandles(accentVar, true)}
                      </div>
                    );
                  }

                  // bookmark-ribbon
                  return (
                    <div
                      key={block.entry.id}
                      onPointerDown={(e) => startInteractive(e, "move")}
                      onClick={handleBlockClick}
                      onContextMenu={(e) =>
                        openContextMenu(e, block.entry, selectedDateKey)
                      }
                      title={blockTitle}
                      className={`group absolute cursor-grab active:cursor-grabbing ${
                        active ? "z-30" : "z-10 hover:z-20"
                      }`}
                      style={{
                        top: topPx,
                        height: 24,
                        left: leftOffset,
                        width: widthCalc,
                      }}
                    >
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${accentVar} 20%, var(--bg-surface))`,
                          borderLeft: `3px solid ${accentVar}`,
                          clipPath:
                            "polygon(0 0, 100% 0, calc(100% - 9px) 50%, 100% 100%, 0 100%)",
                        }}
                      />
                      <div className="relative z-10 pl-2 pr-3 h-full flex items-center justify-between gap-1 min-w-0">
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span
                            className="text-[10.5px] font-semibold truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {block.entry.title || "Untitled"}
                          </span>
                          <span
                            className="text-[9.5px] font-mono tabular-nums shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {formatMinutesLabel(startMin, timeFormat)}
                          </span>
                        </div>
                        {unscheduleBtn()}
                      </div>
                      {resizeHandles(accentVar)}
                    </div>
                  );
                }

                // -------- GENERAL TIMED TASK BLOCK STYLES --------
                let containerStyle: React.CSSProperties;
                let containerClass = `group absolute overflow-hidden cursor-grab active:cursor-grabbing transition-shadow ${
                  active ? "z-30 shadow-lg" : "z-10 hover:z-20"
                }`;

                if (blockStyle === "soft-tint") {
                  containerClass += " rounded-lg";
                  containerStyle = {
                    top: topPx,
                    height: heightPx,
                    left: leftOffset,
                    width: widthCalc,
                    backgroundColor: `color-mix(in srgb, ${accentVar} 15%, var(--bg-surface))`,
                  };
                } else if (blockStyle === "outlined-ticket") {
                  containerClass += " rounded-md border";
                  containerStyle = {
                    top: topPx,
                    height: heightPx,
                    left: leftOffset,
                    width: widthCalc,
                    backgroundColor: "color-mix(in srgb, var(--bg-surface) 92%, transparent)",
                    borderColor: `color-mix(in srgb, ${accentVar} 55%, var(--border-subtle))`,
                  };
                } else if (blockStyle === "solid-accent") {
                  containerClass += " rounded-md shadow-xs";
                  containerStyle = {
                    top: topPx,
                    height: heightPx,
                    left: leftOffset,
                    width: widthCalc,
                    backgroundColor: accentVar,
                  };
                } else if (blockStyle === "left-dot") {
                  containerClass += " rounded-md hover:bg-[var(--bg-surface-subtle)]/70";
                  containerStyle = {
                    top: topPx,
                    height: heightPx,
                    left: leftOffset,
                    width: widthCalc,
                    backgroundColor: active
                      ? "var(--bg-surface)"
                      : "transparent",
                  };
                } else {
                  // crisp-card (default)
                  containerClass += " rounded-md border";
                  containerStyle = {
                    top: topPx,
                    height: heightPx,
                    left: leftOffset,
                    width: widthCalc,
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    borderLeftWidth: 3,
                    borderLeftColor: accentVar,
                  };
                }

                return (
                  <div
                    key={block.entry.id}
                    onPointerDown={(e) => startInteractive(e, "move")}
                    onClick={handleBlockClick}
                    onContextMenu={(e) =>
                      openContextMenu(e, block.entry, selectedDateKey)
                    }
                    className={containerClass}
                    style={containerStyle}
                    title={blockTitle}
                  >
                    <div className="px-2 py-0.5 h-full flex items-start justify-between gap-1 min-w-0">
                      {isLeftDotTimed && (
                        <div className="flex flex-col items-center shrink-0 pt-1 h-full">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: accentVar }}
                          />
                          <span
                            className="w-[1.5px] flex-1 mt-0.5 rounded-full min-h-[4px]"
                            style={{
                              backgroundColor: `color-mix(in srgb, ${accentVar} 45%, transparent)`,
                            }}
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 leading-tight pt-0.5">
                        <div
                          className="text-[11px] font-semibold truncate flex items-center gap-1.5"
                          style={{
                            color: isSolidTimed
                              ? "#ffffff"
                              : "var(--text-primary)",
                          }}
                        >
                          {blockStyle === "outlined-ticket" && (
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: accentVar }}
                            />
                          )}
                          <span className="truncate">
                            {block.entry.title || "Untitled"}
                          </span>
                        </div>
                        {heightPx >= 30 && (
                          <div
                            className="text-[9.5px] font-mono tabular-nums truncate"
                            style={{
                              color: isSolidTimed
                                ? "rgba(255,255,255,0.82)"
                                : "var(--text-muted)",
                            }}
                          >
                            {formatMinutesLabel(startMin, timeFormat)} · {endMin - startMin}m
                          </div>
                        )}
                      </div>
                      {unscheduleBtn(isSolidTimed)}
                    </div>
                    {resizeHandles(isSolidTimed ? "rgba(255,255,255,0.8)" : accentVar)}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB B: Multi-Day Drop Strip (<Weekday> <DD/MM>, Today highlighted) */}
      {activeTab === "days" && (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2.5 space-y-2">
          {dayList.map((dayKey) => {
            const isToday = dayKey === todayKey;
            const dayItems = (plannerEntriesByDay.get(dayKey) ?? [])
              .slice()
              .sort((a, b) => {
                const aAll = isEntryAllDayScheduled(a) ? 0 : 1;
                const bAll = isEntryAllDayScheduled(b) ? 0 : 1;
                if (aAll !== bAll) return aAll - bAll;
                return (
                  getIsoMinutesInDay(a.scheduledAt!) -
                  getIsoMinutesInDay(b.scheduledAt!)
                );
              });
            const isHovered =
              externalDropHover?.kind === "planner-day" &&
              externalDropHover.dateKey === dayKey;
            const isPromptTarget =
              pendingDayPrompt && pendingDayPrompt.dateKey === dayKey;

            return (
              <div
                key={dayKey}
                data-af-planner-day={dayKey}
                className="rounded-xl border overflow-hidden transition-colors"
                style={{
                  backgroundColor: isHovered
                    ? "var(--accent-soft)"
                    : "var(--bg-canvas)",
                  borderColor: isHovered
                    ? "var(--accent)"
                    : isToday
                      ? "color-mix(in srgb, var(--accent) 55%, var(--border-subtle))"
                      : "var(--border-subtle)",
                }}
              >
                <div
                  className="px-2.5 py-1.5 flex items-center justify-between gap-2 border-b"
                  style={{
                    backgroundColor: isToday
                      ? "var(--accent-soft)"
                      : "var(--bg-surface-subtle)",
                    borderColor: isToday
                      ? "color-mix(in srgb, var(--accent) 28%, var(--border-subtle))"
                      : "var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onChangeDateKey(dayKey);
                      onChangeTab("day");
                    }}
                    className="text-xs font-semibold truncate cursor-pointer hover:underline"
                    style={{
                      color: isToday ? "var(--accent)" : "var(--text-primary)",
                    }}
                    title="Open Scheduler"
                  >
                    {formatPlannerDayHeading(dayKey)}
                  </button>
                  <span
                    className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded shrink-0"
                    style={{
                      backgroundColor: isToday
                        ? "var(--accent)"
                        : "var(--bg-canvas)",
                      color: isToday ? "var(--accent-fg)" : "var(--text-muted)",
                    }}
                  >
                    {dayItems.length}
                  </span>
                </div>

                {/* Inline optional-time prompt after dropping onto this day card */}
                {isPromptTarget && promptedEntry && (
                  <div
                    className="p-2 border-b space-y-2"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--accent)",
                    }}
                  >
                    <div
                      className="text-[11px] font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Schedule &ldquo;{promptedEntry.title || "Untitled"}&rdquo;
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {QUICK_TIMES.map((qt) => {
                        const val = `${String(Math.floor(qt.mins / 60)).padStart(2, "0")}:00`;
                        const active = promptTimeStr === val;
                        return (
                          <button
                            key={qt.label}
                            type="button"
                            onClick={() => setPromptTimeStr(active ? "" : val)}
                            className="h-6 px-1.5 rounded border text-[10px] font-mono cursor-pointer"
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
                            {qt.label}
                          </button>
                        );
                      })}
                      <input
                        type="time"
                        step={900}
                        value={promptTimeStr}
                        onChange={(e) => setPromptTimeStr(e.target.value)}
                        aria-label="Optional start time"
                        className="h-6 px-1.5 rounded border text-[10px] font-mono outline-none"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                    {promptTimeStr && (
                      <div className="flex flex-wrap gap-1">
                        {QUICK_DURATIONS.map((qd) => {
                          const active = promptDuration === qd.value;
                          return (
                            <button
                              key={qd.label}
                              type="button"
                              onClick={() => setPromptDuration(qd.value)}
                              className="h-5 px-1.5 rounded border text-[10px] font-mono cursor-pointer"
                              style={{
                                backgroundColor: active
                                  ? "var(--accent-soft)"
                                  : "var(--bg-surface)",
                                borderColor: active
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                              }}
                            >
                              {qd.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const mins = parseTimeInputToMinutes(promptTimeStr);
                          onCommitDayPrompt(
                            pendingDayPrompt.entryId,
                            dayKey,
                            mins,
                            mins !== null ? promptDuration : null,
                          );
                        }}
                        className="flex-1 h-7 px-2 rounded-lg text-[11px] font-semibold cursor-pointer"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        {promptTimeStr ? "Set Time" : "All Day | Anytime"}
                      </button>
                      <button
                        type="button"
                        onClick={onCancelDayPrompt}
                        className="h-7 px-2 rounded-lg border text-[11px] cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="p-2 space-y-1">
                  {dayItems.length === 0 ? (
                    <div
                      className="text-[11px] py-1 text-center"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Drop a [t] task here
                    </div>
                  ) : (
                    dayItems.map((item) => {
                      const isAf = item.source === "autofocus";
                      const isAllDay = isEntryAllDayScheduled(item);
                      const dur = getEntryDurationMinutes(item);
                      const isDone = Boolean(item.completed);
                      return (
                        <div
                          key={item.id}
                          onClick={() => onOpenEntry?.(item)}
                          onContextMenu={(e) => openContextMenu(e, item, dayKey)}
                          className={`group px-2 py-1 rounded-lg border text-[11px] flex items-center justify-between gap-1.5 cursor-pointer hover:border-[var(--accent)] ${
                            isDone ? "opacity-65" : ""
                          }`}
                          style={{
                            backgroundColor: isDone
                              ? "var(--bg-surface-subtle)"
                              : "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: isDone
                              ? "var(--text-muted)"
                              : "var(--text-primary)",
                          }}
                        >
                          <div className="min-w-0 flex items-center gap-1.5">
                            <span
                              className="text-[10px] font-mono tabular-nums shrink-0"
                              style={{
                                color: isDone
                                  ? "var(--text-muted)"
                                  : isAf
                                    ? "var(--accent)"
                                    : "var(--text-muted)",
                              }}
                            >
                              {isAllDay
                                ? "All Day"
                                : formatMinutesLabel(
                                    getIsoMinutesInDay(item.scheduledAt!),
                                    timeFormat,
                                  )}
                            </span>
                            <span
                              className={`truncate ${isDone ? "line-through" : ""}`}
                            >
                              {item.title || "Untitled"}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {!isAllDay && dur && (
                              <span
                                className="text-[9.5px] font-mono"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {dur}m
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => handleUnschedule(e, item.id)}
                              title="Unschedule"
                              className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => setVisibleDayCount((c) => c + 7)}
            className="w-full h-8 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Load 7 more days</span>
          </button>
        </div>
      )}

      {/* Disabled hint overlay when an ineligible item is dragged over the drawer */}
      {isBlockedDrag && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center p-4 backdrop-blur-[2px] pointer-events-none"
          style={{ backgroundColor: "rgba(0,0,0,0.28)" }}
        >
          <div
            className="rounded-xl border px-3.5 py-2.5 text-center space-y-0.5 shadow-lg max-w-[240px]"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
          >
            <div
              className="text-xs font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Tasks only
            </div>
            <div
              className="text-[11px]"
              style={{ color: "var(--text-secondary)" }}
            >
              Only open [t] items can be scheduled onto the Planner.
            </div>
          </div>
        </div>
      )}

      {/* Right-click Context Menu Portal */}
      {contextMenu &&
        typeof document !== "undefined" &&
        (() => {
          const targetEntry = entries.find((e) => e.id === contextMenu.entryId);
          if (!targetEntry) return null;
          const isAf = targetEntry.source === "autofocus";
          const isDone = Boolean(targetEntry.completed);
          const isAllDay = isEntryAllDayScheduled(targetEntry);
          const canToggleDone = canToggleCompleteInPlanner(targetEntry);

          return createPortal(
            <div
              ref={contextMenuRef}
              role="menu"
              aria-label="Item actions"
              className="fixed z-[80] w-[224px] rounded-xl border p-1 space-y-0.5 text-xs select-none"
              style={{
                left: contextMenu.x,
                top: contextMenu.y,
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                boxShadow: "var(--shadow-popover, 0 12px 32px rgba(0,0,0,0.28))",
              }}
            >
              {canToggleDone && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onToggleCompleteEntry?.(targetEntry);
                    setContextMenu(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                  style={{ color: "var(--text-primary)" }}
                >
                  {isDone ? (
                    <RotateCcw
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                  ) : (
                    <CheckCircle2
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--success)" }}
                    />
                  )}
                  <span>{isDone ? "Restore" : "Mark done"}</span>
                </button>
              )}

              {isAf && onReenterEntry && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onReenterEntry(targetEntry);
                    setContextMenu(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                  style={{ color: "var(--text-primary)" }}
                >
                  <CornerDownLeft
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                  />
                  <span>Re-enter</span>
                </button>
              )}

              {onOpenEntry && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenEntry(targetEntry);
                    setContextMenu(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Clock
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                  />
                  <span>Open detail sheet</span>
                </button>
              )}

              {!isAllDay && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onUpdateEntry(targetEntry.id, {
                      scheduledAt: makeAllDayDateIso(contextMenu.dayKey),
                      scheduledAllDay: true,
                      endAt: null,
                    });
                    setContextMenu(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Sun
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                  />
                  <span>Move to All Day | Anytime</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onUpdateEntry(targetEntry.id, {
                    scheduledAt: null,
                    endAt: null,
                    scheduledAllDay: false,
                  });
                  setContextMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                style={{ color: "var(--text-primary)" }}
              >
                <CalendarOff
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                />
                <span>Unschedule</span>
              </button>

              {onJumpToTimelineDate && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onJumpToTimelineDate(contextMenu.dayKey);
                    setContextMenu(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                  style={{ color: "var(--text-primary)" }}
                >
                  <ExternalLink
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                  />
                  <span>Jump to Timeline</span>
                </button>
              )}

              {onDeleteEntry && (
                <>
                  <div
                    className="h-px my-1"
                    style={{ backgroundColor: "var(--border-subtle)" }}
                  />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onDeleteEntry(targetEntry);
                      setContextMenu(null);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Delete</span>
                  </button>
                </>
              )}
            </div>,
            document.body,
          );
        })()}
    </aside>
  );
};

/* ---------------- Mobile Bottom Sheet Quick-Picker ---------------- */

interface FocusAutofocusPlannerMobileSheetProps {
  open: boolean;
  onClose: () => void;
  entries: Entry[];
  timeFormat: "12h" | "24h";
  onCommitSchedule: (
    entryId: string,
    dateKey: string,
    timeMinutes: number | null,
    durationMinutes: number | null,
  ) => void;
}

export const FocusAutofocusPlannerMobileSheet: React.FC<
  FocusAutofocusPlannerMobileSheetProps
> = ({ open, onClose, entries, timeFormat, onCommitSchedule }) => {
  const todayKey = getTodayKey();
  const [selectedTaskId, setSelectedTaskId] = useState("");
  const [selectedDay, setSelectedDay] = useState(todayKey);
  const [useAllDay, setUseAllDay] = useState(true);
  const [timeStr, setTimeStr] = useState("09:00");
  const [duration, setDuration] = useState<number | null>(null);

  const openTasks = useMemo(
    () =>
      entries.filter(
        (e) =>
          e.source === "autofocus" &&
          !e.archived &&
          !e.completed &&
          (e.autofocusType ?? "t") === "t",
      ),
    [entries],
  );

  useEffect(() => {
    if (!open) return;
    if (!selectedTaskId && openTasks.length > 0) {
      setSelectedTaskId(openTasks[0].id);
    }
  }, [open, openTasks, selectedTaskId]);

  if (!open) return null;

  const days = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(todayKey, i));

  const handleConfirm = () => {
    if (!selectedTaskId) return;
    let mins: number | null = null;
    if (!useAllDay && timeStr.includes(":")) {
      const [h, m] = timeStr.split(":").map((n) => parseInt(n, 10));
      if (Number.isFinite(h) && Number.isFinite(m)) {
        mins = Math.max(0, Math.min(PLANNER_TOTAL_MINUTES - 1, h * 60 + m));
      }
    }
    onCommitSchedule(selectedTaskId, selectedDay, mins, mins !== null ? duration : null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 lg:hidden flex items-end justify-center"
      style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick schedule task"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-t-2xl border-t p-4 space-y-3.5 max-h-[85vh] overflow-y-auto shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4" style={{ color: "var(--accent)" }} />
            <h3
              className="text-sm font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Quick Planner
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick planner"
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {openTasks.length === 0 ? (
          <p className="text-xs py-6 text-center" style={{ color: "var(--text-muted)" }}>
            No open [t] tasks available to schedule.
          </p>
        ) : (
          <>
            <label className="block space-y-1">
              <span
                className="text-[10px] font-mono uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Task ([t])
              </span>
              <select
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border text-xs font-medium outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {openTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title || "Untitled"}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1">
              <span
                className="text-[10px] font-mono uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Day
              </span>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {days.map((d) => {
                  const isToday = d === todayKey;
                  const active = selectedDay === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSelectedDay(d)}
                      className="px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--accent)"
                          : isToday
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                        borderColor: active || isToday
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: active
                          ? "var(--accent-fg)"
                          : isToday
                            ? "var(--accent)"
                            : "var(--text-primary)",
                      }}
                    >
                      {formatPlannerDayHeading(d)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div
                className="grid grid-cols-2 p-0.5 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => setUseAllDay(true)}
                  className="h-8 rounded-md text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: useAllDay ? "var(--bg-surface)" : "transparent",
                    color: useAllDay ? "var(--text-primary)" : "var(--text-muted)",
                  }}
                >
                  All Day | Anytime
                </button>
                <button
                  type="button"
                  onClick={() => setUseAllDay(false)}
                  className="h-8 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: !useAllDay ? "var(--bg-surface)" : "transparent",
                    color: !useAllDay ? "var(--text-primary)" : "var(--text-muted)",
                  }}
                >
                  <Clock className="w-3 h-3" />
                  <span>Set Time</span>
                </button>
              </div>

              {!useAllDay && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      step={900}
                      value={timeStr}
                      onChange={(e) => setTimeStr(e.target.value)}
                      className="h-9 px-2.5 rounded-xl border text-xs font-mono outline-none"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <div className="flex gap-1 overflow-x-auto no-scrollbar">
                      {QUICK_TIMES.map((qt) => {
                        const val = `${String(Math.floor(qt.mins / 60)).padStart(2, "0")}:00`;
                        return (
                          <button
                            key={qt.label}
                            type="button"
                            onClick={() => setTimeStr(val)}
                            className="h-8 px-2 rounded-lg border text-[11px] font-mono shrink-0 cursor-pointer"
                            style={{
                              backgroundColor:
                                timeStr === val
                                  ? "var(--accent-soft)"
                                  : "var(--bg-surface)",
                              borderColor:
                                timeStr === val
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                              color:
                                timeStr === val
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                            }}
                          >
                            {formatMinutesLabel(qt.mins, timeFormat)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {QUICK_DURATIONS.map((qd) => (
                      <button
                        key={qd.label}
                        type="button"
                        onClick={() => setDuration(qd.value)}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-mono cursor-pointer"
                        style={{
                          backgroundColor:
                            duration === qd.value
                              ? "var(--accent-soft)"
                              : "var(--bg-surface)",
                          borderColor:
                            duration === qd.value
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                          color:
                            duration === qd.value
                              ? "var(--accent)"
                              : "var(--text-muted)",
                        }}
                      >
                        {qd.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              className="w-full h-10 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Schedule Task
            </button>
          </>
        )}
      </div>
    </div>
  );
};
