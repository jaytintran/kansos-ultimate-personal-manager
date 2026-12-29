import React, { useEffect, useMemo, useRef, useState } from "react";
import { MobileNavDrawerTrigger } from "../components/MobileNavContext";
import { matchesActionShortcut } from "../lib/keyboardShortcuts";
import {
  AlertTriangle,
  AlignLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Columns2,
  FileText,
  Flame,
  Layers,
  LayoutGrid,
  ListChecks,
  ListFilter,
  MapPin,
  Minus,
  Moon,
  MoreVertical,
  PanelRight,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Timer,
  Trophy,
  X,
} from "lucide-react";
import { InlineTitleEdit } from "../components/InlineTitleEdit";
import { NlpInputBar } from "../components/NlpInputBar";
import { RichContent } from "../components/RichContent";
import { JournalInlineBodyEditor } from "../components/timeline/JournalInlineBodyEditor";
import { TimelineCarryOverCard } from "../components/timeline/TimelineCarryOverCard";
import { TimelineDisplayMenu } from "../components/timeline/TimelineDisplayMenu";
import { TimelineHabitStrip } from "../components/timeline/TimelineHabitStrip";
import { TimelineInspector } from "../components/timeline/TimelineInspector";
import { TimestampFieldFocus } from "../components/TimestampsModal";
import { BottomSheet } from "../components/ui/BottomSheet";
import { ResponsivePopoverSheet } from "../components/ui/ResponsivePopoverSheet";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  canHoldTaskChecklist,
  formatDurationMinutesCompact,
  getTaskSubtaskCounts,
  isAutofocusDurationEligibleType,
} from "../lib/autofocusUtils";
import {
  getEffectiveEntryContent,
  useNoteBodiesSearchCache,
} from "../lib/bodyStore";
import {
  DEFAULT_TIMELINE_PARSER_RULES,
  getTimelineCompletionTypes,
  resolveTimelineParserRules,
} from "../lib/completionParserRules";
import {
  formatTimeOfDayRange,
  getTimeOfDayBucket,
  normalizeTimelineDisplayMode,
  TIME_OF_DAY_SECTIONS,
  TimeOfDayBucket,
} from "../lib/timelineDisplayModes";
import {
  BookNoteLink,
  ContextMenuRecord,
  DetailSheetTarget,
  Entry,
  EntryType,
  Habit,
  LogTimestampMode,
  TimelineContentLength,
  TimelineDisplayMode,
  TimelineParserRules,
} from "../types";
import {
  addDaysToKey,
  formatCompactDayHeading,
  formatDaySlashMonth,
  formatTime,
  getCleanTitle,
  getEntryDayKey,
  getEntrySortTime,
  getTodayKey,
  isVisibleOnTimeline,
  parseLocalDateKey,
  stripHtmlToText,
  toLocalDateKey,
} from "../utils/date";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import { useTimelineLocalPrefs } from "../utils/timelineLocalPrefs";
import {
  consumePendingDomainJump,
  DOMAIN_JUMP_EVENT,
  type DomainJumpPayload,
} from "../lib/crossViewBacklinks";
import { focusAndPulseSearchTarget } from "../lib/searchDomHighlight";
import { DayPicker } from "react-day-picker";
import "react-day-picker/dist/style.css";
import "react-day-picker/style.css";

type TimelineFilter =
  | "all"
  | "task"
  | "log"
  | "note"
  | "event"
  | "timeblock"
  | "habit";

const TIMELINE_SUBVIEW_STORAGE_KEY = "kanso_timeline_subview_v1";
const TIMELINE_SPLIT_STORAGE_KEY = "kanso_timeline_split_open_v1";

function plainTextToParagraphHtml(raw: string): string {
  const escaped = raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped
    .split(/\r?\n/)
    .map((line) => `<p>${line.length > 0 ? line : "<br>"}</p>`)
    .join("");
}

const COMPOSER_DETAIL_PROMPTS: Record<
  EntryType,
  {
    placeholder: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
    colorVar: string;
  }
> = {
  log: {
    placeholder: "Add context, thought, or outcome...",
    icon: Flame,
    colorVar: "var(--accent)",
  },
  task: {
    placeholder: "How-to ideas, thoughts or next step...",
    icon: CheckSquare,
    colorVar: "var(--color-entity-blue)",
  },
  event: {
    placeholder: "Location, context, or meeting link...",
    icon: MapPin,
    colorVar: "var(--success)",
  },
  timeblock: {
    placeholder: "Session goal or intention...",
    icon: Timer,
    colorVar: "var(--warning)",
  },
  note: {
    placeholder: "What is this note about?...",
    icon: FileText,
    colorVar: "var(--color-entity-violet)",
  },
};

const FILTER_OPTIONS: {
  id: TimelineFilter;
  label: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  colorVar: string;
}[] = [
  { id: "all", label: "All", icon: ListFilter, colorVar: "var(--text-secondary)" },
  { id: "task", label: "Tasks", icon: CheckCircle2, colorVar: "var(--color-entity-blue)" },
  { id: "log", label: "Log", icon: Flame, colorVar: "var(--accent)" },
  { id: "note", label: "Note", icon: FileText, colorVar: "var(--color-entity-violet)" },
  { id: "event", label: "Event", icon: Calendar, colorVar: "var(--success)" },
  { id: "timeblock", label: "Blocks", icon: Timer, colorVar: "var(--warning)" },
  { id: "habit", label: "Habit", icon: Sparkles, colorVar: "var(--success)" },
];

function formatDurationLabel(
  startIso?: string | null,
  endIso?: string | null,
): string {
  if (!startIso || !endIso) return "";
  const mins = Math.round(
    (new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000,
  );
  if (!Number.isFinite(mins) || mins <= 0) return "";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

const TIMELINE_CONTENT_CLAMP_CLASS: Record<TimelineContentLength, string> = {
  hidden: "",
  "2": "line-clamp-2",
  "4": "line-clamp-4",
  "6": "line-clamp-6",
  "8": "line-clamp-8",
  full: "",
};

const DISPLAY_MODE_ICONS: Record<
  TimelineDisplayMode,
  React.ComponentType<{ className?: string; style?: React.CSSProperties }>
> = {
  default: Layers,
  compact: AlignLeft,
  flat: Minus,
  cards: LayoutGrid,
  rail: Columns2,
  journal: BookOpen,
  "time-of-day": Sunrise,
  minimal: Circle,
};

const TIME_OF_DAY_META: Record<
  TimeOfDayBucket,
  {
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
    colorVar: string;
  }
> = {
  morning: { icon: Sunrise, colorVar: "var(--warning)" },
  afternoon: { icon: Sun, colorVar: "var(--accent)" },
  evening: { icon: Sunset, colorVar: "var(--color-entity-violet)" },
  night: { icon: Moon, colorVar: "var(--color-entity-blue)" },
};

function buildStructuredDayItems(entries: Entry[], logCreatedOnly: boolean) {
  const blocks = entries.filter(
    (e) => e.type === "timeblock" && e.scheduledAt && e.endAt,
  );
  const nestedIds = new Set<string>();
  const blockChildren = new Map<string, Entry[]>();

  for (const block of blocks) {
    const start = new Date(block.scheduledAt!).getTime();
    const end = new Date(block.endAt!).getTime();
    const children: Entry[] = [];
    for (const candidate of entries) {
      if (candidate.id === block.id || candidate.type === "timeblock")
        continue;
      if (nestedIds.has(candidate.id)) continue;
      const t = getEntrySortTime(candidate, { logCreatedOnly });
      if (t >= start && t <= end) {
        children.push(candidate);
        nestedIds.add(candidate.id);
      }
    }
    blockChildren.set(block.id, children);
  }

  const topLevel = entries.filter((e) => !nestedIds.has(e.id));
  return { topLevel, blockChildren };
}

interface TimelineViewProps {
  onOpenDetail: (target: DetailSheetTarget) => void;
  onOpenContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
  onOpenTimestamps: (entryId: string, focus?: TimestampFieldFocus) => void;
  onJumpToBookLocation?: (bookLink: BookNoteLink) => void;
  onJumpToListItem?: (listItemId: string) => void;
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  onOpenDetail,
  onOpenContextMenu,
  onOpenTimestamps,
  onJumpToBookLocation,
  onJumpToListItem,
}) => {
  const {
    workspace,
    addTimelineEntry,
    updateEntry,
    toggleEntryCompleted,
    toggleTaskSubtask,
    moveEntryToDate,
    deleteEntry,
    setHabitDayStatus,
    updateSettings,
  } = useWorkspace();

  const timelineParserRules = useMemo(
    () => resolveTimelineParserRules(workspace.settings.timelineParserRules),
    [workspace.settings.timelineParserRules],
  );
  const timelineCompletionTypes = useMemo(
    () => getTimelineCompletionTypes(timelineParserRules),
    [timelineParserRules],
  );
  const logTimestampMode: LogTimestampMode =
    workspace.settings.logTimestampMode ?? "created-only";
  const handleUpdateTimelineParserRules = (
    patch: Partial<TimelineParserRules>,
  ) => {
    updateSettings({
      timelineParserRules: {
        ...timelineParserRules,
        ...patch,
      },
    });
  };
  const handleResetTimelineParserRules = () => {
    updateSettings({
      timelineParserRules: { ...DEFAULT_TIMELINE_PARSER_RULES },
    });
  };
  const handleUpdateLogTimestampMode = (mode: LogTimestampMode) => {
    updateSettings({ logTimestampMode: mode });
  };

  const [timelineLocalPrefs, updateTimelineLocalPrefs] =
    useTimelineLocalPrefs();

  const todayKey = getTodayKey();
  const [subview, setSubview] = useState<"day" | "all-dates">(() => {
    try {
      const saved = localStorage.getItem(TIMELINE_SUBVIEW_STORAGE_KEY);
      return saved === "all-dates" ? "all-dates" : "day";
    } catch {
      return "day";
    }
  });
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [calendarPopoverOpen, setCalendarPopoverOpen] = useState(false);
  const [expandedChecklistTaskIds, setExpandedChecklistTaskIds] = useState<
    Record<string, boolean>
  >({});
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TimelineFilter>("all");
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [displayMenuOpen, setDisplayMenuOpen] = useState(false);
  const [mobileControlOpen, setMobileControlOpen] = useState(false);
  const [editingBodyId, setEditingBodyId] = useState<string | null>(null);
  const [composerType, setComposerType] = useState<EntryType>(
    workspace.settings.defaultTimelineType || "task",
  );
  const [composerDetails, setComposerDetails] = useState("");
  const [composerAchievement, setComposerAchievement] = useState(false);
  const [splitOpen, setSplitOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(TIMELINE_SPLIT_STORAGE_KEY);
      return saved === null ? true : saved === "1";
    } catch {
      return true;
    }
  });
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [snoozedCarryOverIds, setSnoozedCarryOverIds] = useState<string[]>(
    () => {
      try {
        const raw = localStorage.getItem(
          "kanso_timeline_carryover_snoozed_v1",
        );
        if (!raw) return [];
        const parsed = JSON.parse(raw) as {
          dateKey?: string;
          ids?: unknown;
        };
        if (parsed.dateKey !== getTodayKey() || !Array.isArray(parsed.ids)) {
          return [];
        }
        return parsed.ids.filter((id): id is string => typeof id === "string");
      } catch {
        return [];
      }
    },
  );
  const snoozedCarryOverSet = useMemo(
    () => new Set(snoozedCarryOverIds),
    [snoozedCarryOverIds],
  );
  const persistSnoozedCarryOver = (nextIds: string[]) => {
    setSnoozedCarryOverIds(nextIds);
    try {
      localStorage.setItem(
        "kanso_timeline_carryover_snoozed_v1",
        JSON.stringify({ dateKey: todayKey, ids: nextIds }),
      );
    } catch {
      // Ignore storage errors
    }
  };
  useEffect(() => {
    try {
      const raw = localStorage.getItem("kanso_timeline_carryover_snoozed_v1");
      if (!raw) return;
      const parsed = JSON.parse(raw) as { dateKey?: string };
      if (parsed.dateKey && parsed.dateKey !== todayKey) {
        setSnoozedCarryOverIds([]);
        localStorage.removeItem("kanso_timeline_carryover_snoozed_v1");
      }
    } catch {
      // Ignore storage errors
    }
  }, [todayKey]);

  const secondaryInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [isSmallViewport, setIsSmallViewport] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 639px)").matches
      : false,
  );
  const daySwipeStartRef = useRef<{ x: number; y: number; t: number } | null>(
    null,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 639px)");
    const onChange = (e: MediaQueryListEvent) => setIsSmallViewport(e.matches);
    setIsSmallViewport(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const handleDayTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (subview !== "day" || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'input, textarea, select, [contenteditable="true"], .kanso-tiptap, .overflow-x-auto, [data-no-day-swipe="true"]',
      )
    ) {
      daySwipeStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    daySwipeStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      t: Date.now(),
    };
  };

  const handleDayTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = daySwipeStartRef.current;
    daySwipeStartRef.current = null;
    if (!start || subview !== "day" || e.changedTouches.length !== 1) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const dt = Date.now() - start.t;
    if (dt < 650 && Math.abs(dx) >= 64 && Math.abs(dx) > Math.abs(dy) * 1.8) {
      setSelectedDateKey((prev) => addDaysToKey(prev, dx < 0 ? 1 : -1));
    }
  };

  useBackHandler(mobileControlOpen, BACK_PRIORITY.SHEET, () => {
    setMobileControlOpen(false);
  });
  useBackHandler(calendarPopoverOpen, BACK_PRIORITY.POPOVER, () => {
    setCalendarPopoverOpen(false);
  });
  useBackHandler(
    filterMenuOpen,
    isSmallViewport ? BACK_PRIORITY.SHEET : BACK_PRIORITY.POPOVER,
    () => {
      setFilterMenuOpen(false);
    },
  );
  useBackHandler(Boolean(editingBodyId), BACK_PRIORITY.SUBSCREEN, () => {
    setEditingBodyId(null);
  });
  useBackHandler(Boolean(selectedEntryId), BACK_PRIORITY.SUBSCREEN, () => {
    setSelectedEntryId(null);
  });
  useBackHandler(subview !== "day", BACK_PRIORITY.SUBSCREEN, () => {
    setSubview("day");
  });

  useEffect(() => {
    const applyJump = (payload: DomainJumpPayload | null) => {
      if (!payload || payload.viewId !== "timeline") return;
      setSubview("day");
      if (payload.dateKey) {
        setSelectedDateKey(payload.dateKey);
      }
      setTypeFilter("all");
      setSearchQuery("");
      focusAndPulseSearchTarget(payload.sourceId);
    };
    applyJump(consumePendingDomainJump("timeline"));
    const onJump = (e: Event) => {
      const detail = (e as CustomEvent<DomainJumpPayload>).detail;
      if (detail?.viewId === "timeline") {
        consumePendingDomainJump("timeline");
        applyJump(detail);
      }
    };
    window.addEventListener(DOMAIN_JUMP_EVENT, onJump);
    return () => window.removeEventListener(DOMAIN_JUMP_EVENT, onJump);
  }, []);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const filterMenuRef = useRef<HTMLDivElement | null>(null);
  const timeFormat = workspace.settings.timeFormat;
  const displayMode = normalizeTimelineDisplayMode(
    timelineLocalPrefs.displayMode,
  );
  const showSpineRail = displayMode === "default" || displayMode === "compact";
  const contentLength: TimelineContentLength =
    timelineLocalPrefs.contentLength || "4";
  const textSize = timelineLocalPrefs.textSize;
  const habitDisplayMode = timelineLocalPrefs.habitDisplayMode;
  const showTaskChecklist = timelineLocalPrefs.showTaskChecklist;
  const checklistDisplayMode = timelineLocalPrefs.checklistDisplayMode;
  const showChecklistBadge = timelineLocalPrefs.showChecklistBadge;
  const titleSizeDefaultClass =
    textSize === "xs"
      ? "text-xs leading-[1.35]"
      : textSize === "sm"
        ? "text-[13px] leading-[1.4]"
        : textSize === "lg"
          ? "text-base leading-[1.45]"
          : "text-[14.5px] leading-snug";
  const titleSizeCompactClass =
    textSize === "xs"
      ? "text-xs leading-[1.35]"
      : textSize === "sm"
        ? "text-[13px] leading-[1.4]"
        : textSize === "lg"
          ? "text-[15.5px] leading-[1.45]"
          : "text-sm leading-snug";
  const titleSizeJournalClass =
    textSize === "xs"
      ? "font-display text-[13px] sm:text-sm font-semibold tracking-tight leading-snug"
      : textSize === "sm"
        ? "font-display text-sm sm:text-[15px] font-semibold tracking-tight leading-snug"
        : textSize === "lg"
          ? "font-display text-[17px] sm:text-lg font-semibold tracking-tight leading-snug"
          : "font-display text-[15.5px] sm:text-base font-semibold tracking-tight leading-snug";
  const previewRichSizeClass =
    textSize === "xs"
      ? "kanso-timeline-preview-xs"
      : textSize === "sm"
        ? "kanso-timeline-preview-sm"
        : textSize === "lg"
          ? "kanso-timeline-preview-lg"
          : "";
  const previewPlainSizeClass =
    textSize === "xs"
      ? "text-[11px] leading-[1.4]"
      : textSize === "sm"
        ? "text-[11.5px] leading-[1.45]"
        : textSize === "lg"
          ? "text-sm leading-relaxed"
          : "text-xs leading-relaxed";
  const logCreatedOnly =
    (workspace.settings.logTimestampMode ?? "created-only") === "created-only";
  const showCompletedHabitsOnTimeline =
    workspace.settings.showCompletedHabitsOnTimeline ?? true;

  useEffect(() => {
    if (!showCompletedHabitsOnTimeline && typeFilter === "habit") {
      setTypeFilter("all");
    }
  }, [showCompletedHabitsOnTimeline, typeFilter]);

  useEffect(() => {
    if (displayMode !== "journal") {
      setEditingBodyId(null);
    }
  }, [displayMode]);

  useEffect(() => {
    try {
      localStorage.setItem(TIMELINE_SUBVIEW_STORAGE_KEY, subview);
    } catch {
      // Ignore storage errors
    }
  }, [subview]);

  useEffect(() => {
    try {
      localStorage.setItem(TIMELINE_SPLIT_STORAGE_KEY, splitOpen ? "1" : "0");
    } catch {
      // Ignore storage errors
    }
  }, [splitOpen]);

  const selectedEntry = useMemo(
    () =>
      selectedEntryId
        ? workspace.entries.find((e) => e.id === selectedEntryId) ?? null
        : null,
    [workspace.entries, selectedEntryId],
  );

  useEffect(() => {
    if (selectedEntryId && !selectedEntry) {
      setSelectedEntryId(null);
    }
  }, [selectedEntryId, selectedEntry]);

  useEffect(() => {
    if (!filterMenuOpen || isSmallViewport) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (filterMenuRef.current && !filterMenuRef.current.contains(target)) {
        setFilterMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFilterMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKey);
    };
  }, [filterMenuOpen, isSmallViewport]);

  // Keyboard shortcuts: Cmd/Ctrl+K or '/' focuses search, Escape clears, A/D steps days
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable ||
            target.closest('[contenteditable="true"]')),
      );
      const activeEl = document.activeElement as HTMLElement | null;
      const activeIsEditable = Boolean(
        activeEl &&
          (activeEl.tagName === "INPUT" ||
            activeEl.tagName === "TEXTAREA" ||
            activeEl.tagName === "SELECT" ||
            activeEl.isContentEditable ||
            activeEl.closest('[contenteditable="true"]')),
      );

      if (matchesActionShortcut(e, "viewQuickSwitcher")) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "/" && !isEditable && !activeIsEditable) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        e.key === "Escape" &&
        document.activeElement === searchInputRef.current
      ) {
        e.preventDefault();
        setSearchQuery("");
        searchInputRef.current?.blur();
      } else if (
        subview === "day" &&
        !isEditable &&
        !activeIsEditable &&
        !calendarPopoverOpen &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.shiftKey &&
        !document.querySelector('[role="dialog"]')
      ) {
        const keyLower = e.key.toLowerCase();
        if (keyLower === "a") {
          e.preventDefault();
          setSelectedDateKey((prev) => addDaysToKey(prev, -1));
        } else if (keyLower === "d") {
          e.preventDefault();
          setSelectedDateKey((prev) => addDaysToKey(prev, 1));
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [calendarPopoverOpen, subview]);

  const habitMap = useMemo(() => {
    const map = new Map<string, Habit>();
    for (const h of workspace.habits) map.set(h.id, h);
    return map;
  }, [workspace.habits]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const e of workspace.entries) {
      for (const t of e.tags) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [workspace.entries]);

  const visibleEntries = useMemo(
    () =>
      workspace.entries.filter((e) => {
        if (!isVisibleOnTimeline(e)) return false;
        const isHabitEntry = e.source === "habit" || Boolean(e.habitId);
        if (isHabitEntry) {
          if (!showCompletedHabitsOnTimeline) return false;
          if (e.habitId) {
            const habit = habitMap.get(e.habitId);
            const dateKey =
              e.habitDateKey || getEntryDayKey(e, { logCreatedOnly });
            if (habit?.missedDates?.[dateKey] && !habit.completions?.[dateKey]) {
              return false;
            }
          }
        }
        return true;
      }),
    [workspace.entries, habitMap, logCreatedOnly, showCompletedHabitsOnTimeline],
  );

  const matchesTypeFilter = (entry: Entry): boolean => {
    if (typeFilter === "all") return true;
    if (typeFilter === "habit")
      return entry.source === "habit" || Boolean(entry.habitId);
    if (typeFilter === "log")
      return entry.type === "log" && entry.source !== "habit";
    return entry.type === typeFilter;
  };

  // Full-text search across all days
  const trimmedSearch = searchQuery.trim().toLowerCase();
  const noteBodiesMap = useNoteBodiesSearchCache(Boolean(trimmedSearch));
  const searchGroups = useMemo(() => {
    if (!trimmedSearch) return null;
    const matches = visibleEntries.filter((entry) => {
      if (!matchesTypeFilter(entry)) return false;
      const bodyRec = noteBodiesMap.get(entry.id);
      const bodyText =
        bodyRec?.searchText ??
        (entry.content
          ? stripHtmlToText(entry.content)
          : entry.contentPreview || "");
      const hay = `${entry.title} ${bodyText} ${(entry.tags || []).join(" ")}`.toLowerCase();
      return hay.includes(trimmedSearch);
    });
    const byDay = new Map<string, Entry[]>();
    for (const entry of matches) {
      const dayKey = getEntryDayKey(entry, { logCreatedOnly });
      const list = byDay.get(dayKey) || [];
      list.push(entry);
      byDay.set(dayKey, list);
    }
    return {
      total: matches.length,
      days: Array.from(byDay.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([dayKey, items]) => ({
          dayKey,
          items: items.sort(
            (a, b) =>
              getEntrySortTime(a, { logCreatedOnly }) -
              getEntrySortTime(b, { logCreatedOnly }),
          ),
        })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    trimmedSearch,
    noteBodiesMap,
    visibleEntries,
    typeFilter,
    logCreatedOnly,
  ]);

  // All-Dates Spine grouped newest-first, skipping days with no records
  // (future dates with records are included; empty future/past days are skipped)
  const allDatesGroups = useMemo(() => {
    const byDay = new Map<string, Entry[]>();
    let total = 0;

    for (const entry of visibleEntries) {
      if (!matchesTypeFilter(entry)) continue;
      if (trimmedSearch) {
        const bodyRec = noteBodiesMap.get(entry.id);
        const bodyText =
          bodyRec?.searchText ??
          (entry.content
            ? stripHtmlToText(entry.content)
            : entry.contentPreview || "");
        const hay = `${entry.title} ${bodyText} ${(entry.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(trimmedSearch)) continue;
      }
      const dayKey = getEntryDayKey(entry, { logCreatedOnly });
      const list = byDay.get(dayKey) || [];
      list.push(entry);
      byDay.set(dayKey, list);
      total++;
    }

    const days = Array.from(byDay.entries())
      .filter(([, items]) => items.length > 0)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dayKey, items]) => {
        const sorted = [...items].sort(
          (a, b) =>
            getEntrySortTime(a, { logCreatedOnly }) -
            getEntrySortTime(b, { logCreatedOnly }),
        );
        return {
          dayKey,
          count: sorted.length,
          structured: buildStructuredDayItems(sorted, logCreatedOnly),
        };
      });

    return { total, days };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleEntries, typeFilter, trimmedSearch, noteBodiesMap, logCreatedOnly]);

  // Day entries for selectedDateKey
  const dayEntries = useMemo(() => {
    return visibleEntries
      .filter(
        (e) =>
          getEntryDayKey(e, { logCreatedOnly }) === selectedDateKey &&
          matchesTypeFilter(e),
      )
      .sort(
        (a, b) =>
          getEntrySortTime(a, { logCreatedOnly }) -
          getEntrySortTime(b, { logCreatedOnly }),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleEntries, selectedDateKey, typeFilter, logCreatedOnly]);

  // Split selected day entries into All Day | Anytime vs timed entries
  const allDayEntries = useMemo(
    () => dayEntries.filter((e) => Boolean(e.scheduledAt && e.scheduledAllDay)),
    [dayEntries],
  );
  const timedDayEntries = useMemo(
    () => dayEntries.filter((e) => !(e.scheduledAt && e.scheduledAllDay)),
    [dayEntries],
  );

  // Unfinished carry-over tasks from earlier days (shown on Today only in Day subview)
  const carryOverTasks = useMemo(() => {
    if (
      subview !== "day" ||
      selectedDateKey !== todayKey ||
      trimmedSearch ||
      (typeFilter !== "all" && typeFilter !== "task")
    ) {
      return [];
    }
    return visibleEntries
      .filter((e) => {
        if (e.type !== "task" || e.completed) return false;
        // Exclude already-resolved Autofocus items that only linger due to a past scheduledAt
        if (
          e.source === "autofocus" &&
          (e.autofocusResolution === "reentered" ||
            e.autofocusResolution === "promoted")
        ) {
          return false;
        }
        return getEntryDayKey(e, { logCreatedOnly }) < todayKey;
      })
      .sort((a, b) =>
        getEntryDayKey(b, { logCreatedOnly }).localeCompare(
          getEntryDayKey(a, { logCreatedOnly }),
        ),
      );
  }, [
    subview,
    visibleEntries,
    selectedDateKey,
    todayKey,
    trimmedSearch,
    typeFilter,
    logCreatedOnly,
  ]);

  const buildSmartTodayPatch = (task: Entry): Partial<Entry> => {
    const now = new Date();
    const baseIso = task.scheduledAt || task.createdAt;
    const oldDate = new Date(baseIso);
    const candidate = parseLocalDateKey(todayKey);
    candidate.setHours(
      oldDate.getHours(),
      oldDate.getMinutes(),
      0,
      0,
    );
    if (candidate.getTime() <= now.getTime()) {
      const nextHour = now.getHours() + 1;
      if (nextHour <= 23) {
        candidate.setHours(nextHour, 0, 0, 0);
      } else {
        candidate.setHours(23, 55, 0, 0);
      }
    }
    const nextIso = candidate.toISOString();
    const patch: Partial<Entry> = {};
    if (task.scheduledAt) {
      patch.scheduledAt = nextIso;
      if (task.endAt) {
        const duration =
          new Date(task.endAt).getTime() -
          new Date(task.scheduledAt).getTime();
        patch.endAt = new Date(
          candidate.getTime() + Math.max(duration, 15 * 60 * 1000),
        ).toISOString();
      }
    } else {
      patch.createdAt = nextIso;
    }
    return patch;
  };

  const handleSmartMoveCarryOverToToday = (task: Entry) => {
    updateEntry(task.id, buildSmartTodayPatch(task));
  };

  const handleMoveAllCarryOverToToday = (tasksToMove: Entry[]) => {
    for (const task of tasksToMove) {
      updateEntry(task.id, buildSmartTodayPatch(task));
    }
  };

  const handleSnoozeCarryOverTask = (taskId: string) => {
    if (snoozedCarryOverSet.has(taskId)) return;
    persistSnoozedCarryOver([...snoozedCarryOverIds, taskId]);
  };

  const handleUnsnoozeAllCarryOver = () => {
    persistSnoozedCarryOver([]);
  };

  const handleDeleteAllCarryOver = (taskIds: string[]) => {
    for (const id of taskIds) {
      deleteEntry(id);
    }
  };

  // Structure day entries so Time Blocks wrap entries occurring inside their [start, end] range
  const structuredDayItems = useMemo(
    () => buildStructuredDayItems(timedDayEntries, logCreatedOnly),
    [timedDayEntries, logCreatedOnly],
  );

  const openEntryModal = (entry: Entry) => {
    const mode =
      entry.type === "note"
        ? "note"
        : entry.type === "event"
          ? "event"
          : entry.type === "log"
            ? "log"
            : "task";
    onOpenDetail({ mode, id: entry.id });
  };

  const openEntryDetail = (entry: Entry) => {
    const isDesktop =
      typeof window !== "undefined" && window.innerWidth >= 1024;
    if (isDesktop && splitOpen) {
      setSelectedEntryId(entry.id);
      return;
    }
    openEntryModal(entry);
  };

  /* Restored quiet Kanso circular spine node (28px in default, 20px in compact/flat/other modes) */
  const renderSpineNode = (entry: Entry, nested = false) => {
    const isHabit = entry.source === "habit" || Boolean(entry.habitId);
    const isCompact = displayMode !== "default" || nested;
    const isRail = displayMode === "rail";
    const nodeBg = isRail
      ? nested
        ? "color-mix(in srgb, var(--accent) 6%, var(--bg-surface))"
        : "var(--bg-canvas)"
      : showSpineRail && !nested
        ? "var(--bg-canvas)"
        : "transparent";

    if (entry.type === "task") {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleEntryCompleted(entry.id);
          }}
          className={`relative ${
            isCompact ? "w-5 h-5" : "w-7 h-7"
          } rounded-full flex items-center justify-center shrink-0 transition-colors hover:text-[var(--accent)] before:content-[''] before:absolute before:-inset-2 sm:before:inset-0`}
          style={{
            backgroundColor: nodeBg,
            color: entry.completed ? "var(--success)" : "var(--text-muted)",
          }}
          title={entry.completed ? "Reopen task" : "Complete task"}
          aria-label={entry.completed ? "Reopen task" : "Complete task"}
        >
          {entry.completed ? (
            <CheckCircle2 className={isCompact ? "w-3.5 h-3.5" : "w-4 h-4"} />
          ) : (
            <Circle className={isCompact ? "w-3.5 h-3.5" : "w-4 h-4"} />
          )}
        </button>
      );
    }

    if (isHabit) {
      return (
        <span
          className={`${
            isCompact ? "w-5 h-5" : "w-7 h-7 border"
          } rounded-full flex items-center justify-center shrink-0`}
          style={{
            backgroundColor: nodeBg,
            borderColor: "var(--border-subtle)",
            color: "var(--color-entity-amber)",
          }}
        >
          <Flame className={isCompact ? "w-3 h-3" : "w-3.5 h-3.5"} />
        </span>
      );
    }

    if (entry.type === "event") {
      return (
        <span
          className={`${
            isCompact ? "w-5 h-5" : "w-7 h-7 border"
          } rounded-full flex items-center justify-center shrink-0`}
          style={{
            backgroundColor: nodeBg,
            borderColor: "var(--border-subtle)",
            color: "var(--color-entity-blue)",
          }}
        >
          <Calendar className={isCompact ? "w-3 h-3" : "w-3.5 h-3.5"} />
        </span>
      );
    }

    if (entry.type === "note") {
      return (
        <span
          className={`${
            isCompact ? "w-5 h-5" : "w-7 h-7 border"
          } rounded-full flex items-center justify-center shrink-0`}
          style={{
            backgroundColor: nodeBg,
            borderColor: "var(--border-subtle)",
            color: "var(--color-entity-violet)",
          }}
        >
          <FileText className={isCompact ? "w-3 h-3" : "w-3.5 h-3.5"} />
        </span>
      );
    }

    // Log entry: quiet classic spine dot
    return (
      <span
        className={`${
          isCompact ? "w-5 h-5" : "w-7 h-7"
        } rounded-full flex items-center justify-center shrink-0`}
        style={{ backgroundColor: nodeBg }}
      >
        <span
          className={`${isCompact ? "w-2 h-2" : "w-2.5 h-2.5"} rounded-full ring-2`}
          style={{
            backgroundColor: "var(--accent)",
            boxShadow: "0 0 0 2px var(--accent-soft)",
          }}
        />
      </span>
    );
  };

  /* Always-visible quiet quick action triggers: 1 unified Time button (desktop/tablet) + context menu */
  const renderAlwaysVisibleActions = (entry: Entry) => {
    const isLogOnly = entry.type === "log" && logCreatedOnly;
    return (
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenTimestamps(
              entry.id,
              isLogOnly
                ? "created"
                : entry.scheduledAt
                  ? "scheduled"
                  : entry.completedAt
                    ? "completed"
                    : "date",
            );
          }}
          className="hidden sm:flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          style={{
            color: isLogOnly
              ? "var(--text-muted)"
              : entry.scheduledAt
                ? "var(--color-entity-blue)"
                : entry.completedAt
                  ? "var(--success)"
                  : "var(--text-muted)",
          }}
          title="Edit date & timestamps"
          aria-label="Edit date and timestamps"
        >
          <Clock className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenContextMenu({ kind: "entry", entry }, e);
          }}
          className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          style={{ color: "var(--text-muted)" }}
          title="More actions"
          aria-label="More actions"
        >
          <MoreVertical className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
        </button>
      </div>
    );
  };

  const renderEntryRow = (
    entry: Entry,
    nested = false,
    contextDayKey?: string,
    railPos?: { isFirst: boolean; isLast: boolean },
  ) => {
    const isInspectorSelected = splitOpen && selectedEntryId === entry.id;
    const isHabit = entry.source === "habit" || Boolean(entry.habitId);
    const isLogOnly = entry.type === "log" && logCreatedOnly;
    const displayTitle = isHabit ? getCleanTitle(entry) : entry.title;
    const isCompletedTask = entry.type === "task" && entry.completed;
    const allowInline = !isHabit;
    const cachedHtml = getEffectiveEntryContent(entry);
    const hasRichHtml = Boolean(cachedHtml && stripHtmlToText(cachedHtml));
    const hasPlainPreview = Boolean(entry.contentPreview?.trim());
    const showContentPreview =
      contentLength !== "hidden" && (hasRichHtml || hasPlainPreview);
    const clampClass = TIMELINE_CONTENT_CLAMP_CLASS[contentLength];

    const entryDayKey = getEntryDayKey(entry, { logCreatedOnly });
    const effectiveContextDayKey =
      contextDayKey ?? (subview === "day" ? selectedDateKey : undefined);
    const hideDateChip = Boolean(
      effectiveContextDayKey && entryDayKey === effectiveContextDayKey,
    );
    const dateLabel = formatDaySlashMonth(entryDayKey);
    const createdLabel = formatTime(entry.createdAt, timeFormat);
    const scheduledLabel =
      !isLogOnly && entry.scheduledAt
        ? formatTime(entry.scheduledAt, timeFormat)
        : null;
    const completedLabel =
      !isLogOnly && entry.completedAt
        ? formatTime(entry.completedAt, timeFormat)
        : null;
    const isDurationDisplayEligible =
      entry.type === "task" &&
      (entry.source !== "autofocus" ||
        isAutofocusDurationEligibleType(entry.autofocusType ?? "t"));
    const durationLabel = isDurationDisplayEligible
      ? formatDurationMinutesCompact(entry.durationMinutes)
      : null;

    const primaryTimeLabel = completedLabel || scheduledLabel || createdLabel;
    const primaryTimeField: TimestampFieldFocus = completedLabel
      ? "completed"
      : scheduledLabel
        ? "scheduled"
        : "created";
    const primaryTimeColor = completedLabel
      ? "var(--success)"
      : scheduledLabel
        ? "var(--color-entity-blue)"
        : "var(--text-muted)";

    const isChecklistEligible =
      entry.type === "task" && canHoldTaskChecklist(entry);
    const subtaskCounts = isChecklistEligible
      ? getTaskSubtaskCounts(entry.subtasks)
      : { total: 0, done: 0, dismissed: 0, open: 0 };
    const showRowChecklistBadge =
      isChecklistEligible &&
      showTaskChecklist &&
      showChecklistBadge &&
      subtaskCounts.total > 0;
    const showRowChecklistItems =
      isChecklistEligible &&
      showTaskChecklist &&
      checklistDisplayMode !== "badge" &&
      subtaskCounts.total > 0;
    const isChecklistCappedExpanded = Boolean(
      expandedChecklistTaskIds[entry.id],
    );

    const renderContentPreview = (topMarginClass = "mt-1.5") =>
      showContentPreview ? (
        <div className={topMarginClass}>
          {hasRichHtml ? (
            <RichContent
              html={cachedHtml}
              className={`kanso-timeline-preview ${previewRichSizeClass} ${clampClass}`.trim()}
            />
          ) : (
            <p
              className={`${previewPlainSizeClass} ${clampClass}`}
              style={{ color: "var(--text-secondary)" }}
            >
              {entry.contentPreview}
            </p>
          )}
        </div>
      ) : null;

    const renderTaskChecklist = (topMarginClass = "mt-2") => {
      if (!showRowChecklistItems) return null;
      const allSubtasks = entry.subtasks ?? [];
      const shouldCap =
        checklistDisplayMode === "capped" &&
        !isChecklistCappedExpanded &&
        allSubtasks.length > 3;
      const visibleSubtasks = shouldCap
        ? allSubtasks.slice(0, 3)
        : allSubtasks;
      const remainingCount = allSubtasks.length - visibleSubtasks.length;
      const itemSizeClass =
        textSize === "xs"
          ? "text-[11px] leading-[1.35]"
          : textSize === "sm"
            ? "text-xs leading-[1.4]"
            : textSize === "lg"
              ? "text-[14px] leading-[1.45]"
              : "text-[12.5px] leading-[1.4]";

      return (
        <div
          className={`${topMarginClass} space-y-1`}
          onClick={(e) => e.stopPropagation()}
        >
          {visibleSubtasks.map((sub) => {
            const isDismissed = Boolean(sub.dismissed);
            const isChecked = sub.done && !isDismissed;
            return (
              <div key={sub.id} className="flex items-start gap-2 min-w-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleTaskSubtask(entry.id, sub.id);
                  }}
                  aria-label={
                    isChecked
                      ? `Uncheck ${sub.text}`
                      : `Check ${sub.text}`
                  }
                  aria-checked={isChecked}
                  role="checkbox"
                  className="mt-0.5 w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: isChecked
                      ? "var(--accent)"
                      : "transparent",
                    borderColor: isChecked
                      ? "var(--accent)"
                      : isDismissed
                        ? "var(--border-subtle)"
                        : "var(--border-strong)",
                    color: "var(--accent-fg)",
                  }}
                >
                  {isChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  {isDismissed && (
                    <Minus
                      className="w-2.5 h-2.5 stroke-[2.5]"
                      style={{ color: "var(--text-muted)" }}
                    />
                  )}
                </button>
                <span
                  className={`min-w-0 break-words ${itemSizeClass} ${
                    isChecked || isDismissed ? "line-through" : ""
                  }`}
                  style={{
                    color:
                      isChecked || isDismissed
                        ? "var(--text-muted)"
                        : "var(--text-secondary)",
                  }}
                >
                  {sub.text}
                </span>
              </div>
            );
          })}

          {checklistDisplayMode === "capped" && allSubtasks.length > 3 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpandedChecklistTaskIds((prev) => ({
                  ...prev,
                  [entry.id]: !isChecklistCappedExpanded,
                }));
              }}
              className="pl-5 text-[11px] font-medium cursor-pointer hover:underline"
              style={{ color: "var(--accent)" }}
            >
              {isChecklistCappedExpanded
                ? "Show less"
                : `+${remainingCount} more`}
            </button>
          )}
        </div>
      );
    };

    const renderTitleBlock = (
      titleClassName: string,
      singleLine = false,
      onContinueToBody?: () => void,
    ) => (
      <div className="flex items-center gap-2 min-w-0">
        {allowInline ? (
          <InlineTitleEdit
            value={displayTitle}
            allowMobileEdit={false}
            seamless
            singleLine={singleLine}
            onCommit={(next) => updateEntry(entry.id, { title: next })}
            onContinueToBody={onContinueToBody}
            className={`${titleClassName} ${isCompletedTask ? "line-through" : ""}`}
            style={{
              color: isCompletedTask
                ? "var(--text-muted)"
                : "var(--text-primary)",
            }}
          />
        ) : (
          <span
            className={`${titleClassName} ${singleLine ? "" : "py-0.5"} truncate ${
              isCompletedTask ? "line-through" : ""
            }`}
            style={{
              color: isCompletedTask
                ? "var(--text-muted)"
                : "var(--text-primary)",
            }}
          >
            {displayTitle}
          </span>
        )}

        {entry.isAchievement && (
          <Trophy
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: "var(--warning)" }}
          />
        )}
      </div>
    );

    const hasSecondaryMeta =
      !hideDateChip ||
      entry.tags.length > 0 ||
      entry.source === "autofocus" ||
      Boolean(durationLabel) ||
      showRowChecklistBadge ||
      primaryTimeField !== "created";

    const isJournal = displayMode === "journal";

    const renderMetadataRow = (hidePrimary = false, topMargin = "mt-0.5") => (
      <div
        className={`${topMargin} flex flex-wrap items-center ${
          isJournal ? "gap-1.5" : "gap-x-2.5 gap-y-0.5"
        } text-[11px] font-mono tabular-nums ${
          hidePrimary && !hasSecondaryMeta ? "hidden" : ""
        }`}
        style={{ color: "var(--text-muted)" }}
      >
        {!hideDateChip && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenTimestamps(entry.id, "date");
            }}
            className={
              isJournal
                ? "inline-flex items-center gap-1 px-2 py-0.5 rounded-full transition-colors hover:text-[var(--text-primary)] cursor-pointer"
                : "inline-flex items-center gap-1 transition-colors hover:text-[var(--text-primary)] cursor-pointer"
            }
            style={
              isJournal
                ? {
                    backgroundColor: "var(--bg-surface-subtle)",
                    color: "var(--text-secondary)",
                  }
                : undefined
            }
            title="Edit date"
          >
            <Calendar className="w-3 h-3 opacity-75" />
            <span>{dateLabel}</span>
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenTimestamps(entry.id, "created");
          }}
          className={`${
            hidePrimary && primaryTimeField === "created"
              ? "hidden"
              : "inline-flex"
          } items-center gap-1 transition-colors cursor-pointer ${
            isJournal
              ? "px-2 py-0.5 rounded-full hover:text-[var(--text-primary)]"
              : "hover:text-[var(--text-primary)]"
          }`}
          style={
            isJournal
              ? {
                  backgroundColor: "var(--bg-surface-subtle)",
                  color: "var(--text-secondary)",
                }
              : undefined
          }
          title="Edit created time"
        >
          <span>{createdLabel}</span>
        </button>

        {scheduledLabel && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenTimestamps(entry.id, "scheduled");
            }}
            className={`${
              hidePrimary && primaryTimeField === "scheduled"
                ? "hidden"
                : "inline-flex"
            } items-center gap-1 transition-opacity hover:opacity-80 cursor-pointer ${
              isJournal ? "px-2 py-0.5 rounded-full" : ""
            }`}
            style={{
              color: "var(--color-entity-blue)",
              ...(isJournal
                ? {
                    backgroundColor:
                      "color-mix(in srgb, var(--color-entity-blue) 13%, transparent)",
                  }
                : {}),
            }}
            title="Edit scheduled time"
          >
            <CalendarClock className="w-3 h-3" />
            <span>{scheduledLabel}</span>
          </button>
        )}

        {completedLabel && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenTimestamps(entry.id, "completed");
            }}
            className={`${
              hidePrimary && primaryTimeField === "completed"
                ? "hidden"
                : "inline-flex"
            } items-center gap-1 transition-opacity hover:opacity-80 cursor-pointer ${
              isJournal ? "px-2 py-0.5 rounded-full" : ""
            }`}
            style={{
              color: "var(--success)",
              ...(isJournal
                ? {
                    backgroundColor:
                      "color-mix(in srgb, var(--success) 13%, transparent)",
                  }
                : {}),
            }}
            title="Edit completed time"
          >
            <CheckCircle2 className="w-3 h-3" />
            <span>{completedLabel}</span>
          </button>
        )}

        {durationLabel && (
          <span
            className={`inline-flex items-center gap-1 ${
              isJournal ? "px-2 py-0.5 rounded-full" : ""
            }`}
            style={{
              color: "var(--accent)",
              ...(isJournal
                ? {
                    backgroundColor:
                      "color-mix(in srgb, var(--accent) 12%, transparent)",
                  }
                : {}),
            }}
            title={`Preset duration: ${durationLabel}`}
          >
            <Timer className="w-3 h-3 shrink-0" />
            <span>{durationLabel}</span>
          </span>
        )}

        {showRowChecklistBadge && (
          <span
            className={`inline-flex items-center gap-1 ${
              isJournal ? "px-2 py-0.5 rounded-full" : ""
            }`}
            style={{
              color:
                subtaskCounts.open === 0
                  ? "var(--success)"
                  : "var(--text-secondary)",
              ...(isJournal
                ? {
                    backgroundColor:
                      subtaskCounts.open === 0
                        ? "color-mix(in srgb, var(--success) 12%, transparent)"
                        : "var(--bg-surface-subtle)",
                  }
                : {}),
            }}
            title={`Checklist: ${subtaskCounts.done} of ${subtaskCounts.total} done`}
          >
            <ListChecks className="w-3 h-3 shrink-0" />
            <span>
              {subtaskCounts.done}/{subtaskCounts.total}
            </span>
          </span>
        )}

        {entry.source === "autofocus" && (
          <span
            className="opacity-80"
            style={{
              color:
                entry.autofocusResolution === "reentered"
                  ? "var(--accent)"
                  : "var(--text-muted)",
            }}
          >
            [{entry.autofocusType ?? "t"}]
            {entry.autofocusResolution === "reentered"
              ? " · Re-entered"
              : " · Autofocus"}
          </span>
        )}

        {entry.tags.length > 0 && (
          <span className="opacity-85">
            {entry.tags.map((t) => `#${t}`).join(" ")}
          </span>
        )}
      </div>
    );

    if (displayMode === "minimal") {
      return (
        <div
          key={entry.id}
          data-search-target-id={entry.id}
          onClick={() => openEntryDetail(entry)}
          onContextMenu={(e) => {
            e.preventDefault();
            onOpenContextMenu({ kind: "entry", entry }, e);
          }}
          className={`group relative flex items-start gap-2 cursor-pointer ${
            nested ? "py-0.5" : "py-1"
          }`}
        >
          <div className="relative z-10 shrink-0 pt-0.5">
            <div className="h-5 flex items-center justify-center">
              {renderSpineNode(entry, nested)}
            </div>
          </div>
          <div
            className={`flex-1 min-w-0 rounded-lg transition-colors ${
              isInspectorSelected
                ? "bg-[var(--accent-soft)] px-2 py-0.5"
                : nested
                  ? "px-1.5 py-0.5 hover:bg-[var(--bg-surface)]/75"
                  : "px-2 py-0.5 hover:bg-[var(--bg-surface-subtle)]/75"
            }`}
          >
            <div className="flex items-center justify-between gap-2 sm:gap-3">
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                {renderTitleBlock(`${titleSizeCompactClass} font-medium`, true)}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!hideDateChip && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenTimestamps(entry.id, "date");
                    }}
                    className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono tabular-nums transition-colors hover:text-[var(--text-primary)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                    title="Edit date"
                  >
                    <span>{dateLabel}</span>
                  </button>
                )}
                {durationLabel && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--accent)" }}
                    title={`Preset duration: ${durationLabel}`}
                  >
                    <Timer className="w-3 h-3 shrink-0" />
                    <span>{durationLabel}</span>
                  </span>
                )}
                {showRowChecklistBadge && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[11px] font-mono tabular-nums"
                    style={{
                      color:
                        subtaskCounts.open === 0
                          ? "var(--success)"
                          : "var(--text-muted)",
                    }}
                    title={`Checklist: ${subtaskCounts.done} of ${subtaskCounts.total} done`}
                  >
                    <ListChecks className="w-3 h-3 shrink-0" />
                    <span>
                      {subtaskCounts.done}/{subtaskCounts.total}
                    </span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenTimestamps(entry.id, primaryTimeField);
                  }}
                  className="text-[11px] font-mono tabular-nums transition-opacity hover:opacity-75 cursor-pointer"
                  style={{ color: primaryTimeColor }}
                  title="Edit timestamp"
                >
                  {primaryTimeLabel}
                </button>
                {renderAlwaysVisibleActions(entry)}
              </div>
            </div>
            {renderContentPreview("mt-1")}
            {renderTaskChecklist("mt-1.5")}
          </div>
        </div>
      );
    }

    if (displayMode === "cards") {
      return (
        <div
          key={entry.id}
          data-search-target-id={entry.id}
          onClick={() => openEntryDetail(entry)}
          onContextMenu={(e) => {
            e.preventDefault();
            onOpenContextMenu({ kind: "entry", entry }, e);
          }}
          className={`group relative flex items-start gap-2.5 sm:gap-3 cursor-pointer transition-colors ${
            nested
              ? "rounded-lg border px-2.5 py-2 hover:border-[var(--border-strong)]"
              : "rounded-xl border px-3.5 py-2.5 hover:border-[var(--border-strong)]"
          }`}
          style={{
            backgroundColor: isInspectorSelected
              ? "var(--accent-soft)"
              : nested
                ? "var(--bg-canvas)"
                : "var(--bg-surface)",
            borderColor: isInspectorSelected
              ? "var(--accent)"
              : "var(--border-subtle)",
          }}
        >
          <div className="relative z-10 shrink-0 h-6 flex items-center justify-center">
            {renderSpineNode(entry, nested)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-row items-start justify-between gap-2 sm:gap-3">
              <div className="flex-1 min-w-0">
                {renderTitleBlock(`${titleSizeDefaultClass} font-medium`)}
                {renderMetadataRow(false)}
              </div>
              <div className="flex items-center shrink-0">
                {renderAlwaysVisibleActions(entry)}
              </div>
            </div>
            {renderContentPreview("mt-1.5")}
            {renderTaskChecklist("mt-2")}
          </div>
        </div>
      );
    }

    if (displayMode === "rail") {
      const spineColor = nested
        ? "color-mix(in srgb, var(--accent) 28%, var(--spine-line))"
        : "var(--spine-line)";
      const spineLeftClass = nested
        ? "left-[18px] sm:left-[20px]"
        : "left-[20px] sm:left-[24px]";
      const spineTopHeightClass = nested ? "h-[20px]" : "h-[22px]";
      const spineBottomTopClass = nested ? "top-[20px]" : "top-[22px]";

      return (
        <React.Fragment key={entry.id}>
          {/* Left Auto-Sized Mobile / Fixed Desktop Timestamp Gutter */}
          <div
            onClick={() => openEntryDetail(entry)}
            onContextMenu={(e) => {
              e.preventDefault();
              onOpenContextMenu({ kind: "entry", entry }, e);
            }}
            className={`flex items-start justify-end cursor-pointer ${
              nested ? "pr-2 sm:pr-2.5 pt-2" : "pr-2.5 sm:pr-3 pt-2.5"
            }`}
          >
            <div className="h-6 flex items-center justify-end">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenTimestamps(entry.id, primaryTimeField);
                }}
                className="text-[11px] font-mono tabular-nums whitespace-nowrap transition-colors hover:text-[var(--text-primary)] cursor-pointer text-right"
                style={{ color: primaryTimeColor }}
                title="Edit primary timestamp"
              >
                {primaryTimeLabel}
              </button>
            </div>
          </div>

          {/* Right Spine-Through-Icon + Entry Row */}
          <div
            data-search-target-id={entry.id}
            onClick={() => openEntryDetail(entry)}
            onContextMenu={(e) => {
              e.preventDefault();
              onOpenContextMenu({ kind: "entry", entry }, e);
            }}
            className={`group relative flex items-start gap-2.5 min-w-0 cursor-pointer ${
              nested ? "py-1 pl-2 sm:pl-2.5" : "py-1.5 pl-2.5 sm:pl-3.5"
            }`}
          >
            {!railPos?.isFirst && (
              <div
                aria-hidden="true"
                className={`absolute ${spineLeftClass} top-0 ${spineTopHeightClass} -translate-x-1/2 w-px pointer-events-none`}
                style={{ backgroundColor: spineColor }}
              />
            )}
            {!railPos?.isLast && (
              <div
                aria-hidden="true"
                className={`absolute ${spineLeftClass} ${spineBottomTopClass} bottom-0 -translate-x-1/2 w-px pointer-events-none`}
                style={{ backgroundColor: spineColor }}
              />
            )}

            <div className="relative z-10 shrink-0 pt-1">
              <div className="h-6 flex items-center justify-center">
                {renderSpineNode(entry, nested)}
              </div>
            </div>
            <div
              className={`flex-1 min-w-0 rounded-xl transition-colors ${
                isInspectorSelected
                  ? "bg-[var(--accent-soft)] px-2 py-1"
                  : nested
                    ? "px-2 py-1 hover:bg-[var(--bg-surface)]/75"
                    : "px-2 py-1 hover:bg-[var(--bg-surface-subtle)]/75"
              }`}
            >
              <div className="flex flex-row items-start justify-between gap-2 sm:gap-3">
                <div className="flex-1 min-w-0">
                  {renderTitleBlock(`${titleSizeDefaultClass} font-medium`)}
                  {renderMetadataRow(true)}
                  {renderContentPreview("mt-1.5")}
                  {renderTaskChecklist("mt-2")}
                </div>
                <div className="flex items-center shrink-0">
                  {renderAlwaysVisibleActions(entry)}
                </div>
              </div>
            </div>
          </div>
        </React.Fragment>
      );
    }

    if (displayMode === "journal") {
      const isEditingThisBody = editingBodyId === entry.id;
      return (
        <div
          key={entry.id}
          data-search-target-id={entry.id}
          onClick={() => openEntryDetail(entry)}
          onContextMenu={(e) => {
            e.preventDefault();
            onOpenContextMenu({ kind: "entry", entry }, e);
          }}
          className={`group relative flex items-start gap-3 cursor-pointer ${
            nested ? "py-1.5" : "py-2.5 sm:py-3"
          }`}
        >
          <div
            className={`relative z-10 shrink-0 ${
              nested ? "pt-1" : "pt-1.5"
            }`}
          >
            <div className="h-[26px] flex items-center justify-center">
              {renderSpineNode(entry, nested)}
            </div>
          </div>
          <div
            className={`flex-1 min-w-0 rounded-xl transition-colors ${
              isInspectorSelected
                ? "bg-[var(--accent-soft)] px-3 py-1.5"
                : nested
                  ? "px-2.5 py-1 hover:bg-[var(--bg-surface)]/75"
                  : "px-3 py-1.5 hover:bg-[var(--bg-surface-subtle)]/75"
            }`}
          >
            <div className="flex flex-row items-start justify-between gap-2 sm:gap-3">
              <div className="flex-1 min-w-0">
                {renderTitleBlock(
                  titleSizeJournalClass,
                  false,
                  () => setEditingBodyId(entry.id),
                )}
                {renderMetadataRow(false, "mt-1.5")}
                {isEditingThisBody ? (
                  <JournalInlineBodyEditor
                    entry={entry}
                    onSaveContent={(entryId, html) =>
                      updateEntry(entryId, { content: html })
                    }
                    onClose={(entryId) =>
                      setEditingBodyId((cur) => (cur === entryId ? null : cur))
                    }
                  />
                ) : showContentPreview ? (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingBodyId(entry.id);
                    }}
                    title="Click to write or edit note inline"
                    className="mt-2 rounded-lg -mx-1.5 px-1.5 py-0.5 cursor-text transition-colors hover:bg-[var(--bg-surface-hover)]/55"
                  >
                    {renderContentPreview("mt-0")}
                  </div>
                ) : contentLength !== "hidden" ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingBodyId(entry.id);
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <span>Write your thoughts...</span>
                  </button>
                ) : null}
                {renderTaskChecklist("mt-2")}
              </div>
              <div className="flex items-center shrink-0">
                {renderAlwaysVisibleActions(entry)}
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        key={entry.id}
        data-search-target-id={entry.id}
        onClick={() => openEntryDetail(entry)}
        onContextMenu={(e) => {
          e.preventDefault();
          onOpenContextMenu({ kind: "entry", entry }, e);
        }}
        className={`group relative flex items-start gap-2.5 sm:gap-3 cursor-pointer ${
          displayMode === "compact" ? "py-0.5" : nested ? "py-1" : "py-1.5"
        } ${
          displayMode === "flat" && !nested ? "border-b last:border-b-0" : ""
        }`}
        style={
          displayMode === "flat" && !nested
            ? { borderColor: "var(--border-subtle)" }
            : undefined
        }
      >
        {/* Compact Quiet Spine Node aligned with row title */}
        <div
          className={`relative z-10 shrink-0 ${
            displayMode === "compact" || nested ? "pt-1" : "pt-1.5"
          }`}
        >
          <div
            className={`${
              displayMode === "compact" ? "h-5" : "h-6"
            } flex items-center justify-center`}
          >
            {renderSpineNode(entry, nested)}
          </div>
        </div>

        {/* Restored Borderless-on-Canvas Entry Body */}
        <div
          className={`flex-1 min-w-0 rounded-xl transition-colors ${
            isInspectorSelected
              ? "bg-[var(--accent-soft)] px-2.5 py-1.5"
              : nested
                ? "px-2 py-1 hover:bg-[var(--bg-surface)]/75"
                : displayMode === "compact"
                  ? "px-2 py-1 hover:bg-[var(--bg-surface-subtle)]/75"
                  : "px-2.5 py-1.5 hover:bg-[var(--bg-surface-subtle)]/75"
          }`}
        >
          <div className="flex flex-row items-start justify-between gap-2 sm:gap-3">
            {/* Title + Timestamps + Tags + Configured Content Preview */}
            <div className="flex-1 min-w-0">
              {renderTitleBlock(
                displayMode === "compact"
                  ? `${titleSizeCompactClass} font-medium`
                  : `${titleSizeDefaultClass} font-medium`,
                displayMode === "compact",
              )}
              {renderMetadataRow(false)}
              {renderContentPreview("mt-1.5")}
              {renderTaskChecklist("mt-2")}
            </div>

            {/* Always-Visible Quick Action Triggers */}
            <div className="flex items-center shrink-0">
              {renderAlwaysVisibleActions(entry)}
            </div>
          </div>
        </div>
      </div>
    );
  };

  /* Soft-Tinted Vertical Band Wrapping Nested Time Block Items */
  const renderTimeBlock = (
    block: Entry,
    children: Entry[],
    contextDayKey?: string,
  ) => {
    const startLabel = block.scheduledAt
      ? formatTime(block.scheduledAt, timeFormat)
      : "";
    const endLabel = block.endAt ? formatTime(block.endAt, timeFormat) : "";
    const duration = formatDurationLabel(block.scheduledAt, block.endAt);

    return (
      <div
        key={block.id}
        data-search-target-id={block.id}
        className={`relative z-10 ${displayMode === "cards" ? "my-0" : "my-2.5"} ${
          displayMode === "rail" ? "col-span-2 sm:ml-[76px] sm:pl-3.5" : ""
        } ${
          displayMode === "default"
            ? "ml-3.5"
            : displayMode === "compact"
              ? "ml-2.5"
              : ""
        }`}
      >
        <div
          className="rounded-xl border border-l-[3px] overflow-hidden"
          style={{
            backgroundColor:
              splitOpen && selectedEntryId === block.id
                ? "var(--accent-soft)"
                : "color-mix(in srgb, var(--accent) 6%, var(--bg-surface))",
            borderTopColor:
              splitOpen && selectedEntryId === block.id
                ? "var(--accent)"
                : "color-mix(in srgb, var(--accent) 20%, var(--border-subtle))",
            borderRightColor:
              splitOpen && selectedEntryId === block.id
                ? "var(--accent)"
                : "color-mix(in srgb, var(--accent) 20%, var(--border-subtle))",
            borderBottomColor:
              splitOpen && selectedEntryId === block.id
                ? "var(--accent)"
                : "color-mix(in srgb, var(--accent) 20%, var(--border-subtle))",
            borderLeftColor: "var(--accent)",
          }}
        >
          {/* Time Block Band Header */}
          <div
            onClick={() => openEntryDetail(block)}
            onContextMenu={(e) => {
              e.preventDefault();
              onOpenContextMenu({ kind: "entry", entry: block }, e);
            }}
            className="flex items-center justify-between gap-2 px-3.5 py-2.5 cursor-pointer transition-colors hover:bg-[var(--accent-soft)]/50"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Timer
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span
                className={`${titleSizeCompactClass} font-semibold truncate`}
                style={{ color: "var(--text-primary)" }}
              >
                {block.title}
              </span>
              <span
                className="text-[11px] font-mono tabular-nums shrink-0"
                style={{ color: "var(--accent)" }}
              >
                {startLabel} – {endLabel}
              </span>
              {duration && (
                <span
                  className="text-[10.5px] font-mono tabular-nums shrink-0 opacity-80"
                  style={{ color: "var(--text-secondary)" }}
                >
                  ({duration})
                </span>
              )}
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenTimestamps(block.id, "scheduled");
                }}
                className="hidden sm:flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{ color: "var(--accent)" }}
                title="Edit block time"
                aria-label="Edit block time"
              >
                <Clock className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenContextMenu({ kind: "entry", entry: block }, e);
                }}
                className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{ color: "var(--text-muted)" }}
                title="More actions"
                aria-label="More actions"
              >
                <MoreVertical className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>

          {/* Nested Entries Inside Soft-Tinted Band */}
          <div
            className="relative px-3 pb-2.5 pt-1.5 border-t"
            style={{
              borderColor: "color-mix(in srgb, var(--accent) 14%, transparent)",
            }}
          >
            {children.length > 0 ? (
              displayMode === "rail" ? (
                <div className="grid grid-cols-[max-content_1fr] sm:grid-cols-[64px_1fr]">
                  {children.map((child, idx) =>
                    renderEntryRow(child, true, contextDayKey, {
                      isFirst: idx === 0,
                      isLast: idx === children.length - 1,
                    }),
                  )}
                </div>
              ) : (
                <div
                  className={`relative ${
                    displayMode === "cards" ? "space-y-1.5" : ""
                  }`}
                >
                  {showSpineRail && (
                    <div
                      className="absolute left-[9.5px] top-3 bottom-3 w-px"
                      style={{
                        backgroundColor:
                          "color-mix(in srgb, var(--accent) 28%, var(--spine-line))",
                      }}
                      aria-hidden="true"
                    />
                  )}
                  {children.map((child) =>
                    renderEntryRow(child, true, contextDayKey),
                  )}
                </div>
              )
            ) : (
              <div
                className="py-2 pl-2 text-xs font-mono tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                Focused window · {startLabel} – {endLabel}
                {duration ? ` · ${duration}` : ""}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const spineLeftClass =
    displayMode === "compact" ? "left-[9.5px]" : "left-[13.5px]";

  const renderTimelineItemsList = (
    topLevel: Entry[],
    blockChildren: Map<string, Entry[]>,
    contextDayKey?: string,
  ) => {
    if (displayMode === "time-of-day") {
      const grouped = new Map<TimeOfDayBucket, Entry[]>(
        TIME_OF_DAY_SECTIONS.map((s) => [s.id, []]),
      );
      for (const entry of topLevel) {
        const bucket = getTimeOfDayBucket(
          getEntrySortTime(entry, { logCreatedOnly }),
        );
        grouped.get(bucket)!.push(entry);
      }

      return (
        <div className="space-y-5">
          {TIME_OF_DAY_SECTIONS.map((section) => {
            const sectionEntries = grouped.get(section.id) || [];
            if (sectionEntries.length === 0) return null;
            const meta = TIME_OF_DAY_META[section.id];
            const SectionIcon = meta.icon;
            return (
              <div key={section.id} className="space-y-1.5">
                <div className="flex items-center gap-2 px-1">
                  <SectionIcon
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: meta.colorVar }}
                  />
                  <span
                    className="text-xs font-semibold tracking-tight"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {section.label}
                  </span>
                  <div
                    className="flex-1 h-px"
                    style={{ backgroundColor: "var(--border-subtle)" }}
                  />
                  <span
                    className="text-[11px] font-mono tabular-nums shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {formatTimeOfDayRange(section, timeFormat)} ·{" "}
                    {sectionEntries.length}
                  </span>
                </div>

                <div>
                  {sectionEntries.map((entry) =>
                    entry.type === "timeblock"
                      ? renderTimeBlock(
                          entry,
                          blockChildren.get(entry.id) || [],
                          contextDayKey,
                        )
                      : renderEntryRow(entry, false, contextDayKey),
                  )}
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (displayMode === "rail") {
      return (
        <div className="grid grid-cols-[max-content_1fr] sm:grid-cols-[76px_1fr]">
          {topLevel.map((entry, idx) => {
            if (entry.type === "timeblock") {
              return renderTimeBlock(
                entry,
                blockChildren.get(entry.id) || [],
                contextDayKey,
              );
            }
            const isFirst =
              idx === 0 || topLevel[idx - 1]?.type === "timeblock";
            const isLast =
              idx === topLevel.length - 1 ||
              topLevel[idx + 1]?.type === "timeblock";
            return renderEntryRow(entry, false, contextDayKey, {
              isFirst,
              isLast,
            });
          })}
        </div>
      );
    }

    return (
      <div
        className={`relative ${
          displayMode === "cards"
            ? "space-y-2"
            : displayMode === "journal"
              ? "space-y-1"
              : ""
        }`}
      >
        {showSpineRail && topLevel.length > 1 && (
          <div
            className={`absolute ${spineLeftClass} top-4 bottom-4 w-px`}
            style={{ backgroundColor: "var(--spine-line)" }}
            aria-hidden="true"
          />
        )}
        {topLevel.map((entry) =>
          entry.type === "timeblock"
            ? renderTimeBlock(
                entry,
                blockChildren.get(entry.id) || [],
                contextDayKey,
              )
            : renderEntryRow(entry, false, contextDayKey),
        )}
      </div>
    );
  };

  return (
    <div
      className={
        splitOpen
          ? "h-full flex-1 min-h-0 lg:h-dvh flex overflow-hidden overscroll-none"
          : "h-full flex-1 min-h-0 flex flex-col overflow-hidden overscroll-none lg:block lg:h-auto lg:overflow-visible"
      }
    >
      <div
        className={
          splitOpen
            ? "flex-1 min-w-0 h-full flex flex-col overflow-hidden overscroll-none"
            : "flex-1 min-h-0 flex flex-col overflow-hidden overscroll-none lg:block lg:h-auto lg:overflow-visible"
        }
      >
        <div
          onTouchStart={handleDayTouchStart}
          onTouchEnd={handleDayTouchEnd}
          className={
            splitOpen
              ? "flex-1 min-h-0 overflow-y-auto overscroll-none"
              : "flex-1 min-h-0 overflow-y-auto overscroll-none lg:overflow-visible"
          }
        >
      {/* Header — full-bleed edge-to-edge */}
      <header
        data-view-header="true"
        className="sticky top-0 z-20 w-full border-b bg-[var(--bg-canvas)]"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div
          className={
            splitOpen
              ? "max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-3 space-y-2.5"
              : "max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-3 space-y-2.5"
          }
        >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Single-Day Scrubber OR All-Dates Title */}
          {subview === "day" ? (
            <div className="order-1 basis-full sm:basis-auto relative flex items-center justify-between sm:justify-start gap-1 sm:gap-1.5 shrink-0 min-w-0">
              <div className="flex items-center gap-0.5 min-w-0">
                <MobileNavDrawerTrigger className="mr-0.5" />
                <button
                  type="button"
                  onClick={() =>
                    setSelectedDateKey((prev) => addDaysToKey(prev, -1))
                  }
                  className="h-9 w-9 sm:h-8 sm:w-7 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                  title="Previous day (A)"
                  aria-label="Previous day"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setCalendarPopoverOpen((v) => !v)}
                  className="font-display text-[15px] sm:text-[20px] font-semibold tracking-tight leading-tight whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1 px-1.5 py-1 sm:px-1 sm:py-0.5 rounded-lg hover:bg-[var(--bg-surface-subtle)] focus:outline-none"
                  style={{ color: "var(--text-primary)" }}
                  title="Change date"
                >
                  <span>{formatCompactDayHeading(selectedDateKey)}</span>
                  <ChevronDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-50 shrink-0 mt-0.5" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSelectedDateKey((prev) => addDaysToKey(prev, 1))
                  }
                  className="h-9 w-9 sm:h-8 sm:w-7 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                  title="Next day (D)"
                  aria-label="Next day"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {selectedDateKey !== todayKey && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDateKey(todayKey);
                    setCalendarPopoverOpen(false);
                  }}
                  className="h-9 sm:h-7 px-3 sm:px-2 rounded-lg border text-[11px] font-semibold transition-colors hover:bg-[var(--accent-soft)] cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--accent)",
                  }}
                  title="Jump back to Today"
                >
                  Today
                </button>
              )}

              {/* Calendar Picker: Mobile BottomSheet vs Desktop Popover */}
              {calendarPopoverOpen && isSmallViewport && (
                <BottomSheet
                  isOpen={true}
                  onClose={() => setCalendarPopoverOpen(false)}
                  title="Jump to Date"
                  subtitle={formatCompactDayHeading(selectedDateKey)}
                  ariaLabel="Timeline calendar picker"
                >
                  <div className="p-4 space-y-4">
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { label: "Yesterday", key: addDaysToKey(todayKey, -1) },
                        { label: "Today", key: todayKey },
                        { label: "Tomorrow", key: addDaysToKey(todayKey, 1) },
                      ].map((chip) => {
                        const activeChip = selectedDateKey === chip.key;
                        return (
                          <button
                            key={chip.label}
                            type="button"
                            onClick={() => {
                              setSelectedDateKey(chip.key);
                              setCalendarPopoverOpen(false);
                            }}
                            className="h-10 rounded-xl border text-xs font-semibold transition-colors cursor-pointer"
                            style={{
                              backgroundColor: activeChip
                                ? "var(--accent-soft)"
                                : "var(--bg-surface)",
                              borderColor: activeChip
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: activeChip
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex justify-center">
                      <DayPicker
                        mode="single"
                        selected={parseLocalDateKey(selectedDateKey)}
                        defaultMonth={parseLocalDateKey(selectedDateKey)}
                        showOutsideDays
                        onSelect={(day) => {
                          if (day) {
                            setSelectedDateKey(toLocalDateKey(day));
                            setCalendarPopoverOpen(false);
                          }
                        }}
                        components={{
                          Chevron: ({ orientation }) =>
                            orientation === "left" ? (
                              <ChevronLeft className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            ),
                        }}
                        classNames={{
                          root: "w-full max-w-[340px] select-none",
                          months: "relative flex flex-col",
                          month: "w-full space-y-3",
                          month_caption:
                            "flex items-center justify-center relative h-9",
                          caption_label:
                            "font-display text-sm font-semibold text-[var(--text-primary)]",
                          nav: "flex items-center justify-between absolute inset-x-0 top-0 h-9 pointer-events-none z-10",
                          button_previous:
                            "pointer-events-auto h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer",
                          button_next:
                            "pointer-events-auto h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer",
                          month_grid: "w-full border-collapse",
                          weekdays: "grid grid-cols-7 mb-1",
                          weekday:
                            "text-center text-[11px] font-medium text-[var(--text-muted)] py-1",
                          weeks: "space-y-1",
                          week: "grid grid-cols-7",
                          day: "flex items-center justify-center p-0.5",
                          day_button:
                            "w-10 h-9 rounded-lg font-mono tabular-nums text-xs flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] cursor-pointer",
                          selected:
                            "[&>button]:bg-[var(--accent)] [&>button]:text-[var(--accent-fg)] [&>button]:font-semibold [&>button]:hover:bg-[var(--accent)]",
                          today:
                            "[&>button]:ring-1 [&>button]:ring-[var(--accent)] [&>button]:text-[var(--accent)] [&>button]:font-semibold",
                          outside: "[&>button]:opacity-35",
                          disabled:
                            "[&>button]:opacity-25 [&>button]:cursor-not-allowed",
                        }}
                      />
                    </div>
                  </div>
                </BottomSheet>
              )}

              {calendarPopoverOpen && !isSmallViewport && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setCalendarPopoverOpen(false)}
                  />
                  <div
                    className="absolute left-0 top-10 z-30 p-3 rounded-xl border shadow-lg w-[320px]"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-strong)",
                      boxShadow: "var(--shadow-popover)",
                    }}
                  >
                    <div className="flex flex-col gap-2">
                      <DayPicker
                        mode="single"
                        selected={parseLocalDateKey(selectedDateKey)}
                        defaultMonth={parseLocalDateKey(selectedDateKey)}
                        showOutsideDays
                        onSelect={(day) => {
                          if (day) {
                            setSelectedDateKey(toLocalDateKey(day));
                            setCalendarPopoverOpen(false);
                          }
                        }}
                        components={{
                          Chevron: ({ orientation }) =>
                            orientation === "left" ? (
                              <ChevronLeft className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            ),
                        }}
                        classNames={{
                          root: "w-full max-w-[308px] select-none",
                          months: "relative flex flex-col",
                          month: "w-full space-y-2.5",
                          month_caption:
                            "flex items-center justify-center relative h-8",
                          caption_label:
                            "font-display text-sm font-semibold text-[var(--text-primary)]",
                          nav: "flex items-center justify-between absolute inset-x-0 top-0 h-8 pointer-events-none z-10",
                          button_previous:
                            "pointer-events-auto h-7 w-7 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer",
                          button_next:
                            "pointer-events-auto h-7 w-7 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer",
                          month_grid: "w-full border-collapse",
                          weekdays: "grid grid-cols-7 mb-1",
                          weekday:
                            "text-center text-[11px] font-medium text-[var(--text-muted)] py-1",
                          weeks: "space-y-0.5",
                          week: "grid grid-cols-7",
                          day: "flex items-center justify-center p-0.5",
                          day_button:
                            "w-9 h-8 rounded-lg font-mono tabular-nums text-xs flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] cursor-pointer",
                          selected:
                            "[&>button]:bg-[var(--accent)] [&>button]:text-[var(--accent-fg)] [&>button]:font-semibold [&>button]:hover:bg-[var(--accent)]",
                          today:
                            "[&>button]:ring-1 [&>button]:ring-[var(--accent)] [&>button]:text-[var(--accent)] [&>button]:font-semibold",
                          outside: "[&>button]:opacity-35",
                          disabled:
                            "[&>button]:opacity-25 [&>button]:cursor-not-allowed",
                        }}
                      />

                      {/* Jump to Today Footer */}
                      {selectedDateKey !== todayKey && (
                        <div
                          className="pt-2 border-t"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDateKey(todayKey);
                              setCalendarPopoverOpen(false);
                            }}
                            className="w-full h-8 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center cursor-pointer hover:bg-[var(--accent-soft)]"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              color: "var(--accent)",
                              border: "1px solid var(--border-subtle)",
                            }}
                          >
                            Jump to Today
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="order-1 basis-full sm:basis-auto flex items-center gap-2 min-w-0">
              <MobileNavDrawerTrigger />
              <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight whitespace-nowrap">
                All Dates
              </h1>
              <span
                className="text-xs font-mono tabular-nums whitespace-nowrap"
                style={{ color: "var(--text-muted)" }}
              >
                {allDatesGroups.days.length}{" "}
                {allDatesGroups.days.length === 1 ? "day" : "days"} ·{" "}
                {allDatesGroups.total}{" "}
                {allDatesGroups.total === 1 ? "record" : "records"}
              </span>
            </div>
          )}

          {/* Right controls on desktop; on mobile Search + Control row drops below the date header */}
          <div className="contents sm:flex sm:items-center sm:gap-2 sm:order-2">
            {/* Desktop Mode Switcher (Day | All Dates) + Display Mode + Inspector + Type Filter */}
            <div className="hidden sm:flex sm:order-1 items-center gap-1.5 shrink-0">
              <div
                className="inline-flex items-center h-8 p-0.5 rounded-lg border shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                role="group"
                aria-label="Timeline subview"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSubview("day");
                  }}
                  className="h-full px-2 sm:px-2.5 rounded-md text-[11px] sm:text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor:
                      subview === "day" ? "var(--accent-soft)" : "transparent",
                    color:
                      subview === "day" ? "var(--accent)" : "var(--text-muted)",
                  }}
                  aria-pressed={subview === "day"}
                >
                  <CalendarDays className="hidden sm:inline w-3.5 h-3.5 shrink-0" />
                  <span>Day</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCalendarPopoverOpen(false);
                    setSubview("all-dates");
                  }}
                  className="h-full px-2 sm:px-2.5 rounded-md text-[11px] sm:text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor:
                      subview === "all-dates"
                        ? "var(--accent-soft)"
                        : "transparent",
                    color:
                      subview === "all-dates"
                        ? "var(--accent)"
                        : "var(--text-muted)",
                  }}
                  aria-pressed={subview === "all-dates"}
                >
                  <Layers className="hidden sm:inline w-3.5 h-3.5 shrink-0" />
                  <span>All Dates</span>
                </button>
              </div>

              {/* Desktop Display Popover (tucks Display Modes, Text Size, Content Preview, Habits Strip) */}
              {!isSmallViewport && (
                <TimelineDisplayMenu
                  open={displayMenuOpen}
                  onToggleOpen={() => {
                    setFilterMenuOpen(false);
                    setDisplayMenuOpen((v) => !v);
                  }}
                  onClose={() => setDisplayMenuOpen(false)}
                  displayMode={displayMode}
                  textSize={textSize}
                  contentLength={contentLength}
                  habitDisplayMode={habitDisplayMode}
                  showTaskChecklist={showTaskChecklist}
                  checklistDisplayMode={checklistDisplayMode}
                  showChecklistBadge={showChecklistBadge}
                  displayModeIcons={DISPLAY_MODE_ICONS}
                  onUpdatePrefs={updateTimelineLocalPrefs}
                  parserRules={timelineParserRules}
                  onUpdateParserRules={handleUpdateTimelineParserRules}
                  onResetParserRules={handleResetTimelineParserRules}
                  logTimestampMode={logTimestampMode}
                  onUpdateLogTimestampMode={handleUpdateLogTimestampMode}
                />
              )}

              {/* Desktop Split Inspector Toggle (next to Display Mode) */}
              <button
                type="button"
                onClick={() => setSplitOpen((v) => !v)}
                title={splitOpen ? "Hide inspector" : "Show inspector"}
                aria-label={splitOpen ? "Hide inspector" : "Show inspector"}
                aria-pressed={splitOpen}
                className="hidden lg:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: splitOpen
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: splitOpen
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: splitOpen
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <PanelRight className="w-3.5 h-3.5" />
                <span>Inspector</span>
              </button>

              {/* Restyled Kanso Type Filter Popover */}
              {(() => {
                const activeMeta =
                  FILTER_OPTIONS.find((o) => o.id === typeFilter) ??
                  FILTER_OPTIONS[0];
                const ActiveIcon = activeMeta.icon;
                const isFiltered = typeFilter !== "all";
                return (
                  <div className="relative shrink-0" ref={filterMenuRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setDisplayMenuOpen(false);
                        setFilterMenuOpen((v) => !v);
                      }}
                      aria-haspopup="listbox"
                      aria-expanded={filterMenuOpen}
                      aria-label="Filter timeline by record type"
                      className="h-8 px-2 sm:px-2.5 rounded-lg border text-[11px] sm:text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor:
                          isFiltered || filterMenuOpen
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                        borderColor:
                          isFiltered || filterMenuOpen
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                        color:
                          isFiltered || filterMenuOpen
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                      }}
                    >
                      <ActiveIcon
                        className="w-3.5 h-3.5 shrink-0"
                        style={{
                          color: isFiltered
                            ? "var(--accent)"
                            : activeMeta.colorVar,
                        }}
                      />
                      <span>{activeMeta.label}</span>
                      <ChevronDown
                        className="w-3.5 h-3.5 opacity-60 shrink-0 transition-transform duration-150"
                        style={{
                          transform: filterMenuOpen
                            ? "rotate(180deg)"
                            : undefined,
                        }}
                      />
                    </button>

                    <ResponsivePopoverSheet
                      isOpen={filterMenuOpen}
                      onClose={() => setFilterMenuOpen(false)}
                      isMobile={isSmallViewport}
                      title="Record Type"
                      ariaLabel="Timeline record types"
                      desktopRole="listbox"
                      desktopClassName="absolute right-0 top-full mt-1.5 w-44 rounded-xl border p-1 space-y-0.5 z-40"
                      desktopStyle={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                    >
                      <div className="space-y-0.5">
                        {FILTER_OPTIONS.filter(
                          (opt) =>
                            showCompletedHabitsOnTimeline || opt.id !== "habit",
                        ).map((opt) => {
                          const Icon = opt.icon;
                          const selected = opt.id === typeFilter;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="option"
                              aria-selected={selected}
                              onClick={() => {
                                setTypeFilter(opt.id);
                                setFilterMenuOpen(false);
                              }}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                              style={{
                                backgroundColor: selected
                                  ? "var(--accent-soft)"
                                  : "transparent",
                                color: selected
                                  ? "var(--accent)"
                                  : "var(--text-primary)",
                              }}
                            >
                              <span className="inline-flex items-center gap-2 min-w-0">
                                <Icon
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{
                                    color: selected
                                      ? "var(--accent)"
                                      : opt.colorVar,
                                  }}
                                />
                                <span className="truncate">{opt.label}</span>
                              </span>
                              {selected && (
                                <Check className="w-3.5 h-3.5 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </ResponsivePopoverSheet>
                  </div>
                );
              })()}
            </div>

            {/* Search Bar + Mobile Control Button (below header on mobile, right of controls on desktop) */}
            <div className="order-3 basis-full sm:order-2 sm:basis-auto flex items-center gap-2 min-w-0">
              <div
                className="flex-1 sm:flex-none flex items-center gap-1.5 h-8 px-2.5 rounded-lg border sm:w-44 md:w-52 min-w-0 transition-colors"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: searchQuery
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                }}
              >
                <Search
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search timeline... (⌘K)"
                  className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                  style={{ color: "var(--text-primary)" }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {isSmallViewport && (
                <TimelineDisplayMenu
                  open={displayMenuOpen}
                  onToggleOpen={() => {
                    setCalendarPopoverOpen(false);
                    setMobileControlOpen(false);
                    setDisplayMenuOpen((v) => !v);
                  }}
                  onClose={() => setDisplayMenuOpen(false)}
                  displayMode={displayMode}
                  textSize={textSize}
                  contentLength={contentLength}
                  habitDisplayMode={habitDisplayMode}
                  showTaskChecklist={showTaskChecklist}
                  checklistDisplayMode={checklistDisplayMode}
                  showChecklistBadge={showChecklistBadge}
                  displayModeIcons={DISPLAY_MODE_ICONS}
                  onUpdatePrefs={updateTimelineLocalPrefs}
                  parserRules={timelineParserRules}
                  onUpdateParserRules={handleUpdateTimelineParserRules}
                  onResetParserRules={handleResetTimelineParserRules}
                  logTimestampMode={logTimestampMode}
                  onUpdateLogTimestampMode={handleUpdateLogTimestampMode}
                />
              )}

              <button
                type="button"
                onClick={() => {
                  setCalendarPopoverOpen(false);
                  setDisplayMenuOpen(false);
                  setMobileControlOpen(true);
                }}
                aria-label="Timeline display controls"
                aria-expanded={mobileControlOpen}
                className="sm:hidden h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Display</span>
              </button>
            </div>
          </div>
        </div>
        </div>
      </header>

      <div
        className={
          splitOpen
            ? "max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-6 space-y-5"
            : "max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4 lg:pb-36 space-y-5"
        }
      >

      {/* Top Habit Strip (Day view only, acts on selectedDateKey) */}
      {subview === "day" && !trimmedSearch && workspace.habits.length > 0 && (
        <TimelineHabitStrip
          habits={workspace.habits}
          selectedDateKey={selectedDateKey}
          todayKey={todayKey}
          onSetHabitStatus={setHabitDayStatus}
          onOpenHabitDetail={(habitId) =>
            onOpenDetail({ mode: "habit", id: habitId })
          }
        />
      )}

      {/* Unfinished Carry-Over Banner & Triage Card (Today only) */}
      <TimelineCarryOverCard
        tasks={carryOverTasks}
        snoozedIds={snoozedCarryOverSet}
        todayKey={todayKey}
        timeFormat={workspace.settings.timeFormat}
        logTimestampMode={logTimestampMode}
        onOpenTask={openEntryModal}
        onCompleteTask={toggleEntryCompleted}
        onMoveToToday={handleSmartMoveCarryOverToToday}
        onMoveAllToToday={handleMoveAllCarryOverToToday}
        onMoveToDate={moveEntryToDate}
        onJumpToDate={(dateKey) => setSelectedDateKey(dateKey)}
        onSnoozeTask={handleSnoozeCarryOverTask}
        onUnsnoozeAll={handleUnsnoozeAllCarryOver}
        onDeleteTask={deleteEntry}
        onDeleteAll={handleDeleteAllCarryOver}
      />

      {/* All-Dates Spine Subview vs Search Results vs Single-Day Spine */}
      {subview === "all-dates" ? (
        <section className="space-y-6">
          {trimmedSearch && (
            <div
              className="px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center justify-between"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
            >
              <span>
                {allDatesGroups.total}{" "}
                {allDatesGroups.total === 1 ? "match" : "matches"} for &ldquo;
                {searchQuery.trim()}&rdquo;
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="underline text-[11px]"
              >
                Clear
              </button>
            </div>
          )}

          {allDatesGroups.days.length === 0 ? (
            <div
              className="rounded-2xl border border-dashed py-14 px-4 text-center space-y-1.5"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <p className="text-sm font-medium">
                {trimmedSearch || typeFilter !== "all"
                  ? "No matching records across any dates"
                  : "No recorded dates on the spine yet"}
              </p>
              <p className="text-xs">
                {trimmedSearch || typeFilter !== "all"
                  ? "Try clearing your search or switching record filters."
                  : "Add entries on any day and they will appear here newest-first."}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {allDatesGroups.days.map(({ dayKey, count, structured }) => {
                const isToday = dayKey === todayKey;
                const isFuture = dayKey > todayKey;
                return (
                  <div
                    key={dayKey}
                    className="space-y-1.5 [content-visibility:auto] [contain-intrinsic-size:auto_220px]"
                  >
                    <div className="flex items-center justify-between gap-2 px-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDateKey(dayKey);
                          setSubview("day");
                        }}
                        className="group/day inline-flex items-center gap-2 text-left rounded-md px-1.5 py-0.5 -ml-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        title={`Open ${formatCompactDayHeading(dayKey)} in Day view`}
                      >
                        <span
                          className="font-display text-xs font-semibold"
                          style={{
                            color: isToday
                              ? "var(--accent)"
                              : isFuture
                                ? "var(--color-entity-blue)"
                                : "var(--text-primary)",
                          }}
                        >
                          {formatCompactDayHeading(dayKey)}
                        </span>
                        {isFuture && (
                          <span
                            className="text-[10px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--color-entity-blue)" }}
                          >
                            Scheduled
                          </span>
                        )}
                        <ArrowRight
                          className="w-3 h-3 opacity-0 group-hover/day:opacity-75 transition-opacity"
                          style={{ color: "var(--accent)" }}
                        />
                      </button>

                      <span
                        className="text-[11px] font-mono tabular-nums shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {count} {count === 1 ? "record" : "records"}
                      </span>
                    </div>

                    {renderTimelineItemsList(
                      structured.topLevel,
                      structured.blockChildren,
                      dayKey,
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : searchGroups ? (
        <div className="space-y-6">
          <div
            className="px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center justify-between"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }}
          >
            <span>
              {searchGroups.total}{" "}
              {searchGroups.total === 1 ? "match" : "matches"} for &ldquo;
              {searchQuery.trim()}&rdquo;
            </span>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="underline text-[11px]"
            >
              Clear
            </button>
          </div>

          {searchGroups.days.map(({ dayKey, items }) => (
            <div
              key={dayKey}
              className="space-y-1.5 [content-visibility:auto] [contain-intrinsic-size:auto_220px]"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedDateKey(dayKey);
                  setSearchQuery("");
                  setSubview("day");
                }}
                className="font-display text-xs font-semibold px-1 hover:underline cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                {formatCompactDayHeading(dayKey)}
              </button>
              {renderTimelineItemsList(items, new Map(), dayKey)}
            </div>
          ))}
        </div>
      ) : (
        /* Restored Quiet Chronological Day Spine */
        <section className="relative space-y-4">
          {allDayEntries.length > 0 && (
            <div
              className="rounded-2xl border overflow-hidden"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div
                className="px-3.5 py-2 border-b flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <Calendar className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                  <span>All Day | Anytime</span>
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {allDayEntries.length}
                </span>
              </div>
              <div className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                {allDayEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="group px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => toggleEntryCompleted(entry.id)}
                      aria-label={entry.completed ? "Mark incomplete" : "Mark complete"}
                      className="shrink-0 cursor-pointer"
                      style={{ color: entry.completed ? "var(--success)" : "var(--text-muted)" }}
                    >
                      {entry.completed ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Circle className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEntryDetail(entry)}
                      className={`flex-1 min-w-0 text-left text-xs sm:text-[13px] font-medium truncate cursor-pointer ${
                        entry.completed ? "line-through opacity-55" : ""
                      }`}
                      style={{ color: "var(--text-primary)" }}
                    >
                      {entry.title || "Untitled"}
                    </button>
                    {entry.source === "autofocus" && (
                      <span
                        className="text-[10px] font-mono font-semibold shrink-0"
                        style={{ color: "var(--accent)" }}
                      >
                        [t]
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        updateEntry(entry.id, {
                          scheduledAt: null,
                          scheduledAllDay: false,
                          endAt: null,
                        })
                      }
                      title="Unschedule from this day"
                      aria-label="Unschedule"
                      className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[var(--bg-canvas)] cursor-pointer shrink-0 transition-opacity"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {structuredDayItems.topLevel.length === 0 ? (
            allDayEntries.length === 0 && (
              <div
                className="rounded-2xl border border-dashed py-14 px-4 text-center space-y-1.5"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <p className="text-sm font-medium">Quiet day on the spine</p>
                <p className="text-xs">
                  Use the NLP bar below to log work, schedule a task, or block
                  time.
                </p>
              </div>
            )
          ) : (
            renderTimelineItemsList(
              structuredDayItems.topLevel,
              structuredDayItems.blockChildren,
              selectedDateKey,
            )
          )}
        </section>
      )}

        </div>
      </div>

      {/* Docked Mobile Input Bar · Docked/Floating Desktop Input Bar + Dual-Row Composer */}
      <div
        className={
          splitOpen
            ? "shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 lg:px-8 lg:py-3"
            : "shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 lg:border-t-0 lg:bg-transparent lg:fixed lg:bottom-4 lg:left-60 lg:right-0 lg:z-20 lg:px-6 lg:py-0 lg:pointer-events-none"
        }
      >
        <div
          className={
            splitOpen
              ? "max-w-5xl mx-auto"
              : "max-w-6xl mx-auto lg:pointer-events-auto"
          }
        >
          <NlpInputBar
            placeholder='Add to timeline (type "/" for /task, /log, /note, /event, /timeblock)...'
            onSubmit={(raw) => {
              const trimmedDetails = composerDetails.trim();
              const extra: Partial<Entry> = {};
              if (trimmedDetails) {
                extra.content = plainTextToParagraphHtml(trimmedDetails);
              }
              if (composerAchievement) {
                extra.isAchievement = true;
              }
              const created = addTimelineEntry(
                composerType,
                raw,
                selectedDateKey,
                extra,
              );
              if (created) {
                setComposerDetails("");
                setComposerAchievement(false);
                if (secondaryInputRef.current) {
                  secondaryInputRef.current.style.height = "auto";
                }
              }
              return Boolean(created);
            }}
            baseDateKey={selectedDateKey}
            availableTags={availableTags}
            previewPosition="top"
            elevated
            enableCompletionForTypes={timelineCompletionTypes}
            parserRules={timelineParserRules}
            typeSwitcher={{
              value: composerType,
              onChange: setComposerType,
            }}
            alwaysShowTypeLabels
            secondaryInputRef={secondaryInputRef}
            composerFooterSlot={({ hasText, activeType, submit }) => {
              const revealed =
                hasText ||
                composerDetails.length > 0 ||
                composerAchievement;
              if (!revealed) return null;
              const promptCfg =
                COMPOSER_DETAIL_PROMPTS[activeType ?? composerType] ??
                COMPOSER_DETAIL_PROMPTS.log;
              const PromptIcon = promptCfg.icon;
              return (
                <div
                  className="flex items-start gap-2 pt-1.5 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <PromptIcon
                    className="w-3.5 h-3.5 shrink-0 ml-1 mt-1.5"
                    style={{ color: promptCfg.colorVar }}
                  />
                  <textarea
                    ref={secondaryInputRef}
                    rows={1}
                    value={composerDetails}
                    onChange={(e) => setComposerDetails(e.target.value)}
                    onInput={(e) => {
                      const el = e.currentTarget;
                      el.style.height = "auto";
                      el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        submit();
                      }
                    }}
                    placeholder={promptCfg.placeholder}
                    aria-label="Entry body details"
                    className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-55 py-1 resize-none leading-relaxed max-h-24 overflow-y-auto"
                    style={{ color: "var(--text-primary)" }}
                  />
                  <button
                    type="button"
                    onClick={() => setComposerAchievement((v) => !v)}
                    aria-pressed={composerAchievement}
                    title={
                      composerAchievement
                        ? "Marked as Achievement"
                        : "Mark as Achievement"
                    }
                    className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer mt-0.5"
                    style={{
                      backgroundColor: composerAchievement
                        ? "rgba(217, 119, 6, 0.14)"
                        : "transparent",
                      borderColor: composerAchievement
                        ? "var(--warning)"
                        : "var(--border-subtle)",
                      color: composerAchievement
                        ? "var(--warning)"
                        : "var(--text-muted)",
                    }}
                  >
                    <Trophy className="w-3 h-3 shrink-0" />
                    <span className="hidden sm:inline">Achievement</span>
                  </button>
                </div>
              );
            }}
          />
        </div>
      </div>
      </div>

      {/* Desktop Right-Side Split-Pane Inspector */}
      {splitOpen && (
        <aside
          className="hidden lg:flex lg:flex-col w-80 xl:w-[400px] shrink-0 border-l overflow-hidden"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {selectedEntry ? (
            <TimelineInspector
              key={selectedEntry.id}
              entry={selectedEntry}
              allTags={availableTags}
              onClose={() => setSelectedEntryId(null)}
              onSelectEntry={(id) => setSelectedEntryId(id)}
              onOpenModal={openEntryModal}
              onOpenTimestamps={onOpenTimestamps}
              onJumpToBookLocation={onJumpToBookLocation}
              onJumpToListItem={onJumpToListItem}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2">
              <Layers
                className="w-7 h-7 opacity-40"
                style={{ color: "var(--accent)" }}
              />
              <p
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Select an entry to inspect
              </p>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                Edit title, type, timestamps, tags, lists, achievement status, or notes without leaving your timeline.
              </p>
            </div>
          )}
        </aside>
      )}
      {/* Mobile Control Bottom Sheet (Day/All Dates + Display Mode + Type Filter) */}
      <BottomSheet
        isOpen={mobileControlOpen}
        onClose={() => setMobileControlOpen(false)}
        title="Timeline Controls"
        ariaLabel="Timeline controls"
        footer={
          <div className="px-4 py-3">
            <button
              type="button"
              onClick={() => setMobileControlOpen(false)}
              className="w-full h-10 rounded-xl text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Done
            </button>
          </div>
        }
      >
        <div className="px-4 py-4 space-y-5">
          {/* 1. View Segmented Switcher */}
          <div className="space-y-2">
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              View
            </div>
            <div
              className="grid grid-cols-2 p-1 rounded-xl border gap-1"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              role="group"
              aria-label="Timeline subview"
            >
              <button
                type="button"
                onClick={() => setSubview("day")}
                aria-pressed={subview === "day"}
                className="h-9 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    subview === "day" ? "var(--accent-soft)" : "transparent",
                  color:
                    subview === "day" ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                <span>Day</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCalendarPopoverOpen(false);
                  setSubview("all-dates");
                }}
                aria-pressed={subview === "all-dates"}
                className="h-9 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    subview === "all-dates"
                      ? "var(--accent-soft)"
                      : "transparent",
                  color:
                    subview === "all-dates"
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>All Dates</span>
              </button>
            </div>
          </div>

          {/* 2. Type Filter 2-Column Grid */}
          <div className="space-y-2">
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Type Filter
            </div>
            <div
              role="listbox"
              aria-label="Timeline record types"
              className="grid grid-cols-2 gap-2"
            >
              {FILTER_OPTIONS.filter(
                (opt) => showCompletedHabitsOnTimeline || opt.id !== "habit",
              ).map((opt) => {
                const Icon = opt.icon;
                const selected = opt.id === typeFilter;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => setTypeFilter(opt.id)}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-medium text-left transition-colors cursor-pointer"
                    style={{
                      backgroundColor: selected
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: selected
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: selected
                        ? "var(--accent)"
                        : "var(--text-primary)",
                    }}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Icon
                        className="w-3.5 h-3.5 shrink-0"
                        style={{
                          color: selected ? "var(--accent)" : opt.colorVar,
                        }}
                      />
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};
