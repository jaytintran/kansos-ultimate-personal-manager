import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  FolderPlus,
  Hash,
  LayoutGrid,
  List as ListIcon,
  Plus,
  Search,
  SlidersHorizontal,
  Table2,
  Tag,
  UserRound,
  X,
} from "lucide-react";
import type { ListCollection, ListItem, ListItemStatus } from "../../types";
import type { ListsGroupBy } from "./ListsModals";
import { getDirectChildBranchId } from "../../lib/listTree";
import {
  getListItemProvider,
  getListItemTags,
  getListItemTopics,
} from "../../utils/listTaxonomy";
import {
  addDaysToKey,
  getTodayKey,
  toLocalDateKey,
} from "../../utils/date";
import { DynamicIcon } from "../IconLibrary";

export type ListsSplitLens =
  | "auto"
  | "status"
  | "tags_topics"
  | "provider"
  | "date";

export type ListsSplitDensity = "default" | "compact";
export type ListsSplitRightLayout = "grid" | "table";

const SPLIT_WIDTH_STORAGE_KEY = "kanso_lists_split_pane_width_v1";
const SPLIT_DENSITY_STORAGE_KEY = "kanso_lists_split_pane_density_v1";
const SPLIT_LENS_STORAGE_KEY = "kanso_lists_split_lens_v1";
const SPLIT_RIGHT_LAYOUT_KEY = "kanso_lists_split_right_layout_v1";

const DEFAULT_SPLIT_WIDTH = 308;
const MIN_SPLIT_WIDTH = 240;
const MAX_SPLIT_WIDTH = 520;
const LIST_ITEM_MIME = "application/x-kanso-list-item-id";

const LENS_OPTIONS: ReadonlyArray<{
  id: ListsSplitLens;
  label: string;
  hint: string;
}> = [
  { id: "auto", label: "Auto (Drill)", hint: "Sublists & Items" },
  { id: "status", label: "Status", hint: "Inbox, Active, Done" },
  { id: "tags_topics", label: "Tags & Topics", hint: "Group by Tag or Topic" },
  { id: "provider", label: "Provider / Author", hint: "Source or Creator" },
  { id: "date", label: "Date", hint: "Updated or Added" },
];

function loadNumber(
  key: string,
  fallback: number,
  min: number,
  max: number,
): number {
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    const num = raw ? Number(raw) : NaN;
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, Math.round(num)));
  } catch {
    return fallback;
  }
}

function loadDensity(): ListsSplitDensity {
  if (typeof localStorage === "undefined") return "default";
  try {
    return localStorage.getItem(SPLIT_DENSITY_STORAGE_KEY) === "compact"
      ? "compact"
      : "default";
  } catch {
    return "default";
  }
}

function loadLens(): ListsSplitLens {
  if (typeof localStorage === "undefined") return "auto";
  try {
    const raw = localStorage.getItem(SPLIT_LENS_STORAGE_KEY);
    if (
      raw === "auto" ||
      raw === "status" ||
      raw === "tags_topics" ||
      raw === "provider" ||
      raw === "date"
    ) {
      return raw;
    }
    return "auto";
  } catch {
    return "auto";
  }
}

function loadRightLayout(): ListsSplitRightLayout {
  if (typeof localStorage === "undefined") return "grid";
  try {
    return localStorage.getItem(SPLIT_RIGHT_LAYOUT_KEY) === "table"
      ? "table"
      : "grid";
  } catch {
    return "grid";
  }
}

export interface ListsSplitStatusMeta {
  label: string;
  chipLabel: string;
  color: string;
  icon: React.ComponentType<{
    className?: string;
    style?: React.CSSProperties;
  }>;
}

interface SplitBucket {
  key: string;
  label: string;
  items: ListItem[];
  listId?: string;
  status?: ListItemStatus;
  tag?: string | null;
  color?: string;
  iconName?: string;
  subtitle?: string;
}

type SplitSelection =
  | { kind: "item"; itemId: string }
  | { kind: "bucket"; bucketKey: string };

interface ListsSplitWorkspaceProps {
  scopeLabel: string;
  currentList: ListCollection | null;
  directSublists: ListCollection[];
  sublistStatsMap: Map<
    string,
    { totalItems: number; nestedSublists: number; latestUpdatedMs: number }
  >;
  listTreeById: Map<string, ListCollection>;
  listTreeChildrenMap: Map<string, ListCollection[]>;
  items: ListItem[];
  groupBy: ListsGroupBy;
  thenBy: ListsGroupBy;
  includeNested: boolean;
  isResourcesScope: boolean;
  isSmartScope: boolean;
  statusOrder: ListItemStatus[];
  statusMeta: Record<ListItemStatus, ListsSplitStatusMeta>;
  draggingItemId: string | null;
  activeDragItemIdRef: React.MutableRefObject<string | null>;
  gridClassName: string;
  onChangeGroupBy: (next: ListsGroupBy) => void;
  onChangeThenBy: (next: ListsGroupBy) => void;
  onToggleIncludeNested: (next: boolean) => void;
  onNavigateToSublist: (listId: string) => void;
  onCreateSublist?: () => void;
  onQuickAddItem: (
    rawText: string,
    hints: {
      listId?: string;
      status?: ListItemStatus;
      tag?: string | null;
      dateKey?: string;
    },
  ) => void;
  onDropItemOnSublist: (itemId: string, targetListId: string) => void;
  onDropItemOnStatus: (itemId: string, status: ListItemStatus) => void;
  onDropItemOnTag: (itemId: string, tag: string | null) => void;
  onClearDragStates: () => void;
  renderCard: (item: ListItem) => React.ReactNode;
  renderTableRow: (item: ListItem) => React.ReactNode;
  renderTableHeader?: (tableKey: string) => React.ReactNode;
  renderItemEditor?: (item: ListItem) => React.ReactNode;
}

export const ListsSplitWorkspace: React.FC<ListsSplitWorkspaceProps> = ({
  scopeLabel,
  currentList,
  directSublists,
  sublistStatsMap,
  listTreeById,
  items,
  includeNested,
  isResourcesScope,
  statusOrder,
  statusMeta,
  draggingItemId,
  activeDragItemIdRef,
  gridClassName,
  onToggleIncludeNested,
  onNavigateToSublist,
  onCreateSublist,
  onQuickAddItem,
  onDropItemOnSublist,
  onDropItemOnStatus,
  onDropItemOnTag,
  onClearDragStates,
  renderCard,
  renderTableRow,
  renderTableHeader,
  renderItemEditor,
}) => {
  const [paneWidth, setPaneWidth] = useState<number>(() =>
    loadNumber(
      SPLIT_WIDTH_STORAGE_KEY,
      DEFAULT_SPLIT_WIDTH,
      MIN_SPLIT_WIDTH,
      MAX_SPLIT_WIDTH,
    ),
  );
  const [density, setDensity] = useState<ListsSplitDensity>(loadDensity);
  const [lens, setLens] = useState<ListsSplitLens>(loadLens);
  const [lensMenuOpen, setLensMenuOpen] = useState(false);
  const [rightLayout, setRightLayout] =
    useState<ListsSplitRightLayout>(loadRightLayout);
  const [inlineQuery, setInlineQuery] = useState("");
  const [collapsedBuckets, setCollapsedBuckets] = useState<
    Record<string, boolean>
  >({});
  const [selection, setSelection] = useState<SplitSelection | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [dragHoverTarget, setDragHoverTarget] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddText, setQuickAddText] = useState("");

  const lensRef = useRef<HTMLDivElement | null>(null);
  const quickAddInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_WIDTH_STORAGE_KEY, String(paneWidth));
    } catch {
      // ignore
    }
  }, [paneWidth]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_DENSITY_STORAGE_KEY, density);
    } catch {
      // ignore
    }
  }, [density]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_LENS_STORAGE_KEY, lens);
    } catch {
      // ignore
    }
  }, [lens]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_RIGHT_LAYOUT_KEY, rightLayout);
    } catch {
      // ignore
    }
  }, [rightLayout]);

  useEffect(() => {
    if (!lensMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (lensRef.current && !lensRef.current.contains(e.target as Node)) {
        setLensMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [lensMenuOpen]);

  useEffect(() => {
    if (quickAddOpen) {
      window.setTimeout(() => quickAddInputRef.current?.focus(), 20);
    }
  }, [quickAddOpen]);

  useEffect(() => {
    if (!draggingItemId) setDragHoverTarget(null);
  }, [draggingItemId]);

  const handleStartResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = paneWidth;
    setIsResizing(true);

    const onMove = (ev: PointerEvent) => {
      const next = Math.max(
        MIN_SPLIT_WIDTH,
        Math.min(MAX_SPLIT_WIDTH, Math.round(startW + (ev.clientX - startX))),
      );
      setPaneWidth(next);
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const hasSublists = Boolean(currentList && directSublists.length > 0);

  const effectiveLensOptions = useMemo(
    () =>
      LENS_OPTIONS.filter((opt) =>
        isResourcesScope ? opt.id !== "status" : true,
      ),
    [isResourcesScope],
  );

  const activeLens: ListsSplitLens =
    isResourcesScope && lens === "status" ? "auto" : lens;

  const query = inlineQuery.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    if (!query) return items;
    return items.filter((item) => {
      const provider = getListItemProvider(item) || "";
      const tags = getListItemTags(item);
      const topics = getListItemTopics(item);
      const hay = [
        item.title,
        provider,
        item.url || "",
        ...tags,
        ...topics,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(query);
    });
  }, [items, query]);

  const filteredSublists = useMemo(() => {
    if (!query) return directSublists;
    return directSublists.filter((s) => s.title.toLowerCase().includes(query));
  }, [directSublists, query]);

  // Direct items belonging straight to currentList (used in Auto Drill lens)
  const directItemsForAuto = useMemo(() => {
    if (!currentList || !hasSublists) return filteredItems;
    return filteredItems.filter((item) => {
      const branch = getDirectChildBranchId(
        item.listId,
        currentList.id,
        listTreeById,
      );
      return branch === "__direct__";
    });
  }, [currentList, hasSublists, filteredItems, listTreeById]);

  const autoSublistBuckets = useMemo<SplitBucket[]>(() => {
    if (!currentList || !hasSublists) return [];
    const byBranch = new Map<string, ListItem[]>();
    for (const item of filteredItems) {
      const branch = getDirectChildBranchId(
        item.listId,
        currentList.id,
        listTreeById,
      );
      if (branch && branch !== "__direct__") {
        const arr = byBranch.get(branch) || [];
        arr.push(item);
        byBranch.set(branch, arr);
      }
    }
    return filteredSublists.map((sub) => {
      const subItems = byBranch.get(sub.id) || [];
      const stats = sublistStatsMap.get(sub.id);
      return {
        key: `sublist:${sub.id}`,
        label: sub.title,
        listId: sub.id,
        color: sub.color || currentList.color || "var(--accent)",
        iconName: sub.icon || "ListChecks",
        subtitle:
          stats && stats.nestedSublists > 0
            ? `${stats.nestedSublists} sublists`
            : undefined,
        items: subItems,
      };
    });
  }, [
    currentList,
    hasSublists,
    filteredItems,
    filteredSublists,
    listTreeById,
    sublistStatsMap,
  ]);

  const groupedBuckets = useMemo<SplitBucket[]>(() => {
    if (activeLens === "auto") return autoSublistBuckets;

    if (activeLens === "status") {
      return statusOrder.map((st) => ({
        key: `status:${st}`,
        label: statusMeta[st].label,
        status: st,
        color: statusMeta[st].color,
        items: filteredItems.filter((item) => item.status === st),
      }));
    }

    if (activeLens === "tags_topics") {
      const map = new Map<string, { items: ListItem[]; tag: string | null }>();
      for (const item of filteredItems) {
        const tags = getListItemTags(item);
        const topics = getListItemTopics(item);
        const keys = [
          ...tags.map((t) => ({ label: `#${t}`, tag: t })),
          ...topics.map((tp) => ({ label: tp, tag: null })),
        ];
        if (keys.length === 0) {
          const entry = map.get("Untagged") || { items: [], tag: null };
          entry.items.push(item);
          map.set("Untagged", entry);
        } else {
          for (const k of keys) {
            const entry = map.get(k.label) || { items: [], tag: k.tag };
            entry.items.push(item);
            map.set(k.label, entry);
          }
        }
      }
      return Array.from(map.entries())
        .sort(([a], [b]) =>
          a === "Untagged"
            ? 1
            : b === "Untagged"
              ? -1
              : a.localeCompare(b),
        )
        .map(([label, data]) => ({
          key: `tagtopic:${label}`,
          label,
          tag: label === "Untagged" ? null : data.tag ?? undefined,
          items: data.items,
        }));
    }

    if (activeLens === "provider") {
      const map = new Map<string, ListItem[]>();
      for (const item of filteredItems) {
        const raw = getListItemProvider(item);
        const label = raw && raw.trim() ? raw.trim() : "No Provider / Author";
        const arr = map.get(label) || [];
        arr.push(item);
        map.set(label, arr);
      }
      return Array.from(map.entries())
        .sort(([a], [b]) =>
          a === "No Provider / Author"
            ? 1
            : b === "No Provider / Author"
              ? -1
              : a.localeCompare(b),
        )
        .map(([label, arr]) => ({
          key: `provider:${label}`,
          label,
          items: arr,
        }));
    }

    // activeLens === "date"
    const todayKey = getTodayKey();
    const yesterdayKey = addDaysToKey(todayKey, -1);
    const weekAgoKey = addDaysToKey(todayKey, -7);
    const monthAgoKey = addDaysToKey(todayKey, -30);

    const groups: SplitBucket[] = [
      { key: "date:today", label: "Today", items: [] },
      { key: "date:yesterday", label: "Yesterday", items: [] },
      { key: "date:week", label: "Previous 7 Days", items: [] },
      { key: "date:month", label: "Previous 30 Days", items: [] },
      { key: "date:older", label: "Older", items: [] },
    ];
    for (const item of filteredItems) {
      const key = toLocalDateKey(
        item.updatedAt || item.scheduledAt || item.createdAt,
      );
      if (key >= todayKey) groups[0].items.push(item);
      else if (key >= yesterdayKey) groups[1].items.push(item);
      else if (key >= weekAgoKey) groups[2].items.push(item);
      else if (key >= monthAgoKey) groups[3].items.push(item);
      else groups[4].items.push(item);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [
    activeLens,
    autoSublistBuckets,
    filteredItems,
    statusOrder,
    statusMeta,
  ]);

  // Auto-open first item or bucket matching Notes View north star
  useEffect(() => {
    setSelection((prev) => {
      if (prev?.kind === "item") {
        if (filteredItems.some((i) => i.id === prev.itemId)) return prev;
      } else if (prev?.kind === "bucket") {
        if (groupedBuckets.some((b) => b.key === prev.bucketKey)) return prev;
      }

      if (activeLens === "auto") {
        if (autoSublistBuckets.length > 0) {
          return { kind: "bucket", bucketKey: autoSublistBuckets[0].key };
        }
        if (filteredItems.length > 0) {
          return { kind: "item", itemId: filteredItems[0].id };
        }
        return null;
      }

      if (filteredItems.length > 0) {
        return { kind: "item", itemId: filteredItems[0].id };
      }
      if (groupedBuckets.length > 0) {
        return { kind: "bucket", bucketKey: groupedBuckets[0].key };
      }
      return null;
    });
  }, [activeLens, autoSublistBuckets, filteredItems, groupedBuckets]);

  const selectedItem = useMemo(() => {
    if (selection?.kind !== "item") return null;
    return filteredItems.find((i) => i.id === selection.itemId) ?? null;
  }, [selection, filteredItems]);

  const selectedBucket = useMemo(() => {
    if (selection?.kind !== "bucket") return null;
    return groupedBuckets.find((b) => b.key === selection.bucketKey) ?? null;
  }, [selection, groupedBuckets]);

  const isCompact = density === "compact";
  const activeLensMeta =
    effectiveLensOptions.find((o) => o.id === activeLens) ||
    effectiveLensOptions[0];

  const getDraggedItemId = (e: React.DragEvent): string | null =>
    e.dataTransfer.getData(LIST_ITEM_MIME) ||
    activeDragItemIdRef.current ||
    draggingItemId ||
    null;

  const hasListItemMime = (e: React.DragEvent): boolean =>
    e.dataTransfer.types.includes(LIST_ITEM_MIME) || Boolean(draggingItemId);

  const handleQuickAddSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = quickAddText.trim();
    if (!trimmed) return;
    const hints: {
      listId?: string;
      status?: ListItemStatus;
      tag?: string | null;
      dateKey?: string;
    } = {};
    if (selectedBucket?.listId) hints.listId = selectedBucket.listId;
    if (selectedBucket?.status) hints.status = selectedBucket.status;
    if (selectedBucket?.tag) hints.tag = selectedBucket.tag;
    if (selectedItem) {
      hints.listId = selectedItem.listId;
      hints.status = selectedItem.status;
    }
    onQuickAddItem(trimmed, hints);
    setQuickAddText("");
    setQuickAddOpen(false);
  };

  const renderRailItemRow = (item: ListItem) => {
    const active = selectedItem?.id === item.id;
    const sm = statusMeta[item.status];
    const StatusIcon = sm?.icon;
    const provider = getListItemProvider(item);
    const tags = getListItemTags(item);

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          setSelection({ kind: "item", itemId: item.id });
          setMobileShowDetail(true);
        }}
        className={`group relative w-full rounded-lg flex flex-col gap-0.5 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
          isCompact ? "px-2 py-1.5" : "px-2.5 py-2"
        }`}
        style={{
          backgroundColor: active ? "var(--accent-soft)" : "transparent",
        }}
      >
        {active && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
            style={{ backgroundColor: "var(--accent)" }}
          />
        )}
        <div className="flex items-center gap-1.5 min-w-0">
          {!isResourcesScope && StatusIcon && (
            <StatusIcon
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: sm.color }}
            />
          )}
          <span
            className="text-xs font-medium truncate flex-1"
            style={{
              color: active ? "var(--accent)" : "var(--text-primary)",
            }}
          >
            {item.title || "Untitled Item"}
          </span>
        </div>
        {!isCompact && (provider || tags.length > 0) && (
          <div
            className="flex items-center gap-1.5 pl-5 text-[11px] truncate"
            style={{ color: "var(--text-muted)" }}
          >
            {provider && <span className="truncate">{provider}</span>}
            {provider && tags.length > 0 && <span>·</span>}
            {tags.length > 0 && (
              <span className="font-mono truncate">
                {tags
                  .slice(0, 2)
                  .map((t) => `#${t}`)
                  .join(" ")}
              </span>
            )}
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden">
      {/* Left Resizable Rail */}
      <div
        className={`${
          mobileShowDetail ? "hidden md:flex" : "flex"
        } relative flex-col min-h-0 border-r shrink-0 w-full md:w-[var(--lists-split-w)]`}
        style={
          {
            "--lists-split-w": `${paneWidth}px`,
            borderColor: isResizing ? "var(--accent)" : "var(--border-subtle)",
            backgroundColor: "var(--bg-sidebar)",
          } as React.CSSProperties
        }
      >
        {/* Unified Two-Row Toolbar: Actions Row + Filter Input */}
        <div
          className="shrink-0 px-2.5 pt-2.5 pb-2 border-b space-y-2"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between gap-1.5">
            {/* Compact View Mode / Lens + Density Popover */}
            <div ref={lensRef} className="relative">
              <button
                type="button"
                onClick={() => setLensMenuOpen((v) => !v)}
                aria-haspopup="dialog"
                aria-expanded={lensMenuOpen}
                title="Split view options & grouping lens"
                aria-label="Split display options"
                className="h-7 w-7 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor:
                    lensMenuOpen || lens !== "auto" || density === "compact"
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                  borderColor:
                    lensMenuOpen || lens !== "auto" || density === "compact"
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  color:
                    lensMenuOpen || lens !== "auto" || density === "compact"
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              {lensMenuOpen && (
                <div
                  role="dialog"
                  aria-label="Split view display options"
                  className="absolute left-0 top-[calc(100%+6px)] z-50 w-[236px] max-w-[calc(100vw-32px)] max-h-[70dvh] overflow-y-auto rounded-xl border p-2 space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <div className="space-y-1">
                    <div
                      className="px-1.5 text-[10px] font-mono uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Left Pane Lens
                    </div>
                    <div className="space-y-0.5">
                      {LENS_OPTIONS.map((opt) => {
                        const active = lens === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setLens(opt.id);
                              setLensMenuOpen(false);
                            }}
                            className="w-full px-2 py-1.5 rounded-lg text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer flex items-center justify-between gap-2"
                            style={{
                              backgroundColor: active
                                ? "var(--accent-soft)"
                                : "transparent",
                            }}
                          >
                            <div className="min-w-0">
                              <div
                                className="text-[11px] font-medium truncate leading-tight"
                                style={{
                                  color: active
                                    ? "var(--accent)"
                                    : "var(--text-primary)",
                                }}
                              >
                                {opt.label}
                              </div>
                              <div
                                className="text-[10px] truncate leading-tight"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {opt.hint}
                              </div>
                            </div>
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
                  <div className="space-y-1">
                    <div
                      className="px-1.5 text-[10px] font-mono uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Density
                    </div>
                    <div
                      className="grid grid-cols-2 p-0.5 rounded-lg border"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {(["default", "compact"] as const).map((d) => {
                        const active = density === d;
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setDensity(d)}
                            aria-pressed={active}
                            className="h-6 rounded-md text-[11px] font-medium capitalize cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active
                                ? "var(--bg-surface)"
                                : "transparent",
                              color: active
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                            }}
                          >
                            {d}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {hasSublists && (
                    <>
                      <div
                        className="h-px"
                        style={{ backgroundColor: "var(--border-subtle)" }}
                      />
                      <div className="space-y-1">
                        <div
                          className="px-1.5 text-[10px] font-mono uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Sublist Scope
                        </div>
                        <div
                          className="grid grid-cols-2 p-0.5 rounded-lg border"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                          role="group"
                          aria-label="Nested sublist scope"
                        >
                          <button
                            type="button"
                            onClick={() => onToggleIncludeNested(false)}
                            aria-pressed={!includeNested}
                            className="h-6 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
                            style={{
                              backgroundColor: !includeNested
                                ? "var(--bg-surface)"
                                : "transparent",
                              color: !includeNested
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                            }}
                          >
                            Direct
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleIncludeNested(true)}
                            aria-pressed={includeNested}
                            className="h-6 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
                            style={{
                              backgroundColor: includeNested
                                ? "var(--bg-surface)"
                                : "transparent",
                              color: includeNested
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                            }}
                          >
                            All
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setQuickAddOpen((v) => !v)}
              title="Quick Add Item"
              aria-label="Quick add item"
              className="h-7 w-7 rounded-md inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {quickAddOpen && (
            <form onSubmit={handleQuickAddSubmit} className="flex gap-1.5">
              <input
                ref={quickAddInputRef}
                type="text"
                value={quickAddText}
                onChange={(e) => setQuickAddText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setQuickAddOpen(false);
                }}
                placeholder="Add Item Title..."
                className="flex-1 min-w-0 h-7 px-2 rounded-md border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="submit"
                className="h-7 px-2.5 rounded-md text-[11px] font-semibold cursor-pointer shrink-0"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                Add
              </button>
            </form>
          )}

          {/* Row B: Compact Filter Input */}
          <div
            className="h-7 px-2 rounded-md border flex items-center gap-1.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Search
              className="w-3 h-3 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={inlineQuery}
              onChange={(e) => setInlineQuery(e.target.value)}
              placeholder="Filter Here"
              aria-label="Filter items and groups"
              className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-65"
              style={{ color: "var(--text-primary)" }}
            />
            {inlineQuery && (
              <button
                type="button"
                onClick={() => setInlineQuery("")}
                aria-label="Clear filter"
                className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Rail Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-1.5 space-y-2">
          {activeLens === "auto" ? (
            <>
              {hasSublists && (
                <div className="space-y-0.5">
                  <div className="px-2 py-1 flex items-center justify-between gap-2">
                    <span
                      className="text-[10.5px] font-semibold uppercase tracking-[0.06em]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Sublists
                    </span>
                    <div className="flex items-center gap-1">
                      <span
                        className="text-[10.5px] font-mono tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {autoSublistBuckets.length}
                      </span>
                      {onCreateSublist && (
                        <button
                          type="button"
                          onClick={onCreateSublist}
                          title="New Sublist"
                          aria-label="New sublist"
                          className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <FolderPlus className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {autoSublistBuckets.map((bucket) => {
                    const active = selectedBucket?.key === bucket.key;
                    const isDropTarget =
                      dragHoverTarget === `bucket:${bucket.key}`;
                    return (
                      <button
                        key={bucket.key}
                        type="button"
                        onClick={() => {
                          setSelection({
                            kind: "bucket",
                            bucketKey: bucket.key,
                          });
                          setMobileShowDetail(true);
                        }}
                        onDoubleClick={() => {
                          if (bucket.listId) onNavigateToSublist(bucket.listId);
                        }}
                        onDragOver={(e) => {
                          if (!hasListItemMime(e)) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          setDragHoverTarget(`bucket:${bucket.key}`);
                        }}
                        onDragLeave={() =>
                          setDragHoverTarget((prev) =>
                            prev === `bucket:${bucket.key}` ? null : prev,
                          )
                        }
                        onDrop={(e) => {
                          const itemId = getDraggedItemId(e);
                          setDragHoverTarget(null);
                          onClearDragStates();
                          if (!itemId || !bucket.listId) return;
                          e.preventDefault();
                          onDropItemOnSublist(itemId, bucket.listId);
                        }}
                        className={`group relative w-full rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                          isCompact ? "px-2 py-1.5" : "px-2.5 py-2"
                        } ${isDropTarget ? "ring-2 ring-[var(--accent)]" : ""}`}
                        style={{
                          backgroundColor:
                            isDropTarget || active
                              ? "var(--accent-soft)"
                              : "transparent",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-primary)",
                        }}
                      >
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                            style={{ backgroundColor: "var(--accent)" }}
                          />
                        )}
                        <span className="flex items-center gap-2 min-w-0 flex-1">
                          <DynamicIcon
                            name={bucket.iconName || "ListChecks"}
                            className="w-3.5 h-3.5 shrink-0"
                            style={{
                              color: bucket.color || "var(--accent)",
                            }}
                          />
                          <span className="text-xs font-medium truncate">
                            {bucket.label}
                          </span>
                        </span>
                        <span
                          className="text-[11px] font-mono tabular-nums shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {bucket.items.length}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="space-y-0.5">
                <div className="px-2 py-1 flex items-center justify-between gap-2">
                  <span
                    className="text-[10.5px] font-semibold uppercase tracking-[0.06em]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {hasSublists ? "Direct Items" : "Items"}
                  </span>
                  <span
                    className="text-[10.5px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {directItemsForAuto.length}
                  </span>
                </div>
                {directItemsForAuto.length === 0 ? (
                  <div
                    className="px-2.5 py-4 text-center text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    No direct items.
                  </div>
                ) : (
                  directItemsForAuto.map(renderRailItemRow)
                )}
              </div>
            </>
          ) : groupedBuckets.length === 0 ? (
            <div
              className="px-3 py-8 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No matching items.
            </div>
          ) : (
            groupedBuckets.map((bucket) => {
              const isCollapsed = Boolean(collapsedBuckets[bucket.key]);
              const isBucketSelected = selectedBucket?.key === bucket.key;
              const isDropTarget = dragHoverTarget === `bucket:${bucket.key}`;
              const canDrop =
                Boolean(bucket.listId) ||
                Boolean(bucket.status) ||
                bucket.tag !== undefined;
              const StatusIcon = bucket.status
                ? statusMeta[bucket.status].icon
                : null;

              return (
                <div key={bucket.key} className="space-y-0.5">
                  <div
                    onDragOver={
                      canDrop
                        ? (e) => {
                            if (!hasListItemMime(e)) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            setDragHoverTarget(`bucket:${bucket.key}`);
                          }
                        : undefined
                    }
                    onDragLeave={
                      canDrop
                        ? () =>
                            setDragHoverTarget((prev) =>
                              prev === `bucket:${bucket.key}` ? null : prev,
                            )
                        : undefined
                    }
                    onDrop={
                      canDrop
                        ? (e) => {
                            const itemId = getDraggedItemId(e);
                            setDragHoverTarget(null);
                            onClearDragStates();
                            if (!itemId) return;
                            e.preventDefault();
                            if (bucket.listId) {
                              onDropItemOnSublist(itemId, bucket.listId);
                            } else if (bucket.status) {
                              onDropItemOnStatus(itemId, bucket.status);
                            } else if (bucket.tag !== undefined) {
                              onDropItemOnTag(itemId, bucket.tag);
                            }
                          }
                        : undefined
                    }
                    className={`flex items-center gap-1 rounded-md px-1.5 py-1 transition-colors hover:bg-[var(--bg-surface-hover)] ${
                      isDropTarget ? "ring-2 ring-[var(--accent)]" : ""
                    }`}
                    style={{
                      backgroundColor:
                        isDropTarget || isBucketSelected
                          ? "var(--accent-soft)"
                          : "transparent",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedBuckets((prev) => ({
                          ...prev,
                          [bucket.key]: !prev[bucket.key],
                        }))
                      }
                      aria-expanded={!isCollapsed}
                      className="h-4 w-4 flex items-center justify-center rounded cursor-pointer shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelection({
                          kind: "bucket",
                          bucketKey: bucket.key,
                        });
                        setMobileShowDetail(true);
                      }}
                      className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        {StatusIcon ? (
                          <StatusIcon
                            className="w-3 h-3 shrink-0"
                            style={{ color: bucket.color }}
                          />
                        ) : activeLens === "provider" ? (
                          <UserRound
                            className="w-3 h-3 shrink-0 opacity-75"
                            style={{ color: "var(--text-muted)" }}
                          />
                        ) : activeLens === "tags_topics" ? (
                          bucket.label.startsWith("#") ? (
                            <Hash
                              className="w-3 h-3 shrink-0 opacity-75"
                              style={{ color: "var(--text-muted)" }}
                            />
                          ) : (
                            <Tag
                              className="w-3 h-3 shrink-0 opacity-75"
                              style={{ color: "var(--text-muted)" }}
                            />
                          )
                        ) : (
                          <Calendar
                            className="w-3 h-3 shrink-0 opacity-75"
                            style={{ color: "var(--text-muted)" }}
                          />
                        )}
                        <span
                          className="text-[11px] font-semibold truncate"
                          style={{
                            color: isBucketSelected
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          {bucket.label}
                        </span>
                      </span>
                      <span
                        className="text-[10.5px] font-mono tabular-nums shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {bucket.items.length}
                      </span>
                    </button>
                  </div>

                  {!isCollapsed && (
                    <div className="pl-2 space-y-0.5">
                      {bucket.items.map(renderRailItemRow)}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Resize Handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize 2-pane divider"
          title="Drag to resize · Double-click to reset"
          onPointerDown={handleStartResize}
          onDoubleClick={() => setPaneWidth(DEFAULT_SPLIT_WIDTH)}
          className="hidden md:flex absolute top-0 bottom-0 -right-1.5 w-3 z-30 cursor-col-resize items-center justify-center group/resize touch-none"
        >
          <span
            className={`w-[3px] h-10 rounded-full transition-colors ${
              isResizing
                ? "bg-[var(--accent)]"
                : "bg-transparent group-hover/resize:bg-[var(--accent)]/65"
            }`}
          />
        </div>
      </div>

      {/* Right Pane: Full Inline Item Editor OR Sublist/Bucket Grid/Table Browser */}
      <div
        className={`${
          mobileShowDetail ? "flex" : "hidden md:flex"
        } flex-1 min-w-0 min-h-0 flex-col overflow-hidden`}
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        {selectedItem && renderItemEditor ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div
              className="md:hidden shrink-0 px-3 py-2 border-b flex items-center gap-2"
              style={{
                backgroundColor: "var(--bg-sidebar)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <button
                type="button"
                onClick={() => setMobileShowDetail(false)}
                className="h-7 px-2 rounded-md inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
                style={{ color: "var(--text-primary)" }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{scopeLabel}</span>
              </button>
            </div>
            <div className="flex-1 min-h-0 flex overflow-hidden">
              {renderItemEditor(selectedItem)}
            </div>
          </div>
        ) : selectedBucket ? (
          <>
            {/* Bucket / Sublist Header with Grid/Table toggle */}
            <div
              className="shrink-0 px-4 py-2.5 border-b flex items-center justify-between gap-2 flex-wrap"
              style={{
                backgroundColor: "var(--bg-sidebar)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowDetail(false)}
                  className="md:hidden h-7 px-2 -ml-1 rounded-md inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{scopeLabel}</span>
                </button>
                {selectedBucket.listId ? (
                  <DynamicIcon
                    name={selectedBucket.iconName || "ListChecks"}
                    className="w-4 h-4 shrink-0"
                    style={{
                      color: selectedBucket.color || "var(--accent)",
                    }}
                  />
                ) : (
                  <FolderOpen
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                )}
                <h3
                  className="text-sm font-semibold truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {selectedBucket.label}
                </h3>
                <span
                  className="text-xs font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {selectedBucket.items.length}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {selectedBucket.listId && (
                  <button
                    type="button"
                    onClick={() => onNavigateToSublist(selectedBucket.listId!)}
                    className="h-7 px-2.5 rounded-md border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    Open Sublist
                  </button>
                )}

                <div
                  role="group"
                  aria-label="Sublist browser layout"
                  className="inline-grid grid-cols-2 p-0.5 rounded-lg border"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setRightLayout("grid")}
                    aria-pressed={rightLayout === "grid"}
                    className="h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                    style={{
                      backgroundColor:
                        rightLayout === "grid"
                          ? "var(--accent-soft)"
                          : "transparent",
                      color:
                        rightLayout === "grid"
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    <LayoutGrid className="w-3 h-3" />
                    <span className="hidden sm:inline">Grid</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightLayout("table")}
                    aria-pressed={rightLayout === "table"}
                    className="h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                    style={{
                      backgroundColor:
                        rightLayout === "table"
                          ? "var(--accent-soft)"
                          : "transparent",
                      color:
                        rightLayout === "table"
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    <Table2 className="w-3 h-3" />
                    <span className="hidden sm:inline">Table</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4">
              {selectedBucket.items.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed py-12 px-4 text-center space-y-2"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <ListIcon className="w-5 h-5 mx-auto opacity-45" />
                  <p className="text-xs">
                    No items in this group yet. Add one or drag items here.
                  </p>
                  <button
                    type="button"
                    onClick={() => setQuickAddOpen(true)}
                    className="h-7 px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Item</span>
                  </button>
                </div>
              ) : rightLayout === "grid" ? (
                <div className={gridClassName}>
                  {selectedBucket.items.map(renderCard)}
                </div>
              ) : (
                <div
                  className="rounded-lg border overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {renderTableHeader?.(`split:${selectedBucket.key}`)}
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {selectedBucket.items.map(renderTableRow)}
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <div
            className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2"
            style={{ color: "var(--text-muted)" }}
          >
            <ListIcon className="w-6 h-6 opacity-45" />
            <p className="text-xs">
              Select a sublist or item from the rail to inspect and edit inline.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
