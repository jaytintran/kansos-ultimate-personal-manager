import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Hash,
  Layers,
  LayoutGrid,
  List as ListIcon,
  Plus,
  Search,
  Table2,
  Tag,
  X,
} from "lucide-react";
import type { ListCollection, ListItem, ListItemStatus } from "../../types";
import type { ListsGroupBy } from "./ListsModals";
import { getDirectChildBranchId } from "../../lib/listTree";
import { formatCompactDayHeading, toLocalDateKey } from "../../utils/date";
import { DynamicIcon } from "../IconLibrary";

export type ListsSplitRightLayout = "grid" | "table";

const SPLIT_WIDTH_STORAGE_KEY = "kanso_lists_split_pane_width_v1";
const SPLIT_RIGHT_LAYOUT_KEY = "kanso_lists_split_right_layout_v1";
const DEFAULT_SPLIT_WIDTH = 300;
const MIN_SPLIT_WIDTH = 230;
const MAX_SPLIT_WIDTH = 520;
const LIST_ITEM_MIME = "application/x-kanso-list-item-id";

function loadSplitWidth(): number {
  if (typeof localStorage === "undefined") return DEFAULT_SPLIT_WIDTH;
  try {
    const raw = localStorage.getItem(SPLIT_WIDTH_STORAGE_KEY);
    const num = raw ? Number(raw) : NaN;
    if (!Number.isFinite(num)) return DEFAULT_SPLIT_WIDTH;
    return Math.max(MIN_SPLIT_WIDTH, Math.min(MAX_SPLIT_WIDTH, Math.round(num)));
  } catch {
    return DEFAULT_SPLIT_WIDTH;
  }
}

function loadRightLayout(): ListsSplitRightLayout {
  if (typeof localStorage === "undefined") return "grid";
  try {
    const raw = localStorage.getItem(SPLIT_RIGHT_LAYOUT_KEY);
    return raw === "table" ? "table" : "grid";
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

interface BucketEntry {
  key: string;
  label: string;
  items: ListItem[];
  listId?: string;
  status?: ListItemStatus;
  tag?: string | null; // null = Untagged
  color?: string;
  iconName?: string;
}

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
}

function buildBuckets(
  items: ListItem[],
  by: ListsGroupBy,
  opts: {
    currentList: ListCollection | null;
    directSublists: ListCollection[];
    listTreeById: Map<string, ListCollection>;
    statusOrder: ListItemStatus[];
    statusMeta: Record<ListItemStatus, ListsSplitStatusMeta>;
  },
): BucketEntry[] {
  if (by === "none") return [];

  if (by === "status") {
    return opts.statusOrder.map((st) => ({
      key: `status:${st}`,
      label: opts.statusMeta[st].label,
      status: st,
      color: opts.statusMeta[st].color,
      items: items.filter((i) => i.status === st),
    }));
  }

  if (by === "sublist" && opts.currentList) {
    const baseList = opts.currentList;
    const directItems: ListItem[] = [];
    const childBuckets = new Map<string, ListItem[]>();

    for (const item of items) {
      const branch = getDirectChildBranchId(
        item.listId,
        baseList.id,
        opts.listTreeById,
      );
      if (branch === "__direct__") {
        directItems.push(item);
      } else if (branch) {
        const arr = childBuckets.get(branch) || [];
        arr.push(item);
        childBuckets.set(branch, arr);
      }
    }

    const out: BucketEntry[] = [];
    if (directItems.length > 0 || opts.directSublists.length > 0) {
      out.push({
        key: `sublist:__direct__:${baseList.id}`,
        label: `Direct · ${baseList.title}`,
        listId: baseList.id,
        color: baseList.color || "var(--accent)",
        iconName: baseList.icon,
        items: directItems,
      });
    }
    for (const sub of opts.directSublists) {
      out.push({
        key: `sublist:${sub.id}`,
        label: sub.title,
        listId: sub.id,
        color: sub.color || baseList.color || "var(--accent)",
        iconName: sub.icon,
        items: childBuckets.get(sub.id) || [],
      });
    }
    return out;
  }

  if (by === "date") {
    const map = new Map<string, ListItem[]>();
    for (const item of items) {
      const dayKey = toLocalDateKey(
        item.scheduledAt || item.updatedAt || item.createdAt,
      );
      const arr = map.get(dayKey) || [];
      arr.push(item);
      map.set(dayKey, arr);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dayKey, arr]) => ({
        key: `date:${dayKey}`,
        label: formatCompactDayHeading(dayKey),
        items: arr,
      }));
  }

  // by === "tag"
  const map = new Map<string, ListItem[]>();
  for (const item of items) {
    const primary =
      item.tags && item.tags.length > 0 ? `#${item.tags[0]}` : "Untagged";
    const arr = map.get(primary) || [];
    arr.push(item);
    map.set(primary, arr);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) =>
      a === "Untagged" ? 1 : b === "Untagged" ? -1 : a.localeCompare(b),
    )
    .map(([label, arr]) => ({
      key: `tag:${label}`,
      label,
      tag: label === "Untagged" ? null : label.slice(1),
      items: arr,
    }));
}

const GROUP_OPTIONS: Array<{
  id: ListsGroupBy;
  label: string;
  shortLabel: string;
}> = [
  { id: "status", label: "Status", shortLabel: "Status" },
  { id: "tag", label: "Tag", shortLabel: "Tag" },
  { id: "date", label: "Due / Updated", shortLabel: "Date" },
  { id: "sublist", label: "Sublist", shortLabel: "Sublist" },
  { id: "none", label: "None", shortLabel: "None" },
];

export const ListsSplitWorkspace: React.FC<ListsSplitWorkspaceProps> = ({
  scopeLabel,
  currentList,
  directSublists,
  sublistStatsMap,
  listTreeById,
  items,
  groupBy,
  thenBy,
  includeNested,
  isResourcesScope,
  statusOrder,
  statusMeta,
  draggingItemId,
  activeDragItemIdRef,
  gridClassName,
  onChangeGroupBy,
  onChangeThenBy,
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
}) => {
  const [paneWidth, setPaneWidth] = useState<number>(() => loadSplitWidth());
  const [rightLayout, setRightLayout] = useState<ListsSplitRightLayout>(() =>
    loadRightLayout(),
  );
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true,
  );
  const [isResizing, setIsResizing] = useState(false);
  const [mobilePane, setMobilePane] = useState<"list" | "items">("list");
  const [inlineQuery, setInlineQuery] = useState("");
  const [sublistsCollapsed, setSublistsCollapsed] = useState(false);
  const [selectedPrimaryKey, setSelectedPrimaryKey] = useState<string>("all");
  const [selectedSecondaryKey, setSelectedSecondaryKey] = useState<string | null>(
    null,
  );
  const [collapsedRightGroups, setCollapsedRightGroups] = useState<
    Record<string, boolean>
  >({});
  const [dragHoverTarget, setDragHoverTarget] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddText, setQuickAddText] = useState("");
  const quickAddInputRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Reset local selection when switching lists/scopes
  useEffect(() => {
    setSelectedPrimaryKey("all");
    setSelectedSecondaryKey(null);
    setInlineQuery("");
    setQuickAddOpen(false);
    setQuickAddText("");
  }, [currentList?.id, scopeLabel]);

  // Reset selected secondary bucket when Then By changes
  useEffect(() => {
    setSelectedSecondaryKey(null);
  }, [thenBy, groupBy]);

  useEffect(() => {
    if (!draggingItemId) setDragHoverTarget(null);
  }, [draggingItemId]);

  useEffect(() => {
    if (quickAddOpen) {
      requestAnimationFrame(() => quickAddInputRef.current?.focus());
    }
  }, [quickAddOpen]);

  const handleSetRightLayout = (next: ListsSplitRightLayout) => {
    setRightLayout(next);
    try {
      localStorage.setItem(SPLIT_RIGHT_LAYOUT_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const startResize = (e: React.PointerEvent) => {
    if (!isDesktop) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = paneWidth;
    setIsResizing(true);
    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    let latest = startWidth;
    const onMove = (ev: PointerEvent) => {
      const delta = ev.clientX - startX;
      latest = Math.max(
        MIN_SPLIT_WIDTH,
        Math.min(MAX_SPLIT_WIDTH, Math.round(startWidth + delta)),
      );
      setPaneWidth(latest);
    };
    const onUp = () => {
      setIsResizing(false);
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      try {
        localStorage.setItem(SPLIT_WIDTH_STORAGE_KEY, String(latest));
      } catch {
        // ignore storage errors
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const hasSublists = Boolean(currentList && directSublists.length > 0);
  const canUseSublistGroup = hasSublists && includeNested;

  const availablePrimaryOptions = useMemo(
    () =>
      GROUP_OPTIONS.filter((opt) => {
        if (opt.id === "sublist" && !canUseSublistGroup) return false;
        if (opt.id === "status" && isResourcesScope) return false;
        return true;
      }),
    [canUseSublistGroup, isResourcesScope],
  );

  const availableThenByOptions = useMemo(
    () =>
      GROUP_OPTIONS.filter((opt) => {
        if (opt.id === "none") return true;
        if (opt.id === "sublist" && !canUseSublistGroup) return false;
        if (opt.id === "status" && isResourcesScope) return false;
        if (groupBy !== "none" && opt.id === groupBy && opt.id !== "sublist") {
          return false;
        }
        return true;
      }),
    [canUseSublistGroup, isResourcesScope, groupBy],
  );

  const query = inlineQuery.trim().toLowerCase();

  const filteredSublists = useMemo(() => {
    if (!query) return directSublists;
    return directSublists.filter((s) => s.title.toLowerCase().includes(query));
  }, [directSublists, query]);

  const primaryBuckets = useMemo(() => {
    const raw = buildBuckets(items, groupBy, {
      currentList,
      directSublists,
      listTreeById,
      statusOrder,
      statusMeta,
    });
    if (!query) return raw;
    return raw.filter(
      (b) =>
        b.label.toLowerCase().includes(query) ||
        b.items.some((i) => i.title.toLowerCase().includes(query)),
    );
  }, [
    items,
    groupBy,
    currentList,
    directSublists,
    listTreeById,
    statusOrder,
    statusMeta,
    query,
  ]);

  const activePrimaryBucket = useMemo(() => {
    if (selectedPrimaryKey === "all") return null;
    return primaryBuckets.find((b) => b.key === selectedPrimaryKey) ?? null;
  }, [primaryBuckets, selectedPrimaryKey]);

  const primaryScopedItems = useMemo(() => {
    if (activePrimaryBucket) return activePrimaryBucket.items;
    return items;
  }, [activePrimaryBucket, items]);

  const secondaryBuckets = useMemo(() => {
    if (thenBy === "none") return [];
    const raw = buildBuckets(primaryScopedItems, thenBy, {
      currentList,
      directSublists,
      listTreeById,
      statusOrder,
      statusMeta,
    });
    // Hide empty secondary rows except statuses/sublists when user wants drop targets
    return raw.filter((b) => b.items.length > 0);
  }, [
    primaryScopedItems,
    thenBy,
    currentList,
    directSublists,
    listTreeById,
    statusOrder,
    statusMeta,
  ]);

  const activeSecondaryBucket = useMemo(() => {
    if (!selectedSecondaryKey) return null;
    return secondaryBuckets.find((b) => b.key === selectedSecondaryKey) ?? null;
  }, [secondaryBuckets, selectedSecondaryKey]);

  const rightVisibleItems = useMemo(() => {
    const base = activeSecondaryBucket
      ? activeSecondaryBucket.items
      : primaryScopedItems;
    if (!query) return base;
    return base.filter(
      (i) =>
        i.title.toLowerCase().includes(query) ||
        (i.tags || []).some((t) => t.toLowerCase().includes(query)) ||
        (i.provider || "").toLowerCase().includes(query),
    );
  }, [activeSecondaryBucket, primaryScopedItems, query]);

  const rightDisplayGroups = useMemo(() => {
    if (thenBy !== "none" && !activeSecondaryBucket) {
      const grouped = buildBuckets(rightVisibleItems, thenBy, {
        currentList,
        directSublists,
        listTreeById,
        statusOrder,
        statusMeta,
      }).filter((b) => b.items.length > 0);
      if (grouped.length > 0) return grouped;
    }
    return [
      {
        key: "flat",
        label: "",
        items: rightVisibleItems,
      } as BucketEntry,
    ];
  }, [
    thenBy,
    activeSecondaryBucket,
    rightVisibleItems,
    currentList,
    directSublists,
    listTreeById,
    statusOrder,
    statusMeta,
  ]);

  // Flat navigable row keys for ArrowUp / ArrowDown
  const navigableRows = useMemo(() => {
    const out: Array<{ id: string; primaryKey: string; secondaryKey: string | null }> = [
      { id: "primary:all", primaryKey: "all", secondaryKey: null },
    ];
    if (selectedPrimaryKey === "all" && thenBy !== "none") {
      for (const sb of secondaryBuckets) {
        out.push({
          id: `sec:all:${sb.key}`,
          primaryKey: "all",
          secondaryKey: sb.key,
        });
      }
    }
    for (const pb of primaryBuckets) {
      out.push({
        id: `primary:${pb.key}`,
        primaryKey: pb.key,
        secondaryKey: null,
      });
      if (selectedPrimaryKey === pb.key && thenBy !== "none") {
        for (const sb of secondaryBuckets) {
          out.push({
            id: `sec:${pb.key}:${sb.key}`,
            primaryKey: pb.key,
            secondaryKey: sb.key,
          });
        }
      }
    }
    return out;
  }, [primaryBuckets, secondaryBuckets, selectedPrimaryKey, thenBy]);

  const handleLeftPaneKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    if (navigableRows.length === 0) return;

    e.preventDefault();
    const currentIdx = navigableRows.findIndex(
      (r) =>
        r.primaryKey === selectedPrimaryKey &&
        r.secondaryKey === selectedSecondaryKey,
    );
    const nextIdx =
      e.key === "ArrowDown"
        ? currentIdx < 0
          ? 0
          : Math.min(navigableRows.length - 1, currentIdx + 1)
        : currentIdx <= 0
          ? 0
          : currentIdx - 1;
    const target = navigableRows[nextIdx];
    if (!target) return;
    setSelectedPrimaryKey(target.primaryKey);
    setSelectedSecondaryKey(target.secondaryKey);
    rowRefs.current[target.id]?.scrollIntoView({ block: "nearest" });
  };

  const getDraggedItemId = (e: React.DragEvent): string | null => {
    return (
      e.dataTransfer.getData(LIST_ITEM_MIME) ||
      activeDragItemIdRef.current ||
      draggingItemId ||
      null
    );
  };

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
    if (activePrimaryBucket?.listId) hints.listId = activePrimaryBucket.listId;
    if (activePrimaryBucket?.status) hints.status = activePrimaryBucket.status;
    if (activePrimaryBucket?.tag) hints.tag = activePrimaryBucket.tag;
    if (activePrimaryBucket?.key.startsWith("date:")) {
      hints.dateKey = activePrimaryBucket.key.slice("date:".length);
    }
    if (activeSecondaryBucket?.listId) hints.listId = activeSecondaryBucket.listId;
    if (activeSecondaryBucket?.status) hints.status = activeSecondaryBucket.status;
    if (activeSecondaryBucket?.tag) hints.tag = activeSecondaryBucket.tag;
    if (activeSecondaryBucket?.key.startsWith("date:")) {
      hints.dateKey = activeSecondaryBucket.key.slice("date:".length);
    }
    onQuickAddItem(trimmed, hints);
    setQuickAddText("");
    setQuickAddOpen(false);
  };

  const renderThenByExpansion = (parentPrimaryKey: string) => (
    <div
      className="ml-3 pl-2.5 my-1 border-l space-y-1.5"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div className="space-y-1 pr-1.5">
        <div
          className="text-[10px] font-semibold uppercase tracking-[0.06em] px-1.5 pt-0.5"
          style={{ color: "var(--text-muted)" }}
        >
          Then By
        </div>
        <div className="flex flex-wrap gap-1 px-1">
          {availableThenByOptions.map((opt) => {
            const active = thenBy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeThenBy(opt.id);
                  setSelectedSecondaryKey(null);
                }}
                aria-pressed={active}
                className="h-6 px-2 rounded-md border text-[10.5px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: active
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: active ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                {opt.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {thenBy !== "none" && secondaryBuckets.length > 0 && (
        <div className="space-y-0.5 pr-1 pb-0.5">
          {secondaryBuckets.map((sb) => {
            const isSubSelected = selectedSecondaryKey === sb.key;
            const rowKey = `sec:${parentPrimaryKey}:${sb.key}`;
            const isDropTarget = dragHoverTarget === `drop:${sb.key}`;
            const canDrop =
              Boolean(sb.listId) ||
              Boolean(sb.status) ||
              sb.tag !== undefined;
            const StatusIcon = sb.status ? statusMeta[sb.status].icon : null;
            return (
              <button
                key={sb.key}
                ref={(el) => {
                  rowRefs.current[rowKey] = el;
                }}
                type="button"
                onClick={() => {
                  setSelectedSecondaryKey((prev) =>
                    prev === sb.key ? null : sb.key,
                  );
                  if (!isDesktop) setMobilePane("items");
                }}
                onDragOver={
                  canDrop
                    ? (e) => {
                        if (!hasListItemMime(e)) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        setDragHoverTarget(`drop:${sb.key}`);
                      }
                    : undefined
                }
                onDragLeave={
                  canDrop
                    ? () =>
                        setDragHoverTarget((prev) =>
                          prev === `drop:${sb.key}` ? null : prev,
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
                        if (sb.listId) onDropItemOnSublist(itemId, sb.listId);
                        else if (sb.status) onDropItemOnStatus(itemId, sb.status);
                        else if (sb.tag !== undefined) {
                          onDropItemOnTag(itemId, sb.tag);
                        }
                      }
                    : undefined
                }
                className={`w-full px-2 py-1 rounded-lg flex items-center justify-between gap-2 text-left text-[11.5px] cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] ${
                  isDropTarget ? "ring-2 ring-[var(--accent)]" : ""
                }`}
                style={{
                  backgroundColor: isDropTarget
                    ? "var(--accent-soft)"
                    : isSubSelected
                      ? "var(--accent-soft)"
                      : "transparent",
                  color: isSubSelected
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  {StatusIcon ? (
                    <StatusIcon
                      className="w-3 h-3 shrink-0"
                      style={{ color: sb.color }}
                    />
                  ) : sb.listId ? (
                    <DynamicIcon
                      name={sb.iconName || "ListChecks"}
                      className="w-3 h-3 shrink-0"
                      style={{ color: sb.color }}
                    />
                  ) : sb.tag !== undefined ? (
                    <Hash
                      className="w-3 h-3 shrink-0 opacity-70"
                      style={{ color: "var(--text-muted)" }}
                    />
                  ) : (
                    <Calendar
                      className="w-3 h-3 shrink-0 opacity-70"
                      style={{ color: "var(--text-muted)" }}
                    />
                  )}
                  <span className="truncate">{sb.label}</span>
                </span>
                <span
                  className="text-[10.5px] font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {sb.items.length}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const rightHeaderLabel = activeSecondaryBucket
    ? `${activePrimaryBucket ? activePrimaryBucket.label : "All Items"} → ${activeSecondaryBucket.label}`
    : activePrimaryBucket
      ? activePrimaryBucket.label
      : "All Items";

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden p-2.5 sm:p-4">
      <div
        className="flex-1 min-h-0 rounded-xl border overflow-hidden flex flex-col md:flex-row"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: isResizing ? "var(--accent)" : "var(--border-subtle)",
        }}
      >
        {/* Left Navigator Pane */}
        <div
          tabIndex={-1}
          onKeyDown={handleLeftPaneKeyDown}
          className={`${
            mobilePane === "list" ? "flex" : "hidden"
          } md:flex w-full shrink-0 flex-1 md:flex-none min-h-0 flex-col md:border-r focus:outline-none relative`}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            width: isDesktop ? `${paneWidth}px` : undefined,
          }}
        >
          {/* Sticky Left Header: Inline Search + Quick Add + Direct/All + Group By */}
          <div
            className="sticky top-0 z-20 shrink-0 px-2.5 py-2 border-b space-y-2"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-1.5">
              <div
                className="flex-1 min-w-0 h-8 px-2 rounded-lg border flex items-center gap-1.5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Search
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
                <input
                  type="text"
                  value={inlineQuery}
                  onChange={(e) => setInlineQuery(e.target.value)}
                  placeholder="Filter groups & items…"
                  aria-label="Filter groups and items"
                  className="flex-1 min-w-0 bg-transparent text-xs focus:outline-none"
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
              <button
                type="button"
                onClick={() => setQuickAddOpen((v) => !v)}
                title="Quick add item"
                aria-label="Quick add item"
                className="w-8 h-8 rounded-lg border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: quickAddOpen
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: quickAddOpen
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: quickAddOpen
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <Plus className="w-4 h-4" />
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
                  placeholder={`Add to ${rightHeaderLabel}…`}
                  className="flex-1 min-w-0 h-7 px-2 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-strong)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="submit"
                  className="h-7 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Add
                </button>
              </form>
            )}

            {/* Direct vs All Nested + Group By Switcher */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {hasSublists && (
                <div
                  className="inline-grid grid-cols-2 p-0.5 rounded-lg border shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                  role="group"
                  aria-label="Nested sublist scope"
                >
                  <button
                    type="button"
                    onClick={() => onToggleIncludeNested(false)}
                    aria-pressed={!includeNested}
                    className="h-5 px-1.5 rounded text-[10px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: !includeNested
                        ? "var(--accent-soft)"
                        : "transparent",
                      color: !includeNested
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                  >
                    Direct
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleIncludeNested(true)}
                    aria-pressed={includeNested}
                    className="h-5 px-1.5 rounded text-[10px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: includeNested
                        ? "var(--accent-soft)"
                        : "transparent",
                      color: includeNested
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                  >
                    All
                  </button>
                </div>
              )}

              <div className="flex-1 min-w-0 flex items-center gap-0.5 overflow-x-auto no-scrollbar">
                {availablePrimaryOptions.map((opt) => {
                  const active = groupBy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onChangeGroupBy(opt.id);
                        setSelectedPrimaryKey("all");
                        setSelectedSecondaryKey(null);
                      }}
                      aria-pressed={active}
                      className="h-6 px-2 rounded-md text-[10.5px] font-medium shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "transparent",
                        color: active ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      {opt.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            {/* Collapsible Sublists Section (click navigates to full sublist view) */}
            {hasSublists && (
              <div
                className="border-b"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="px-3 py-1.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSublistsCollapsed((v) => !v)}
                    aria-expanded={!sublistsCollapsed}
                    className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] cursor-pointer hover:text-[var(--text-primary)]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {sublistsCollapsed ? (
                      <ChevronRight className="w-3 h-3" />
                    ) : (
                      <ChevronDown className="w-3 h-3" />
                    )}
                    <span>Sublists</span>
                    <span className="font-mono tabular-nums opacity-75">
                      {filteredSublists.length}
                    </span>
                  </button>
                  {onCreateSublist && (
                    <button
                      type="button"
                      onClick={onCreateSublist}
                      title="New sublist"
                      aria-label="New sublist"
                      className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <FolderPlus className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {!sublistsCollapsed && filteredSublists.length > 0 && (
                  <div className="px-1.5 pb-1.5 space-y-0.5">
                    {filteredSublists.map((sub) => {
                      const stats = sublistStatsMap.get(sub.id);
                      const isDropTarget = dragHoverTarget === `sublist:${sub.id}`;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => onNavigateToSublist(sub.id)}
                          onDragOver={(e) => {
                            if (!hasListItemMime(e)) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            setDragHoverTarget(`sublist:${sub.id}`);
                          }}
                          onDragLeave={() =>
                            setDragHoverTarget((prev) =>
                              prev === `sublist:${sub.id}` ? null : prev,
                            )
                          }
                          onDrop={(e) => {
                            const itemId = getDraggedItemId(e);
                            setDragHoverTarget(null);
                            onClearDragStates();
                            if (!itemId) return;
                            e.preventDefault();
                            onDropItemOnSublist(itemId, sub.id);
                          }}
                          className={`w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                            isDropTarget ? "ring-2 ring-[var(--accent)]" : ""
                          }`}
                          style={{
                            backgroundColor: isDropTarget
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <span className="flex items-center gap-2 min-w-0 flex-1">
                            <DynamicIcon
                              name={sub.icon || "ListChecks"}
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: sub.color || "var(--accent)" }}
                            />
                            <span
                              className="text-xs font-medium truncate"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {sub.title}
                            </span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            <span
                              className="text-[10.5px] font-mono tabular-nums"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {stats?.totalItems ?? 0}
                            </span>
                            <ChevronRight
                              className="w-3 h-3 opacity-45"
                              style={{ color: "var(--text-muted)" }}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Groups Section */}
            <div className="p-1.5 space-y-0.5">
              {/* All Items row */}
              <div>
                <button
                  ref={(el) => {
                    rowRefs.current["primary:all"] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setSelectedPrimaryKey("all");
                    setSelectedSecondaryKey(null);
                    if (!isDesktop && thenBy === "none") setMobilePane("items");
                  }}
                  className="group relative w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    backgroundColor:
                      selectedPrimaryKey === "all" && !selectedSecondaryKey
                        ? "var(--accent-soft)"
                        : "transparent",
                    color:
                      selectedPrimaryKey === "all" && !selectedSecondaryKey
                        ? "var(--accent)"
                        : "var(--text-primary)",
                  }}
                >
                  {selectedPrimaryKey === "all" && !selectedSecondaryKey && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  )}
                  <span className="flex items-center gap-2 min-w-0">
                    <Layers className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span className="text-xs font-semibold truncate">
                      All Items
                    </span>
                  </span>
                  <span
                    className="text-[11px] font-mono tabular-nums shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {items.length}
                  </span>
                </button>
                {selectedPrimaryKey === "all" && renderThenByExpansion("all")}
              </div>

              {/* First-tier Group By buckets */}
              {groupBy !== "none" && (
                <div className="pt-1 space-y-0.5">
                  <div
                    className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {GROUP_OPTIONS.find((g) => g.id === groupBy)?.label ||
                      "Groups"}
                  </div>

                  {primaryBuckets.length === 0 ? (
                    <div
                      className="px-3 py-4 text-center text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No matching groups.
                    </div>
                  ) : (
                    primaryBuckets.map((bucket) => {
                      const isSelected = selectedPrimaryKey === bucket.key;
                      const isDropTarget =
                        dragHoverTarget === `bucket:${bucket.key}`;
                      const canDrop =
                        Boolean(bucket.listId) ||
                        Boolean(bucket.status) ||
                        bucket.tag !== undefined;
                      const StatusIcon = bucket.status
                        ? statusMeta[bucket.status].icon
                        : null;

                      return (
                        <div key={bucket.key}>
                          <button
                            ref={(el) => {
                              rowRefs.current[`primary:${bucket.key}`] = el;
                            }}
                            type="button"
                            onClick={() => {
                              setSelectedPrimaryKey(bucket.key);
                              setSelectedSecondaryKey(null);
                              if (!isDesktop && thenBy === "none") {
                                setMobilePane("items");
                              }
                            }}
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
                                      prev === `bucket:${bucket.key}`
                                        ? null
                                        : prev,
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
                            className={`group relative w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] ${
                              isDropTarget ? "ring-2 ring-[var(--accent)]" : ""
                            }`}
                            style={{
                              backgroundColor: isDropTarget
                                ? "var(--accent-soft)"
                                : isSelected && !selectedSecondaryKey
                                  ? "var(--accent-soft)"
                                  : isSelected
                                    ? "var(--bg-surface-subtle)"
                                    : "transparent",
                              color: isSelected
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            {isSelected && !selectedSecondaryKey && (
                              <span
                                aria-hidden="true"
                                className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                                style={{ backgroundColor: "var(--accent)" }}
                              />
                            )}
                            <span className="flex items-center gap-2 min-w-0">
                              {StatusIcon ? (
                                <StatusIcon
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: bucket.color }}
                                />
                              ) : bucket.listId ? (
                                <DynamicIcon
                                  name={bucket.iconName || "ListChecks"}
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: bucket.color }}
                                />
                              ) : bucket.tag !== undefined ? (
                                <Tag
                                  className="w-3.5 h-3.5 shrink-0 opacity-75"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              ) : (
                                <Calendar
                                  className="w-3.5 h-3.5 shrink-0 opacity-75"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              )}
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

                          {isSelected && renderThenByExpansion(bucket.key)}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Desktop horizontal resize handle */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize 2-pane divider"
            title="Drag to resize · Double-click to reset"
            onPointerDown={startResize}
            onDoubleClick={() => {
              setPaneWidth(DEFAULT_SPLIT_WIDTH);
              try {
                localStorage.setItem(
                  SPLIT_WIDTH_STORAGE_KEY,
                  String(DEFAULT_SPLIT_WIDTH),
                );
              } catch {
                // ignore storage errors
              }
            }}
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

        {/* Right Items Pane */}
        <div
          className={`${
            mobilePane === "items" ? "flex" : "hidden"
          } md:flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden`}
          style={{ backgroundColor: "var(--bg-canvas)" }}
        >
          {/* Sticky Right Pane Header */}
          <div
            className="shrink-0 px-3 sm:px-4 py-2 border-b flex items-center justify-between gap-2"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobilePane("list")}
                className="md:hidden h-7 px-2 -ml-1 rounded-lg inline-flex items-center gap-1 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
                style={{ color: "var(--text-primary)" }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{scopeLabel}</span>
              </button>
              <h3
                className="text-xs sm:text-[13px] font-semibold truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {rightHeaderLabel}
              </h3>
              <span
                className="text-[11px] font-mono tabular-nums shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                {rightVisibleItems.length}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Grid | Table Toggle */}
              <div
                className="inline-grid grid-cols-2 p-0.5 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
                role="group"
                aria-label="Right pane item layout"
              >
                <button
                  type="button"
                  onClick={() => handleSetRightLayout("grid")}
                  aria-pressed={rightLayout === "grid"}
                  title="Grid view"
                  aria-label="Grid view"
                  className="h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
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
                  onClick={() => handleSetRightLayout("table")}
                  aria-pressed={rightLayout === "table"}
                  title="Table view"
                  aria-label="Table view"
                  className="h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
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

          {/* Scrollable Right Pane Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-4">
            {rightVisibleItems.length === 0 ? (
              <div
                className="rounded-xl border border-dashed py-12 px-4 text-center space-y-2"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <ListIcon className="w-5 h-5 mx-auto opacity-45" />
                <p className="text-xs">
                  {query
                    ? "No items match your filter."
                    : "No items in this group yet. Drag an item onto this row or add one."}
                </p>
                {!query && (
                  <button
                    type="button"
                    onClick={() => setQuickAddOpen(true)}
                    className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Item</span>
                  </button>
                )}
              </div>
            ) : (
              rightDisplayGroups.map((grp) => {
                const isGrouped = Boolean(grp.label);
                const isCollapsed =
                  isGrouped && Boolean(collapsedRightGroups[grp.key]);
                return (
                  <div key={grp.key} className="space-y-2">
                    {isGrouped && (
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedRightGroups((prev) => ({
                            ...prev,
                            [grp.key]: !prev[grp.key],
                          }))
                        }
                        aria-expanded={!isCollapsed}
                        className="w-full flex items-center justify-between gap-2 px-1 py-1 text-left cursor-pointer hover:text-[var(--text-primary)]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em]">
                          {isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                          <span>{grp.label}</span>
                        </span>
                        <span className="text-[11px] font-mono tabular-nums">
                          {grp.items.length}
                        </span>
                      </button>
                    )}

                    {!isCollapsed &&
                      (rightLayout === "grid" ? (
                        <div className={gridClassName}>
                          {grp.items.map(renderCard)}
                        </div>
                      ) : (
                        <div
                          className="rounded-lg border overflow-hidden"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          {renderTableHeader?.(`split:${grp.key}`)}
                          <div className="divide-y divide-[var(--border-subtle)]">
                            {grp.items.map(renderTableRow)}
                          </div>
                        </div>
                      ))}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
