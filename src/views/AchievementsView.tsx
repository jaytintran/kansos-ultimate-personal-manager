import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Calendar,
  CalendarDays,
  Check,
  CheckSquare,
  FileText,
  Flame,
  Info,
  LayoutGrid,
  List as ListIcon,
  PanelRight,
  Search,
  Shield,
  SlidersHorizontal,
  Star,
  Table2,
  Timer,
  Trophy,
  X,
} from "lucide-react";
import {
  AchievementInspector,
} from "../components/achievements/AchievementInspector";
import {
  CalendarSplitView,
  CompactTableView,
  EvidenceWallView,
  IdentityPillarsSplitView,
  MonthlyMilestonesDigestView,
  PinnedTrophyShelfView,
  UpgradedTimelineFeedView,
} from "../components/achievements/AchievementViews";
import {
  AchievementRowItem,
  AchievementSourceFilter,
  AchievementTimeFilter,
  DEFAULT_EVIDENCE_CARD_VISIBILITY,
} from "../components/achievements/achievementTypes";
import { NlpInputBar, NlpTypeOption } from "../components/NlpInputBar";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  useListItemBodiesSearchCache,
  useNoteBodiesSearchCache,
} from "../lib/bodyStore";
import {
  consumePendingDomainJump,
  DOMAIN_JUMP_EVENT,
  type DomainJumpPayload,
} from "../lib/crossViewBacklinks";
import { focusAndPulseSearchTarget } from "../lib/searchDomHighlight";
import {
  AchievementViewMode,
  ContextMenuRecord,
  DetailSheetTarget,
  Entry,
  EntryType,
  EvidenceCardFieldVisibility,
  ListItem,
} from "../types";
import {
  formatIdentityDisplayLabel,
  getAchievementIdentities,
  normalizeIdentityKey,
} from "../utils/achievementEvidence";
import {
  addDaysToKey,
  getTodayKey,
  stripHtmlToText,
  toLocalDateKey,
} from "../utils/date";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";

const ACHIEVEMENTS_SPLIT_STORAGE_KEY = "kanso_achievements_split_open_v1";
const ACHIEVEMENTS_VIEW_MODE_STORAGE_KEY = "kanso_achievements_view_mode_v1";
const ACHIEVEMENTS_CARD_FIELDS_STORAGE_KEY = "kanso_achievements_card_fields_v1";

interface AchievementsViewProps {
  onOpenDetail: (target: DetailSheetTarget) => void;
  onOpenContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
}

const VIEW_MODE_OPTIONS: Array<{
  id: AchievementViewMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "evidence-wall", label: "Evidence Wall", icon: LayoutGrid },
  { id: "identity-pillars", label: "Identities", icon: Shield },
  { id: "timeline", label: "Timeline", icon: ListIcon },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "trophy-shelf", label: "Core Proof", icon: Star },
  { id: "monthly-digest", label: "Monthly", icon: FileText },
  { id: "table", label: "Table", icon: Table2 },
];

const CARD_FIELD_LABELS: Array<{
  key: keyof EvidenceCardFieldVisibility;
  label: string;
}> = [
  { key: "takeaway", label: "What this proved" },
  { key: "image", label: "Proof image" },
  { key: "sourceUrl", label: "Source URL" },
  { key: "identitiesAndTags", label: "Identities & tags" },
  { key: "sourceAndTime", label: "Source & timestamp" },
  { key: "notesPreview", label: "Notes preview" },
];

const ACHIEVEMENT_TYPE_OPTIONS: NlpTypeOption[] = [
  {
    id: "log",
    command: "/log",
    label: "Log",
    hint: "Standalone win or milestone",
    icon: Flame,
    colorVar: "var(--warning)",
  },
  {
    id: "task",
    command: "/task",
    label: "Task",
    hint: "Completed focus task",
    icon: CheckSquare,
    colorVar: "var(--color-entity-blue)",
  },
  {
    id: "event",
    command: "/event",
    label: "Event",
    hint: "Completed event or gathering",
    icon: Calendar,
    colorVar: "var(--success)",
  },
  {
    id: "timeblock",
    command: "/timeblock",
    aliases: ["block"],
    label: "Block",
    hint: "Completed deep work session",
    icon: Timer,
    colorVar: "var(--accent)",
  },
];

function isSplitPreviewMode(mode: AchievementViewMode): boolean {
  return mode === "identity-pillars" || mode === "calendar";
}

function cardViewSupportsFieldConfig(mode: AchievementViewMode): boolean {
  return (
    mode === "evidence-wall" ||
    mode === "identity-pillars" ||
    mode === "calendar" ||
    mode === "trophy-shelf" ||
    mode === "monthly-digest"
  );
}

export const AchievementsView: React.FC<AchievementsViewProps> = ({
  onOpenDetail,
  onOpenContextMenu,
}) => {
  const {
    workspace,
    addAchievementEntry,
    addAchievementIdentity,
    removeAchievementIdentity,
  } = useWorkspace();

  const [viewMode, setViewMode] = useState<AchievementViewMode>(() => {
    try {
      const saved = localStorage.getItem(ACHIEVEMENTS_VIEW_MODE_STORAGE_KEY);
      if (
        saved &&
        VIEW_MODE_OPTIONS.some((opt) => opt.id === (saved as AchievementViewMode))
      ) {
        return saved as AchievementViewMode;
      }
    } catch {
      // ignore storage errors
    }
    return "evidence-wall";
  });

  const [cardVisibility, setCardVisibility] =
    useState<EvidenceCardFieldVisibility>(() => {
      try {
        const raw = localStorage.getItem(ACHIEVEMENTS_CARD_FIELDS_STORAGE_KEY);
        if (raw) {
          return {
            ...DEFAULT_EVIDENCE_CARD_VISIBILITY,
            ...(JSON.parse(raw) as Partial<EvidenceCardFieldVisibility>),
          };
        }
      } catch {
        // ignore storage errors
      }
      return DEFAULT_EVIDENCE_CARD_VISIBILITY;
    });

  const [timeFilter, setTimeFilter] = useState<AchievementTimeFilter>("all");
  const [sourceFilter, setSourceFilter] =
    useState<AchievementSourceFilter>("all");
  const [identityFilter, setIdentityFilter] = useState<string>("all");
  const [coreProofOnly, setCoreProofOnly] = useState(false);
  const [withProofOnly, setWithProofOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [composerType, setComposerType] = useState<EntryType>("log");
  const [composerTakeaway, setComposerTakeaway] = useState("");
  const [composerCoreProof, setComposerCoreProof] = useState(false);

  const [infoOpen, setInfoOpen] = useState(false);
  const [fieldsMenuOpen, setFieldsMenuOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(ACHIEVEMENTS_SPLIT_STORAGE_KEY);
      return saved === null ? true : saved === "1";
    } catch {
      return true;
    }
  });
  const [selectedAchievementId, setSelectedAchievementId] = useState<
    string | null
  >(null);

  const infoPopoverRef = useRef<HTMLDivElement | null>(null);
  const fieldsPopoverRef = useRef<HTMLDivElement | null>(null);

  const noteBodiesMap = useNoteBodiesSearchCache(true);
  const listBodiesMap = useListItemBodiesSearchCache(true);

  const inSplitViewMode = isSplitPreviewMode(viewMode);
  const effectiveInspectorOpen = splitOpen && !inSplitViewMode;

  useBackHandler(infoOpen, BACK_PRIORITY.POPOVER, () => {
    setInfoOpen(false);
  });
  useBackHandler(fieldsMenuOpen, BACK_PRIORITY.POPOVER, () => {
    setFieldsMenuOpen(false);
  });
  useBackHandler(Boolean(selectedAchievementId), BACK_PRIORITY.SUBSCREEN, () => {
    setSelectedAchievementId(null);
  });

  useEffect(() => {
    try {
      localStorage.setItem(ACHIEVEMENTS_SPLIT_STORAGE_KEY, splitOpen ? "1" : "0");
    } catch {
      // ignore storage errors
    }
  }, [splitOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(ACHIEVEMENTS_VIEW_MODE_STORAGE_KEY, viewMode);
    } catch {
      // ignore storage errors
    }
  }, [viewMode]);

  useEffect(() => {
    try {
      localStorage.setItem(
        ACHIEVEMENTS_CARD_FIELDS_STORAGE_KEY,
        JSON.stringify(cardVisibility),
      );
    } catch {
      // ignore storage errors
    }
  }, [cardVisibility]);

  useEffect(() => {
    if (!infoOpen && !fieldsMenuOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        infoOpen &&
        infoPopoverRef.current &&
        !infoPopoverRef.current.contains(target)
      ) {
        setInfoOpen(false);
      }
      if (
        fieldsMenuOpen &&
        fieldsPopoverRef.current &&
        !fieldsPopoverRef.current.contains(target)
      ) {
        setFieldsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setInfoOpen(false);
        setFieldsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [infoOpen, fieldsMenuOpen]);

  // Deep-link jump from Global Search (switch filters/mode to reveal and pulse without opening modal)
  useEffect(() => {
    const applyJump = (payload: DomainJumpPayload | null) => {
      if (!payload || payload.viewId !== "achievements") return;
      setTimeFilter("all");
      setSourceFilter("all");
      setIdentityFilter("all");
      setCoreProofOnly(false);
      setWithProofOnly(false);
      setSearchQuery("");
      setViewMode((prev) =>
        prev === "identity-pillars" ||
        prev === "calendar" ||
        prev === "trophy-shelf"
          ? "evidence-wall"
          : prev,
      );
      focusAndPulseSearchTarget(payload.sourceId);
    };
    applyJump(consumePendingDomainJump("achievements"));
    const onJump = () => applyJump(consumePendingDomainJump("achievements"));
    window.addEventListener(DOMAIN_JUMP_EVENT, onJump);
    return () => window.removeEventListener(DOMAIN_JUMP_EVENT, onJump);
  }, []);

  const todayKey = getTodayKey();
  const timeFormat = workspace.settings.timeFormat;

  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const entry of workspace.entries) {
      for (const tag of entry.tags || []) tagSet.add(tag);
    }
    for (const item of workspace.listItems) {
      for (const tag of item.tags || []) tagSet.add(tag);
    }
    return Array.from(tagSet).sort();
  }, [workspace.entries, workspace.listItems]);

  const listMap = useMemo(() => {
    const map = new Map<string, string>();
    workspace.lists.forEach((l) => map.set(l.id, l.title));
    return map;
  }, [workspace.lists]);

  const allAchievements = useMemo<AchievementRowItem[]>(() => {
    const rows: AchievementRowItem[] = [];

    // 1. Completed ListItems (status === 'done')
    for (const item of workspace.listItems) {
      if (item.status !== "done") continue;
      if (!listMap.has(item.listId)) continue;
      const achievedAt = item.completedAt || item.updatedAt || item.createdAt;
      const dayKey = toLocalDateKey(achievedAt);
      const listTitle = listMap.get(item.listId) || "List";
      const sourceLabel = `LIST · ${listTitle.toUpperCase()}`;
      const detailTarget: DetailSheetTarget = { mode: "list_item", id: item.id };
      const bodyRec = listBodiesMap.get(item.id);
      const rawNoteText =
        bodyRec?.searchText ??
        (item.contentPreview ||
          (item.content ? stripHtmlToText(item.content) : ""));
      const notePreview = rawNoteText.trim();
      const proofTakeaway = (item.proofTakeaway ?? "").trim();
      const proofImageUrl = (item.proofImageUrl ?? "").trim();
      const proofUrl = (item.proofUrl ?? "").trim();
      const identities = getAchievementIdentities(item.tags, item.identityLabels);

      rows.push({
        id: `li-${item.id}`,
        source: "lists",
        sourceLabel,
        title: item.title,
        tags: item.tags || [],
        identities,
        coreProof: Boolean(item.coreProof),
        proofTakeaway,
        proofImageUrl,
        proofUrl,
        notePreview,
        hasMediaOrReflection: Boolean(
          proofImageUrl || proofTakeaway || proofUrl || notePreview,
        ),
        achievedAt,
        dayKey,
        monthKey: dayKey.slice(0, 7),
        record: { kind: "list_item", item },
        detailTarget,
        inspectorTarget: {
          kind: "list_item",
          item,
          listTitle,
          sourceLabel,
          detailTarget,
        },
      });
    }

    // 2. Entries explicitly marked isAchievement: true
    for (const entry of workspace.entries) {
      if (!entry.isAchievement) continue;
      if (entry.type === "task" && !entry.completed) continue;

      let source: Exclude<AchievementSourceFilter, "all"> = "logs";
      let sourceLabel = "LOG";
      let mode: DetailSheetTarget["mode"] = "log";

      if (entry.type === "event") {
        source = "events";
        sourceLabel = "EVENT";
        mode = "event";
      } else if (entry.type === "task" || entry.type === "timeblock") {
        source = "focus";
        sourceLabel = entry.type === "timeblock" ? "TIME BLOCK" : "FOCUS";
        mode = "task";
      } else {
        source = "logs";
        sourceLabel = entry.source === "achievement" ? "ACHIEVEMENT" : "LOG";
        mode = "log";
      }

      const achievedAt =
        entry.completedAt || entry.scheduledAt || entry.createdAt;
      const dayKey = toLocalDateKey(achievedAt);
      const detailTarget: DetailSheetTarget = { mode, id: entry.id };
      const bodyRec = noteBodiesMap.get(entry.id);
      const rawNoteText =
        bodyRec?.searchText ??
        (entry.contentPreview ||
          (entry.content ? stripHtmlToText(entry.content) : ""));
      const notePreview = rawNoteText.trim();
      const proofTakeaway = (entry.proofTakeaway ?? "").trim();
      const proofImageUrl = (entry.proofImageUrl ?? "").trim();
      const proofUrl = (entry.proofUrl ?? "").trim();
      const identities = getAchievementIdentities(
        entry.tags,
        entry.identityLabels,
      );

      rows.push({
        id: `ent-${entry.id}`,
        source,
        sourceLabel,
        title: entry.title,
        tags: entry.tags || [],
        identities,
        coreProof: Boolean(entry.coreProof),
        proofTakeaway,
        proofImageUrl,
        proofUrl,
        notePreview,
        hasMediaOrReflection: Boolean(
          proofImageUrl || proofTakeaway || proofUrl || notePreview,
        ),
        achievedAt,
        dayKey,
        monthKey: dayKey.slice(0, 7),
        record: { kind: "entry", entry },
        detailTarget,
        inspectorTarget: {
          kind: "entry",
          entry,
          sourceLabel,
          detailTarget,
        },
      });
    }

    return rows.sort(
      (a, b) =>
        new Date(b.achievedAt).getTime() - new Date(a.achievedAt).getTime(),
    );
  }, [
    workspace.listItems,
    workspace.entries,
    listMap,
    noteBodiesMap,
    listBodiesMap,
  ]);

  const availableIdentities = useMemo(() => {
    const set = new Set<string>();
    for (const k of workspace.achievementIdentities ?? []) {
      const n = normalizeIdentityKey(k);
      if (n) set.add(n);
    }
    for (const row of allAchievements) {
      for (const k of row.identities) set.add(k);
    }
    return Array.from(set).sort();
  }, [workspace.achievementIdentities, allAchievements]);

  const selectedRow = useMemo(
    () =>
      selectedAchievementId
        ? allAchievements.find((r) => r.id === selectedAchievementId) ?? null
        : null,
    [allAchievements, selectedAchievementId],
  );

  useEffect(() => {
    if (selectedAchievementId && !selectedRow) {
      setSelectedAchievementId(null);
    }
  }, [selectedAchievementId, selectedRow]);

  const handleItemClick = (row: AchievementRowItem) => {
    if (inSplitViewMode) {
      onOpenDetail(row.detailTarget);
      return;
    }
    const isDesktop =
      typeof window !== "undefined" && window.innerWidth >= 1024;
    if (isDesktop && effectiveInspectorOpen) {
      setSelectedAchievementId(row.id);
      return;
    }
    onOpenDetail(row.detailTarget);
  };

  const filteredItems = useMemo(() => {
    const weekCutoff = addDaysToKey(todayKey, -7);
    const monthCutoff = addDaysToKey(todayKey, -30);
    const yearPrefix = todayKey.slice(0, 4);
    const q = searchQuery.trim().toLowerCase();

    return allAchievements.filter((row) => {
      if (sourceFilter !== "all" && row.source !== sourceFilter) return false;
      if (timeFilter === "week" && row.dayKey < weekCutoff) return false;
      if (timeFilter === "month" && row.dayKey < monthCutoff) return false;
      if (timeFilter === "year" && !row.dayKey.startsWith(yearPrefix))
        return false;
      if (coreProofOnly && !row.coreProof) return false;
      if (withProofOnly && !row.hasMediaOrReflection) return false;
      if (
        identityFilter !== "all" &&
        !row.identities.includes(identityFilter)
      ) {
        return false;
      }
      if (q) {
        const haystack = [
          row.title,
          row.proofTakeaway,
          row.notePreview,
          row.sourceLabel,
          row.proofUrl,
          ...row.tags,
          ...row.identities.map((k) => formatIdentityDisplayLabel(k)),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    allAchievements,
    sourceFilter,
    timeFilter,
    todayKey,
    coreProofOnly,
    withProofOnly,
    identityFilter,
    searchQuery,
  ]);

  const hasActiveFilters =
    sourceFilter !== "all" ||
    timeFilter !== "all" ||
    identityFilter !== "all" ||
    coreProofOnly ||
    withProofOnly ||
    searchQuery.trim().length > 0;

  const clearAllFilters = () => {
    setSourceFilter("all");
    setTimeFilter("all");
    setIdentityFilter("all");
    setCoreProofOnly(false);
    setWithProofOnly(false);
    setSearchQuery("");
  };

  const hiddenCardFieldCount = Object.values(cardVisibility).filter(
    (v) => !v,
  ).length;

  return (
    <div
      className={
        effectiveInspectorOpen
          ? "h-full flex-1 min-h-0 lg:h-dvh flex overflow-hidden overscroll-none"
          : "h-full flex-1 min-h-0 flex flex-col overflow-hidden overscroll-none lg:block lg:h-auto lg:overflow-visible"
      }
    >
      <div
        className={
          effectiveInspectorOpen
            ? "flex-1 min-w-0 h-full flex flex-col overflow-hidden overscroll-none"
            : "flex-1 min-h-0 flex flex-col overflow-hidden overscroll-none lg:block lg:h-auto lg:overflow-visible"
        }
      >
        <div
          className={
            effectiveInspectorOpen
              ? "flex-1 min-h-0 overflow-y-auto overscroll-none"
              : "flex-1 min-h-0 overflow-y-auto overscroll-none lg:overflow-visible"
          }
        >
          <div
            className={
              effectiveInspectorOpen
                ? "max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-0 pb-6 space-y-5"
                : "max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-0 pb-4 lg:pb-32 space-y-5"
            }
          >
            {/* Header & View Controls */}
            <header
              className="sticky top-0 z-20 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 pt-4 sm:pt-5 pb-3 border-b bg-[var(--bg-canvas)] space-y-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {/* Row 1: Title, View Mode Switcher & Display/Inspector Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight inline-flex items-center gap-2">
                    <Trophy
                      className="w-4 h-4 shrink-0"
                      style={{ color: "var(--warning)" }}
                    />
                    <span>Achievements</span>
                  </h1>

                  <div className="relative flex items-center" ref={infoPopoverRef}>
                    <button
                      type="button"
                      onClick={() => setInfoOpen((v) => !v)}
                      aria-expanded={infoOpen}
                      aria-label="How achievements are created"
                      title="How achievements are created"
                      className="h-6 w-6 rounded-md flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: infoOpen
                          ? "var(--accent-soft)"
                          : "transparent",
                        color: infoOpen ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>

                    {infoOpen && (
                      <div
                        role="dialog"
                        aria-label="How achievements are created"
                        className="absolute left-0 top-full mt-2 z-40 w-[290px] sm:w-[340px] rounded-xl border p-3.5 space-y-2.5"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-strong)",
                          boxShadow: "var(--shadow-popover)",
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-xs font-semibold"
                            style={{ color: "var(--text-primary)" }}
                          >
                            How Achievements Are Created
                          </span>
                          <button
                            type="button"
                            onClick={() => setInfoOpen(false)}
                            aria-label="Close guide"
                            className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <ul
                          className="space-y-2 text-xs leading-relaxed"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <li>
                            <strong style={{ color: "var(--text-primary)" }}>
                              Lists:
                            </strong>{" "}
                            Any list item marked Done automatically appears here.
                          </li>
                          <li>
                            <strong style={{ color: "var(--text-primary)" }}>
                              Timeline, Events &amp; Focus:
                            </strong>{" "}
                            Toggle Mark as Achievement on an event, log, or
                            completed task.
                          </li>
                          <li>
                            <strong style={{ color: "var(--text-primary)" }}>
                              Core Proof &amp; Evidence:
                            </strong>{" "}
                            Pin key wins, add what each proved about you, attach
                            screenshots or source links, and link multiple
                            identities.
                          </li>
                        </ul>
                      </div>
                    )}
                  </div>

                  <span
                    className="text-xs font-mono tabular-nums shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {filteredItems.length}
                  </span>
                </div>

                {/* Right Controls: Card Field Visibility + Inspector Toggle */}
                <div className="flex items-center gap-1.5">
                  {cardViewSupportsFieldConfig(viewMode) && (
                    <div className="relative" ref={fieldsPopoverRef}>
                      <button
                        type="button"
                        onClick={() => setFieldsMenuOpen((v) => !v)}
                        aria-expanded={fieldsMenuOpen}
                        className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{
                          backgroundColor:
                            fieldsMenuOpen || hiddenCardFieldCount > 0
                              ? "var(--accent-soft)"
                              : "var(--bg-surface)",
                          borderColor:
                            fieldsMenuOpen || hiddenCardFieldCount > 0
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                          color:
                            fieldsMenuOpen || hiddenCardFieldCount > 0
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                        }}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Card Fields</span>
                        {hiddenCardFieldCount > 0 && (
                          <span className="font-mono tabular-nums text-[11px]">
                            ({6 - hiddenCardFieldCount}/6)
                          </span>
                        )}
                      </button>

                      {fieldsMenuOpen && (
                        <div
                          role="dialog"
                          aria-label="Configure visible card fields"
                          className="absolute right-0 top-full mt-2 z-40 w-56 rounded-xl border p-2 space-y-1"
                          style={{
                            backgroundColor: "var(--bg-elevated)",
                            borderColor: "var(--border-strong)",
                            boxShadow: "var(--shadow-popover)",
                          }}
                        >
                          <div className="flex items-center justify-between px-2 py-1">
                            <span
                              className="text-[11px] font-semibold"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Show on Cards
                            </span>
                            {hiddenCardFieldCount > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCardVisibility(
                                    DEFAULT_EVIDENCE_CARD_VISIBILITY,
                                  )
                                }
                                className="text-[11px] hover:underline cursor-pointer"
                                style={{ color: "var(--accent)" }}
                              >
                                Show all
                              </button>
                            )}
                          </div>

                          {CARD_FIELD_LABELS.map(({ key, label }) => {
                            const enabled = cardVisibility[key];
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() =>
                                  setCardVisibility((prev) => ({
                                    ...prev,
                                    [key]: !prev[key],
                                  }))
                                }
                                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                style={{ color: "var(--text-primary)" }}
                              >
                                <span>{label}</span>
                                <span
                                  className="h-4 w-4 rounded flex items-center justify-center border"
                                  style={{
                                    backgroundColor: enabled
                                      ? "var(--accent)"
                                      : "transparent",
                                    borderColor: enabled
                                      ? "var(--accent)"
                                      : "var(--border-strong)",
                                    color: enabled
                                      ? "var(--accent-fg)"
                                      : "transparent",
                                  }}
                                >
                                  <Check className="w-3 h-3" />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {!inSplitViewMode && (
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
                  )}
                </div>
              </div>

              {/* Row 2: View Switcher Tabs (matches Focus View browser-style strip) */}
              <div
                className="flex h-8 items-center gap-1 overflow-x-auto no-scrollbar select-none shrink-0"
                role="tablist"
                aria-label="Achievements display modes"
              >
                {VIEW_MODE_OPTIONS.map((opt, idx) => {
                  const Icon = opt.icon;
                  const active = viewMode === opt.id;
                  const prevActive =
                    idx > 0 && viewMode === VIEW_MODE_OPTIONS[idx - 1].id;
                  const showDividerBefore = idx > 0 && !active && !prevActive;
                  return (
                    <React.Fragment key={opt.id}>
                      {idx > 0 && (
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
                        aria-selected={active}
                        onClick={() => setViewMode(opt.id)}
                        className={`h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
                          active
                            ? "bg-[var(--bg-elevated)]"
                            : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                        }`}
                        style={
                          active
                            ? {
                                color: "var(--text-primary)",
                                borderColor:
                                  "color-mix(in srgb, var(--accent) 32%, var(--border-subtle))",
                              }
                            : undefined
                        }
                      >
                        <Icon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            active
                              ? "text-[var(--accent)]"
                              : "text-[var(--text-muted)]"
                          }`}
                        />
                        <span>{opt.label}</span>
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>

              {/* Row 3: Search & Filters */}
              <div className="flex flex-wrap items-center gap-1.5">
                {/* Keyword Search */}
                <div
                  className="relative flex-1 min-w-[180px] max-w-xs"
                >
                  <Search
                    className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search wins, takeaways, tags..."
                    aria-label="Search achievements"
                    className="w-full h-8 pl-8 pr-7 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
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

                {/* Identity / Tag Filter */}
                <select
                  value={identityFilter}
                  onChange={(e) => setIdentityFilter(e.target.value)}
                  aria-label="Filter by identity or tag"
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium outline-none max-w-[180px]"
                  style={{
                    backgroundColor:
                      identityFilter !== "all"
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                    borderColor:
                      identityFilter !== "all"
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    color:
                      identityFilter !== "all"
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  <option value="all">All Identities &amp; Tags</option>
                  {availableIdentities.map((key) => (
                    <option key={key} value={key}>
                      {formatIdentityDisplayLabel(key)}
                    </option>
                  ))}
                </select>

                {/* Timeframe Filter */}
                <select
                  value={timeFilter}
                  onChange={(e) =>
                    setTimeFilter(e.target.value as AchievementTimeFilter)
                  }
                  aria-label="Filter by timeframe"
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium outline-none"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <option value="all">All Time</option>
                  <option value="week">This Week</option>
                  <option value="month">This Month</option>
                  <option value="year">This Year</option>
                </select>

                {/* Source Filter */}
                <select
                  value={sourceFilter}
                  onChange={(e) =>
                    setSourceFilter(e.target.value as AchievementSourceFilter)
                  }
                  aria-label="Filter by source"
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium outline-none"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <option value="all">All Sources</option>
                  <option value="lists">Lists</option>
                  <option value="events">Events</option>
                  <option value="logs">Logs</option>
                  <option value="focus">Focus</option>
                </select>

                {/* Pinned Core Proof Toggle */}
                <button
                  type="button"
                  onClick={() => setCoreProofOnly((v) => !v)}
                  aria-pressed={coreProofOnly}
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: coreProofOnly
                      ? "rgba(217, 119, 6, 0.14)"
                      : "var(--bg-surface)",
                    borderColor: coreProofOnly
                      ? "var(--warning)"
                      : "var(--border-subtle)",
                    color: coreProofOnly
                      ? "var(--warning)"
                      : "var(--text-secondary)",
                  }}
                >
                  <Star
                    className="w-3.5 h-3.5 shrink-0"
                    fill={coreProofOnly ? "currentColor" : "none"}
                  />
                  <span>Core Proof</span>
                </button>

                {/* Has Media / Reflection Toggle */}
                <button
                  type="button"
                  onClick={() => setWithProofOnly((v) => !v)}
                  aria-pressed={withProofOnly}
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: withProofOnly
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                    borderColor: withProofOnly
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: withProofOnly
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                >
                  <Award className="w-3.5 h-3.5 shrink-0" />
                  <span>With Proof</span>
                </button>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="h-8 px-2 rounded-lg text-xs font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Reset
                  </button>
                )}
              </div>
            </header>

            {/* Main View Canvas */}
            {filteredItems.length === 0 && viewMode !== "identity-pillars" ? (
              <div
                className="rounded-2xl border border-dashed py-14 px-4 text-center space-y-2"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <Trophy className="w-7 h-7 mx-auto opacity-50" />
                <p
                  className="text-sm font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {hasActiveFilters
                    ? "No matching achievements found"
                    : "No achievements recorded yet"}
                </p>
                <p className="text-xs">
                  {hasActiveFilters
                    ? "Try adjusting your search or filter controls."
                    : "Complete a List item, mark an entry as an Achievement, or record one below."}
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="mt-1 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : viewMode === "evidence-wall" ? (
              <EvidenceWallView
                items={filteredItems}
                visibility={cardVisibility}
                timeFormat={timeFormat}
                splitOpen={effectiveInspectorOpen}
                selectedId={selectedAchievementId}
                onCardClick={handleItemClick}
                onContextMenu={onOpenContextMenu}
              />
            ) : viewMode === "identity-pillars" ? (
              <IdentityPillarsSplitView
                items={filteredItems}
                customIdentityKeys={workspace.achievementIdentities ?? []}
                visibility={cardVisibility}
                timeFormat={timeFormat}
                onAddCustomIdentity={addAchievementIdentity}
                onRemoveCustomIdentity={removeAchievementIdentity}
                onOpenModal={onOpenDetail}
                onContextMenu={onOpenContextMenu}
              />
            ) : viewMode === "timeline" ? (
              <UpgradedTimelineFeedView
                items={filteredItems}
                timeFormat={timeFormat}
                splitOpen={effectiveInspectorOpen}
                selectedId={selectedAchievementId}
                onRowClick={handleItemClick}
                onContextMenu={onOpenContextMenu}
              />
            ) : viewMode === "calendar" ? (
              <CalendarSplitView
                items={filteredItems}
                visibility={cardVisibility}
                timeFormat={timeFormat}
                onOpenModal={onOpenDetail}
                onContextMenu={onOpenContextMenu}
              />
            ) : viewMode === "trophy-shelf" ? (
              <PinnedTrophyShelfView
                items={filteredItems}
                visibility={cardVisibility}
                timeFormat={timeFormat}
                splitOpen={effectiveInspectorOpen}
                selectedId={selectedAchievementId}
                onCardClick={handleItemClick}
                onContextMenu={onOpenContextMenu}
              />
            ) : viewMode === "monthly-digest" ? (
              <MonthlyMilestonesDigestView
                items={filteredItems}
                visibility={cardVisibility}
                timeFormat={timeFormat}
                splitOpen={effectiveInspectorOpen}
                selectedId={selectedAchievementId}
                onCardClick={handleItemClick}
                onContextMenu={onOpenContextMenu}
              />
            ) : (
              <CompactTableView
                items={filteredItems}
                timeFormat={timeFormat}
                splitOpen={effectiveInspectorOpen}
                selectedId={selectedAchievementId}
                onRowClick={handleItemClick}
                onContextMenu={onOpenContextMenu}
              />
            )}
          </div>
        </div>

        {/* Bottom Composer Bar with Inline Takeaway Input */}
        <div
          className={
            effectiveInspectorOpen
              ? "shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 lg:px-8 lg:py-3"
              : "shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 lg:border-t-0 lg:bg-transparent lg:fixed lg:bottom-4 lg:left-60 lg:right-0 lg:z-20 lg:px-6 lg:py-0 lg:pointer-events-none"
          }
        >
          <div
            className={
              effectiveInspectorOpen
                ? "max-w-5xl mx-auto"
                : "max-w-6xl mx-auto lg:pointer-events-auto"
            }
          >
            <NlpInputBar
              placeholder='Record an achievement (type "/" for /log, /task, /event, /timeblock)...'
              onSubmit={(raw) => {
                const created = addAchievementEntry(raw, composerType, {
                  proofTakeaway: composerTakeaway,
                  coreProof: composerCoreProof,
                  ...(identityFilter !== "all"
                    ? { identityLabels: [identityFilter] }
                    : {}),
                });
                if (created) {
                  setComposerTakeaway("");
                  setComposerCoreProof(false);
                }
                return Boolean(created);
              }}
              baseDateKey={todayKey}
              availableTags={availableTags}
              submitLabel="Record"
              previewPosition="top"
              elevated
              showTimeblockTip={false}
              typeSwitcher={{
                value: composerType,
                onChange: setComposerType,
                options: ACHIEVEMENT_TYPE_OPTIONS,
                menuHeading: "Record achievement",
              }}
              composerFooterSlot={
                <div
                  className="flex items-center gap-2 pt-1.5 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Award
                    className="w-3.5 h-3.5 shrink-0 ml-1"
                    style={{ color: "var(--warning)" }}
                  />
                  <input
                    type="text"
                    value={composerTakeaway}
                    onChange={(e) => setComposerTakeaway(e.target.value)}
                    placeholder="What did this prove about you? (optional 1-liner takeaway)"
                    aria-label="What this proved takeaway"
                    className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-55 py-1"
                    style={{ color: "var(--text-primary)" }}
                  />
                  <button
                    type="button"
                    onClick={() => setComposerCoreProof((v) => !v)}
                    aria-pressed={composerCoreProof}
                    title="Pin as Core Proof"
                    className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: composerCoreProof
                        ? "rgba(217, 119, 6, 0.14)"
                        : "transparent",
                      borderColor: composerCoreProof
                        ? "var(--warning)"
                        : "var(--border-subtle)",
                      color: composerCoreProof
                        ? "var(--warning)"
                        : "var(--text-muted)",
                    }}
                  >
                    <Star
                      className="w-3 h-3 shrink-0"
                      fill={composerCoreProof ? "currentColor" : "none"}
                    />
                    <span className="hidden sm:inline">Core Proof</span>
                  </button>
                </div>
              }
            />
          </div>
        </div>
      </div>

      {/* Desktop Right-Side Split-Pane Inspector (hidden in Split Preview views where cards open modal) */}
      {effectiveInspectorOpen && (
        <aside
          className="hidden lg:flex lg:flex-col w-80 xl:w-[400px] shrink-0 border-l overflow-hidden"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {selectedRow ? (
            <AchievementInspector
              key={selectedRow.id}
              target={selectedRow.inspectorTarget}
              allTags={availableTags}
              allIdentities={availableIdentities}
              onClose={() => setSelectedAchievementId(null)}
              onOpenModal={onOpenDetail}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2">
              <Trophy
                className="w-7 h-7 opacity-40"
                style={{ color: "var(--warning)" }}
              />
              <p
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Select an achievement to inspect
              </p>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                Edit title, takeaway, proof image, URL, identities, or notes without leaving the feed.
              </p>
            </div>
          )}
        </aside>
      )}
    </div>
  );
};

export type { Entry, ListItem };
