import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MobileNavDrawerTrigger } from "../components/MobileNavContext";
import {
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  CircleSlash,
  GripVertical,
  HelpCircle,
  MoreVertical,
  PanelRight,
  Play,
  Plus,
  StickyNote,
  Target,
  X,
} from "lucide-react";
import { InlineTitleEdit } from "../components/InlineTitleEdit";
import { FocusAnchorsSection } from "../components/focus/FocusAnchorsSection";
import { FocusAutofocusGuideModal } from "../components/focus/FocusAutofocusGuideModal";
import {
  FocusAutofocusCaptureBar,
  FocusAutofocusWorkspace,
} from "../components/focus/FocusAutofocusWorkspace";
import {
  FocusCaptureBar,
  FocusCaptureSubmitTarget,
  TodayCaptureBucket,
} from "../components/focus/FocusCaptureBar";
import { FocusCompletedSection } from "../components/focus/FocusCompletedSection";
import { FocusCustomTab } from "../components/focus/FocusCustomTab";
import { FocusScratchpadTab } from "../components/focus/FocusScratchpadTab";
import { FocusSpotlightBanner } from "../components/focus/FocusSpotlightBanner";
import { PinnedScratchpadRail } from "../components/focus/PinnedScratchpadRail";
import {
  ScratchpadKeepModal,
  type ScratchpadModalSession,
} from "../components/focus/ScratchpadKeepModal";
import {
  getAllScratchpadLabels,
  hasPromotableScratchpadContent,
} from "../components/focus/scratchpadUtils";
import { SwapXActiveModal } from "../components/focus/SwapXActiveModal";
import {
  ContextMenuTriggerEvent,
  useRowTouchLongPress,
} from "../components/focus/useRowLongPress";
import { TimelineHabitStrip } from "../components/timeline/TimelineHabitStrip";
import type { TimestampFieldFocus } from "../components/TimestampsModal";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  ContextMenuRecord,
  CustomFocusTab,
  DetailSheetTarget,
  Entry,
  ViewId,
} from "../types";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import {
  formatCompactDayHeading,
  formatTime,
  getTodayKey,
} from "../utils/date";
import { parseNlpInput } from "../utils/nlp";
import {
  consumePendingDomainJump,
  DOMAIN_JUMP_EVENT,
  type DomainJumpPayload,
} from "../lib/crossViewBacklinks";
import {
  clampAutofocusPageSize,
  getAutofocusBucket,
} from "../lib/autofocusUtils";
import {
  readAutofocusPlannerPrefs,
  saveAutofocusPlannerPrefs,
} from "../lib/autofocusPlannerUtils";
import { focusAndPulseSearchTarget } from "../lib/searchDomHighlight";
import type { AudioPlaybackSummary } from "./AudioView";
import type { StreamerPlaybackSummary } from "./StreamerView";

const TAB_COLORS = [
  "#b45309",
  "#4f46e5",
  "#059669",
  "#0284c7",
  "#e11d48",
  "#9333ea",
  "#d97706",
];

type MobileTodaySection = "all" | "anchors" | "active" | "done";

type PendingSwap =
  | { kind: "move-entry"; entryId: string; title: string }
  | { kind: "promote-scratchpad"; scratchpadId: string; title: string }
  | { kind: "create-xactive"; rawText: string; title: string };

interface FocusViewProps {
  onOpenDetail: (target: DetailSheetTarget) => void;
  onOpenContextMenu: (
    record: ContextMenuRecord,
    e: ContextMenuTriggerEvent,
  ) => void;
  focusedEntryId?: string | null;
  onFocusedEntryIdChange?: React.Dispatch<React.SetStateAction<string | null>>;
  audioPlayback?: AudioPlaybackSummary;
  streamerPlayback?: StreamerPlaybackSummary;
  onToggleAudioPlayback?: () => void;
  onToggleStreamerPlayback?: () => void;
  onNavigateView?: (view: ViewId) => void;
  onJumpToNote?: (noteId: string) => void;
  onJumpToListItem?: (listItemId: string) => void;
  onOpenTimestamps?: (entryId: string, focus?: TimestampFieldFocus) => void;
}

function formatPrefillHour(hour24: number, timeFormat: "12h" | "24h"): string {
  if (timeFormat === "24h") {
    return `${String(hour24).padStart(2, "0")}:00`;
  }
  const suffix = hour24 >= 12 ? "pm" : "am";
  const h12 = hour24 % 12 || 12;
  return `${h12}${suffix}`;
}

export const FocusView: React.FC<FocusViewProps> = ({
  onOpenDetail,
  onOpenContextMenu,
  focusedEntryId: controlledFocusedEntryId,
  onFocusedEntryIdChange,
  audioPlayback,
  streamerPlayback,
  onToggleAudioPlayback,
  onToggleStreamerPlayback,
  onNavigateView,
  onJumpToNote,
  onJumpToListItem,
  onOpenTimestamps,
}) => {
  const {
    workspace,
    addFocusItem,
    moveFocusItem,
    clearFocusDayFromView,
    clearAllFocusFromView,
    deleteFocusDayEntries,
    deleteAllFocusCompletedEntries,
    updateEntry,
    toggleEntryCompleted,
    addScratchpad,
    updateScratchpad,
    batchUpdateScratchpads,
    reorderScratchpads,
    deleteScratchpad,
    deleteScratchpads,
    duplicateScratchpads,
    sendScratchpadToTimeline,
    sendScratchpadToXActive,
    addCustomTab,
    updateCustomTab,
    deleteCustomTab,
    deleteEntry,
    reorderNoteEntries,
    setHabitDayStatus,
    pushToast,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<"today" | "scratchpad" | string>(
    "today",
  );
  const [mobileSection, setMobileSection] =
    useState<MobileTodaySection>("all");
  const [captureBucket, setCaptureBucket] =
    useState<TodayCaptureBucket>("x-active");
  const [capturePrefill, setCapturePrefill] = useState<{
    nonce: number;
    text: string;
    bucket?: TodayCaptureBucket;
  } | null>(null);
  const [autofocusPage, setAutofocusPage] = useState<number | "all">(1);
  const [autofocusCrossedPage, setAutofocusCrossedPage] = useState<
    number | "all"
  >(1);
  const [autofocusDismissedPage, setAutofocusDismissedPage] = useState<
    number | "all"
  >(1);
  const [autofocusJumpId, setAutofocusJumpId] = useState<string | null>(null);
  const [autofocusGuideOpen, setAutofocusGuideOpen] = useState(false);

  const [internalFocusedEntryId, setInternalFocusedEntryId] = useState<
    string | null
  >(null);
  const focusedEntryId =
    controlledFocusedEntryId !== undefined
      ? controlledFocusedEntryId
      : internalFocusedEntryId;
  const setFocusedEntryId =
    onFocusedEntryIdChange ?? setInternalFocusedEntryId;
  const [pendingSwap, setPendingSwap] = useState<PendingSwap | null>(null);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(min-width: 1024px)").matches
      : true,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const [isDark, setIsDark] = useState<boolean>(
    () =>
      typeof document !== "undefined" &&
      document.documentElement.classList.contains("dark"),
  );

  // Custom tab creation / edit modal state
  const [tabModal, setTabModal] = useState<{
    mode: "create" | "edit";
    tab?: CustomFocusTab;
    name: string;
    color: string;
  } | null>(null);

  // Google Keep scratchpad single-note modal state (create or edit)
  const [scratchpadModalSession, setScratchpadModalSession] =
    useState<ScratchpadModalSession | null>(null);
  const [scratchpadDockEl, setScratchpadDockEl] =
    useState<HTMLDivElement | null>(null);
  const [autofocusBulkDockEl, setAutofocusBulkDockEl] =
    useState<HTMLDivElement | null>(null);
  const [autofocusToolbarHostEl, setAutofocusToolbarHostEl] =
    useState<HTMLDivElement | null>(null);
  const [plannerDockHostEl, setPlannerDockHostEl] =
    useState<HTMLDivElement | null>(null);
  const [plannerOpen, setPlannerOpen] = useState<boolean>(
    () => readAutofocusPlannerPrefs().open,
  );
  const [mobilePlannerOpen, setMobilePlannerOpen] = useState(false);
  const [autofocusSelectionActive, setAutofocusSelectionActive] =
    useState(false);

  useEffect(() => {
    saveAutofocusPlannerPrefs({
      ...readAutofocusPlannerPrefs(),
      open: plannerOpen,
    });
  }, [plannerOpen]);

  useBackHandler(Boolean(tabModal), BACK_PRIORITY.MODAL, () => {
    setTabModal(null);
  });

  useBackHandler(pendingSwap !== null, BACK_PRIORITY.MODAL, () => {
    setPendingSwap(null);
  });

  useBackHandler(activeTab !== "today", BACK_PRIORITY.SUBSCREEN, () => {
    setActiveTab("today");
  });

  useBackHandler(
    activeTab === "today" && mobileSection !== "all",
    BACK_PRIORITY.SUBSCREEN,
    () => {
      setMobileSection("all");
    },
  );

  // Auto-swap Scratchpad palette between dark and light via MutationObserver
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const syncDark = () => setIsDark(root.classList.contains("dark"));
    syncDark();
    const observer = new MutationObserver(syncDark);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const todayKey = getTodayKey();
  const timeFormat = workspace.settings.timeFormat;
  const xLimit = workspace.settings.xActiveLimit;
  const isAutofocusMode = workspace.settings.focusMode === "autofocus";
  const autofocusPageSize = clampAutofocusPageSize(
    workspace.settings.autofocusPageSize,
  );

  const activeCustomTabs = useMemo(
    () => workspace.customTabs ?? [],
    [workspace.customTabs],
  );

  // Reset to 'today' if current custom tab was deleted or if af sub-tabs are open outside Autofocus mode
  useEffect(() => {
    if (
      (activeTab === "af-crossed" || activeTab === "af-dismissed") &&
      !isAutofocusMode
    ) {
      setActiveTab("today");
      return;
    }
    if (
      activeTab !== "today" &&
      activeTab !== "scratchpad" &&
      activeTab !== "af-crossed" &&
      activeTab !== "af-dismissed" &&
      !activeCustomTabs.some((t) => t.id === activeTab)
    ) {
      setActiveTab("today");
    }
  }, [activeTab, activeCustomTabs, isAutofocusMode]);

  useEffect(() => {
    if (
      !isAutofocusMode ||
      (activeTab !== "today" &&
        activeTab !== "af-crossed" &&
        activeTab !== "af-dismissed")
    ) {
      setAutofocusSelectionActive(false);
    }
  }, [isAutofocusMode, activeTab]);

  // Deep-link jump from Global Search (highlight in place without opening modal)
  useEffect(() => {
    const applyJump = (payload: DomainJumpPayload | null) => {
      if (!payload || payload.viewId !== "focus") return;
      if (payload.sourceKind === "scratchpad") {
        setActiveTab("scratchpad");
        focusAndPulseSearchTarget(payload.sourceId);
        return;
      }
      if (payload.sourceKind === "focus_tab") {
        const targetTabId = payload.tabId || payload.sourceId;
        if (activeCustomTabs.some((t) => t.id === targetTabId)) {
          setActiveTab(targetTabId);
        }
        return;
      }
      if (
        payload.tabId &&
        activeCustomTabs.some((t) => t.id === payload.tabId)
      ) {
        setActiveTab(payload.tabId);
      } else {
        const matchedEntry = workspace.entries.find(
          (e) => e.id === payload.sourceId,
        );
        if (matchedEntry?.source === "autofocus" && isAutofocusMode) {
          const targetBucket = getAutofocusBucket(matchedEntry);
          setActiveTab(
            targetBucket === "crossed"
              ? "af-crossed"
              : targetBucket === "dismissed"
                ? "af-dismissed"
                : "today",
          );
        } else {
          setActiveTab("today");
        }
        setMobileSection("all");
        setAutofocusJumpId(payload.sourceId);
      }
      focusAndPulseSearchTarget(payload.sourceId);
    };
    applyJump(consumePendingDomainJump("focus"));
    const onJump = (e: Event) => {
      const detail = (e as CustomEvent<DomainJumpPayload>).detail;
      if (detail?.viewId === "focus") {
        consumePendingDomainJump("focus");
        applyJump(detail);
      }
    };
    window.addEventListener(DOMAIN_JUMP_EVENT, onJump);
    return () => window.removeEventListener(DOMAIN_JUMP_EVENT, onJump);
  }, [activeCustomTabs, workspace.entries, isAutofocusMode]);

  const activeEntries = useMemo(() => workspace.entries, [workspace.entries]);

  const autofocusStats = useMemo(() => {
    const items = activeEntries.filter(
      (e) => e.source === "autofocus" && !e.archived,
    );
    const mainItems = items.filter((e) => getAutofocusBucket(e) === "main");
    const crossedArchiveCount = items.filter(
      (e) => getAutofocusBucket(e) === "crossed",
    ).length;
    const dismissedArchiveCount = items.filter(
      (e) => getAutofocusBucket(e) === "dismissed",
    ).length;
    const openCount = mainItems.filter((e) => !e.completed).length;
    const crossedCount = mainItems.length - openCount;
    const pageCount = Math.max(
      1,
      Math.ceil(mainItems.length / autofocusPageSize),
    );
    return {
      total: mainItems.length,
      openCount,
      crossedCount,
      pageCount,
      crossedArchiveCount,
      dismissedArchiveCount,
    };
  }, [activeEntries, autofocusPageSize]);

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const e of activeEntries) {
      for (const t of e.tags) tagSet.add(t);
    }
    return Array.from(tagSet).sort((a, b) => a.localeCompare(b));
  }, [activeEntries]);

  // Listen for capacity swap requests fired from DetailSheet or UniversalContextMenu
  useEffect(() => {
    const onSwapRequest = (ev: Event) => {
      const detail = (ev as CustomEvent<{ entryId?: string }>).detail;
      const entryId = detail?.entryId;
      if (!entryId) return;
      const found = workspace.entries.find((e) => e.id === entryId);
      if (!found) return;
      setPendingSwap({
        kind: "move-entry",
        entryId: found.id,
        title: found.title,
      });
    };
    window.addEventListener("kanso:focus-swap-request", onSwapRequest);
    return () =>
      window.removeEventListener("kanso:focus-swap-request", onSwapRequest);
  }, [workspace.entries]);

  // Today tab buckets
  const anchors = useMemo(
    () =>
      activeEntries
        .filter(
          (e) =>
            (e.source === "focus-anchor" || e.focusBucket === "anchor") &&
            !e.completed,
        )
        .sort((a, b) => {
          const ta = a.scheduledAt ? new Date(a.scheduledAt).getTime() : 0;
          const tb = b.scheduledAt ? new Date(b.scheduledAt).getTime() : 0;
          return ta - tb;
        }),
    [activeEntries],
  );

  // X-Active drag & drop reorder state
  const activeDragXIdRef = useRef<string | null>(null);
  const xRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const suppressNextClickRef = useRef(false);
  const [draggingXId, setDraggingXId] = useState<string | null>(null);
  const [xDropTarget, setXDropTarget] = useState<{
    entryId: string;
    position: "before" | "after";
  } | null>(null);

  const clearXDragState = useCallback(() => {
    activeDragXIdRef.current = null;
    setDraggingXId(null);
    setXDropTarget(null);
  }, []);

  useEffect(() => {
    window.addEventListener("dragend", clearXDragState);
    window.addEventListener("drop", clearXDragState);
    return () => {
      window.removeEventListener("dragend", clearXDragState);
      window.removeEventListener("drop", clearXDragState);
    };
  }, [clearXDragState]);

  const customEntryOrderCompare = useCallback((a: Entry, b: Entry) => {
    const aOrder =
      typeof a.sortOrder === "number" && Number.isFinite(a.sortOrder)
        ? a.sortOrder
        : null;
    const bOrder =
      typeof b.sortOrder === "number" && Number.isFinite(b.sortOrder)
        ? b.sortOrder
        : null;
    if (aOrder !== null && bOrder !== null) {
      if (aOrder !== bOrder) return aOrder - bOrder;
    } else if (aOrder === null && bOrder !== null) {
      return -1;
    } else if (aOrder !== null && bOrder === null) {
      return 1;
    }
    return (
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
      a.id.localeCompare(b.id)
    );
  }, []);

  const xActiveTasks = useMemo(
    () =>
      activeEntries
        .filter(
          (e) =>
            (e.source === "focus-active" || e.focusBucket === "x-active") &&
            !e.completed,
        )
        .sort(customEntryOrderCompare),
    [activeEntries, customEntryOrderCompare],
  );

  const handleReorderXActive = useCallback(
    (draggedId: string, targetId: string, position: "before" | "after") => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      const ids = xActiveTasks.map((t) => t.id);
      if (!ids.includes(draggedId) || !ids.includes(targetId)) return;
      const remaining = ids.filter((id) => id !== draggedId);
      const targetIndex = remaining.indexOf(targetId);
      if (targetIndex === -1) return;
      const insertIndex = position === "before" ? targetIndex : targetIndex + 1;
      const nextIds = [
        ...remaining.slice(0, insertIndex),
        draggedId,
        ...remaining.slice(insertIndex),
      ];
      if (nextIds.every((id, idx) => id === ids[idx])) return;

      const sortOrderById: Record<string, number> = {};
      nextIds.forEach((id, idx) => {
        sortOrderById[id] = idx;
      });
      reorderNoteEntries(sortOrderById);
    },
    [xActiveTasks, reorderNoteEntries],
  );

  const resolveXTouchDrop = useCallback(
    (
      clientY: number,
      activeId: string,
    ): { entryId: string; position: "before" | "after" } | null => {
      const others = xActiveTasks.filter((t) => t.id !== activeId);
      if (others.length === 0) return null;
      for (const task of others) {
        const el = xRowRefs.current.get(task.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (clientY >= rect.top && clientY <= rect.bottom) {
          return {
            entryId: task.id,
            position: clientY < rect.top + rect.height / 2 ? "before" : "after",
          };
        }
      }
      const firstEl = xRowRefs.current.get(others[0].id);
      if (firstEl && clientY < firstEl.getBoundingClientRect().top) {
        return { entryId: others[0].id, position: "before" };
      }
      const lastEl = xRowRefs.current.get(others[others.length - 1].id);
      if (lastEl && clientY > lastEl.getBoundingClientRect().bottom) {
        return { entryId: others[others.length - 1].id, position: "after" };
      }
      return null;
    },
    [xActiveTasks],
  );

  const pullableCustomTabTasks = useMemo(() => {
    const tabMap = new Map(activeCustomTabs.map((t) => [t.id, t]));
    return activeEntries
      .filter(
        (e) =>
          e.source === "custom-tab" &&
          !e.completed &&
          !e.archived &&
          Boolean(e.tabId && tabMap.has(e.tabId)),
      )
      .sort(customEntryOrderCompare)
      .map((entry) => ({
        entry,
        tab: tabMap.get(entry.tabId!)!,
      }));
  }, [activeEntries, activeCustomTabs, customEntryOrderCompare]);

  const atXCapacity = xActiveTasks.length >= xLimit;

  const handleRowLongPress = useCallback(
    (entry: Entry, coords: { clientX: number; clientY: number }) => {
      onOpenContextMenu({ kind: "entry", entry }, coords);
    },
    [onOpenContextMenu],
  );
  const rowLongPress = useRowTouchLongPress(handleRowLongPress);

  // Resolve spotlight entry (only active incomplete X-Active or Anchor item)
  const focusedEntry = useMemo(() => {
    if (!focusedEntryId) return null;
    return (
      xActiveTasks.find((e) => e.id === focusedEntryId) ??
      anchors.find((e) => e.id === focusedEntryId) ??
      null
    );
  }, [focusedEntryId, xActiveTasks, anchors]);

  // Clear stale spotlight ID if item was completed/deleted
  useEffect(() => {
    if (focusedEntryId && !focusedEntry) {
      setFocusedEntryId(null);
    }
  }, [focusedEntryId, focusedEntry]);

  // Unified Completed entries (Anchors, X-Active, Done logs, and Custom Focus Tabs)
  const completedFocusEntries = useMemo(
    () =>
      activeEntries.filter((e) => {
        if (!e.completed || e.archived || e.noteStatus === "archived") {
          return false;
        }
        return (
          e.focusBucket !== null ||
          e.source === "focus-anchor" ||
          e.source === "focus-active" ||
          e.source === "custom-tab"
        );
      }),
    [activeEntries],
  );

  const totalCompletedCount = completedFocusEntries.length;

  // Scratchpad cards
  const scratchpads = useMemo(
    () => [...(workspace.scratchpads ?? [])],
    [workspace.scratchpads],
  );

  const activeScratchpadCount = useMemo(
    () => scratchpads.filter((c) => !c.archived).length,
    [scratchpads],
  );

  const allScratchpadLabels = useMemo(
    () => getAllScratchpadLabels(scratchpads),
    [scratchpads],
  );

  const pinnedScratchpads = useMemo(
    () =>
      scratchpads
        .filter((c) => c.pinned && !c.archived)
        .sort((a, b) => {
          const ao =
            typeof a.sortOrder === "number" && Number.isFinite(a.sortOrder)
              ? a.sortOrder
              : null;
          const bo =
            typeof b.sortOrder === "number" && Number.isFinite(b.sortOrder)
              ? b.sortOrder
              : null;
          if (ao !== null && bo !== null) {
            if (ao !== bo) return ao - bo;
          } else if (ao === null && bo !== null) {
            return -1;
          } else if (ao !== null && bo === null) {
            return 1;
          }
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
            a.id.localeCompare(b.id)
          );
        }),
    [scratchpads],
  );

  const currentCustomTab =
    activeCustomTabs.find((t) => t.id === activeTab) || null;
  const customTabTasks = useMemo(() => {
    if (!currentCustomTab) return { active: [], completed: [] };
    const matching = activeEntries.filter(
      (e) => e.source === "custom-tab" && e.tabId === currentCustomTab.id,
    );
    return {
      active: matching
        .filter((e) => !e.completed)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
      completed: matching
        .filter((e) => e.completed)
        .sort(
          (a, b) =>
            new Date(b.completedAt || b.createdAt).getTime() -
            new Date(a.completedAt || a.createdAt).getTime(),
        ),
    };
  }, [activeEntries, currentCustomTab]);

  // Unified Capture Bar submission
  const handleCaptureSubmit = useCallback(
    (target: FocusCaptureSubmitTarget, rawTextForNlp: string): boolean => {
      if (target.bucket === "custom-tab" && target.tabId) {
        const added = addFocusItem("custom-tab", rawTextForNlp, target.tabId);
        if (added) {
          const tab = activeCustomTabs.find((t) => t.id === target.tabId);
          pushToast(
            `Added to ${tab ? tab.name : "Custom Tab"}`,
            "success",
          );
        }
        return added;
      }

      if (target.bucket === "x-active" && atXCapacity) {
        const parsed = parseNlpInput(rawTextForNlp, todayKey, timeFormat);
        pushToast(
          `X-Active is at ${xLimit}-task capacity — choose one to swap`,
          "neutral",
        );
        setPendingSwap({
          kind: "create-xactive",
          rawText: rawTextForNlp,
          title: parsed.cleanTitle || rawTextForNlp.trim(),
        });
        return true;
      }

      return addFocusItem(target.bucket as TodayCaptureBucket, rawTextForNlp);
    },
    [
      addFocusItem,
      activeCustomTabs,
      atXCapacity,
      todayKey,
      timeFormat,
      xLimit,
      pushToast,
    ],
  );

  // Move existing entry to X-Active (triggers swap modal if full)
  const handleMoveEntryToXActive = useCallback(
    (entry: Entry) => {
      const res = moveFocusItem(entry.id, "x-active");
      if (!res.ok && res.reason === "capacity") {
        setPendingSwap({
          kind: "move-entry",
          entryId: entry.id,
          title: entry.title,
        });
      }
    },
    [moveFocusItem],
  );

  // 1-click pull up to capacity from Custom Tabs when X-Active is empty
  const handlePullFromCustomTabs = useCallback(() => {
    const availableSlots = Math.max(0, xLimit - xActiveTasks.length);
    if (availableSlots <= 0 || pullableCustomTabTasks.length === 0) return;
    const batch = pullableCustomTabTasks.slice(0, availableSlots);
    let movedCount = 0;
    for (const { entry } of batch) {
      const res = moveFocusItem(entry.id, "x-active", { silent: true });
      if (res.ok) movedCount += 1;
    }
    if (movedCount > 0) {
      pushToast(
        movedCount === 1
          ? `Pulled "${batch[0].entry.title}" into X-Active`
          : `Pulled ${movedCount} tasks from Custom Tabs into X-Active`,
        "success",
      );
    }
  }, [
    xLimit,
    xActiveTasks.length,
    pullableCustomTabTasks,
    moveFocusItem,
    pushToast,
  ]);

  // Promote scratchpad card to X-Active (triggers swap modal if full)
  const handlePromoteScratchpadToXActive = useCallback(
    (cardId: string) => {
      const card = scratchpads.find((c) => c.id === cardId);
      if (!card || !hasPromotableScratchpadContent(card)) return;
      const res = sendScratchpadToXActive(cardId);
      if (!res.ok && res.reason === "capacity") {
        const firstLine =
          card.title?.trim() ||
          card.content
            .split("\n")
            .map((l) => l.trim())
            .find(Boolean)
            ?.slice(0, 80) ||
          "Scratchpad Task";
        setPendingSwap({
          kind: "promote-scratchpad",
          scratchpadId: cardId,
          title: firstLine,
        });
      }
    },
    [scratchpads, sendScratchpadToXActive],
  );

  const handleConfirmSwapOut = useCallback(
    (swapOutEntryId: string) => {
      if (!pendingSwap) return;
      if (pendingSwap.kind === "move-entry") {
        moveFocusItem(pendingSwap.entryId, "x-active", { swapOutEntryId });
      } else if (pendingSwap.kind === "promote-scratchpad") {
        sendScratchpadToXActive(pendingSwap.scratchpadId, swapOutEntryId);
      } else if (pendingSwap.kind === "create-xactive") {
        moveFocusItem(swapOutEntryId, "timeline");
        addFocusItem("x-active", pendingSwap.rawText);
        pushToast(`Swapped into X-Active: ${pendingSwap.title}`, "success");
      }
      setPendingSwap(null);
    },
    [
      pendingSwap,
      moveFocusItem,
      sendScratchpadToXActive,
      addFocusItem,
      pushToast,
    ],
  );

  const handleSaveTabModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tabModal || !tabModal.name.trim()) return;
    if (tabModal.mode === "create") {
      const created = addCustomTab(tabModal.name.trim(), tabModal.color);
      setActiveTab(created.id);
    } else if (tabModal.tab) {
      updateCustomTab(tabModal.tab.id, {
        name: tabModal.name.trim(),
        color: tabModal.color,
      });
    }
    setTabModal(null);
  };

  const handleOpenCreatePinned = useCallback(() => {
    setScratchpadModalSession({
      mode: "create",
      initialPinned: true,
      initialPaletteIndex: scratchpads.length % 5,
    });
  }, [scratchpads.length]);

  const showActiveSection =
    mobileSection === "all" || mobileSection === "active";
  const showAnchorsSection =
    mobileSection === "all" || mobileSection === "anchors";
  const showDoneSection = mobileSection === "all" || mobileSection === "done";
  const showAutofocusToolbarDock =
    isAutofocusMode &&
    (activeTab === "today" ||
      activeTab === "af-crossed" ||
      activeTab === "af-dismissed");

  const showPlannerSidebar =
    isAutofocusMode && activeTab === "today" && plannerOpen;

  return (
    <div className="h-full flex-1 min-h-0 flex flex-col lg:flex-row lg:items-stretch overflow-hidden overscroll-none lg:min-h-dvh lg:h-auto lg:overflow-visible">
      <div className="h-full flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden overscroll-none lg:min-h-dvh lg:h-auto lg:overflow-visible">
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-none lg:overflow-visible">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-0 pb-20 lg:pb-12">
          {/* Pinned Header + Shelf Tab Bar + Docked Sticky Autofocus Toolbar */}
          <div className="sticky top-0 z-20 -mx-4 sm:-mx-6 lg:-mx-8 bg-[var(--bg-canvas)]">
            <div
              className="border-b pb-2.5 bg-[var(--bg-canvas)]"
              style={{ borderColor: "var(--border-subtle)" }}
            >
            <header className="px-4 sm:px-6 lg:px-8 pt-3 sm:pt-4 pb-2 bg-[var(--bg-canvas)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <MobileNavDrawerTrigger />
                  <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight">
                    Focus
                  </h1>
                  {isAutofocusMode && (
                    <button
                      type="button"
                      onClick={() => setAutofocusGuideOpen(true)}
                      className="relative before:content-[''] before:absolute before:-inset-2 sm:before:inset-0 inline-flex items-center justify-center w-6 h-6 rounded-full border transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] self-center shrink-0"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-muted)",
                      }}
                      title="Autofocus Quick Guide"
                      aria-label="Open Autofocus Quick Guide"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <span
                    className="text-xs font-mono tabular-nums truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {formatCompactDayHeading(todayKey)}
                  </span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div
                    className="hidden sm:flex items-center gap-2 text-xs font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {isAutofocusMode ? (
                      <>
                        <span>{autofocusStats.openCount} open</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {autofocusStats.pageCount}{" "}
                          {autofocusStats.pageCount === 1 ? "page" : "pages"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{autofocusStats.crossedCount} crossed</span>
                      </>
                    ) : (
                      <>
                        <span>
                          {xActiveTasks.length}/{xLimit} active
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{anchors.length} anchors</span>
                        <span aria-hidden="true">·</span>
                        <span>{totalCompletedCount} done</span>
                      </>
                    )}
                  </div>

                  {isAutofocusMode && activeTab === "today" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPlannerOpen((prev) => !prev)}
                        aria-pressed={plannerOpen}
                        title={
                          plannerOpen
                            ? "Hide Planner sidebar"
                            : "Open Planner sidebar (or drag a task to auto-peek)"
                        }
                        className="hidden lg:inline-flex h-7 px-2.5 rounded-lg border text-xs font-medium items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          backgroundColor: plannerOpen
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                          borderColor: plannerOpen
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: plannerOpen
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        <PanelRight className="w-3.5 h-3.5 shrink-0" />
                        <span>Planner</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobilePlannerOpen(true)}
                        aria-label="Open Quick Planner"
                        title="Quick schedule a task"
                        className="lg:hidden inline-flex h-7 w-7 rounded-lg border items-center justify-center shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--accent)",
                        }}
                      >
                        <Calendar className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </header>

            {/* Browser-style Tab Strip (matches Notes View SingleTabStrip) */}
            <nav
              role="tablist"
              aria-label="Focus tabs"
              className="flex h-8 px-4 sm:px-6 lg:px-8 bg-[var(--bg-canvas)] items-center gap-1 overflow-x-auto no-scrollbar select-none shrink-0"
            >
              {(() => {
                const focusTabs: Array<{
                  id: string;
                  label: string;
                  icon: React.ReactNode;
                  accentColor: string;
                  activeBorderColor: string;
                }> = [
                  {
                    id: "today",
                    label: isAutofocusMode ? "Autofocus" : "Today",
                    icon: (
                      <Target
                        className="w-3.5 h-3.5 shrink-0"
                        style={{
                          color:
                            activeTab === "today"
                              ? "var(--accent)"
                              : "var(--text-muted)",
                        }}
                      />
                    ),
                    accentColor: "var(--text-primary)",
                    activeBorderColor:
                      "color-mix(in srgb, var(--accent) 32%, var(--border-subtle))",
                  },
                  ...(isAutofocusMode
                    ? [
                        {
                          id: "af-crossed",
                          label: "Crossed",
                          icon: (
                            <CheckCircle2
                              className="w-3.5 h-3.5 shrink-0"
                              style={{
                                color:
                                  activeTab === "af-crossed"
                                    ? "var(--success)"
                                    : "var(--text-muted)",
                              }}
                            />
                          ),
                          accentColor: "var(--success)",
                          activeBorderColor:
                            "color-mix(in srgb, var(--success) 38%, var(--border-subtle))",
                        },
                        {
                          id: "af-dismissed",
                          label: "Dismissed",
                          icon: (
                            <CircleSlash
                              className="w-3.5 h-3.5 shrink-0"
                              style={{
                                color:
                                  activeTab === "af-dismissed"
                                    ? "var(--text-primary)"
                                    : "var(--text-muted)",
                              }}
                            />
                          ),
                          accentColor: "var(--text-primary)",
                          activeBorderColor: "var(--border-strong)",
                        },
                      ]
                    : []),
                  {
                    id: "scratchpad",
                    label: "Scratchpad",
                    icon: (
                      <StickyNote
                        className="w-3.5 h-3.5 shrink-0"
                        style={{
                          color:
                            activeTab === "scratchpad"
                              ? "var(--accent)"
                              : "var(--text-muted)",
                        }}
                      />
                    ),
                    accentColor: "var(--text-primary)",
                    activeBorderColor:
                      "color-mix(in srgb, var(--accent) 32%, var(--border-subtle))",
                  },
                  ...activeCustomTabs.map((ct) => ({
                    id: ct.id,
                    label: ct.name,
                    icon: (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: ct.color,
                          opacity: activeTab === ct.id ? 1 : 0.75,
                        }}
                      />
                    ),
                    accentColor: "var(--text-primary)",
                    activeBorderColor: `color-mix(in srgb, ${ct.color} 42%, var(--border-subtle))`,
                  })),
                ];

                return focusTabs.map((tab, tabIdx) => {
                  const isActive = activeTab === tab.id;
                  const prevIsActive =
                    tabIdx > 0 && activeTab === focusTabs[tabIdx - 1].id;
                  const showDividerBefore =
                    tabIdx > 0 && !isActive && !prevIsActive;

                  return (
                    <React.Fragment key={tab.id}>
                      {tabIdx > 0 && (
                        <span
                          aria-hidden="true"
                          className={`h-3.5 w-px bg-[var(--border-subtle)] shrink-0 transition-opacity ${
                            showDividerBefore ? "opacity-100" : "opacity-0"
                          }`}
                        />
                      )}
                      <button
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveTab(tab.id)}
                        className={`h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
                          isActive
                            ? "bg-[var(--bg-elevated)]"
                            : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                        }`}
                        style={
                          isActive
                            ? {
                                color: tab.accentColor,
                                borderColor: tab.activeBorderColor,
                              }
                            : undefined
                        }
                      >
                        {tab.icon}
                        <span>{tab.label}</span>
                      </button>
                    </React.Fragment>
                  );
                });
              })()}

              {/* + New custom tab button inside strip */}
              <button
                type="button"
                onClick={() =>
                  setTabModal({
                    mode: "create",
                    name: "",
                    color:
                      TAB_COLORS[activeCustomTabs.length % TAB_COLORS.length],
                  })
                }
                className="h-7 w-7 ml-0.5 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                title="New custom focus tab"
                aria-label="New custom focus tab"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </nav>
            </div>
            {showAutofocusToolbarDock && (
              <div
                ref={setAutofocusToolbarHostEl}
                className="px-4 sm:px-6 lg:px-8 pt-3 pb-2.5 bg-[var(--bg-canvas)]"
              />
            )}
          </div>

          <div
            className={
              showAutofocusToolbarDock ? "pt-0.5 space-y-5" : "pt-5 space-y-5"
            }
          >
          {/* ================= TODAY / AUTOFOCUS TAB ================= */}
          {activeTab === "today" && isAutofocusMode && (
            <div className="space-y-4">
              <TimelineHabitStrip
                habits={workspace.habits}
                selectedDateKey={todayKey}
                todayKey={todayKey}
                displayMode={workspace.settings.focusHabitDisplayMode ?? "circles"}
                onSetHabitStatus={setHabitDayStatus}
                onOpenHabitDetail={(habitId) =>
                  onOpenDetail({ mode: "habit", id: habitId })
                }
              />
              <FocusAutofocusWorkspace
                bucket="main"
                onOpenDetail={onOpenDetail}
                onOpenTimestamps={onOpenTimestamps}
                onNavigateView={onNavigateView}
                onJumpToNote={onJumpToNote}
                onJumpToListItem={onJumpToListItem}
                jumpTargetId={autofocusJumpId}
                onJumpTargetHandled={() => setAutofocusJumpId(null)}
                selectedPage={autofocusPage}
                onSelectedPageChange={setAutofocusPage}
                bulkDockContainer={autofocusBulkDockEl}
                stickyToolbarContainer={autofocusToolbarHostEl}
                plannerDockContainer={plannerDockHostEl}
                plannerOpen={plannerOpen}
                onSetPlannerOpen={setPlannerOpen}
                mobilePlannerOpen={mobilePlannerOpen}
                onCloseMobilePlanner={() => setMobilePlannerOpen(false)}
                onSelectionModeChange={setAutofocusSelectionActive}
              />
            </div>
          )}

          {activeTab === "af-crossed" && isAutofocusMode && (
            <FocusAutofocusWorkspace
              bucket="crossed"
              onOpenDetail={onOpenDetail}
              onOpenTimestamps={onOpenTimestamps}
              onNavigateView={onNavigateView}
              onJumpToNote={onJumpToNote}
              onJumpToListItem={onJumpToListItem}
              jumpTargetId={autofocusJumpId}
              onJumpTargetHandled={() => setAutofocusJumpId(null)}
              selectedPage={autofocusCrossedPage}
              onSelectedPageChange={setAutofocusCrossedPage}
              bulkDockContainer={autofocusBulkDockEl}
              stickyToolbarContainer={autofocusToolbarHostEl}
              onSelectionModeChange={setAutofocusSelectionActive}
            />
          )}

          {activeTab === "af-dismissed" && isAutofocusMode && (
            <FocusAutofocusWorkspace
              bucket="dismissed"
              onOpenDetail={onOpenDetail}
              onOpenTimestamps={onOpenTimestamps}
              onNavigateView={onNavigateView}
              onJumpToNote={onJumpToNote}
              onJumpToListItem={onJumpToListItem}
              jumpTargetId={autofocusJumpId}
              onJumpTargetHandled={() => setAutofocusJumpId(null)}
              selectedPage={autofocusDismissedPage}
              onSelectedPageChange={setAutofocusDismissedPage}
              bulkDockContainer={autofocusBulkDockEl}
              stickyToolbarContainer={autofocusToolbarHostEl}
              onSelectionModeChange={setAutofocusSelectionActive}
            />
          )}

          {activeTab === "today" && !isAutofocusMode && (
            <div className="space-y-5">
              {/* 1. Pinned Scratchpad Quick-Peek: always visible on desktop; on mobile in All when pinned stickies exist */}
              <div
                className={
                  mobileSection === "all" && pinnedScratchpads.length > 0
                    ? "block"
                    : "hidden lg:block"
                }
              >
                <PinnedScratchpadRail
                  pinnedCards={pinnedScratchpads}
                  isDark={isDark}
                  onUpdateScratchpad={updateScratchpad}
                  onReorderScratchpads={reorderScratchpads}
                  onOpenCard={(card) =>
                    setScratchpadModalSession({ mode: "edit", cardId: card.id })
                  }
                  onQuickAddPinned={handleOpenCreatePinned}
                />
              </div>

              {/* 2. Now Focusing Spotlight Banner (only when an item is pinned) */}
              {focusedEntry && (
                <FocusSpotlightBanner
                  entry={focusedEntry}
                  timeFormat={timeFormat}
                  onCompleteItem={(id) => {
                    toggleEntryCompleted(id);
                    setFocusedEntryId(null);
                  }}
                  onExitSpotlight={() => setFocusedEntryId(null)}
                  onOpenDetail={(entry) =>
                    onOpenDetail({ mode: "task", id: entry.id })
                  }
                  onTimerCompleteToast={(title) =>
                    pushToast(`Focus timer complete: ${title}`, "success")
                  }
                  audioPlayback={audioPlayback}
                  streamerPlayback={streamerPlayback}
                  onToggleAudioPlayback={onToggleAudioPlayback}
                  onToggleStreamerPlayback={onToggleStreamerPlayback}
                  onNavigateView={onNavigateView}
                />
              )}

              {/* 3. Mobile Quick Filter Strip (aligned with browser-style tab strip) */}
              <div
                className="lg:hidden inline-flex max-w-full h-8 px-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] items-center gap-0.5 overflow-x-auto no-scrollbar select-none"
                role="tablist"
                aria-label="Filter Today sections"
              >
                {(
                  [
                    { id: "all", label: "All" },
                    {
                      id: "active",
                      label: `Active · ${xActiveTasks.length}/${xLimit}`,
                    },
                    {
                      id: "anchors",
                      label: `Anchors · ${anchors.length}`,
                    },
                    { id: "done", label: `Done · ${totalCompletedCount}` },
                  ] as const
                ).map((pill, pillIdx, list) => {
                  const selected = mobileSection === pill.id;
                  const prevSelected =
                    pillIdx > 0 && mobileSection === list[pillIdx - 1].id;
                  const showDividerBefore =
                    pillIdx > 0 && !selected && !prevSelected;
                  return (
                    <React.Fragment key={pill.id}>
                      {pillIdx > 0 && (
                        <span
                          aria-hidden="true"
                          className={`h-3.5 w-px bg-[var(--border-subtle)] shrink-0 transition-opacity ${
                            showDividerBefore ? "opacity-100" : "opacity-0"
                          }`}
                        />
                      )}
                      <button
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setMobileSection(pill.id)}
                        className={`h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                          selected
                            ? "bg-[var(--bg-elevated)] text-[var(--accent)]"
                            : "bg-transparent border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                        }`}
                        style={
                          selected
                            ? {
                                borderColor:
                                  "color-mix(in srgb, var(--accent) 32%, var(--border-subtle))",
                              }
                            : undefined
                        }
                      >
                        {pill.label}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>

              {/* 4. Habits Strip (independent Focus View setting) */}
              <div
                className={
                  mobileSection === "all" ? "block" : "hidden lg:block"
                }
              >
                <TimelineHabitStrip
                  habits={workspace.habits}
                  selectedDateKey={todayKey}
                  todayKey={todayKey}
                  displayMode={
                    workspace.settings.focusHabitDisplayMode ?? "circles"
                  }
                  onSetHabitStatus={setHabitDayStatus}
                  onOpenHabitDetail={(habitId) =>
                    onOpenDetail({ mode: "habit", id: habitId })
                  }
                />
              </div>

              {/* 5. 50/50 Side-by-Side Cockpit on Desktop (X-Active + Daily Anchors), Stacked on Mobile */}
              <div
                className={`${
                  !showActiveSection && !showAnchorsSection
                    ? "hidden lg:grid"
                    : "grid"
                } grid-cols-1 lg:grid-cols-2 gap-6 items-start`}
              >
                {/* LEFT COLUMN (50%): X-Active Max Tasks (Pinned header + 5-row max-height scrollable body on desktop) */}
                <section
                  className={
                    showActiveSection
                      ? "space-y-2.5 min-w-0"
                      : "hidden lg:block space-y-2.5 min-w-0"
                  }
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Target
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <h2 className="font-display text-sm font-bold tracking-tight truncate">
                        X-Active Max Tasks
                      </h2>
                    </div>

                    {/* Thin segmented capacity bar + tabular counter */}
                    <div className="flex items-center gap-2.5 shrink-0">
                      <div
                        className="flex items-center gap-1"
                        aria-hidden="true"
                      >
                        {Array.from({ length: xLimit }).map((_, idx) => {
                          const filled = idx < xActiveTasks.length;
                          return (
                            <span
                              key={idx}
                              className="h-1.5 w-4 rounded-full transition-colors"
                              style={{
                                backgroundColor: filled
                                  ? atXCapacity
                                    ? "var(--warning)"
                                    : "var(--accent)"
                                  : "var(--border-strong)",
                                opacity: filled ? 1 : 0.45,
                              }}
                            />
                          );
                        })}
                      </div>
                      <span
                        className="text-xs font-mono tabular-nums font-semibold"
                        style={{
                          color: atXCapacity
                            ? "var(--warning)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {xActiveTasks.length}/{xLimit}
                      </span>
                    </div>
                  </div>

                  {xActiveTasks.length > 0 ? (
                    <div
                      className="rounded-2xl border divide-y overflow-x-hidden lg:max-h-[340px] lg:overflow-y-auto overscroll-contain"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                          {xActiveTasks.map((entry) => {
                            const isBeingDragged = draggingXId === entry.id;
                            const isDropTarget =
                              xDropTarget?.entryId === entry.id;
                            const isFocused = focusedEntryId === entry.id;
                            const hasTags = entry.tags.length > 0;

                            return (
                              <div
                                key={entry.id}
                                data-search-target-id={entry.id}
                                ref={(el) => {
                                  if (el) xRowRefs.current.set(entry.id, el);
                                  else xRowRefs.current.delete(entry.id);
                                }}
                                draggable={xActiveTasks.length > 1}
                                onPointerDown={(e) =>
                                  rowLongPress.onPointerDown(entry, e)
                                }
                                onPointerMove={rowLongPress.onPointerMove}
                                onPointerUp={rowLongPress.onPointerUp}
                                onPointerCancel={rowLongPress.onPointerCancel}
                                onClick={(e) => {
                                  if (rowLongPress.consumeLongPressClick()) {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    return;
                                  }
                                  if (!isDesktop && !suppressNextClickRef.current) {
                                    onOpenDetail({ mode: "task", id: entry.id });
                                  }
                                }}
                                onDoubleClick={() =>
                                  onOpenDetail({ mode: "task", id: entry.id })
                                }
                                onClickCapture={(e) => {
                                  if (suppressNextClickRef.current) {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    suppressNextClickRef.current = false;
                                  }
                                }}
                                onDragStart={(e) => {
                                  if (
                                    e.target instanceof HTMLElement &&
                                    e.target.closest("button, input, textarea, a")
                                  ) {
                                    e.preventDefault();
                                    return;
                                  }
                                  e.dataTransfer.setData(
                                    "application/x-kanso-xactive-id",
                                    entry.id,
                                  );
                                  e.dataTransfer.effectAllowed = "move";
                                  activeDragXIdRef.current = entry.id;
                                  setDraggingXId(entry.id);
                                }}
                                onDragEnd={clearXDragState}
                                onDragOver={(e) => {
                                  if (
                                    !e.dataTransfer.types.includes(
                                      "application/x-kanso-xactive-id",
                                    )
                                  ) {
                                    return;
                                  }
                                  if (activeDragXIdRef.current === entry.id) {
                                    return;
                                  }
                                  e.preventDefault();
                                  e.dataTransfer.dropEffect = "move";
                                  const rect =
                                    e.currentTarget.getBoundingClientRect();
                                  const position: "before" | "after" =
                                    e.clientY < rect.top + rect.height / 2
                                      ? "before"
                                      : "after";
                                  setXDropTarget((prev) =>
                                    prev?.entryId === entry.id &&
                                    prev.position === position
                                      ? prev
                                      : { entryId: entry.id, position },
                                  );
                                }}
                                onDragLeave={(e) => {
                                  if (
                                    !e.currentTarget.contains(
                                      e.relatedTarget as Node,
                                    )
                                  ) {
                                    setXDropTarget((prev) =>
                                      prev?.entryId === entry.id ? null : prev,
                                    );
                                  }
                                }}
                                onDrop={(e) => {
                                  if (
                                    !e.dataTransfer.types.includes(
                                      "application/x-kanso-xactive-id",
                                    )
                                  ) {
                                    return;
                                  }
                                  const draggedId =
                                    e.dataTransfer.getData(
                                      "application/x-kanso-xactive-id",
                                    ) || activeDragXIdRef.current;
                                  const rect =
                                    e.currentTarget.getBoundingClientRect();
                                  const position: "before" | "after" =
                                    e.clientY < rect.top + rect.height / 2
                                      ? "before"
                                      : "after";
                                  clearXDragState();
                                  if (!draggedId || draggedId === entry.id) {
                                    return;
                                  }
                                  e.preventDefault();
                                  handleReorderXActive(
                                    draggedId,
                                    entry.id,
                                    position,
                                  );
                                }}
                                onContextMenu={(e) => {
                                  e.preventDefault();
                                  if (
                                    draggingXId === entry.id ||
                                    suppressNextClickRef.current
                                  ) {
                                    return;
                                  }
                                  onOpenContextMenu(
                                    { kind: "entry", entry },
                                    e,
                                  );
                                }}
                                className={`relative group flex items-center gap-2.5 px-3.5 ${
                                  hasTags || entry.scheduledAt ? "py-3" : "py-2.5"
                                } select-none lg:select-auto cursor-pointer lg:cursor-default transition-colors hover:bg-[var(--bg-surface-subtle)] ${
                                  xActiveTasks.length > 1
                                    ? "lg:cursor-grab lg:active:cursor-grabbing"
                                    : ""
                                } ${
                                  isBeingDragged
                                    ? "select-none opacity-60 bg-[var(--accent-soft)] shadow-sm"
                                    : ""
                                }`}
                                style={{
                                  borderColor: "var(--border-subtle)",
                                  backgroundColor: isFocused
                                    ? "var(--accent-soft)"
                                    : undefined,
                                  boxShadow: isDropTarget
                                    ? xDropTarget.position === "before"
                                      ? "inset 0 2.5px 0 var(--accent)"
                                      : "inset 0 -2.5px 0 var(--accent)"
                                    : undefined,
                                }}
                              >
                                {xActiveTasks.length > 1 && (
                                  <div
                                    role="button"
                                    tabIndex={0}
                                    aria-label={`Reorder ${entry.title}`}
                                    title="Drag to reorder"
                                    onClick={(e) => e.stopPropagation()}
                                    onPointerDown={(e) => {
                                      if (
                                        e.pointerType === "mouse" ||
                                        xActiveTasks.length <= 1
                                      ) {
                                        return;
                                      }
                                      e.stopPropagation();
                                      try {
                                        e.currentTarget.setPointerCapture(
                                          e.pointerId,
                                        );
                                      } catch {
                                        // Ignore if pointer capture is unavailable
                                      }
                                      activeDragXIdRef.current = entry.id;
                                      suppressNextClickRef.current = true;
                                      setDraggingXId(entry.id);
                                      setXDropTarget(null);
                                    }}
                                    onPointerMove={(e) => {
                                      if (
                                        e.pointerType === "mouse" ||
                                        draggingXId !== entry.id
                                      ) {
                                        return;
                                      }
                                      e.preventDefault();
                                      setXDropTarget(
                                        resolveXTouchDrop(e.clientY, entry.id),
                                      );
                                    }}
                                    onPointerUp={(e) => {
                                      if (e.pointerType === "mouse") return;
                                      e.stopPropagation();
                                      if (draggingXId === entry.id) {
                                        const resolved =
                                          resolveXTouchDrop(
                                            e.clientY,
                                            entry.id,
                                          ) ?? xDropTarget;
                                        clearXDragState();
                                        if (
                                          resolved &&
                                          resolved.entryId !== entry.id
                                        ) {
                                          handleReorderXActive(
                                            entry.id,
                                            resolved.entryId,
                                            resolved.position,
                                          );
                                        }
                                        window.setTimeout(() => {
                                          suppressNextClickRef.current = false;
                                        }, 120);
                                      } else {
                                        clearXDragState();
                                        suppressNextClickRef.current = false;
                                      }
                                    }}
                                    onPointerCancel={() => {
                                      clearXDragState();
                                      suppressNextClickRef.current = false;
                                    }}
                                    className="relative before:content-[''] before:absolute before:-inset-2 lg:before:inset-0 touch-none select-none w-5 h-5 -ml-1 flex items-center justify-center rounded opacity-55 hover:opacity-100 cursor-grab active:cursor-grabbing shrink-0"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    <GripVertical className="w-3.5 h-3.5" />
                                  </div>
                                )}

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleEntryCompleted(entry.id);
                                  }}
                                  className="relative before:content-[''] before:absolute before:-inset-2 lg:before:inset-0 h-5 w-5 flex items-center justify-center rounded-full shrink-0 transition-colors cursor-pointer"
                                  style={{ color: "var(--text-muted)" }}
                                  title="Mark complete"
                                  aria-label={`Complete ${entry.title}`}
                                >
                                  <Circle className="w-4.5 h-4.5" />
                                </button>

                                <div className="flex-1 min-w-0 space-y-0.5">
                                  <InlineTitleEdit
                                    value={entry.title}
                                    disabled={!isDesktop}
                                    onCommit={(nextTitle) =>
                                      updateEntry(entry.id, {
                                        title: nextTitle,
                                      })
                                    }
                                    className="text-sm font-medium"
                                  />
                                  {(entry.scheduledAt || hasTags) && (
                                    <div
                                      className="flex flex-wrap items-center gap-x-1.5 text-xs font-mono tabular-nums"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      {entry.scheduledAt && (
                                        <span>
                                          {formatTime(
                                            entry.scheduledAt,
                                            timeFormat,
                                          )}
                                        </span>
                                      )}
                                      {entry.scheduledAt && hasTags && (
                                        <span aria-hidden="true">·</span>
                                      )}
                                      {hasTags && (
                                        <span>
                                          {entry.tags
                                            .map((t) => `#${t}`)
                                            .join(" ")}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {/* Desktop Spotlight Play + More Actions Menu */}
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setFocusedEntryId((prev) =>
                                        prev === entry.id ? null : entry.id,
                                      );
                                    }}
                                    className={`hidden lg:flex h-7 w-7 items-center justify-center rounded-md transition-all cursor-pointer ${
                                      isFocused
                                        ? "opacity-100"
                                        : "opacity-0 group-hover:opacity-100"
                                    }`}
                                    style={{
                                      backgroundColor: isFocused
                                        ? "var(--accent-soft)"
                                        : "transparent",
                                      color: isFocused
                                        ? "var(--accent)"
                                        : "var(--text-muted)",
                                    }}
                                    title={
                                      isFocused
                                        ? "Exit spotlight"
                                        : "Focus on this task"
                                    }
                                    aria-label={
                                      isFocused
                                        ? `Stop focusing on ${entry.title}`
                                        : `Focus on ${entry.title}`
                                    }
                                  >
                                    <Play className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenContextMenu(
                                        { kind: "entry", entry },
                                        e,
                                      );
                                    }}
                                    className="h-9 w-9 lg:h-7 lg:w-7 flex items-center justify-center rounded-md lg:opacity-0 lg:group-hover:opacity-100 transition-opacity hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                    style={{ color: "var(--text-muted)" }}
                                    aria-label="More actions"
                                  >
                                    <MoreVertical className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                    </div>
                  ) : pullableCustomTabTasks.length > 0 ? (
                    <div
                      className="rounded-2xl border p-3.5 sm:p-4 space-y-3"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-semibold">
                            X-Active queue is clear
                          </div>
                          <p
                            className="text-[11px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Pull up to {Math.min(xLimit, pullableCustomTabTasks.length)}{" "}
                            {Math.min(xLimit, pullableCustomTabTasks.length) === 1
                              ? "task"
                              : "tasks"}{" "}
                            from your Custom Tabs in one tap.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={handlePullFromCustomTabs}
                          className="h-9 sm:h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-opacity hover:opacity-90 cursor-pointer"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          <span>Pull from Custom Tabs</span>
                        </button>
                      </div>

                      <div
                        className="rounded-xl border divide-y overflow-hidden"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        {pullableCustomTabTasks.slice(0, 4).map(({ entry, tab }) => (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => handleMoveEntryToXActive(entry)}
                            className="w-full text-left flex items-center gap-2.5 px-3 py-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: tab.color }}
                              aria-hidden="true"
                            />
                            <span className="text-xs font-medium truncate flex-1">
                              {entry.title}
                            </span>
                            <span
                              className="px-1.5 py-0.5 rounded-md text-[10px] font-medium truncate max-w-[96px] shrink-0"
                              style={{
                                backgroundColor: `color-mix(in srgb, ${tab.color} 14%, transparent)`,
                                color: tab.color,
                              }}
                            >
                              {tab.name}
                            </span>
                            <span
                              className="h-6 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                              style={{ color: "var(--accent)" }}
                            >
                              <Plus className="w-3 h-3" />
                              <span>Queue</span>
                            </span>
                          </button>
                        ))}
                      </div>

                      {pullableCustomTabTasks.length > 4 && (
                        <div
                          className="text-[11px] text-center"
                          style={{ color: "var(--text-muted)" }}
                        >
                          +{pullableCustomTabTasks.length - 4} more waiting in Custom Tabs
                        </div>
                      )}
                    </div>
                  ) : (
                    <div
                      className="rounded-2xl border p-4 text-center space-y-2.5"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <p
                        className="text-xs"
                        style={{ color: "var(--text-muted)" }}
                      >
                        No active tasks queued. Add up to {xLimit} focused tasks
                        from the capture bar or Custom Tabs.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCaptureBucket("x-active");
                            setCapturePrefill({
                              nonce: Date.now(),
                              bucket: "x-active",
                              text: "",
                            });
                          }}
                          className="h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Active Task</span>
                        </button>
                        {activeCustomTabs.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setActiveTab(activeCustomTabs[0].id)}
                            className="h-8 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: activeCustomTabs[0].color }}
                            />
                            <span>Open {activeCustomTabs[0].name}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setTabModal({
                                mode: "create",
                                name: "",
                                color: TAB_COLORS[0],
                              })
                            }
                            className="h-8 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>New Custom Tab</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </section>

                {/* RIGHT COLUMN (50%): Daily Anchors (Pinned header + scrollable body) */}
                <div
                  className={
                    showAnchorsSection ? "min-w-0" : "hidden lg:block min-w-0"
                  }
                >
                  <FocusAnchorsSection
                    anchors={anchors}
                    timeFormat={timeFormat}
                    focusedEntryId={focusedEntryId}
                    isDesktop={isDesktop}
                    uncappedMobile={mobileSection === "anchors"}
                    onToggleComplete={toggleEntryCompleted}
                    onUpdateTitle={(entryId, nextTitle) =>
                      updateEntry(entryId, { title: nextTitle })
                    }
                    onFocusEntry={(id) =>
                      setFocusedEntryId((prev) => (prev === id ? null : id))
                    }
                    onOpenDetail={onOpenDetail}
                    onOpenContextMenu={onOpenContextMenu}
                    onPrefillAnchorHour={(hour24) => {
                      setCapturePrefill({
                        nonce: Date.now(),
                        bucket: "anchor",
                        text:
                          hour24 !== null
                            ? `at ${formatPrefillHour(hour24, timeFormat)} `
                            : "",
                      });
                    }}
                  />
                </div>
              </div>

              {/* 5. Standalone Completed Activity Feed Section */}
              <div className={showDoneSection ? "block" : "hidden lg:block"}>
                <FocusCompletedSection
                  completedEntries={completedFocusEntries}
                  customTabs={activeCustomTabs}
                  todayKey={todayKey}
                  timeFormat={timeFormat}
                  onToggleCompleted={toggleEntryCompleted}
                  onDeleteEntry={deleteEntry}
                  onClearDayFromView={clearFocusDayFromView}
                  onClearAllFromFocusView={clearAllFocusFromView}
                  onDeleteDayEntries={deleteFocusDayEntries}
                  onDeleteAllCompletedEntries={deleteAllFocusCompletedEntries}
                  onOpenDetail={onOpenDetail}
                  onOpenContextMenu={onOpenContextMenu}
                />
              </div>
            </div>
          )}

          {/* ================= SCRATCHPAD TAB ================= */}
          {activeTab === "scratchpad" && (
            <FocusScratchpadTab
              scratchpads={scratchpads}
              isDark={isDark}
              bulkDockContainer={scratchpadDockEl}
              onUpdateScratchpad={updateScratchpad}
              onBatchUpdateScratchpads={batchUpdateScratchpads}
              onDeleteScratchpads={deleteScratchpads}
              onDuplicateScratchpads={duplicateScratchpads}
              onReorderScratchpads={reorderScratchpads}
              onOpenCreateModal={(options) =>
                setScratchpadModalSession({
                  mode: "create",
                  ...options,
                })
              }
              onOpenEditModal={(card) =>
                setScratchpadModalSession({ mode: "edit", cardId: card.id })
              }
            />
          )}

          {/* ================= CUSTOM FOCUS TAB ================= */}
          {currentCustomTab && (
            <FocusCustomTab
              tab={currentCustomTab}
              activeEntries={customTabTasks.active}
              completedEntries={customTabTasks.completed}
              isDark={isDark}
              isDesktop={isDesktop}
              todayKey={todayKey}
              timeFormat={timeFormat}
              availableTags={allTags}
              onAddEntry={(raw) =>
                addFocusItem("custom-tab", raw, currentCustomTab.id)
              }
              onUpdateEntry={updateEntry}
              onToggleCompleted={toggleEntryCompleted}
              onReorderEntries={reorderNoteEntries}
              onMoveToXActive={handleMoveEntryToXActive}
              onOpenDetail={onOpenDetail}
              onOpenContextMenu={onOpenContextMenu}
              onEditTab={() =>
                setTabModal({
                  mode: "edit",
                  tab: currentCustomTab,
                  name: currentCustomTab.name,
                  color: currentCustomTab.color,
                })
              }
              onDeleteTab={() => deleteCustomTab(currentCustomTab.id)}
            />
          )}
          </div>
        </div>
      </div>

      {/* Floating Bottom Dock Portal Host for Autofocus Multi-Select Mode (replaces capture bar) */}
      {isAutofocusMode &&
        (activeTab === "today" ||
          activeTab === "af-crossed" ||
          activeTab === "af-dismissed") &&
        autofocusSelectionActive && (
          <div
            ref={setAutofocusBulkDockEl}
            className="shrink-0 z-30 pointer-events-none lg:sticky lg:bottom-4"
          />
        )}

      {/* Docked Mobile Bottom Capture Bar · Sticky Bottom Capture Bar on Desktop */}
      {activeTab === "today" && (!isAutofocusMode || !autofocusSelectionActive) && (
        <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 lg:border-t-0 lg:bg-transparent lg:sticky lg:bottom-4 lg:z-20 lg:px-8 lg:pb-4 lg:pt-0 lg:pointer-events-none">
          <div className="max-w-6xl mx-auto lg:pointer-events-auto">
            {isAutofocusMode ? (
              <FocusAutofocusCaptureBar
                availableTags={allTags}
                compact
                elevated
                onAddedEntry={() => {
                  const nextTotal = autofocusStats.total + 1;
                  const lastPage = Math.max(
                    1,
                    Math.ceil(nextTotal / autofocusPageSize),
                  );
                  if (autofocusPage !== "all" && autofocusPage !== lastPage) {
                    setAutofocusPage(lastPage);
                  }
                }}
              />
            ) : (
              <FocusCaptureBar
                customTabs={activeCustomTabs}
                baseDateKey={todayKey}
                xActiveCount={xActiveTasks.length}
                xLimit={xLimit}
                availableTags={allTags}
                bucket={captureBucket}
                onBucketChange={setCaptureBucket}
                onSubmitItem={handleCaptureSubmit}
                previewPosition="top"
                compact
                elevated
                prefillSeed={capturePrefill}
              />
            )}
          </div>
        </div>
      )}

      {/* Floating Bottom Dock Portal Host for Scratchpad Bulk Edit Mode */}
      {activeTab === "scratchpad" && (
        <div
          ref={setScratchpadDockEl}
          className="shrink-0 z-30 pointer-events-none lg:sticky lg:bottom-4"
        />
      )}

      {/* Custom Tab Create / Edit Modal */}
      {tabModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setTabModal(null)}
          />
          <form
            onSubmit={handleSaveTabModal}
            className="relative z-10 w-full max-w-sm rounded-t-2xl sm:rounded-2xl border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-4 animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="sm:hidden flex justify-center -mt-2 mb-1">
              <div
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: "var(--border-strong)" }}
              />
            </div>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">
                {tabModal.mode === "create"
                  ? "New Focus Tab"
                  : "Edit Focus Tab"}
              </h3>
              <button
                type="button"
                onClick={() => setTabModal(null)}
                className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-md cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Tab Name
              </label>
              <input
                type="text"
                value={tabModal.name}
                onChange={(e) =>
                  setTabModal({ ...tabModal, name: e.target.value })
                }
                placeholder="e.g. Deep Craft, Errands, Writing..."
                autoFocus
                className="w-full h-10 px-3 rounded-xl border text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Accent Color
              </label>
              <div className="flex items-center flex-wrap gap-2">
                {TAB_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setTabModal({ ...tabModal, color: hex })}
                    className="w-9 h-9 sm:w-7 sm:h-7 rounded-full flex items-center justify-center cursor-pointer"
                    style={{ backgroundColor: hex }}
                  >
                    {tabModal.color === hex && (
                      <Check className="w-3.5 h-3.5 text-white" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTabModal(null)}
                className="h-10 sm:h-9 px-3.5 rounded-xl border text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!tabModal.name.trim()}
                className="h-10 sm:h-9 px-4 rounded-xl text-xs font-semibold disabled:opacity-40 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {tabModal.mode === "create" ? "Create Tab" : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Google Keep Scratchpad Single-Note Modal (Create & Edit) */}
      <ScratchpadKeepModal
        session={scratchpadModalSession}
        cards={scratchpads}
        allLabels={allScratchpadLabels}
        isDark={isDark}
        timeFormat={timeFormat}
        onClose={() => setScratchpadModalSession(null)}
        onCreateScratchpad={addScratchpad}
        onUpdateScratchpad={updateScratchpad}
        onDeleteScratchpad={deleteScratchpad}
        onDuplicateScratchpad={(id) => duplicateScratchpads([id])}
        onPromoteToXActive={handlePromoteScratchpadToXActive}
        onPromoteToTimeline={sendScratchpadToTimeline}
      />

      {/* X-Active Capacity Swap Modal */}
      <SwapXActiveModal
        open={pendingSwap !== null}
        incomingTitle={pendingSwap?.title ?? ""}
        xActiveTasks={xActiveTasks}
        xLimit={xLimit}
        onSelectSwapOut={handleConfirmSwapOut}
        onCancel={() => setPendingSwap(null)}
      />

      {/* Autofocus Quick-Guide Modal / Bottom Sheet */}
      <FocusAutofocusGuideModal
        isOpen={isAutofocusMode && autofocusGuideOpen}
        onClose={() => setAutofocusGuideOpen(false)}
      />
      </div>

      {/* Full-Height Right-Edge Autofocus Planner Sidebar Portal Host */}
      {showPlannerSidebar && (
        <div
          ref={setPlannerDockHostEl}
          className="hidden lg:flex shrink-0"
        />
      )}
    </div>
  );
};
