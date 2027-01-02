import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  FoldVertical,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Hash,
  Home,
  Layers,
  LayoutGrid,
  List as ListIcon,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  SquareArrowOutUpRight,
  Table2,
  Tag,
  Trash2,
  UnfoldVertical,
  UserRound,
  X,
} from "lucide-react";
import type {
  ListCollection,
  ListItem,
  ListItemBodyRecord,
  ListItemStatus,
  ListsScopeGroupPrefs,
} from "../../types";
import type { ListsGroupBy } from "./ListsModals";
import {
  getDirectChildBranchId,
  wouldCreateListCycle,
} from "../../lib/listTree";
import {
  applyCustomGroupOrder,
  getCollapsedGroupSet,
  getHiddenGroupSet,
  getSavedGroupOrder,
  isGroupOrderKind,
} from "../../lib/listGroupOrder";
import {
  getListItemPlatform,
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
import {
  LISTS_SPLIT_NAV_MEMORY_KEY,
  type ListsSplitNavSnapshot,
  loadSplitNavSnapshot,
  resolveValidAncestorId,
  saveSplitNavSnapshot,
} from "../../utils/splitNavMemory";
import {
  SplitSidebarContextMenu,
  type SplitSidebarContextMenuItem,
} from "../workspace/SplitSidebarContextMenu";

export type ListsSplitLens =
  | "auto"
  | "status"
  | "tags_topics"
  | "provider"
  | "date";

export type ListsSplitDensity = "default" | "compact";
export type ListsSplitRightLayout = "grid" | "table";
export type ListsSplitRightGroupBy =
  | "auto"
  | "none"
  | "status"
  | "sublist"
  | "tags_topics"
  | "provider"
  | "platform"
  | "date";
export type ListsSplitSublistGroupDepth = "path" | "branch";

const SPLIT_WIDTH_STORAGE_KEY = "kanso_lists_split_pane_width_v2";
const SPLIT_DENSITY_STORAGE_KEY = "kanso_lists_split_pane_density_v2";
const SPLIT_LENS_STORAGE_KEY = "kanso_lists_split_lens_v2";
const SPLIT_RIGHT_LAYOUT_KEY = "kanso_lists_split_right_layout_v2";
const SPLIT_RIGHT_GROUP_KEY = "kanso_lists_split_right_group_v1";
const SPLIT_RIGHT_SUBLIST_DEPTH_KEY =
  "kanso_lists_split_right_sublist_depth_v1";

const DEFAULT_SPLIT_WIDTH = 288;
const MIN_SPLIT_WIDTH = 236;
const MAX_SPLIT_WIDTH = 520;
const LIST_ITEM_MIME = "application/x-kanso-list-item-id";
const LIST_ITEMS_MIME = "application/x-kanso-list-item-ids";
const LIST_TAB_MIME = "application/x-kanso-list-tab-id";

const LENS_OPTIONS: ReadonlyArray<{
  id: ListsSplitLens;
  label: string;
  hint: string;
}> = [
  { id: "auto", label: "Auto (Sublists)", hint: "Nested sublists tree" },
  { id: "status", label: "Status", hint: "Inbox, Active, Done" },
  { id: "tags_topics", label: "Tags & Topics", hint: "Group by Tag or Topic" },
  { id: "provider", label: "Provider / Author", hint: "Source or Creator" },
  { id: "date", label: "Date", hint: "Updated or Added" },
];

const RIGHT_GROUP_OPTIONS: ReadonlyArray<{
  id: ListsSplitRightGroupBy;
  label: string;
}> = [
  { id: "auto", label: "Smart Auto" },
  { id: "none", label: "No Grouping" },
  { id: "status", label: "Status" },
  { id: "sublist", label: "Sublist" },
  { id: "tags_topics", label: "Tags & Topics" },
  { id: "provider", label: "Provider" },
  { id: "platform", label: "Platform" },
  { id: "date", label: "Date" },
];

const RIGHT_THEN_BY_OPTIONS: ReadonlyArray<{
  id: ListsGroupBy;
  label: string;
}> = [
  { id: "none", label: "None" },
  { id: "status", label: "Status" },
  { id: "sublist", label: "Sublist" },
  { id: "tag", label: "Tag" },
  { id: "topic", label: "Topic" },
  { id: "provider", label: "Provider" },
  { id: "platform", label: "Platform" },
  { id: "date", label: "Date" },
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

function loadRightGroupBy(): ListsSplitRightGroupBy {
  if (typeof localStorage === "undefined") return "auto";
  try {
    const raw = localStorage.getItem(SPLIT_RIGHT_GROUP_KEY);
    if (
      raw === "auto" ||
      raw === "none" ||
      raw === "status" ||
      raw === "sublist" ||
      raw === "tags_topics" ||
      raw === "provider" ||
      raw === "platform" ||
      raw === "date"
    ) {
      return raw;
    }
    return "auto";
  } catch {
    return "auto";
  }
}

function loadRightSublistDepth(): ListsSplitSublistGroupDepth {
  if (typeof localStorage === "undefined") return "path";
  try {
    return localStorage.getItem(SPLIT_RIGHT_SUBLIST_DEPTH_KEY) === "branch"
      ? "branch"
      : "path";
  } catch {
    return "path";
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
}

type LeftNavRow =
  | { kind: "root"; key: "scope:root"; label: string; count: number }
  | {
      kind: "sublist";
      key: string;
      list: ListCollection;
      depth: number;
      hasChildren: boolean;
      isExpanded: boolean;
      count: number;
    }
  | { kind: "bucket"; key: string; bucket: SplitBucket };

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
  allSubtreeItems?: ListItem[];
  listItemBodiesMap?: Map<string, ListItemBodyRecord>;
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
  groupPrefs?: ListsScopeGroupPrefs;
  onChangeGroupBy: (next: ListsGroupBy) => void;
  onChangeThenBy: (next: ListsGroupBy) => void;
  onToggleIncludeNested: (next: boolean) => void;
  onNavigateToSublist: (listId: string) => void;
  onOpenSublistInTab?: (listId: string) => void;
  onCreateSublist?: () => void;
  onCreateSublistFor?: (parent: ListCollection) => void;
  onEditSublist?: (sub: ListCollection) => void;
  onDeleteSublist?: (sub: ListCollection) => void;
  onReorderList?: (
    draggedId: string,
    targetId: string,
    position: "before" | "after" | "inside",
  ) => void;
  onOpenItemInTab?: (itemId: string) => void;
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
  onDropItemsOnSublist?: (
    itemIds: string[],
    targetListId: string,
    groupItemIds?: string[],
  ) => void;
  onDropItemsOnStatus?: (
    itemIds: string[],
    status: ListItemStatus,
    groupItemIds?: string[],
  ) => void;
  onDropItemsOnTag?: (
    itemIds: string[],
    tag: string | null,
    groupItemIds?: string[],
  ) => void;
  onDropItemsOnDate?: (
    itemIds: string[],
    dateBucketOrKey: string,
    groupItemIds?: string[],
  ) => void;
  onDropItemsOnProvider?: (
    itemIds: string[],
    provider: string | null,
    groupItemIds?: string[],
  ) => void;
  onRightItemOrderChange?: (itemIds: string[]) => void;
  onClearDragStates: () => void;
  useInlineEditor?: boolean;
  renderCard: (item: ListItem) => React.ReactNode;
  renderTableRow: (item: ListItem) => React.ReactNode;
  renderTableHeader?: (tableKey: string) => React.ReactNode;
  renderSublistsShelfForParent?: (
    parentList: ListCollection,
    onSelectSublist: (sub: ListCollection, opts?: { newTab?: boolean }) => void,
  ) => React.ReactNode;
  renderItemEditor?: (
    item: ListItem,
    controls: { onCloseEditor: () => void; breadcrumbBar?: React.ReactNode },
  ) => React.ReactNode;
}

export const ListsSplitWorkspace: React.FC<ListsSplitWorkspaceProps> = ({
  scopeLabel,
  currentList,
  directSublists,
  sublistStatsMap,
  listTreeById,
  listTreeChildrenMap,
  items,
  allSubtreeItems,
  listItemBodiesMap,
  thenBy,
  includeNested,
  isResourcesScope,
  statusOrder,
  statusMeta,
  draggingItemId,
  activeDragItemIdRef,
  gridClassName,
  groupPrefs,
  onChangeThenBy,
  onToggleIncludeNested,
  onNavigateToSublist,
  onOpenSublistInTab,
  onCreateSublist,
  onCreateSublistFor,
  onEditSublist,
  onDeleteSublist,
  onReorderList,
  onOpenItemInTab,
  onQuickAddItem,
  onDropItemOnSublist,
  onDropItemOnStatus,
  onDropItemOnTag,
  onDropItemsOnSublist,
  onDropItemsOnStatus,
  onDropItemsOnTag,
  onDropItemsOnDate,
  onDropItemsOnProvider,
  onRightItemOrderChange,
  onClearDragStates,
  useInlineEditor = false,
  renderCard,
  renderTableRow,
  renderTableHeader,
  renderSublistsShelfForParent,
  renderItemEditor,
}) => {
  const splitScopeKey = currentList?.id
    ? `list:${currentList.id}`
    : `sv:${scopeLabel}`;
  const initialSnapshotRef = useRef<ListsSplitNavSnapshot | null | undefined>(
    undefined,
  );
  if (initialSnapshotRef.current === undefined) {
    initialSnapshotRef.current = loadSplitNavSnapshot<ListsSplitNavSnapshot>(
      LISTS_SPLIT_NAV_MEMORY_KEY,
      splitScopeKey,
    );
  }
  const initSnap = initialSnapshotRef.current;

  const [paneWidth, setPaneWidth] = useState<number>(() =>
    loadNumber(
      SPLIT_WIDTH_STORAGE_KEY,
      DEFAULT_SPLIT_WIDTH,
      MIN_SPLIT_WIDTH,
      MAX_SPLIT_WIDTH,
    ),
  );
  const [density, setDensity] = useState<ListsSplitDensity>(loadDensity);
  const [lens, setLens] = useState<ListsSplitLens>(() => {
    const saved = initSnap?.lens;
    if (
      saved === "auto" ||
      saved === "status" ||
      saved === "tags_topics" ||
      saved === "provider" ||
      saved === "date"
    ) {
      return saved;
    }
    return loadLens();
  });
  const [rightLayout, setRightLayout] = useState<ListsSplitRightLayout>(() => {
    const saved = initSnap?.rightLayout;
    return saved === "grid" || saved === "table" ? saved : loadRightLayout();
  });
  const [rightGroupBy, setRightGroupBy] = useState<ListsSplitRightGroupBy>(
    () => {
      const saved = initSnap?.rightGroupBy;
      if (
        saved === "auto" ||
        saved === "none" ||
        saved === "status" ||
        saved === "sublist" ||
        saved === "tags_topics" ||
        saved === "provider" ||
        saved === "platform" ||
        saved === "date"
      ) {
        return saved;
      }
      return loadRightGroupBy();
    },
  );
  const [sublistGroupDepth, setSublistGroupDepth] =
    useState<ListsSplitSublistGroupDepth>(() => {
      const saved = initSnap?.sublistGroupDepth;
      return saved === "path" || saved === "branch"
        ? saved
        : loadRightSublistDepth();
    });
  const [lensMenuOpen, setLensMenuOpen] = useState(false);
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);
  const [inlineQuery, setInlineQuery] = useState("");
  const [rightQuery, setRightQuery] = useState("");
  const [expandedSublistIds, setExpandedSublistIds] = useState<
    Record<string, boolean>
  >(() =>
    initSnap?.expandedSublistIds &&
    typeof initSnap.expandedSublistIds === "object"
      ? initSnap.expandedSublistIds
      : {},
  );
  const [collapsedRightSections, setCollapsedRightSections] = useState<
    Record<string, boolean>
  >({});
  const [drillSublistId, setDrillSublistId] = useState<string | null>(() =>
    resolveValidAncestorId(
      initSnap?.drillSublistId,
      listTreeById,
      currentList?.id ?? null,
    ),
  );
  const [previewBucketKey, setPreviewBucketKey] = useState<string | null>(
    () => {
      const raw = initSnap?.previewBucketKey ?? null;
      if (!raw) return null;
      if (raw.startsWith("sublist:")) {
        const sid = raw.slice("sublist:".length);
        const valid = resolveValidAncestorId(
          sid,
          listTreeById,
          currentList?.id ?? null,
        );
        return valid ? `sublist:${valid}` : null;
      }
      return raw;
    },
  );
  const [inlineEditorItemId, setInlineEditorItemId] = useState<string | null>(
    () => {
      if (!useInlineEditor) return null;
      const iid = initSnap?.inlineEditorItemId ?? null;
      if (!iid) return null;
      return items.some((i) => i.id === iid) ? iid : null;
    },
  );
  const [focusedRowKey, setFocusedRowKey] = useState<string | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [mobilePane, setMobilePane] = useState<"rail" | "overview" | "editor">(
    () => (useInlineEditor && initSnap?.inlineEditorItemId ? "editor" : "rail"),
  );
  const [dragHoverTarget, setDragHoverTarget] = useState<string | null>(null);
  const [rightDropHoverKey, setRightDropHoverKey] = useState<string | null>(
    null,
  );
  const dragSublistIdRef = useRef<string | null>(null);
  const [draggingSublistId, setDraggingSublistId] = useState<string | null>(
    null,
  );
  const [sublistRowDropTarget, setSublistRowDropTarget] = useState<{
    listId: string;
    position: "before" | "after" | "inside";
  } | null>(null);
  const rightScrollContainerRef = useRef<HTMLDivElement | null>(null);

  const computeSublistRowDropPosition = (
    e: React.DragEvent<HTMLDivElement>,
    draggedId: string | null,
    targetList: ListCollection,
  ): "before" | "after" | "inside" | null => {
    if (!draggedId || draggedId === targetList.id) return null;
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = e.clientY - rect.top;
    const rawPos: "before" | "after" | "inside" =
      relY < rect.height * 0.28
        ? "before"
        : relY > rect.height * 0.72
          ? "after"
          : "inside";
    const candidateParentId =
      rawPos === "inside" ? targetList.id : (targetList.parentId ?? null);
    if (wouldCreateListCycle(draggedId, candidateParentId, listTreeById)) {
      return null;
    }
    return rawPos;
  };

  useEffect(() => {
    const clearHover = () => {
      setDragHoverTarget(null);
      setRightDropHoverKey(null);
      dragSublistIdRef.current = null;
      setDraggingSublistId(null);
      setSublistRowDropTarget(null);
    };
    window.addEventListener("dragend", clearHover);
    window.addEventListener("drop", clearHover);
    return () => {
      window.removeEventListener("dragend", clearHover);
      window.removeEventListener("drop", clearHover);
    };
  }, []);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddText, setQuickAddText] = useState("");
  const [addingSectionKey, setAddingSectionKey] = useState<string | null>(null);
  const [addingSectionText, setAddingSectionText] = useState("");
  const [rowContextMenu, setRowContextMenu] = useState<
    | { kind: "root"; x: number; y: number }
    | {
        kind: "sublist";
        sub: ListCollection;
        hasChildren: boolean;
        isExpanded: boolean;
        x: number;
        y: number;
      }
    | { kind: "bucket"; bucket: SplitBucket; x: number; y: number }
    | null
  >(null);

  const prevScopeKeyRef = useRef<string>(splitScopeKey);
  const prevLensRef = useRef<ListsSplitLens>(lens);
  const lensRef = useRef<HTMLDivElement | null>(null);
  const groupMenuRef = useRef<HTMLDivElement | null>(null);
  const quickAddInputRef = useRef<HTMLInputElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLElement | null>>({});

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
    try {
      localStorage.setItem(SPLIT_RIGHT_GROUP_KEY, rightGroupBy);
    } catch {
      // ignore
    }
  }, [rightGroupBy]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_RIGHT_SUBLIST_DEPTH_KEY, sublistGroupDepth);
    } catch {
      // ignore
    }
  }, [sublistGroupDepth]);

  // Reset preview/editor to root on explicit top-level sidebar scope switch
  // while preserving restored state on initial mount (tab return, reload, view switch).
  useEffect(() => {
    if (prevScopeKeyRef.current === splitScopeKey) return;
    prevScopeKeyRef.current = splitScopeKey;
    const saved = loadSplitNavSnapshot<ListsSplitNavSnapshot>(
      LISTS_SPLIT_NAV_MEMORY_KEY,
      splitScopeKey,
    );
    const nextLens: ListsSplitLens =
      saved?.lens === "auto" ||
      saved?.lens === "status" ||
      saved?.lens === "tags_topics" ||
      saved?.lens === "provider" ||
      saved?.lens === "date"
        ? saved.lens
        : loadLens();
    prevLensRef.current = nextLens;
    setLens(nextLens);
    if (saved?.rightLayout === "grid" || saved?.rightLayout === "table") {
      setRightLayout(saved.rightLayout);
    }
    if (
      saved?.rightGroupBy === "auto" ||
      saved?.rightGroupBy === "none" ||
      saved?.rightGroupBy === "status" ||
      saved?.rightGroupBy === "sublist" ||
      saved?.rightGroupBy === "tags_topics" ||
      saved?.rightGroupBy === "provider" ||
      saved?.rightGroupBy === "platform" ||
      saved?.rightGroupBy === "date"
    ) {
      setRightGroupBy(saved.rightGroupBy);
    }
    if (
      saved?.sublistGroupDepth === "path" ||
      saved?.sublistGroupDepth === "branch"
    ) {
      setSublistGroupDepth(saved.sublistGroupDepth);
    }
    setExpandedSublistIds(
      saved?.expandedSublistIds &&
        typeof saved.expandedSublistIds === "object"
        ? saved.expandedSublistIds
        : {},
    );
    setDrillSublistId(null);
    setPreviewBucketKey(null);
    setInlineEditorItemId(null);
    setFocusedRowKey(null);
    setMobilePane("rail");
  }, [splitScopeKey]);

  // Clear preview/editor only when user actually changes lens (not on mount)
  useEffect(() => {
    if (prevLensRef.current === lens) return;
    prevLensRef.current = lens;
    setPreviewBucketKey(null);
    setInlineEditorItemId(null);
  }, [lens]);

  // Persist current scope's Split navigation state device-locally
  useEffect(() => {
    saveSplitNavSnapshot<ListsSplitNavSnapshot>(
      LISTS_SPLIT_NAV_MEMORY_KEY,
      splitScopeKey,
      {
        drillSublistId,
        previewBucketKey,
        inlineEditorItemId,
        expandedSublistIds,
        lens,
        rightLayout,
        rightGroupBy,
        sublistGroupDepth,
      },
    );
  }, [
    splitScopeKey,
    drillSublistId,
    previewBucketKey,
    inlineEditorItemId,
    expandedSublistIds,
    lens,
    rightLayout,
    rightGroupBy,
    sublistGroupDepth,
  ]);

  useEffect(() => {
    if (!lensMenuOpen && !groupMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (lensMenuOpen && lensRef.current && !lensRef.current.contains(target)) {
        setLensMenuOpen(false);
      }
      if (
        groupMenuOpen &&
        groupMenuRef.current &&
        !groupMenuRef.current.contains(target)
      ) {
        setGroupMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLensMenuOpen(false);
        setGroupMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [lensMenuOpen, groupMenuOpen]);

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
  const effectiveRightGroupOptions = useMemo(
    () =>
      RIGHT_GROUP_OPTIONS.filter((opt) =>
        isResourcesScope ? opt.id !== "status" : true,
      ),
    [isResourcesScope],
  );

  const activeLens: ListsSplitLens =
    isResourcesScope && lens === "status" ? "auto" : lens;
  const effectiveRightGroupBy: ListsSplitRightGroupBy =
    isResourcesScope && rightGroupBy === "status" ? "auto" : rightGroupBy;

  const query = inlineQuery.trim().toLowerCase();
  const rightQueryNorm = rightQuery.trim().toLowerCase();

  const matchesItemText = (item: ListItem, needle: string): boolean => {
    if (!needle) return true;
    const provider = getListItemProvider(item) || "";
    const tags = getListItemTags(item);
    const topics = getListItemTopics(item);
    const bodyHay =
      listItemBodiesMap?.get(item.id)?.searchText ??
      (item.content ? item.content : item.contentPreview || "");
    const hay = [
      item.title,
      provider,
      item.url || "",
      bodyHay,
      ...tags,
      ...topics,
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(needle);
  };

  const subtreeItemsSource = allSubtreeItems ?? items;

  const filteredItems = useMemo(() => {
    if (!query) return items;
    return items.filter((item) => matchesItemText(item, query));
  }, [items, query, listItemBodiesMap]);

  const filteredSubtreeItems = useMemo(() => {
    if (!query) return subtreeItemsSource;
    return subtreeItemsSource.filter((item) => matchesItemText(item, query));
  }, [subtreeItemsSource, query, listItemBodiesMap]);

  // Helper: collect all descendant list IDs including self (left-pane filtered)
  const getSubtreeItems = useMemo(() => {
    const cache = new Map<string, ListItem[]>();
    return (listId: string): ListItem[] => {
      const hit = cache.get(listId);
      if (hit) return hit;
      const allowed = new Set<string>([listId]);
      const stack = [listId];
      while (stack.length > 0) {
        const curr = stack.pop()!;
        const kids = listTreeChildrenMap.get(curr) || [];
        for (const k of kids) {
          if (!allowed.has(k.id)) {
            allowed.add(k.id);
            stack.push(k.id);
          }
        }
      }
      const listItems = filteredSubtreeItems.filter((it) =>
        allowed.has(it.listId),
      );
      cache.set(listId, listItems);
      return listItems;
    };
  }, [listTreeChildrenMap, filteredSubtreeItems]);

  // Helper: collect all descendant list IDs including self (unfiltered by left search, for right pane)
  const getRawSubtreeItems = useMemo(() => {
    const cache = new Map<string, ListItem[]>();
    return (listId: string): ListItem[] => {
      const hit = cache.get(listId);
      if (hit) return hit;
      const allowed = new Set<string>([listId]);
      const stack = [listId];
      while (stack.length > 0) {
        const curr = stack.pop()!;
        const kids = listTreeChildrenMap.get(curr) || [];
        for (const k of kids) {
          if (!allowed.has(k.id)) {
            allowed.add(k.id);
            stack.push(k.id);
          }
        }
      }
      const listItems = subtreeItemsSource.filter((it) =>
        allowed.has(it.listId),
      );
      cache.set(listId, listItems);
      return listItems;
    };
  }, [listTreeChildrenMap, subtreeItemsSource]);

  const currentDrillListId = drillSublistId ?? currentList?.id ?? null;
  const currentDrillList = currentDrillListId
    ? (listTreeById.get(currentDrillListId) ?? null)
    : null;
  const levelDirectSublists = useMemo<ListCollection[]>(() => {
    if (drillSublistId) return listTreeChildrenMap.get(drillSublistId) || [];
    return directSublists;
  }, [drillSublistId, listTreeChildrenMap, directSublists]);

  const levelAllItems = useMemo<ListItem[]>(() => {
    if (drillSublistId) {
      return includeNested
        ? getSubtreeItems(drillSublistId)
        : filteredSubtreeItems.filter((it) => it.listId === drillSublistId);
    }
    return filteredItems;
  }, [
    drillSublistId,
    includeNested,
    getSubtreeItems,
    filteredSubtreeItems,
    filteredItems,
  ]);

  const rawLevelAllItems = useMemo<ListItem[]>(() => {
    if (drillSublistId) {
      return includeNested
        ? getRawSubtreeItems(drillSublistId)
        : subtreeItemsSource.filter((it) => it.listId === drillSublistId);
    }
    return items;
  }, [
    drillSublistId,
    includeNested,
    getRawSubtreeItems,
    subtreeItemsSource,
    items,
  ]);

  // Build nested sublist rows for left rail in Auto lens
  const nestedSublistRows = useMemo<LeftNavRow[]>(() => {
    if (activeLens !== "auto" || !currentList) return [];
    const out: LeftNavRow[] = [];
    const seen = new Set<string>();

    const matchesOrDesc = (l: ListCollection): boolean => {
      if (!query) return true;
      if (l.title.toLowerCase().includes(query)) return true;
      return (listTreeChildrenMap.get(l.id) || []).some(matchesOrDesc);
    };

    const visit = (sub: ListCollection, depth: number) => {
      if (seen.has(sub.id)) return;
      seen.add(sub.id);
      if (!matchesOrDesc(sub)) return;
      const kids = (listTreeChildrenMap.get(sub.id) || []).filter(
        matchesOrDesc,
      );
      const hasChildren = kids.length > 0;
      const isExpanded =
        Boolean(expandedSublistIds[sub.id]) || (Boolean(query) && hasChildren);
      out.push({
        kind: "sublist",
        key: `sublist:${sub.id}`,
        list: sub,
        depth,
        hasChildren,
        isExpanded,
        count: getSubtreeItems(sub.id).length,
      });
    };

    const hiddenSublists = getHiddenGroupSet(groupPrefs, "sublist");
    const savedSublistOrder = getSavedGroupOrder(groupPrefs, "sublist");
    const orderedDirectSublists = applyCustomGroupOrder(
      levelDirectSublists.map((sub) => ({ key: `sublist:${sub.id}`, sub })),
      savedSublistOrder,
    )
      .filter((entry) => !hiddenSublists.has(entry.key))
      .map((entry) => entry.sub);

    for (const d of orderedDirectSublists) {
      visit(d, 0);
    }
    return out;
  }, [
    activeLens,
    currentList,
    levelDirectSublists,
    listTreeChildrenMap,
    query,
    expandedSublistIds,
    getSubtreeItems,
    groupPrefs,
  ]);

  // Grouping buckets for non-auto lenses
  const groupedBuckets = useMemo<SplitBucket[]>(() => {
    if (activeLens === "auto") return [];

    if (activeLens === "status") {
      const hidden = getHiddenGroupSet(groupPrefs, "status");
      const raw = statusOrder.map((st) => ({
        key: `status:${st}`,
        orderKey: st,
        label: statusMeta[st].label,
        status: st,
        color: statusMeta[st].color,
        items: levelAllItems.filter((item) => item.status === st),
      }));
      return applyCustomGroupOrder(
        raw.map((b) => ({ ...b, key: b.orderKey, rawKey: b.key })),
        getSavedGroupOrder(groupPrefs, "status"),
      )
        .filter((b) => !hidden.has(b.orderKey))
        .map(({ rawKey, orderKey: _ok, ...rest }) => ({ ...rest, key: rawKey }));
    }

    if (activeLens === "tags_topics") {
      const map = new Map<string, { items: ListItem[]; tag: string | null }>();
      for (const item of levelAllItems) {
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
      const hidden = getHiddenGroupSet(groupPrefs, "tag");
      const raw = Array.from(map.entries())
        .sort(([a], [b]) =>
          a === "Untagged"
            ? 1
            : b === "Untagged"
              ? -1
              : a.localeCompare(b),
        )
        .map(([label, data]) => ({
          key: label,
          rawKey: `tagtopic:${label}`,
          label,
          tag: label === "Untagged" ? null : data.tag ?? undefined,
          items: data.items,
        }));
      return applyCustomGroupOrder(raw, getSavedGroupOrder(groupPrefs, "tag"))
        .filter((b) => !hidden.has(b.key))
        .map(({ rawKey, ...rest }) => ({ ...rest, key: rawKey }));
    }

    if (activeLens === "provider") {
      const map = new Map<string, ListItem[]>();
      for (const item of levelAllItems) {
        const raw = getListItemProvider(item);
        const label = raw && raw.trim() ? raw.trim() : "No Provider / Author";
        const arr = map.get(label) || [];
        arr.push(item);
        map.set(label, arr);
      }
      const hidden = getHiddenGroupSet(groupPrefs, "provider");
      const raw = Array.from(map.entries())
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
      return applyCustomGroupOrder(
        raw,
        getSavedGroupOrder(groupPrefs, "provider"),
      ).filter((b) => !hidden.has(b.key));
    }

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
    for (const item of levelAllItems) {
      const key = toLocalDateKey(
        item.updatedAt || item.scheduledAt || item.createdAt,
      );
      if (key >= todayKey) groups[0].items.push(item);
      else if (key >= yesterdayKey) groups[1].items.push(item);
      else if (key >= weekAgoKey) groups[2].items.push(item);
      else if (key >= monthAgoKey) groups[3].items.push(item);
      else groups[4].items.push(item);
    }
    const hidden = getHiddenGroupSet(groupPrefs, "date");
    return applyCustomGroupOrder(
      groups.filter((g) => g.items.length > 0),
      getSavedGroupOrder(groupPrefs, "date"),
    ).filter((g) => !hidden.has(g.key));
  }, [activeLens, levelAllItems, statusOrder, statusMeta, groupPrefs]);

  // Active previewed sublist or bucket
  const activePreviewSublist = useMemo(() => {
    if (!previewBucketKey?.startsWith("sublist:")) return null;
    const id = previewBucketKey.slice("sublist:".length);
    return listTreeById.get(id) ?? null;
  }, [previewBucketKey, listTreeById]);

  const activePreviewBucket = useMemo(() => {
    if (!previewBucketKey || previewBucketKey.startsWith("sublist:"))
      return null;
    return groupedBuckets.find((b) => b.key === previewBucketKey) ?? null;
  }, [previewBucketKey, groupedBuckets]);

  // Items shown on the Right Canvas Overview (decoupled from left-pane search)
  const rightPaneItems = useMemo<ListItem[]>(() => {
    let base: ListItem[];
    if (activePreviewSublist) {
      base = includeNested
        ? getRawSubtreeItems(activePreviewSublist.id)
        : subtreeItemsSource.filter(
            (item) => item.listId === activePreviewSublist.id,
          );
    } else if (previewBucketKey && !previewBucketKey.startsWith("sublist:")) {
      if (previewBucketKey.startsWith("status:")) {
        const st = previewBucketKey.slice("status:".length) as ListItemStatus;
        base = rawLevelAllItems.filter((item) => item.status === st);
      } else if (previewBucketKey.startsWith("tagtopic:")) {
        const label = previewBucketKey.slice("tagtopic:".length);
        base = rawLevelAllItems.filter((item) => {
          const tags = getListItemTags(item);
          const topics = getListItemTopics(item);
          if (label === "Untagged") return tags.length === 0 && topics.length === 0;
          return (
            tags.some((t) => `#${t}` === label) ||
            topics.some((tp) => tp === label)
          );
        });
      } else if (previewBucketKey.startsWith("provider:")) {
        const label = previewBucketKey.slice("provider:".length);
        base = rawLevelAllItems.filter((item) => {
          const raw = getListItemProvider(item);
          const itemLabel =
            raw && raw.trim() ? raw.trim() : "No Provider / Author";
          return itemLabel === label;
        });
      } else if (previewBucketKey.startsWith("date:")) {
        const bucket = previewBucketKey.slice("date:".length);
        const todayKey = getTodayKey();
        const yesterdayKey = addDaysToKey(todayKey, -1);
        const weekAgoKey = addDaysToKey(todayKey, -7);
        const monthAgoKey = addDaysToKey(todayKey, -30);
        base = rawLevelAllItems.filter((item) => {
          const key = toLocalDateKey(
            item.updatedAt || item.scheduledAt || item.createdAt,
          );
          if (bucket === "today") return key >= todayKey;
          if (bucket === "yesterday") return key >= yesterdayKey && key < todayKey;
          if (bucket === "week") return key >= weekAgoKey && key < yesterdayKey;
          if (bucket === "month") return key >= monthAgoKey && key < weekAgoKey;
          return key < monthAgoKey;
        });
      } else {
        base = rawLevelAllItems;
      }
    } else {
      base = rawLevelAllItems;
    }
    if (!rightQueryNorm) return base;
    return base.filter((item) => matchesItemText(item, rightQueryNorm));
  }, [
    activePreviewSublist,
    includeNested,
    subtreeItemsSource,
    previewBucketKey,
    getRawSubtreeItems,
    rawLevelAllItems,
    rightQueryNorm,
    listItemBodiesMap,
  ]);

  // Right Canvas collapsible grouping sections
  const rightSections = useMemo(() => {
    type RightSubGroup = {
      key: string;
      label: string;
      items: ListItem[];
    };
    type RightSection = {
      key: string;
      label: string;
      pathParts?: string[];
      hideHeader?: boolean;
      items: ListItem[];
      defaultCollapsed?: boolean;
      subGroups: RightSubGroup[];
      hasSubGroups: boolean;
    };

    const applyOrderAndHide = (
      groups: Array<{
        key: string;
        orderKey?: string;
        label: string;
        pathParts?: string[];
        hideHeader?: boolean;
        items: ListItem[];
        defaultCollapsed?: boolean;
      }>,
      kind: "status" | "sublist" | "tag" | "date" | "provider" | "platform",
    ) => {
      const hidden = getHiddenGroupSet(groupPrefs, kind);
      const collapsedSet = getCollapsedGroupSet(groupPrefs, kind);
      return applyCustomGroupOrder(
        groups.map((g) => ({
          ...g,
          key: g.orderKey ?? g.key,
          rawKey: g.key,
        })),
        getSavedGroupOrder(groupPrefs, kind),
      )
        .filter((g) => !hidden.has(g.key))
        .map(({ rawKey, orderKey: _ok, ...rest }) => ({
          ...rest,
          key: rawKey,
          defaultCollapsed: collapsedSet.has(rest.key),
        }));
    };

    const buildSubGroups = (
      sectionItems: ListItem[],
      by: ListsGroupBy,
    ): RightSubGroup[] => {
      if (by === "none" || by === "subtab") return [];
      let raw: RightSubGroup[] = [];
      if (by === "status") {
        raw = statusOrder
          .map((st) => ({
            key: st,
            label: statusMeta[st].label,
            items: sectionItems.filter((it) => it.status === st),
          }))
          .filter((g) => g.items.length > 0);
      } else if (by === "sublist") {
        const map = new Map<string, { label: string; items: ListItem[] }>();
        for (const it of sectionItems) {
          const listObj = listTreeById.get(it.listId);
          const key = listObj ? `sublist:${listObj.id}` : "sublist:__none__";
          const label = listObj ? listObj.title : "Unlisted";
          const curr = map.get(key) || { label, items: [] };
          curr.items.push(it);
          map.set(key, curr);
        }
        raw = Array.from(map.entries())
          .sort(([, a], [, b]) => a.label.localeCompare(b.label))
          .map(([key, g]) => ({ key, label: g.label, items: g.items }));
      } else if (by === "tag") {
        const map = new Map<string, ListItem[]>();
        for (const it of sectionItems) {
          const tags = getListItemTags(it);
          const label = tags.length > 0 ? `#${tags[0]}` : "Untagged";
          const arr = map.get(label) || [];
          arr.push(it);
          map.set(label, arr);
        }
        raw = Array.from(map.entries())
          .sort(([a], [b]) =>
            a === "Untagged" ? 1 : b === "Untagged" ? -1 : a.localeCompare(b),
          )
          .map(([label, arr]) => ({ key: label, label, items: arr }));
      } else if (by === "topic") {
        const map = new Map<string, { label: string; items: ListItem[] }>();
        const empty: ListItem[] = [];
        for (const it of sectionItems) {
          const primary = getListItemTopics(it)[0]?.trim();
          if (!primary) empty.push(it);
          else {
            const key = `topic:${primary.toLowerCase()}`;
            const curr = map.get(key) || { label: primary, items: [] };
            curr.items.push(it);
            map.set(key, curr);
          }
        }
        raw = Array.from(map.entries())
          .sort(([, a], [, b]) => a.label.localeCompare(b.label))
          .map(([key, g]) => ({ key, label: g.label, items: g.items }));
        if (empty.length > 0) {
          raw.push({ key: "topic:__none__", label: "No Topic", items: empty });
        }
      } else if (by === "provider") {
        const map = new Map<string, { label: string; items: ListItem[] }>();
        const empty: ListItem[] = [];
        for (const it of sectionItems) {
          const prov = getListItemProvider(it).trim();
          if (!prov) empty.push(it);
          else {
            const key = `provider:${prov.toLowerCase()}`;
            const curr = map.get(key) || { label: prov, items: [] };
            curr.items.push(it);
            map.set(key, curr);
          }
        }
        raw = Array.from(map.entries())
          .sort(([, a], [, b]) => a.label.localeCompare(b.label))
          .map(([key, g]) => ({ key, label: g.label, items: g.items }));
        if (empty.length > 0) {
          raw.push({
            key: "provider:__none__",
            label: "No Provider",
            items: empty,
          });
        }
      } else if (by === "platform") {
        const map = new Map<string, { label: string; items: ListItem[] }>();
        const empty: ListItem[] = [];
        for (const it of sectionItems) {
          const plat = getListItemPlatform(it).trim();
          if (!plat) empty.push(it);
          else {
            const key = `platform:${plat.toLowerCase()}`;
            const curr = map.get(key) || { label: plat, items: [] };
            curr.items.push(it);
            map.set(key, curr);
          }
        }
        raw = Array.from(map.entries())
          .sort(([, a], [, b]) => a.label.localeCompare(b.label))
          .map(([key, g]) => ({ key, label: g.label, items: g.items }));
        if (empty.length > 0) {
          raw.push({
            key: "platform:__none__",
            label: "No Platform",
            items: empty,
          });
        }
      } else if (by === "date") {
        const tk = getTodayKey();
        const yk = addDaysToKey(tk, -1);
        const wk = addDaysToKey(tk, -7);
        const mk = addDaysToKey(tk, -30);
        const buckets: RightSubGroup[] = [
          { key: "date:today", label: "Today", items: [] },
          { key: "date:yesterday", label: "Yesterday", items: [] },
          { key: "date:week", label: "Previous 7 Days", items: [] },
          { key: "date:month", label: "Previous 30 Days", items: [] },
          { key: "date:older", label: "Older", items: [] },
        ];
        for (const it of sectionItems) {
          const key = toLocalDateKey(
            it.updatedAt || it.scheduledAt || it.createdAt,
          );
          if (key >= tk) buckets[0].items.push(it);
          else if (key >= yk) buckets[1].items.push(it);
          else if (key >= wk) buckets[2].items.push(it);
          else if (key >= mk) buckets[3].items.push(it);
          else buckets[4].items.push(it);
        }
        raw = buckets.filter((b) => b.items.length > 0);
      }
      if (isGroupOrderKind(by)) {
        return applyCustomGroupOrder(raw, getSavedGroupOrder(groupPrefs, by));
      }
      return raw;
    };

    const effectiveSubBy: ListsGroupBy =
      effectiveRightGroupBy === "none" ||
      thenBy === "none" ||
      thenBy === "subtab" ||
      (isResourcesScope && thenBy === "status") ||
      (thenBy === "status" &&
        (effectiveRightGroupBy === "status" ||
          (effectiveRightGroupBy === "auto" &&
            (Boolean(activePreviewSublist) ||
              !currentDrillList ||
              levelDirectSublists.length === 0)))) ||
      (thenBy === effectiveRightGroupBy && thenBy !== "sublist")
        ? "none"
        : thenBy;

    const attachSubGroups = (
      primary: Array<{
        key: string;
        label: string;
        pathParts?: string[];
        hideHeader?: boolean;
        items: ListItem[];
        defaultCollapsed?: boolean;
      }>,
    ): RightSection[] =>
      primary.map((sec) => {
        if (effectiveSubBy === "none") {
          return { ...sec, subGroups: [], hasSubGroups: false };
        }
        const subGroups = buildSubGroups(sec.items, effectiveSubBy);
        return {
          ...sec,
          subGroups,
          hasSubGroups: subGroups.length > 0,
        };
      });

    if (effectiveRightGroupBy === "none") {
      return attachSubGroups([
        { key: "flat", label: "", items: rightPaneItems, defaultCollapsed: false },
      ]);
    }

    if (effectiveRightGroupBy === "auto") {
      if (activePreviewSublist || !currentDrillList || levelDirectSublists.length === 0) {
        if (isResourcesScope) {
          return attachSubGroups([
            { key: "flat", label: "", items: rightPaneItems, defaultCollapsed: false },
          ]);
        }
        const groups = applyOrderAndHide(
          statusOrder
            .map((st) => ({
              key: `st:${st}`,
              orderKey: st,
              label: statusMeta[st].label,
              items: rightPaneItems.filter((it) => it.status === st),
            }))
            .filter((g) => g.items.length > 0),
          "status",
        );
        return attachSubGroups(
          groups.length === 0
            ? [{ key: "flat", label: "", items: rightPaneItems, defaultCollapsed: false }]
            : groups,
        );
      }

      // Root of current drilled list with sublists -> group by direct branch
      const byBranch = new Map<string, ListItem[]>();
      for (const it of rightPaneItems) {
        const branch =
          getDirectChildBranchId(it.listId, currentDrillList.id, listTreeById) ||
          "__direct__";
        const arr = byBranch.get(branch) || [];
        arr.push(it);
        byBranch.set(branch, arr);
      }
      const rawGroups: Array<{
        key: string;
        orderKey: string;
        label: string;
        items: ListItem[];
      }> = [];
      const directArr = byBranch.get("__direct__") || [];
      if (directArr.length > 0) {
        rawGroups.push({
          key: "branch:direct",
          orderKey: `sublist:__direct__:${currentDrillList.id}`,
          label: "Direct Items",
          items: directArr,
        });
      }
      for (const sub of levelDirectSublists) {
        const arr = byBranch.get(sub.id) || [];
        if (arr.length > 0) {
          rawGroups.push({
            key: `branch:${sub.id}`,
            orderKey: `sublist:${sub.id}`,
            label: sub.title,
            items: arr,
          });
        }
      }
      const groups = applyOrderAndHide(rawGroups, "sublist");
      return attachSubGroups(
        groups.length === 0
          ? [{ key: "flat", label: "", items: rightPaneItems, defaultCollapsed: false }]
          : groups,
      );
    }

    if (effectiveRightGroupBy === "status") {
      return attachSubGroups(
        applyOrderAndHide(
          statusOrder
            .map((st) => ({
              key: `st:${st}`,
              orderKey: st,
              label: statusMeta[st].label,
              items: rightPaneItems.filter((it) => it.status === st),
            }))
            .filter((g) => g.items.length > 0),
          "status",
        ),
      );
    }

    if (effectiveRightGroupBy === "sublist") {
      // Direct scope: horizontal carousel already shows child sublists,
      // so render only the direct items below without an extra group header.
      if (!includeNested && !activePreviewBucket) {
        return attachSubGroups([
          {
            key: "direct:flat",
            label: "",
            hideHeader: true,
            items: rightPaneItems,
            defaultCollapsed: false,
          },
        ]);
      }

      const scopeAnchorList =
        activePreviewSublist ?? (activePreviewBucket ? null : currentDrillList);

      // Branch Only mode: group strictly by immediate 1st-level branch under
      // the active tab, rolling grandchildren into their parent's panel.
      if (sublistGroupDepth === "branch" && scopeAnchorList) {
        const anchorChildren = listTreeChildrenMap.get(scopeAnchorList.id) || [];
        const byBranch = new Map<string, ListItem[]>();
        const unlisted: ListItem[] = [];
        for (const it of rightPaneItems) {
          if (it.listId === scopeAnchorList.id) {
            const arr = byBranch.get("__direct__") || [];
            arr.push(it);
            byBranch.set("__direct__", arr);
            continue;
          }
          const branch = getDirectChildBranchId(
            it.listId,
            scopeAnchorList.id,
            listTreeById,
          );
          if (branch) {
            const arr = byBranch.get(branch) || [];
            arr.push(it);
            byBranch.set(branch, arr);
          } else {
            unlisted.push(it);
          }
        }
        const rawGroups: Array<{
          key: string;
          orderKey: string;
          label: string;
          pathParts?: string[];
          items: ListItem[];
        }> = [];
        const directArr = byBranch.get("__direct__") || [];
        if (directArr.length > 0) {
          rawGroups.push({
            key: "branch:direct",
            orderKey: `sublist:__direct__:${scopeAnchorList.id}`,
            label: "Direct Items",
            items: directArr,
          });
        }
        for (const sub of anchorChildren) {
          const arr = byBranch.get(sub.id) || [];
          if (arr.length > 0) {
            rawGroups.push({
              key: `branch:${sub.id}`,
              orderKey: `sublist:${sub.id}`,
              label: sub.title,
              items: arr,
            });
          }
        }
        if (unlisted.length > 0) {
          rawGroups.push({
            key: "sub:__none__",
            orderKey: "sublist:__none__",
            label: "Unlisted",
            items: unlisted,
          });
        }
        const groups = applyOrderAndHide(rawGroups, "sublist");
        return attachSubGroups(
          groups.length === 0
            ? [
                {
                  key: "direct:flat",
                  label: "",
                  hideHeader: true,
                  items: rightPaneItems,
                  defaultCollapsed: false,
                },
              ]
            : groups,
        );
      }

      // Full Path mode (Option A): each panel holds ONLY items directly inside
      // that list (zero duplication), ordered depth-first with relative breadcrumbs.
      const itemsByListId = new Map<string, ListItem[]>();
      for (const it of rightPaneItems) {
        const listObj = listTreeById.get(it.listId);
        const key = listObj ? listObj.id : "__none__";
        const arr = itemsByListId.get(key) || [];
        arr.push(it);
        itemsByListId.set(key, arr);
      }

      const rawGroups: Array<{
        key: string;
        orderKey: string;
        label: string;
        pathParts?: string[];
        items: ListItem[];
      }> = [];
      const visited = new Set<string>();

      const buildRelativePath = (listId: string): string[] => {
        const parts: string[] = [];
        const guard = new Set<string>();
        let curr = listTreeById.get(listId) ?? null;
        while (curr && !guard.has(curr.id)) {
          guard.add(curr.id);
          if (scopeAnchorList && curr.id === scopeAnchorList.id) break;
          parts.unshift(curr.title);
          if (!curr.parentId) break;
          curr = listTreeById.get(curr.parentId) ?? null;
        }
        return parts;
      };

      if (scopeAnchorList) {
        const directArr = itemsByListId.get(scopeAnchorList.id) || [];
        if (directArr.length > 0) {
          visited.add(scopeAnchorList.id);
          rawGroups.push({
            key: `sub:${scopeAnchorList.id}`,
            orderKey: `sublist:__direct__:${scopeAnchorList.id}`,
            label: "Direct Items",
            items: directArr,
          });
        }
        const walkDescendants = (parentId: string, prefixParts: string[]) => {
          const children = listTreeChildrenMap.get(parentId) || [];
          for (const child of children) {
            if (visited.has(child.id)) continue;
            const nextParts = [...prefixParts, child.title];
            const arr = itemsByListId.get(child.id) || [];
            if (arr.length > 0) {
              visited.add(child.id);
              rawGroups.push({
                key: `sub:${child.id}`,
                orderKey: `sublist:${child.id}`,
                label: nextParts.join(" › "),
                pathParts: nextParts,
                items: arr,
              });
            }
            walkDescendants(child.id, nextParts);
          }
        };
        walkDescendants(scopeAnchorList.id, []);
      }

      // Any remaining lists (e.g. non-anchored smart views or unlisted items)
      const leftovers = Array.from(itemsByListId.entries())
        .filter(([k]) => !visited.has(k))
        .map(([k, arr]) => {
          if (k === "__none__") {
            return {
              key: "sub:__none__",
              orderKey: "sublist:__none__",
              label: "Unlisted",
              pathParts: undefined as string[] | undefined,
              items: arr,
            };
          }
          const parts = buildRelativePath(k);
          const fallbackLabel = listTreeById.get(k)?.title ?? "Unlisted";
          const label = parts.length > 0 ? parts.join(" › ") : fallbackLabel;
          return {
            key: `sub:${k}`,
            orderKey: `sublist:${k}`,
            label,
            pathParts: parts.length > 0 ? parts : undefined,
            items: arr,
          };
        })
        .sort((a, b) => a.label.localeCompare(b.label));

      rawGroups.push(...leftovers);

      return attachSubGroups(applyOrderAndHide(rawGroups, "sublist"));
    }

    if (effectiveRightGroupBy === "tags_topics") {
      const map = new Map<string, ListItem[]>();
      for (const it of rightPaneItems) {
        const tags = getListItemTags(it);
        const topics = getListItemTopics(it);
        const label =
          tags.length > 0
            ? `#${tags[0]}`
            : topics.length > 0
              ? topics[0]
              : "Untagged";
        const arr = map.get(label) || [];
        arr.push(it);
        map.set(label, arr);
      }
      return attachSubGroups(
        applyOrderAndHide(
          Array.from(map.entries())
            .sort(([a], [b]) =>
              a === "Untagged" ? 1 : b === "Untagged" ? -1 : a.localeCompare(b),
            )
            .map(([label, arr]) => ({
              key: `tt:${label}`,
              orderKey: label,
              label,
              items: arr,
            })),
          "tag",
        ),
      );
    }

    if (effectiveRightGroupBy === "provider") {
      const map = new Map<string, ListItem[]>();
      for (const it of rightPaneItems) {
        const raw = getListItemProvider(it);
        const label = raw && raw.trim() ? raw.trim() : "No Provider / Author";
        const arr = map.get(label) || [];
        arr.push(it);
        map.set(label, arr);
      }
      return attachSubGroups(
        applyOrderAndHide(
          Array.from(map.entries())
            .sort(([a], [b]) =>
              a === "No Provider / Author"
                ? 1
                : b === "No Provider / Author"
                  ? -1
                  : a.localeCompare(b),
            )
            .map(([label, arr]) => ({
              key: `prov:${label}`,
              orderKey: `provider:${label}`,
              label,
              items: arr,
            })),
          "provider",
        ),
      );
    }

    if (effectiveRightGroupBy === "platform") {
      const map = new Map<string, ListItem[]>();
      for (const it of rightPaneItems) {
        const raw = getListItemPlatform(it);
        const label = raw && raw.trim() ? raw.trim() : "No Platform";
        const arr = map.get(label) || [];
        arr.push(it);
        map.set(label, arr);
      }
      return attachSubGroups(
        applyOrderAndHide(
          Array.from(map.entries())
            .sort(([a], [b]) =>
              a === "No Platform"
                ? 1
                : b === "No Platform"
                  ? -1
                  : a.localeCompare(b),
            )
            .map(([label, arr]) => ({
              key: `plat:${label}`,
              orderKey: `platform:${label.toLowerCase()}`,
              label,
              items: arr,
            })),
          "platform",
        ),
      );
    }

    const todayKey = getTodayKey();
    const yesterdayKey = addDaysToKey(todayKey, -1);
    const weekAgoKey = addDaysToKey(todayKey, -7);
    const monthAgoKey = addDaysToKey(todayKey, -30);
    const groups = [
      { key: "date:today", label: "Today", items: [] as ListItem[] },
      { key: "date:yesterday", label: "Yesterday", items: [] as ListItem[] },
      { key: "date:week", label: "Previous 7 Days", items: [] as ListItem[] },
      { key: "date:month", label: "Previous 30 Days", items: [] as ListItem[] },
      { key: "date:older", label: "Older", items: [] as ListItem[] },
    ];
    for (const it of rightPaneItems) {
      const key = toLocalDateKey(it.updatedAt || it.scheduledAt || it.createdAt);
      if (key >= todayKey) groups[0].items.push(it);
      else if (key >= yesterdayKey) groups[1].items.push(it);
      else if (key >= weekAgoKey) groups[2].items.push(it);
      else if (key >= monthAgoKey) groups[3].items.push(it);
      else groups[4].items.push(it);
    }
    return attachSubGroups(
      applyOrderAndHide(
        groups.filter((g) => g.items.length > 0),
        "date",
      ),
    );
  }, [
    effectiveRightGroupBy,
    thenBy,
    rightPaneItems,
    includeNested,
    sublistGroupDepth,
    activePreviewSublist,
    activePreviewBucket,
    currentDrillList,
    levelDirectSublists,
    listTreeChildrenMap,
    isResourcesScope,
    statusOrder,
    statusMeta,
    listTreeById,
    groupPrefs,
  ]);

  const activeEditorItem = useMemo(() => {
    if (!useInlineEditor || !inlineEditorItemId) return null;
    return (
      rightPaneItems.find((i) => i.id === inlineEditorItemId) ??
      subtreeItemsSource.find((i) => i.id === inlineEditorItemId) ??
      items.find((i) => i.id === inlineEditorItemId) ??
      null
    );
  }, [useInlineEditor, inlineEditorItemId, rightPaneItems, subtreeItemsSource, items]);

  const parentAncestors = useMemo<ListCollection[]>(() => {
    if (!currentList?.parentId) return [];
    const chain: ListCollection[] = [];
    let curr: ListCollection | undefined = listTreeById.get(currentList.parentId);
    const guard = new Set<string>([currentList.id]);
    while (curr && !guard.has(curr.id)) {
      guard.add(curr.id);
      chain.unshift(curr);
      curr = curr.parentId ? listTreeById.get(curr.parentId) : undefined;
    }
    return chain;
  }, [currentList, listTreeById]);

  const isDrilledDeeper = Boolean(
    drillSublistId || activePreviewSublist || activePreviewBucket,
  );
  const showBreadcrumbBar =
    isDrilledDeeper || parentAncestors.length > 0 || Boolean(activeEditorItem);

  const handleCloseEditor = () => {
    setInlineEditorItemId(null);
    setMobilePane("overview");
  };

  const handleDrillIntoSublist = (listId: string) => {
    setPreviewBucketKey(null);
    setInlineEditorItemId(null);
    setFocusedRowKey(null);
    setInlineQuery("");
    setMobilePane("overview");
    if (listId === currentList?.id) {
      setDrillSublistId(null);
      return;
    }
    setDrillSublistId(null);
    onNavigateToSublist(listId);
  };

  const handleStepBack = () => {
    if (activeEditorItem) {
      handleCloseEditor();
      return;
    }
    if (previewBucketKey) {
      setPreviewBucketKey(null);
      setFocusedRowKey("scope:root");
      return;
    }
    if (drillSublistId) {
      const curr = listTreeById.get(drillSublistId);
      const parentId = curr?.parentId ?? null;
      if (!parentId || parentId === currentList?.id || !listTreeById.has(parentId)) {
        setDrillSublistId(null);
      } else {
        setDrillSublistId(parentId);
      }
      setFocusedRowKey(null);
      return;
    }
    if (currentList?.parentId && listTreeById.has(currentList.parentId)) {
      onNavigateToSublist(currentList.parentId);
    }
  };

  const handleOpenInlineEditor = (itemId: string) => {
    setInlineEditorItemId(itemId);
    setMobilePane("editor");
  };

  // Flat navigable rows for keyboard navigation
  const leftNavRows = useMemo<LeftNavRow[]>(() => {
    const rows: LeftNavRow[] = [
      {
        kind: "root",
        key: "scope:root",
        label: currentDrillList && drillSublistId ? currentDrillList.title : scopeLabel,
        count: levelAllItems.length,
      },
    ];
    if (activeLens === "auto") {
      rows.push(...nestedSublistRows);
    } else {
      for (const bucket of groupedBuckets) {
        rows.push({ kind: "bucket", key: bucket.key, bucket });
      }
    }
    return rows;
  }, [currentDrillList, drillSublistId, scopeLabel, levelAllItems.length, activeLens, nestedSublistRows, groupedBuckets]);

  const handleWorkspaceKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if ((e.target as HTMLElement)?.isContentEditable) return;

    if (e.key === "Escape") {
      if (activeEditorItem) {
        e.preventDefault();
        handleCloseEditor();
        return;
      }
      if (previewBucketKey) {
        e.preventDefault();
        setPreviewBucketKey(null);
        return;
      }
    }

    if (e.key === "Backspace" || e.key === "ArrowLeft") {
      if (focusedRowKey?.startsWith("sublist:")) {
        const id = focusedRowKey.slice("sublist:".length);
        if (expandedSublistIds[id]) {
          e.preventDefault();
          setExpandedSublistIds((prev) => ({ ...prev, [id]: false }));
          return;
        }
      }
      if (
        (previewBucketKey || drillSublistId || parentAncestors.length > 0) &&
        !activeEditorItem
      ) {
        e.preventDefault();
        handleStepBack();
        return;
      }
    }

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (leftNavRows.length === 0) return;
      e.preventDefault();
      const idx = focusedRowKey
        ? leftNavRows.findIndex((r) => r.key === focusedRowKey)
        : -1;
      const nextIdx =
        e.key === "ArrowDown"
          ? idx < 0
            ? 0
            : Math.min(leftNavRows.length - 1, idx + 1)
          : idx <= 0
            ? 0
            : idx - 1;
      const target = leftNavRows[nextIdx];
      if (!target) return;
      setFocusedRowKey(target.key);
      rowRefs.current[target.key]?.scrollIntoView({ block: "nearest" });
      setInlineEditorItemId(null);
      if (target.kind === "root") {
        setPreviewBucketKey(null);
      } else {
        setPreviewBucketKey(target.key);
      }
      return;
    }

    if (e.key === "Enter" || e.key === "ArrowRight") {
      if (!focusedRowKey) return;
      const target = leftNavRows.find((r) => r.key === focusedRowKey);
      if (!target) return;
      e.preventDefault();
      if (target.kind === "sublist") {
        if (e.key === "ArrowRight" && target.hasChildren && !target.isExpanded) {
          setExpandedSublistIds((prev) => ({ ...prev, [target.list.id]: true }));
        } else {
          handleDrillIntoSublist(target.list.id);
        }
      }
    }
  };

  const isCompact = density === "compact";
  const activeGroupMeta =
    effectiveRightGroupOptions.find((g) => g.id === effectiveRightGroupBy) ||
    effectiveRightGroupOptions[0];

  const getDraggedItemIds = (e: React.DragEvent): string[] => {
    const multiRaw = e.dataTransfer.getData(LIST_ITEMS_MIME);
    if (multiRaw) {
      try {
        const parsed = JSON.parse(multiRaw);
        if (Array.isArray(parsed)) {
          const clean = Array.from(
            new Set(
              parsed.filter(
                (x): x is string => typeof x === "string" && x.length > 0,
              ),
            ),
          );
          if (clean.length > 0) return clean;
        }
      } catch {
        // ignore invalid json
      }
    }
    const single =
      e.dataTransfer.getData(LIST_ITEM_MIME) ||
      activeDragItemIdRef.current ||
      draggingItemId ||
      null;
    return single ? [single] : [];
  };

  const hasListItemMime = (e: React.DragEvent): boolean =>
    e.dataTransfer.types.includes(LIST_ITEM_MIME) ||
    e.dataTransfer.types.includes(LIST_ITEMS_MIME) ||
    Boolean(draggingItemId);

  const dispatchDropOnSublist = (
    itemIds: string[],
    targetListId: string,
    groupItemIds?: string[],
  ) => {
    if (onDropItemsOnSublist) {
      onDropItemsOnSublist(itemIds, targetListId, groupItemIds);
      return;
    }
    for (const id of itemIds) onDropItemOnSublist(id, targetListId);
  };

  const dispatchDropOnStatus = (
    itemIds: string[],
    status: ListItemStatus,
    groupItemIds?: string[],
  ) => {
    if (onDropItemsOnStatus) {
      onDropItemsOnStatus(itemIds, status, groupItemIds);
      return;
    }
    for (const id of itemIds) onDropItemOnStatus(id, status);
  };

  const dispatchDropOnTag = (
    itemIds: string[],
    tag: string | null,
    groupItemIds?: string[],
  ) => {
    if (onDropItemsOnTag) {
      onDropItemsOnTag(itemIds, tag, groupItemIds);
      return;
    }
    for (const id of itemIds) onDropItemOnTag(id, tag);
  };

  const dispatchDropOnDate = (
    itemIds: string[],
    dateBucketOrKey: string,
    groupItemIds?: string[],
  ) => {
    onDropItemsOnDate?.(itemIds, dateBucketOrKey, groupItemIds);
  };

  const dispatchDropOnProvider = (
    itemIds: string[],
    provider: string | null,
    groupItemIds?: string[],
  ) => {
    onDropItemsOnProvider?.(itemIds, provider, groupItemIds);
  };

  const handleRightPaneDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!hasListItemMime(e)) return;
    const container = rightScrollContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const edge = 64;
    if (e.clientY < rect.top + edge) {
      container.scrollTop -= 14;
    } else if (e.clientY > rect.bottom - edge) {
      container.scrollTop += 14;
    }
  };

  useEffect(() => {
    if (!onRightItemOrderChange) return;
    const flatIds: string[] = [];
    for (const sec of rightSections) {
      const showHeading = Boolean(sec.label);
      const collapsed =
        showHeading &&
        Boolean(collapsedRightSections[sec.key] ?? sec.defaultCollapsed);
      if (collapsed) continue;
      if (sec.hasSubGroups) {
        for (const sub of sec.subGroups) {
          if (collapsedRightSections[`${sec.key}::${sub.key}`]) continue;
          for (const it of sub.items) {
            flatIds.push(it.id);
          }
        }
      } else {
        for (const it of sec.items) {
          flatIds.push(it.id);
        }
      }
    }
    onRightItemOrderChange(flatIds);
  }, [rightSections, collapsedRightSections, onRightItemOrderChange]);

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
    if (activePreviewSublist) hints.listId = activePreviewSublist.id;
    else if (drillSublistId) hints.listId = drillSublistId;
    if (activePreviewBucket?.status) hints.status = activePreviewBucket.status;
    if (activePreviewBucket?.tag) hints.tag = activePreviewBucket.tag;
    onQuickAddItem(trimmed, hints);
    setQuickAddText("");
    setQuickAddOpen(false);
  };

  // Sublist breadcrumb chain relative to currentList
  const sublistTrail = useMemo<ListCollection[]>(() => {
    const targetSub =
      activePreviewSublist ??
      (drillSublistId ? (listTreeById.get(drillSublistId) ?? null) : null);
    if (!targetSub) return [];
    const chain: ListCollection[] = [];
    let curr: ListCollection | undefined = targetSub;
    const guard = new Set<string>();
    while (curr && !guard.has(curr.id)) {
      guard.add(curr.id);
      if (currentList && curr.id === currentList.id) break;
      chain.unshift(curr);
      curr = curr.parentId ? listTreeById.get(curr.parentId) : undefined;
    }
    return chain;
  }, [activePreviewSublist, drillSublistId, currentList, listTreeById]);

  return (
    <div
      tabIndex={-1}
      onKeyDown={handleWorkspaceKeyDown}
      className="flex-1 min-h-0 flex overflow-hidden focus:outline-none"
    >
      {/* ================= LEFT PANE (Unified Single Row + Clean Sublist/Group Rail) ================= */}
      <div
        className={`${
          mobilePane === "rail" ? "flex" : "hidden md:flex"
        } relative flex-col min-h-0 border-r shrink-0 w-full md:w-[var(--lists-split-w)]`}
        style={
          {
            "--lists-split-w": `${paneWidth}px`,
            borderColor: isResizing ? "var(--accent)" : "var(--border-subtle)",
            backgroundColor: "var(--bg-sidebar)",
          } as React.CSSProperties
        }
      >
        {/* Unified Single Top Toolbar Row: Options | Search | Folder+ | + */}
        <div
          className="shrink-0 h-10 px-2 border-b flex items-center gap-1.5"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Options Popover */}
          <div ref={lensRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setLensMenuOpen((v) => !v)}
              aria-haspopup="dialog"
              aria-expanded={lensMenuOpen}
              title="Rail lens & density options"
              aria-label="Split display options"
              className="h-7 w-7 rounded-md border inline-flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                backgroundColor:
                  lensMenuOpen || lens !== "auto" || isCompact
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                borderColor:
                  lensMenuOpen || lens !== "auto" || isCompact
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  lensMenuOpen || lens !== "auto" || isCompact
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
                className="absolute left-0 top-[calc(100%+6px)] z-50 w-[232px] max-w-[calc(100vw-32px)] max-h-[70dvh] overflow-y-auto rounded-xl border p-2 space-y-2.5"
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
                    Left Rail Lens
                  </div>
                  <div className="space-y-0.5">
                    {effectiveLensOptions.map((opt) => {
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
                    Row Density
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
                      >
                        <button
                          type="button"
                          onClick={() => onToggleIncludeNested(false)}
                          className="h-6 rounded-md text-[11px] font-medium cursor-pointer"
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
                          className="h-6 rounded-md text-[11px] font-medium cursor-pointer"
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

          {/* Flex Search Input */}
          <div
            className="flex-1 min-w-0 h-7 px-2 rounded-md border flex items-center gap-1.5"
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
              placeholder="Search lists..."
              aria-label="Search lists in left pane"
              className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-65"
              style={{ color: "var(--text-primary)" }}
            />
            {inlineQuery && (
              <button
                type="button"
                onClick={() => setInlineQuery("")}
                aria-label="Clear list search"
                className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Side-by-side Folder+ and + buttons */}
          <div className="flex items-center gap-1 shrink-0">
            {onCreateSublist && (
              <button
                type="button"
                onClick={() => {
                  if (drillSublistId && currentDrillList && onCreateSublistFor) {
                    onCreateSublistFor(currentDrillList);
                  } else {
                    onCreateSublist();
                  }
                }}
                title="New sublist"
                aria-label="New sublist"
                className="h-7 w-7 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setQuickAddOpen((v) => !v)}
              title="Quick add item"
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
        </div>

        {/* Optional Quick-Add Inline Form */}
        {quickAddOpen && (
          <form
            onSubmit={handleQuickAddSubmit}
            className="shrink-0 px-2 py-1.5 border-b flex gap-1.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <input
              ref={quickAddInputRef}
              type="text"
              value={quickAddText}
              onChange={(e) => setQuickAddText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuickAddOpen(false);
              }}
              placeholder="Add item title..."
              className="flex-1 min-w-0 h-7 px-2 rounded-md border text-xs outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-canvas)",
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

        {/* Scrollable Rail Body: Overview + Divider + Flat Direct Children / Groups */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-1.5 space-y-0.5">
          {/* Top Overview Row */}
          {(() => {
            const isRootActive = !previewBucketKey;
            return (
              <button
                ref={(el) => {
                  rowRefs.current["scope:root"] = el;
                }}
                type="button"
                onClick={() => {
                  setFocusedRowKey("scope:root");
                  setPreviewBucketKey(null);
                  setInlineEditorItemId(null);
                  setMobilePane("overview");
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setRowContextMenu({ kind: "root", x: e.clientX, y: e.clientY });
                }}
                className={`relative w-full px-2 ${
                  isCompact ? "py-1.5" : "py-2"
                } rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Home
                    className="w-3.5 h-3.5 shrink-0"
                    style={{
                      color: isRootActive
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                  />
                  <span
                    className={`text-xs truncate ${
                      isRootActive ? "font-semibold" : "font-medium"
                    }`}
                    style={{
                      color: isRootActive
                        ? "var(--accent)"
                        : "var(--text-primary)",
                    }}
                  >
                    Overview
                  </span>
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {levelAllItems.length}
                </span>
              </button>
            );
          })()}

          {/* Subtle Divider + Section Micro-Header */}
          <div
            className="mt-1.5 pt-2 border-t px-2 pb-1 flex items-center justify-between gap-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span
              className="text-[10px] font-semibold uppercase tracking-wider truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {activeLens === "auto" ? "Sub-lists" : "Groups"}
            </span>
            {activeLens === "auto" && onCreateSublist && (
              <button
                type="button"
                onClick={() => {
                  if (drillSublistId && currentDrillList && onCreateSublistFor) {
                    onCreateSublistFor(currentDrillList);
                  } else {
                    onCreateSublist();
                  }
                }}
                title="New sublist"
                aria-label="New sublist"
                className="h-4 w-4 rounded inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                style={{ color: "var(--text-muted)" }}
              >
                <Plus className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Flat Direct Sublist Rows (Auto lens) */}
          {activeLens === "auto" &&
            nestedSublistRows.map((row) => {
              if (row.kind !== "sublist") return null;
              const { list: sub, hasChildren, isExpanded, count } = row;
              const active = previewBucketKey === row.key;
              const focused = focusedRowKey === row.key;
              const isDropTarget = dragHoverTarget === row.key;
              const isBeingDragged = draggingSublistId === sub.id;
              const dropPos =
                sublistRowDropTarget?.listId === sub.id
                  ? sublistRowDropTarget.position
                  : null;
              const stats = sublistStatsMap.get(sub.id);
              return (
                <div
                  key={row.key}
                  ref={(el) => {
                    rowRefs.current[row.key] = el;
                  }}
                  role="button"
                  tabIndex={-1}
                  draggable={Boolean(onReorderList)}
                  onDragStart={(e) => {
                    if (!onReorderList) {
                      e.preventDefault();
                      return;
                    }
                    e.stopPropagation();
                    e.dataTransfer.setData(LIST_TAB_MIME, sub.id);
                    e.dataTransfer.effectAllowed = "move";
                    dragSublistIdRef.current = sub.id;
                    setDraggingSublistId(sub.id);
                  }}
                  onDragEnd={() => {
                    dragSublistIdRef.current = null;
                    setDraggingSublistId(null);
                    setSublistRowDropTarget(null);
                    setDragHoverTarget(null);
                    setRightDropHoverKey(null);
                    onClearDragStates();
                  }}
                  onClick={() => {
                    setFocusedRowKey(row.key);
                    setPreviewBucketKey(row.key);
                    setInlineEditorItemId(null);
                    setMobilePane("overview");
                  }}
                  onDoubleClick={() => handleDrillIntoSublist(sub.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setRowContextMenu({
                      kind: "sublist",
                      sub,
                      hasChildren,
                      isExpanded,
                      x: e.clientX,
                      y: e.clientY,
                    });
                  }}
                  onDragOver={(e) => {
                    const types = Array.from(e.dataTransfer.types);
                    if (hasListItemMime(e)) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      setSublistRowDropTarget(null);
                      setDragHoverTarget(row.key);
                      return;
                    }
                    if (onReorderList && types.includes(LIST_TAB_MIME)) {
                      const pos = computeSublistRowDropPosition(
                        e,
                        dragSublistIdRef.current,
                        sub,
                      );
                      if (!pos) return;
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = "move";
                      setDragHoverTarget(null);
                      setSublistRowDropTarget((prev) =>
                        prev?.listId === sub.id && prev.position === pos
                          ? prev
                          : { listId: sub.id, position: pos },
                      );
                    }
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setDragHoverTarget((prev) =>
                        prev === row.key ? null : prev,
                      );
                      setSublistRowDropTarget((prev) =>
                        prev?.listId === sub.id ? null : prev,
                      );
                    }
                  }}
                  onDrop={(e) => {
                    const types = Array.from(e.dataTransfer.types);
                    if (hasListItemMime(e)) {
                      const itemIds = getDraggedItemIds(e);
                      setDragHoverTarget(null);
                      setRightDropHoverKey(null);
                      setSublistRowDropTarget(null);
                      onClearDragStates();
                      if (itemIds.length === 0) return;
                      e.preventDefault();
                      dispatchDropOnSublist(itemIds, sub.id);
                      return;
                    }
                    if (onReorderList && types.includes(LIST_TAB_MIME)) {
                      const draggedId =
                        e.dataTransfer.getData(LIST_TAB_MIME) ||
                        dragSublistIdRef.current;
                      const pos = computeSublistRowDropPosition(
                        e,
                        draggedId,
                        sub,
                      );
                      dragSublistIdRef.current = null;
                      setDraggingSublistId(null);
                      setSublistRowDropTarget(null);
                      setDragHoverTarget(null);
                      onClearDragStates();
                      if (!draggedId || !pos) return;
                      e.preventDefault();
                      e.stopPropagation();
                      onReorderList(draggedId, sub.id, pos);
                      if (pos === "inside") {
                        setExpandedSublistIds((prev) => ({
                          ...prev,
                          [sub.id]: true,
                        }));
                      }
                    }
                  }}
                  className={`group relative w-full px-2 ${
                    isCompact ? "py-1.5" : "py-2"
                  } rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                    isBeingDragged ? "opacity-45" : ""
                  } ${
                    isDropTarget || dropPos === "inside"
                      ? "ring-1 ring-[var(--accent)]"
                      : ""
                  }`}
                  style={{
                    backgroundColor:
                      isDropTarget || dropPos === "inside"
                        ? "var(--accent-soft)"
                        : !active && focused
                          ? "var(--bg-surface-subtle)"
                          : "transparent",
                    boxShadow:
                      dropPos === "before"
                        ? "inset 0 2px 0 var(--accent)"
                        : dropPos === "after"
                          ? "inset 0 -2px 0 var(--accent)"
                          : undefined,
                  }}
                  title={
                    stats && stats.nestedSublists > 0
                      ? `${sub.title} (${stats.nestedSublists} sublists)`
                      : sub.title
                  }
                >
                  <span className="flex items-center gap-2 min-w-0 flex-1">
                    <DynamicIcon
                      name={sub.icon || "ListChecks"}
                      className="w-3.5 h-3.5 shrink-0"
                      style={{
                        color: active
                          ? "var(--accent)"
                          : sub.color || currentList?.color || "var(--accent)",
                      }}
                    />
                    <span
                      className={`text-xs truncate ${
                        active ? "font-semibold" : "font-medium"
                      }`}
                      style={{
                        color: active ? "var(--accent)" : "var(--text-primary)",
                      }}
                    >
                      {sub.title}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {count}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDrillIntoSublist(sub.id);
                      }}
                      aria-label={`Open ${sub.title}`}
                      title={`Open ${sub.title}`}
                      className={`h-4 w-4 rounded inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-opacity ${
                        hasChildren
                          ? "opacity-55 group-hover:opacity-100"
                          : "opacity-0 group-hover:opacity-55 hover:!opacity-100"
                      }`}
                      style={{ color: "var(--text-muted)" }}
                    >
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </span>
                </div>
              );
            })}

          {/* Grouped Facet Rows (Status, Tags & Topics, Provider, Date) */}
          {activeLens !== "auto" &&
            groupedBuckets.map((bucket) => {
              const active = previewBucketKey === bucket.key;
              const focused = focusedRowKey === bucket.key;
              const isDropTarget = dragHoverTarget === bucket.key;
              const isDateBucket = bucket.key.startsWith("date:");
              const isProviderBucket = bucket.key.startsWith("provider:");
              const canDrop =
                Boolean(bucket.status) ||
                bucket.tag !== undefined ||
                (isDateBucket && Boolean(onDropItemsOnDate)) ||
                (isProviderBucket && Boolean(onDropItemsOnProvider));
              const StatusIcon = bucket.status
                ? statusMeta[bucket.status].icon
                : null;
              return (
                <button
                  key={bucket.key}
                  ref={(el) => {
                    rowRefs.current[bucket.key] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setFocusedRowKey(bucket.key);
                    setPreviewBucketKey(bucket.key);
                    setInlineEditorItemId(null);
                    setMobilePane("overview");
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setRowContextMenu({
                      kind: "bucket",
                      bucket,
                      x: e.clientX,
                      y: e.clientY,
                    });
                  }}
                  onDragOver={
                    canDrop
                      ? (e) => {
                          if (!hasListItemMime(e)) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          setDragHoverTarget(bucket.key);
                        }
                      : undefined
                  }
                  onDragLeave={
                    canDrop
                      ? () =>
                          setDragHoverTarget((prev) =>
                            prev === bucket.key ? null : prev,
                          )
                      : undefined
                  }
                  onDrop={
                    canDrop
                      ? (e) => {
                          const itemIds = getDraggedItemIds(e);
                          setDragHoverTarget(null);
                          setRightDropHoverKey(null);
                          onClearDragStates();
                          if (itemIds.length === 0) return;
                          e.preventDefault();
                          if (bucket.status) {
                            dispatchDropOnStatus(itemIds, bucket.status);
                          } else if (bucket.tag !== undefined) {
                            dispatchDropOnTag(itemIds, bucket.tag);
                          } else if (isDateBucket) {
                            dispatchDropOnDate(
                              itemIds,
                              bucket.key.slice("date:".length),
                            );
                          } else if (isProviderBucket) {
                            const provLabel = bucket.key.slice(
                              "provider:".length,
                            );
                            dispatchDropOnProvider(
                              itemIds,
                              provLabel === "No Provider / Author"
                                ? null
                                : provLabel,
                            );
                          }
                        }
                      : undefined
                  }
                  className={`relative w-full px-2 ${
                    isCompact ? "py-1.5" : "py-2"
                  } rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
                  style={{
                    backgroundColor: isDropTarget
                      ? "var(--accent-soft)"
                      : !active && focused
                        ? "var(--bg-surface-subtle)"
                        : "transparent",
                    outline: isDropTarget
                      ? "1.5px solid var(--accent)"
                      : "none",
                  }}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {StatusIcon ? (
                      <StatusIcon
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: bucket.color }}
                      />
                    ) : activeLens === "provider" ? (
                      <UserRound
                        className="w-3.5 h-3.5 shrink-0 opacity-75"
                        style={{ color: "var(--text-muted)" }}
                      />
                    ) : activeLens === "tags_topics" ? (
                      bucket.label.startsWith("#") ? (
                        <Hash
                          className="w-3.5 h-3.5 shrink-0 opacity-75"
                          style={{ color: "var(--text-muted)" }}
                        />
                      ) : (
                        <Tag
                          className="w-3.5 h-3.5 shrink-0 opacity-75"
                          style={{ color: "var(--text-muted)" }}
                        />
                      )
                    ) : (
                      <Calendar
                        className="w-3.5 h-3.5 shrink-0 opacity-75"
                        style={{ color: "var(--text-muted)" }}
                      />
                    )}
                    <span
                      className={`text-xs truncate ${
                        active ? "font-semibold" : "font-medium"
                      }`}
                      style={{
                        color: active ? "var(--accent)" : "var(--text-primary)",
                      }}
                    >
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

          {activeLens === "auto" && nestedSublistRows.length === 0 && (
            <div
              className="px-3 py-6 text-center text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              {query ? "No matching sublists." : "No nested sublists here."}
            </div>
          )}
          {activeLens !== "auto" && groupedBuckets.length === 0 && (
            <div
              className="px-3 py-6 text-center text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              No matching groups.
            </div>
          )}
        </div>

        {/* Desktop Resize Handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize Lists Split Pane"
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

      {/* ================= RIGHT PANE (Slim Breadcrumb + Overview Grid/Table OR Inline Editor) ================= */}
      <div
        className={`${
          mobilePane === "rail" ? "hidden md:flex" : "flex"
        } flex-1 min-w-0 min-h-0 flex-col overflow-hidden`}
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        {(() => {
          const breadcrumbBar = showBreadcrumbBar ? (
            <nav
              aria-label="Split breadcrumb"
              className="flex items-center gap-1 min-w-0 overflow-hidden text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              {parentAncestors.map((anc, idx) => (
                <React.Fragment key={`parent:${anc.id}`}>
                  <button
                    type="button"
                    onClick={() => onNavigateToSublist(anc.id)}
                    aria-label={idx === 0 ? anc.title : undefined}
                    title={`Go to ${anc.title}`}
                    className={
                      idx === 0
                        ? "inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        : "cursor-pointer truncate max-w-[120px] shrink min-w-0 whitespace-nowrap transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }
                  >
                    {idx === 0 ? <Home className="w-3.5 h-3.5 shrink-0" /> : anc.title}
                  </button>
                  <ChevronRight className="w-3 h-3 shrink-0 opacity-50" />
                </React.Fragment>
              ))}
              {(() => {
                const isRoot = parentAncestors.length === 0;
                const isActive =
                  sublistTrail.length === 0 &&
                  !activePreviewBucket &&
                  !activeEditorItem;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setDrillSublistId(null);
                      setPreviewBucketKey(null);
                      setInlineEditorItemId(null);
                    }}
                    aria-label={isRoot ? scopeLabel : undefined}
                    title={scopeLabel}
                    className={`cursor-pointer transition-colors ${
                      isRoot
                        ? "inline-flex items-center justify-center shrink-0"
                        : `truncate whitespace-nowrap min-w-0 ${
                            isActive
                              ? "shrink-0 max-w-[200px]"
                              : "shrink max-w-[120px]"
                          }`
                    } ${
                      isActive
                        ? "text-[var(--text-primary)] font-semibold"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal"
                    }`}
                  >
                    {isRoot ? <Home className="w-3.5 h-3.5 shrink-0" /> : scopeLabel}
                  </button>
                );
              })()}
              {sublistTrail.map((anc, idx) => {
                const isLast =
                  idx === sublistTrail.length - 1 && !activeEditorItem;
                return (
                  <React.Fragment key={anc.id}>
                    <ChevronRight className="w-3 h-3 shrink-0 opacity-50" />
                    <button
                      type="button"
                      onClick={() => {
                        setDrillSublistId(anc.id);
                        setPreviewBucketKey(null);
                        setInlineEditorItemId(null);
                      }}
                      title={anc.title}
                      className={`cursor-pointer truncate whitespace-nowrap min-w-0 transition-colors ${
                        isLast
                          ? "shrink-0 max-w-[200px] text-[var(--text-primary)] font-semibold"
                          : "shrink max-w-[110px] text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal"
                      }`}
                    >
                      {anc.title}
                    </button>
                  </React.Fragment>
                );
              })}
              {activePreviewBucket && (
                <>
                  <ChevronRight className="w-3 h-3 shrink-0 opacity-50" />
                  <span
                    title={activePreviewBucket.label}
                    className={`truncate whitespace-nowrap min-w-0 ${
                      activeEditorItem ? "shrink max-w-[110px]" : "shrink-0 max-w-[200px]"
                    }`}
                    style={{
                      color: activeEditorItem
                        ? "var(--text-muted)"
                        : "var(--text-primary)",
                      fontWeight: activeEditorItem ? 400 : 600,
                    }}
                  >
                    {activePreviewBucket.label}
                  </span>
                </>
              )}
              {activeEditorItem && (
                <>
                  <ChevronRight className="w-3 h-3 shrink-0 opacity-50" />
                  <span
                    title={activeEditorItem.title || "Untitled Item"}
                    className="font-semibold truncate min-w-0 max-w-[220px] shrink-0"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {activeEditorItem.title || "Untitled Item"}
                  </span>
                </>
              )}
            </nav>
          ) : null;

          return activeEditorItem && renderItemEditor ? (
          <div className="flex-1 min-h-0 flex overflow-hidden">
            {renderItemEditor(activeEditorItem, {
              onCloseEditor: handleCloseEditor,
              breadcrumbBar,
            })}
          </div>
        ) : (
          <>
            {/* Controls-Only Overview Header */}
            <div
              className="shrink-0 h-10 px-3 sm:px-4 border-b flex items-center justify-between gap-2"
              style={{
                backgroundColor: "var(--bg-sidebar)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setMobilePane("rail")}
                  className="md:hidden h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Lists</span>
                </button>
                <div
                  className="hidden md:flex h-7 w-44 lg:w-56 px-2 rounded-md border items-center gap-1.5 shrink-0"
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
                    value={rightQuery}
                    onChange={(e) => setRightQuery(e.target.value)}
                    placeholder="Search items..."
                    aria-label="Search items in right pane"
                    className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-65"
                    style={{ color: "var(--text-primary)" }}
                  />
                  {rightQuery && (
                    <button
                      type="button"
                      onClick={() => setRightQuery("")}
                      aria-label="Clear item search"
                      className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {breadcrumbBar}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {(() => {
                  const openTarget =
                    activePreviewSublist ??
                    (drillSublistId ? currentDrillList : null);
                  if (!openTarget) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => onNavigateToSublist(openTarget.id)}
                      className="h-7 px-2 rounded-md border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      Open Sublist
                    </button>
                  );
                })()}

                {/* Group-By Dropdown */}
                <div ref={groupMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setGroupMenuOpen((v) => !v)}
                    aria-haspopup="menu"
                    aria-expanded={groupMenuOpen}
                    title="Group overview items"
                    className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
                    style={{
                      backgroundColor:
                        effectiveRightGroupBy !== "auto"
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                      borderColor:
                        effectiveRightGroupBy !== "auto"
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        effectiveRightGroupBy !== "auto"
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    <Layers className="w-3 h-3 shrink-0" />
                    <span className="hidden sm:inline">
                      {activeGroupMeta.label}
                    </span>
                    <ChevronDown className="w-3 h-3 opacity-65" />
                  </button>
                  {groupMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-[calc(100%+6px)] z-50 w-52 rounded-xl border p-1 space-y-0.5"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                    >
                      {effectiveRightGroupOptions.map((opt) => {
                        const active = effectiveRightGroupBy === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setRightGroupBy(opt.id);
                              setGroupMenuOpen(false);
                            }}
                            className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between text-xs cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                            style={{
                              backgroundColor: active
                                ? "var(--accent-soft)"
                                : "transparent",
                              color: active
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            <span>{opt.label}</span>
                            {active && <Check className="w-3 h-3" />}
                          </button>
                        );
                      })}
                      {effectiveRightGroupBy === "sublist" && (
                        <>
                          <div
                            className="my-1 border-t"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <div
                            className="px-2 pt-0.5 pb-1 text-[10px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Sublist Depth
                          </div>
                          <div
                            role="group"
                            aria-label="Sublist grouping depth"
                            className="mx-1 mb-1 grid grid-cols-2 p-0.5 rounded-lg border gap-0.5"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            {(
                              [
                                { id: "path", label: "Full Path" },
                                { id: "branch", label: "Branch Only" },
                              ] as const
                            ).map((mode) => {
                              const active = sublistGroupDepth === mode.id;
                              return (
                                <button
                                  key={mode.id}
                                  type="button"
                                  onClick={() => setSublistGroupDepth(mode.id)}
                                  className="h-6 px-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                                  style={{
                                    backgroundColor: active
                                      ? "var(--accent-soft)"
                                      : "transparent",
                                    color: active
                                      ? "var(--accent)"
                                      : "var(--text-secondary)",
                                  }}
                                >
                                  {mode.label}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                      {effectiveRightGroupBy !== "none" && (
                        <>
                          <div
                            className="my-1 border-t"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <div
                            className="px-2 pt-0.5 pb-1 text-[10px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Then By
                          </div>
                          {RIGHT_THEN_BY_OPTIONS.filter((opt) => {
                            if (isResourcesScope && opt.id === "status") {
                              return false;
                            }
                            if (
                              opt.id === "status" &&
                              (effectiveRightGroupBy === "status" ||
                                (effectiveRightGroupBy === "auto" &&
                                  (Boolean(activePreviewSublist) ||
                                    !currentDrillList ||
                                    levelDirectSublists.length === 0)))
                            ) {
                              return false;
                            }
                            if (
                              opt.id !== "none" &&
                              opt.id !== "sublist" &&
                              (opt.id as string) === effectiveRightGroupBy
                            ) {
                              return false;
                            }
                            return true;
                          }).map((opt) => {
                            const active = thenBy === opt.id;
                            return (
                              <button
                                key={`then:${opt.id}`}
                                type="button"
                                onClick={() => {
                                  onChangeThenBy(opt.id);
                                  setGroupMenuOpen(false);
                                }}
                                className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between text-xs cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                                style={{
                                  backgroundColor: active
                                    ? "var(--accent-soft)"
                                    : "transparent",
                                  color: active
                                    ? "var(--accent)"
                                    : "var(--text-primary)",
                                }}
                              >
                                <span>{opt.label}</span>
                                {active && <Check className="w-3 h-3" />}
                              </button>
                            );
                          })}
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Grid / Table Switcher */}
                <div
                  role="group"
                  aria-label="Overview layout"
                  className="inline-flex items-center h-7 p-0.5 rounded-md border shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setRightLayout("grid")}
                    aria-pressed={rightLayout === "grid"}
                    className="h-6 px-2 rounded inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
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
                    className="h-6 px-2 rounded inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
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

            <div
              ref={rightScrollContainerRef}
              data-lists-scroll-container="true"
              onDragOver={handleRightPaneDragOver}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-4"
            >
              {/* Horizontal scrollable Sub-lists cards shelf (Overview & any sublist tab with children) */}
              {(() => {
                if (!renderSublistsShelfForParent) return null;
                const activeShelfParent =
                  activePreviewSublist ??
                  (activePreviewBucket ? null : currentDrillList);
                if (!activeShelfParent) return null;
                return renderSublistsShelfForParent(
                  activeShelfParent,
                  (sub, opts) => {
                    if (opts?.newTab) {
                      onOpenSublistInTab?.(sub.id);
                      return;
                    }
                    if (sub.parentId === currentDrillListId) {
                      setFocusedRowKey(`sublist:${sub.id}`);
                      setPreviewBucketKey(`sublist:${sub.id}`);
                      setInlineEditorItemId(null);
                      setMobilePane("overview");
                      return;
                    }
                    handleDrillIntoSublist(sub.id);
                  },
                );
              })()}
              {rightPaneItems.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed py-12 px-4 text-center space-y-2"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <ListIcon className="w-5 h-5 mx-auto opacity-45" />
                  <p className="text-xs">
                    {rightQueryNorm
                      ? "No matching items."
                      : "No items in this view yet. Add one or select another sublist."}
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
              ) : (
                rightSections.map((sec) => {
                  const panelTitle =
                    sec.label ||
                    activePreviewSublist?.title ||
                    activePreviewBucket?.label ||
                    (drillSublistId ? currentDrillList?.title : scopeLabel) ||
                    "Items";
                  const isAddingHere = addingSectionKey === sec.key;
                  const collapsed = Boolean(
                    collapsedRightSections[sec.key] ?? sec.defaultCollapsed,
                  );
                  const secDropTarget = (() => {
                    if (sec.key.startsWith("st:")) {
                      return {
                        kind: "status" as const,
                        status: sec.key.slice(3) as ListItemStatus,
                      };
                    }
                    if (sec.key.startsWith("branch:")) {
                      const rawId = sec.key.slice("branch:".length);
                      const listId =
                        rawId === "direct"
                          ? (activePreviewSublist?.id ?? currentDrillList?.id)
                          : rawId;
                      return listId ? { kind: "sublist" as const, listId } : null;
                    }
                    if (sec.key.startsWith("sub:")) {
                      const rawId = sec.key.slice("sub:".length);
                      return rawId && rawId !== "__none__"
                        ? { kind: "sublist" as const, listId: rawId }
                        : null;
                    }
                    if (sec.key.startsWith("tt:")) {
                      const label = sec.key.slice(3);
                      if (label === "Untagged") {
                        return { kind: "tag" as const, tag: null };
                      }
                      if (label.startsWith("#")) {
                        return { kind: "tag" as const, tag: label.slice(1) };
                      }
                      return null;
                    }
                    if (sec.key.startsWith("date:") && onDropItemsOnDate) {
                      return {
                        kind: "date" as const,
                        bucket: sec.key.slice("date:".length),
                      };
                    }
                    if (sec.key.startsWith("prov:") && onDropItemsOnProvider) {
                      const provLabel = sec.key.slice("prov:".length);
                      return {
                        kind: "provider" as const,
                        provider:
                          provLabel === "No Provider / Author"
                            ? null
                            : provLabel,
                      };
                    }
                    return null;
                  })();
                  const isSectionDropHover =
                    Boolean(secDropTarget) && rightDropHoverKey === sec.key;
                  const handleSecDragOver = (
                    e: React.DragEvent<HTMLElement>,
                  ) => {
                    if (!secDropTarget || !hasListItemMime(e)) return;
                    if (
                      (e.target as HTMLElement)?.closest?.(
                        "[data-list-item-id]",
                      )
                    ) {
                      setRightDropHoverKey((prev) =>
                        prev === sec.key ? null : prev,
                      );
                      return;
                    }
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setRightDropHoverKey((prev) =>
                      prev === sec.key ? prev : sec.key,
                    );
                  };
                  const handleSecDrop = (e: React.DragEvent<HTMLElement>) => {
                    if (!secDropTarget || !hasListItemMime(e)) return;
                    const itemIds = getDraggedItemIds(e);
                    setRightDropHoverKey(null);
                    setDragHoverTarget(null);
                    onClearDragStates();
                    if (itemIds.length === 0) return;
                    e.preventDefault();
                    const groupItemIds = sec.items.map((i) => i.id);
                    if (secDropTarget.kind === "status") {
                      dispatchDropOnStatus(
                        itemIds,
                        secDropTarget.status,
                        groupItemIds,
                      );
                    } else if (secDropTarget.kind === "sublist") {
                      dispatchDropOnSublist(
                        itemIds,
                        secDropTarget.listId,
                        groupItemIds,
                      );
                    } else if (secDropTarget.kind === "tag") {
                      dispatchDropOnTag(
                        itemIds,
                        secDropTarget.tag,
                        groupItemIds,
                      );
                    } else if (secDropTarget.kind === "date") {
                      dispatchDropOnDate(
                        itemIds,
                        secDropTarget.bucket,
                        groupItemIds,
                      );
                    } else if (secDropTarget.kind === "provider") {
                      dispatchDropOnProvider(
                        itemIds,
                        secDropTarget.provider,
                        groupItemIds,
                      );
                    }
                  };
                  const handleSectionAddSubmit = (e: React.FormEvent) => {
                    e.preventDefault();
                    const trimmed = addingSectionText.trim();
                    if (!trimmed) return;
                    const hints: {
                      listId?: string;
                      status?: ListItemStatus;
                      tag?: string | null;
                      dateKey?: string;
                    } = {};
                    if (activePreviewSublist) hints.listId = activePreviewSublist.id;
                    else if (drillSublistId) hints.listId = drillSublistId;
                    if (activePreviewBucket?.status) {
                      hints.status = activePreviewBucket.status;
                    }
                    if (activePreviewBucket?.tag) {
                      hints.tag = activePreviewBucket.tag;
                    }
                    if (secDropTarget?.kind === "sublist") {
                      hints.listId = secDropTarget.listId;
                    } else if (secDropTarget?.kind === "status") {
                      hints.status = secDropTarget.status;
                    } else if (secDropTarget?.kind === "tag") {
                      hints.tag = secDropTarget.tag;
                    }
                    onQuickAddItem(trimmed, hints);
                    setAddingSectionText("");
                    setAddingSectionKey(null);
                  };
                  const showPanelBody =
                    Boolean(sec.hideHeader) || !collapsed || isAddingHere;
                  return (
                    <section
                      key={sec.key}
                      onDragOver={handleSecDragOver}
                      onDragLeave={(e) => {
                        if (
                          !e.currentTarget.contains(e.relatedTarget as Node)
                        ) {
                          setRightDropHoverKey((prev) =>
                            prev === sec.key ? null : prev,
                          );
                        }
                      }}
                      onDrop={handleSecDrop}
                      className={`rounded-lg border overflow-hidden shadow-sm transition-all ${
                        isSectionDropHover
                          ? "ring-1 ring-[var(--accent)]/60"
                          : ""
                      }`}
                      style={{
                        backgroundColor: isSectionDropHover
                          ? "var(--accent-soft)"
                          : "var(--bg-elevated)",
                        borderColor: isSectionDropHover
                          ? "var(--accent)"
                          : "var(--border-strong)",
                      }}
                    >
                      {!sec.hideHeader && (
                        <div
                          onDragOver={handleSecDragOver}
                          onDrop={handleSecDrop}
                          className={`flex items-center justify-between gap-2 px-3 py-2 transition-colors ${
                            showPanelBody ? "border-b" : ""
                          }`}
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedRightSections((prev) => ({
                                ...prev,
                                [sec.key]: !(
                                  prev[sec.key] ?? sec.defaultCollapsed ?? false
                                ),
                              }))
                            }
                            aria-expanded={!collapsed}
                            className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer hover:text-[var(--text-primary)]"
                            style={{
                              color: isSectionDropHover
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            {collapsed ? (
                              <ChevronRight
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                            ) : (
                              <ChevronDown
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                            )}
                            {sec.pathParts && sec.pathParts.length > 1 ? (
                              <span className="min-w-0 flex items-center gap-1 truncate text-[13px] tracking-tight">
                                {sec.pathParts.slice(0, -1).map((part, idx) => (
                                  <React.Fragment key={`${sec.key}-p-${idx}`}>
                                    <span
                                      className="font-medium truncate"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      {part}
                                    </span>
                                    <ChevronRight
                                      className="w-3 h-3 shrink-0 opacity-55"
                                      style={{ color: "var(--text-muted)" }}
                                    />
                                  </React.Fragment>
                                ))}
                                <span className="font-semibold truncate">
                                  {sec.pathParts[sec.pathParts.length - 1]}
                                </span>
                              </span>
                            ) : (
                              <span className="text-[13px] font-semibold tracking-tight truncate">
                                {panelTitle}
                              </span>
                            )}
                            <span
                              className="text-[11px] font-mono tabular-nums shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {sec.items.length}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (collapsed) {
                                setCollapsedRightSections((prev) => ({
                                  ...prev,
                                  [sec.key]: false,
                                }));
                              }
                              setAddingSectionKey((prev) =>
                                prev === sec.key ? null : sec.key,
                              );
                              setAddingSectionText("");
                            }}
                            className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap shrink-0"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add</span>
                          </button>
                        </div>
                      )}

                      {isAddingHere && (
                        <form
                          onSubmit={handleSectionAddSubmit}
                          className={`px-3 py-2 flex items-center gap-1.5 ${
                            !collapsed ? "border-b" : ""
                          }`}
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <input
                            autoFocus
                            type="text"
                            value={addingSectionText}
                            onChange={(e) => setAddingSectionText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") {
                                setAddingSectionKey(null);
                                setAddingSectionText("");
                              }
                            }}
                            placeholder={`Add to ${panelTitle}...`}
                            className="flex-1 min-w-0 h-7 px-2.5 rounded-md border text-xs outline-none focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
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

                      {!collapsed &&
                        (sec.hasSubGroups ? (
                          <div className="p-2 space-y-2">
                            {sec.subGroups.map((sub) => {
                              const subKey = `${sec.key}::${sub.key}`;
                              const subCollapsed = Boolean(
                                collapsedRightSections[subKey],
                              );
                              return (
                                <div
                                  key={subKey}
                                  className="rounded-lg border overflow-hidden shadow-xs"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  <button
                                    type="button"
                                    aria-expanded={!subCollapsed}
                                    onClick={() =>
                                      setCollapsedRightSections((prev) => ({
                                        ...prev,
                                        [subKey]: !prev[subKey],
                                      }))
                                    }
                                    className={`w-full flex items-center gap-2 px-2.5 py-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left ${
                                      !subCollapsed ? "border-b" : ""
                                    }`}
                                    style={{
                                      borderColor: "var(--border-subtle)",
                                      backgroundColor: "var(--bg-surface)",
                                    }}
                                  >
                                    {subCollapsed ? (
                                      <ChevronRight
                                        className="w-3.5 h-3.5 shrink-0"
                                        style={{ color: "var(--text-muted)" }}
                                      />
                                    ) : (
                                      <ChevronDown
                                        className="w-3.5 h-3.5 shrink-0"
                                        style={{ color: "var(--text-muted)" }}
                                      />
                                    )}
                                    <span
                                      className="text-[13px] font-semibold tracking-tight truncate"
                                      style={{ color: "var(--text-primary)" }}
                                    >
                                      {sub.label}
                                    </span>
                                    <span
                                      className="font-mono tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded shrink-0"
                                      style={{
                                        backgroundColor: "var(--bg-elevated)",
                                        color: "var(--text-muted)",
                                      }}
                                    >
                                      {sub.items.length}
                                    </span>
                                  </button>
                                  {!subCollapsed &&
                                    (rightLayout === "grid" ? (
                                      <div className="p-3">
                                        <div className={gridClassName}>
                                          {sub.items.map((item) => (
                                            <div
                                              key={item.id}
                                              className="relative group"
                                              onClickCapture={(e) => {
                                                if (!useInlineEditor) return;
                                                if (
                                                  (
                                                    e.target as HTMLElement
                                                  )?.closest(
                                                    "button, a, input, [role='checkbox']",
                                                  )
                                                ) {
                                                  return;
                                                }
                                                e.preventDefault();
                                                e.stopPropagation();
                                                handleOpenInlineEditor(item.id);
                                              }}
                                            >
                                              {renderCard(item)}
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="overflow-x-auto">
                                        <div className="min-w-max w-full">
                                          {renderTableHeader?.(`split:${subKey}`)}
                                          <div className="divide-y divide-[var(--border-subtle)]">
                                            {sub.items.map((item) => (
                                              <div
                                                key={item.id}
                                                className="group hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
                                                onClickCapture={(e) => {
                                                  if (!useInlineEditor) return;
                                                  if (
                                                    (
                                                      e.target as HTMLElement
                                                    )?.closest(
                                                      "button, a, input, [role='checkbox']",
                                                    )
                                                  ) {
                                                    return;
                                                  }
                                                  e.preventDefault();
                                                  e.stopPropagation();
                                                  handleOpenInlineEditor(item.id);
                                                }}
                                              >
                                                {renderTableRow(item)}
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      </div>
                                    ))}
                                </div>
                              );
                            })}
                          </div>
                        ) : rightLayout === "grid" ? (
                          <div className="p-3">
                            <div className={gridClassName}>
                              {sec.items.map((item) => (
                                <div
                                  key={item.id}
                                  className="relative group"
                                  onClickCapture={(e) => {
                                    if (!useInlineEditor) return;
                                    if (
                                      (e.target as HTMLElement)?.closest(
                                        "button, a, input, [role='checkbox']",
                                      )
                                    ) {
                                      return;
                                    }
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleOpenInlineEditor(item.id);
                                  }}
                                >
                                  {renderCard(item)}
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <div className="min-w-max w-full">
                              {renderTableHeader?.(`split:${sec.key}`)}
                              <div className="divide-y divide-[var(--border-subtle)]">
                                {sec.items.map((item) => (
                                  <div
                                    key={item.id}
                                    className="group hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
                                    onClickCapture={(e) => {
                                      if (!useInlineEditor) return;
                                      if (
                                        (e.target as HTMLElement)?.closest(
                                          "button, a, input, [role='checkbox']",
                                        )
                                      ) {
                                        return;
                                      }
                                      e.preventDefault();
                                      e.stopPropagation();
                                      handleOpenInlineEditor(item.id);
                                    }}
                                  >
                                    {renderTableRow(item)}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        ))}
                    </section>
                  );
                })
              )}
            </div>
          </>
        );
        })()}
      </div>

      {rowContextMenu && (() => {
        const hasActiveFilter = Boolean(previewBucketKey || drillSublistId);
        const expandAllParents = () => {
          const next: Record<string, boolean> = {};
          listTreeChildrenMap.forEach((kids, pid) => {
            if (kids.length > 0) next[pid] = true;
          });
          setExpandedSublistIds(next);
        };
        const collapseAllParents = () => setExpandedSublistIds({});
        const anyExpanded = Object.values(expandedSublistIds).some(Boolean);
        let menuTitle = "Root Scope";
        let menuItems: SplitSidebarContextMenuItem[] = [];

        if (rowContextMenu.kind === "root") {
          menuTitle = "Root Scope";
          menuItems = [
            {
              kind: "action",
              key: "root-new-item",
              label: "New Item Here",
              icon: <Plus className="w-3.5 h-3.5" />,
              onSelect: () => {
                setQuickAddOpen(true);
                window.setTimeout(() => quickAddInputRef.current?.focus(), 0);
              },
            },
            ...(onCreateSublist
              ? [
                  {
                    kind: "action" as const,
                    key: "root-new-sublist",
                    label: "New Sublist",
                    icon: <FolderPlus className="w-3.5 h-3.5" />,
                    onSelect: () => {
                      if (
                        drillSublistId &&
                        currentDrillList &&
                        onCreateSublistFor
                      ) {
                        onCreateSublistFor(currentDrillList);
                      } else {
                        onCreateSublist();
                      }
                    },
                  },
                ]
              : []),
            { kind: "divider", key: "root-div-1" },
            {
              kind: "action",
              key: "root-expand-toggle",
              label: anyExpanded ? "Collapse All Groups" : "Expand All Groups",
              icon: anyExpanded ? (
                <FoldVertical className="w-3.5 h-3.5" />
              ) : (
                <UnfoldVertical className="w-3.5 h-3.5" />
              ),
              onSelect: anyExpanded ? collapseAllParents : expandAllParents,
            },
            ...(hasActiveFilter
              ? [
                  {
                    kind: "action" as const,
                    key: "root-clear-filter",
                    label: "Clear Active Filter",
                    icon: <RotateCcw className="w-3.5 h-3.5" />,
                    onSelect: () => {
                      if (previewBucketKey) setPreviewBucketKey(null);
                      else setDrillSublistId(null);
                      setInlineEditorItemId(null);
                      setMobilePane("overview");
                    },
                  },
                ]
              : []),
          ];
        } else if (rowContextMenu.kind === "sublist") {
          const { sub, hasChildren, isExpanded } = rowContextMenu;
          menuTitle = sub.title;
          menuItems = [
            {
              kind: "action",
              key: "sub-drill",
              label: "Open / Drill Into",
              icon: <FolderOpen className="w-3.5 h-3.5" />,
              onSelect: () => handleDrillIntoSublist(sub.id),
            },
            ...(onOpenSublistInTab
              ? [
                  {
                    kind: "action" as const,
                    key: "sub-open-tab",
                    label: "Open in New Tab",
                    icon: <SquareArrowOutUpRight className="w-3.5 h-3.5" />,
                    onSelect: () => onOpenSublistInTab(sub.id),
                  },
                ]
              : []),
            { kind: "divider", key: "sub-div-1" },
            {
              kind: "action",
              key: "sub-new-item",
              label: "New Item Inside",
              icon: <Plus className="w-3.5 h-3.5" />,
              onSelect: () => {
                setPreviewBucketKey(`sublist:${sub.id}`);
                setQuickAddOpen(true);
                window.setTimeout(() => quickAddInputRef.current?.focus(), 0);
              },
            },
            ...(onCreateSublistFor
              ? [
                  {
                    kind: "action" as const,
                    key: "sub-new-child",
                    label: "New Sublist",
                    icon: <FolderPlus className="w-3.5 h-3.5" />,
                    onSelect: () => onCreateSublistFor(sub),
                  },
                ]
              : []),
            ...(hasChildren
              ? [
                  {
                    kind: "action" as const,
                    key: "sub-toggle-expand",
                    label: isExpanded ? "Collapse Children" : "Expand Children",
                    icon: isExpanded ? (
                      <FoldVertical className="w-3.5 h-3.5" />
                    ) : (
                      <UnfoldVertical className="w-3.5 h-3.5" />
                    ),
                    onSelect: () =>
                      setExpandedSublistIds((prev) => ({
                        ...prev,
                        [sub.id]: !prev[sub.id],
                      })),
                  },
                ]
              : []),
            ...(onEditSublist
              ? [
                  { kind: "divider" as const, key: "sub-div-2" },
                  {
                    kind: "action" as const,
                    key: "sub-edit",
                    label: "Rename & Appearance…",
                    icon: <Pencil className="w-3.5 h-3.5" />,
                    onSelect: () => onEditSublist(sub),
                  },
                  {
                    kind: "action" as const,
                    key: "sub-move",
                    label: "Move / Nest Under…",
                    icon: <FolderInput className="w-3.5 h-3.5" />,
                    onSelect: () => onEditSublist(sub),
                  },
                ]
              : []),
            ...(onDeleteSublist
              ? [
                  { kind: "divider" as const, key: "sub-div-3" },
                  {
                    kind: "action" as const,
                    key: "sub-delete",
                    label: "Delete Sublist…",
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                    danger: true,
                    onSelect: () => onDeleteSublist(sub),
                  },
                ]
              : []),
          ];
        } else {
          const { bucket } = rowContextMenu;
          menuTitle = bucket.label;
          const isActiveBucket = previewBucketKey === bucket.key;
          menuItems = [
            {
              kind: "action",
              key: "bucket-preview",
              label: "Preview on Right Canvas",
              icon: <Layers className="w-3.5 h-3.5" />,
              onSelect: () => {
                setFocusedRowKey(bucket.key);
                setPreviewBucketKey(bucket.key);
                setInlineEditorItemId(null);
                setMobilePane("overview");
              },
            },
            {
              kind: "action",
              key: "bucket-new-item",
              label: bucket.tag
                ? `New Item Tagged #${bucket.tag}`
                : bucket.status
                  ? `New ${bucket.label} Item`
                  : "New Item Here",
              icon: <Plus className="w-3.5 h-3.5" />,
              onSelect: () => {
                setFocusedRowKey(bucket.key);
                setPreviewBucketKey(bucket.key);
                setQuickAddOpen(true);
                window.setTimeout(() => quickAddInputRef.current?.focus(), 0);
              },
            },
            { kind: "divider", key: "bucket-div-1" },
            {
              kind: "action",
              key: "bucket-toggle-collapse",
              label: collapsedRightSections[bucket.key]
                ? "Expand Section"
                : "Collapse Section",
              icon: collapsedRightSections[bucket.key] ? (
                <UnfoldVertical className="w-3.5 h-3.5" />
              ) : (
                <FoldVertical className="w-3.5 h-3.5" />
              ),
              onSelect: () =>
                setCollapsedRightSections((prev) => ({
                  ...prev,
                  [bucket.key]: !prev[bucket.key],
                })),
            },
            ...(isActiveBucket || hasActiveFilter
              ? [
                  {
                    kind: "action" as const,
                    key: "bucket-clear",
                    label: "Clear Active Filter",
                    icon: <RotateCcw className="w-3.5 h-3.5" />,
                    onSelect: () => {
                      setPreviewBucketKey(null);
                      setInlineEditorItemId(null);
                      setMobilePane("overview");
                    },
                  },
                ]
              : []),
          ];
        }

        return (
          <SplitSidebarContextMenu
            open={Boolean(rowContextMenu)}
            x={rowContextMenu.x}
            y={rowContextMenu.y}
            title={menuTitle}
            items={menuItems}
            onClose={() => setRowContextMenu(null)}
          />
        );
      })()}
    </div>
  );
};
