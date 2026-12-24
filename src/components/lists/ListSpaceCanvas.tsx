import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns2,
  FileText,
  FolderOpen,
  GitBranch,
  Kanban,
  LayoutGrid,
  List,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { DynamicIcon } from "../IconLibrary";
import { ListItemTabEditor } from "./ListItemTabEditor";
import {
  buildListTreeIndex,
  getDescendantListIds,
  getListAncestors,
} from "../../lib/listTree";
import { getListItemProvider, getListItemTopics } from "../../utils/listTaxonomy";
import {
  isReferenceList,
  resolveListSpace,
  resolveSpaceOrListIcon,
} from "../../lib/listSpaceUtils";
import { formatShortDate } from "../../utils/date";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import type {
  BookNoteLink,
  ListCollection,
  ListItem,
  ListItemStatus,
  ListSpace,
  ListSpaceLayout,
} from "../../types";

type SpaceSortMode = "order" | "updated" | "status" | "title";

const LAYOUT_TABS: Array<{
  id: ListSpaceLayout;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "bento", label: "Portal Bento", icon: LayoutGrid },
  { id: "map", label: "Unified Map", icon: GitBranch },
  { id: "kanban", label: "Kanban", icon: Kanban },
  { id: "split", label: "Split", icon: Columns2 },
  { id: "feed", label: "Items Feed", icon: List },
];

const STATUS_LABELS: Record<ListItemStatus, string> = {
  inbox: "Inbox",
  processing: "In Progress",
  done: "Completed",
  evergreen: "Evergreen",
  "maybe-later": "Maybe Later",
  dropped: "Dropped",
};

interface ListSpaceCanvasProps {
  space: ListSpace;
  lists: ListCollection[];
  allItems: ListItem[];
  onEditSpace: (space: ListSpace) => void;
  onUpdateSpace: (
    id: string,
    updates: Partial<Omit<ListSpace, "id" | "createdAt">>,
  ) => void;
  onUnpinItemFromSpace: (spaceId: string, itemId: string) => void;
  onOpenItem: (
    itemId: string,
    options?: { newTab?: boolean; preview?: boolean },
  ) => void;
  onOpenList: (listId: string) => void;
  onCreateItem: (listId: string) => void;
  onToggleItemComplete: (item: ListItem) => void;
  onMoveItemToList: (itemId: string, targetListId: string) => void;
  onJumpToBookLocation?: (bookLink: BookNoteLink) => void;
  onJumpToNote?: (noteId: string) => void;
}

export const ListSpaceCanvas: React.FC<ListSpaceCanvasProps> = ({
  space,
  lists,
  allItems,
  onEditSpace,
  onUpdateSpace,
  onUnpinItemFromSpace,
  onOpenItem,
  onOpenList,
  onCreateItem,
  onToggleItemComplete,
  onMoveItemToList,
  onJumpToBookLocation,
  onJumpToNote,
}) => {
  const [drilledListId, setDrilledListId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SpaceSortMode>("updated");
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>(
    {},
  );
  const [collapsedMapNodes, setCollapsedMapNodes] = useState<
    Record<string, boolean>
  >({});
  const [splitSelectedListId, setSplitSelectedListId] = useState<string | null>(
    null,
  );
  const [splitSelectedItemId, setSplitSelectedItemId] = useState<string | null>(
    null,
  );
  const [splitScopePickerOpen, setSplitScopePickerOpen] = useState(false);
  const [splitScopeQuery, setSplitScopeQuery] = useState("");
  const [mobileSplitPane, setMobileSplitPane] = useState<"list" | "editor">(
    "list",
  );
  const [splitLinkedPaneOpen, setSplitLinkedPaneOpen] = useState(false);
  const [kanbanDragItemId, setKanbanDragItemId] = useState<string | null>(null);
  const [kanbanDropColKey, setKanbanDropColKey] = useState<string | null>(null);

  useEffect(() => {
    setDrilledListId(null);
    setSearch("");
    setExpandedCards({});
    setCollapsedMapNodes({});
    setSplitSelectedListId(null);
    setSplitSelectedItemId(null);
    setSplitScopePickerOpen(false);
    setSplitScopeQuery("");
    setMobileSplitPane("list");
  }, [space.id]);

  useEffect(() => {
    if (!splitScopePickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSplitScopePickerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [splitScopePickerOpen]);

  useBackHandler(splitScopePickerOpen, BACK_PRIORITY.MODAL, () => {
    setSplitScopePickerOpen(false);
  });

  useBackHandler(
    (space.defaultLayout || "bento") === "split" && mobileSplitPane === "editor",
    BACK_PRIORITY.SUBSCREEN,
    () => {
      if (typeof window !== "undefined" && window.innerWidth >= 768) {
        return false;
      }
      setMobileSplitPane("list");
      return true;
    },
  );

  const listTreeIndex = useMemo(() => buildListTreeIndex(lists), [lists]);
  const listMap = listTreeIndex.byId;
  const listChildrenMap = listTreeIndex.childrenMap;

  const resolved = useMemo(
    () => resolveListSpace({ space, lists, listMap, allItems }),
    [space, lists, listMap, allItems],
  );

  const activeDrilledList = useMemo(() => {
    if (!drilledListId) return null;
    if (!resolved.includedListIds.has(drilledListId)) return null;
    return listMap.get(drilledListId) ?? null;
  }, [drilledListId, resolved.includedListIds, listMap]);

  const drilledBreadcrumbs = useMemo(() => {
    if (!activeDrilledList) return [];
    return getListAncestors(activeDrilledList.id, listMap).filter((anc) =>
      resolved.includedListIds.has(anc.id),
    );
  }, [activeDrilledList, listMap, resolved.includedListIds]);

  const activeLayout: ListSpaceLayout = space.defaultLayout || "bento";
  const itemsPerCard = space.itemsPerCard || 5;
  const showPinnedStrip = space.showPinnedStrip !== false;
  const normalizedSearch = search.trim().toLowerCase();

  const sortItemsList = useMemo(() => {
    return (list: ListItem[]): ListItem[] => {
      const copy = [...list];
      copy.sort((a, b) => {
        if (sortBy === "order") {
          const ao =
            typeof a.sortOrder === "number" ? a.sortOrder : Number.MAX_SAFE_INTEGER;
          const bo =
            typeof b.sortOrder === "number" ? b.sortOrder : Number.MAX_SAFE_INTEGER;
          if (ao !== bo) return ao - bo;
        }
        if (sortBy === "status") {
          const aDone = a.status === "done" ? 1 : 0;
          const bDone = b.status === "done" ? 1 : 0;
          if (aDone !== bDone) return aDone - bDone;
          const aPin = resolved.pinnedItemIdSet.has(a.id) ? 1 : 0;
          const bPin = resolved.pinnedItemIdSet.has(b.id) ? 1 : 0;
          if (aPin !== bPin) return bPin - aPin;
        }
        if (sortBy === "title") {
          return (a.title || "Untitled Item").localeCompare(
            b.title || "Untitled Item",
          );
        }
        const aTime = new Date(a.updatedAt || a.createdAt).getTime();
        const bTime = new Date(b.updatedAt || b.createdAt).getTime();
        return bTime - aTime || a.id.localeCompare(b.id);
      });
      return copy;
    };
  }, [sortBy, resolved.pinnedItemIdSet]);

  const itemMatchesSearch = useMemo(() => {
    return (item: ListItem): boolean => {
      if (!normalizedSearch) return true;
      if ((item.title || "Untitled Item").toLowerCase().includes(normalizedSearch)) {
        return true;
      }
      if (getListItemProvider(item).toLowerCase().includes(normalizedSearch)) {
        return true;
      }
      if (getListItemTopics(item).some((t) => t.toLowerCase().includes(normalizedSearch))) {
        return true;
      }
      if ((item.url || "").toLowerCase().includes(normalizedSearch)) {
        return true;
      }
      if ((item.tags || []).some((t) => t.toLowerCase().includes(normalizedSearch))) {
        return true;
      }
      const listName = listMap.get(item.listId)?.title.toLowerCase() || "";
      if (listName.includes(normalizedSearch)) return true;
      return (item.contentPreview || "").toLowerCase().includes(normalizedSearch);
    };
  }, [normalizedSearch, listMap]);

  const scopedListIds = useMemo(() => {
    if (!activeDrilledList) return resolved.includedListIds;
    const next = new Set<string>();
    const desc = getDescendantListIds(activeDrilledList.id, listChildrenMap);
    for (const d of desc) {
      if (resolved.includedListIds.has(d)) next.add(d);
    }
    return next;
  }, [activeDrilledList, resolved.includedListIds, listChildrenMap]);

  const scopedMatchedItems = useMemo(() => {
    const base = activeDrilledList
      ? resolved.allMatchedItems.filter((it) => scopedListIds.has(it.listId))
      : resolved.allMatchedItems;
    return sortItemsList(base.filter(itemMatchesSearch));
  }, [
    activeDrilledList,
    resolved.allMatchedItems,
    scopedListIds,
    sortItemsList,
    itemMatchesSearch,
  ]);

  const directItemsByList = useMemo(() => {
    const map = new Map<string, ListItem[]>();
    for (const listId of resolved.includedListIds) {
      map.set(listId, []);
    }
    for (const item of resolved.allMatchedItems) {
      if (map.has(item.listId)) {
        map.get(item.listId)!.push(item);
      }
    }
    for (const [k, arr] of map.entries()) {
      map.set(k, sortItemsList(arr));
    }
    return map;
  }, [resolved.includedListIds, resolved.allMatchedItems, sortItemsList]);

  const getSubtreeItems = useMemo(() => {
    return (listId: string): ListItem[] => {
      const desc = getDescendantListIds(listId, listChildrenMap);
      const collected: ListItem[] = [];
      for (const id of desc) {
        if (!resolved.includedListIds.has(id)) continue;
        const arr = directItemsByList.get(id);
        if (arr) collected.push(...arr);
      }
      return sortItemsList(collected.filter(itemMatchesSearch));
    };
  }, [
    listChildrenMap,
    resolved.includedListIds,
    directItemsByList,
    sortItemsList,
    itemMatchesSearch,
  ]);

  const displayLists = useMemo(() => {
    const base = activeDrilledList
      ? (listChildrenMap.get(activeDrilledList.id) || []).filter((c) =>
          resolved.includedListIds.has(c.id),
        )
      : resolved.entryLists;
    if (!normalizedSearch) return base;
    return base.filter((l) => {
      if (l.title.toLowerCase().includes(normalizedSearch)) return true;
      const children = (listChildrenMap.get(l.id) || []).filter((c) =>
        resolved.includedListIds.has(c.id),
      );
      if (children.some((c) => c.title.toLowerCase().includes(normalizedSearch))) {
        return true;
      }
      return getSubtreeItems(l.id).length > 0;
    });
  }, [
    activeDrilledList,
    listChildrenMap,
    resolved.includedListIds,
    resolved.entryLists,
    normalizedSearch,
    getSubtreeItems,
  ]);

  const visibleStandaloneItems = useMemo(() => {
    if (activeDrilledList) return [];
    return sortItemsList(resolved.standaloneExtraItems.filter(itemMatchesSearch));
  }, [
    activeDrilledList,
    resolved.standaloneExtraItems,
    sortItemsList,
    itemMatchesSearch,
  ]);

  const orderedIncludedLists = useMemo(() => {
    const ordered: Array<{ list: ListCollection; depth: number }> = [];
    const seen = new Set<string>();
    const walk = (nodes: ListCollection[], depth: number) => {
      for (const l of nodes) {
        if (seen.has(l.id) || !resolved.includedListIds.has(l.id)) continue;
        seen.add(l.id);
        ordered.push({ list: l, depth });
        const children = (listChildrenMap.get(l.id) || []).filter((c) =>
          resolved.includedListIds.has(c.id),
        );
        walk(children, depth + 1);
      }
    };
    const roots = activeDrilledList
      ? [activeDrilledList]
      : resolved.entryLists;
    walk(roots, 0);
    return ordered;
  }, [
    activeDrilledList,
    resolved.entryLists,
    resolved.includedListIds,
    listChildrenMap,
  ]);

  // 2-Pane Split state
  const effectiveSplitScopeKey = useMemo(() => {
    if (
      splitSelectedListId &&
      (splitSelectedListId === "__all__" ||
        splitSelectedListId === "__standalone__" ||
        scopedListIds.has(splitSelectedListId))
    ) {
      return splitSelectedListId;
    }
    if (activeDrilledList) return activeDrilledList.id;
    return orderedIncludedLists[0]?.list.id ?? "__all__";
  }, [
    splitSelectedListId,
    scopedListIds,
    activeDrilledList,
    orderedIncludedLists,
  ]);

  const splitItemsList = useMemo(() => {
    if (effectiveSplitScopeKey === "__all__") {
      return scopedMatchedItems;
    }
    if (effectiveSplitScopeKey === "__standalone__") {
      return visibleStandaloneItems;
    }
    const direct = (directItemsByList.get(effectiveSplitScopeKey) || []).filter(
      itemMatchesSearch,
    );
    return direct.length > 0 ? direct : getSubtreeItems(effectiveSplitScopeKey);
  }, [
    effectiveSplitScopeKey,
    scopedMatchedItems,
    visibleStandaloneItems,
    directItemsByList,
    itemMatchesSearch,
    getSubtreeItems,
  ]);

  const effectiveSplitItem = useMemo(() => {
    if (splitItemsList.length === 0) return null;
    if (splitSelectedItemId) {
      const match = splitItemsList.find((it) => it.id === splitSelectedItemId);
      if (match) return match;
    }
    return splitItemsList[0];
  }, [splitItemsList, splitSelectedItemId]);

  const effectiveSplitItemIndex = useMemo(() => {
    if (!effectiveSplitItem) return -1;
    return splitItemsList.findIndex((it) => it.id === effectiveSplitItem.id);
  }, [splitItemsList, effectiveSplitItem]);

  const effectiveSplitScopeMeta = useMemo(() => {
    if (effectiveSplitScopeKey === "__all__") {
      return {
        kind: "all" as const,
        label: `All in ${activeDrilledList ? activeDrilledList.title : space.name}`,
        icon: "FolderOpen",
        count: scopedMatchedItems.length,
        listId: activeDrilledList?.id ?? orderedIncludedLists[0]?.list.id ?? null,
      };
    }
    if (effectiveSplitScopeKey === "__standalone__") {
      return {
        kind: "standalone" as const,
        label: "Pinned & Rules",
        icon: "Sparkles",
        count: visibleStandaloneItems.length,
        listId: null,
      };
    }
    const l = listMap.get(effectiveSplitScopeKey);
    return {
      kind: "list" as const,
      label: l?.title || "List",
      icon: resolveSpaceOrListIcon(l?.icon, "ListChecks"),
      count: splitItemsList.length,
      listId: l?.id ?? null,
    };
  }, [
    effectiveSplitScopeKey,
    activeDrilledList,
    space.name,
    scopedMatchedItems.length,
    visibleStandaloneItems.length,
    orderedIncludedLists,
    listMap,
    splitItemsList.length,
  ]);

  const normalizedScopeQuery = splitScopeQuery.trim().toLowerCase();

  // Feed groups
  const feedGroups = useMemo(() => {
    const groups: Array<{
      key: string;
      list: ListCollection | null;
      title: string;
      path: string;
      items: ListItem[];
    }> = [];

    const byList = new Map<string, ListItem[]>();
    const standalone: ListItem[] = [];

    for (const item of scopedMatchedItems) {
      if (scopedListIds.has(item.listId)) {
        const arr = byList.get(item.listId) || [];
        arr.push(item);
        byList.set(item.listId, arr);
      } else {
        standalone.push(item);
      }
    }

    for (const { list } of orderedIncludedLists) {
      const arr = byList.get(list.id);
      if (!arr || arr.length === 0) continue;
      const chain = getListAncestors(list.id, listMap).slice(0, -1);
      groups.push({
        key: list.id,
        list,
        title: list.title,
        path: chain.map((c) => c.title).join(" / "),
        items: arr,
      });
    }

    if (standalone.length > 0) {
      groups.push({
        key: "__standalone__",
        list: null,
        title: "Pinned & Rule-Matched Items",
        path: "",
        items: standalone,
      });
    }
    return groups;
  }, [scopedMatchedItems, scopedListIds, orderedIncludedLists, listMap]);

  const spaceIconName = resolveSpaceOrListIcon(space.icon, "LayoutGrid");
  const isEmptySpace =
    resolved.includedLists.length === 0 &&
    resolved.explicitPinnedItems.length === 0 &&
    !resolved.hasDynamicRules;

  const mapExpandableIds = useMemo(
    () =>
      orderedIncludedLists
        .filter(({ list }) => {
          const childLists = (listChildrenMap.get(list.id) || []).filter((c) =>
            resolved.includedListIds.has(c.id),
          );
          const direct = directItemsByList.get(list.id) || [];
          return childLists.length > 0 || direct.length > 0;
        })
        .map(({ list }) => list.id),
    [
      orderedIncludedLists,
      listChildrenMap,
      resolved.includedListIds,
      directItemsByList,
    ],
  );

  const areAllMapCollapsed =
    mapExpandableIds.length > 0 &&
    mapExpandableIds.every((id) => Boolean(collapsedMapNodes[id]));

  const toggleAllMapNodes = () => {
    if (areAllMapCollapsed) {
      setCollapsedMapNodes({});
    } else {
      const next: Record<string, boolean> = {};
      mapExpandableIds.forEach((id) => {
        next[id] = true;
      });
      setCollapsedMapNodes(next);
    }
  };

  const renderItemLeadingControl = (item: ListItem, compact = false) => {
    const parentList = listMap.get(item.listId);
    const referenceOnly = isReferenceList(parentList);
    if (referenceOnly) {
      return (
        <FileText
          className={`${compact ? "w-3.5 h-3.5" : "w-3.5 h-3.5"} shrink-0 opacity-75`}
          style={{ color: "var(--text-muted)" }}
        />
      );
    }
    const isDone = item.status === "done";
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleItemComplete(item);
        }}
        aria-label={
          isDone
            ? `Mark "${item.title || "item"}" incomplete`
            : `Mark "${item.title || "item"}" completed`
        }
        className="w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer"
        style={{
          backgroundColor: isDone ? "var(--accent)" : "transparent",
          borderColor: isDone ? "var(--accent)" : "var(--border-strong)",
          color: "var(--accent-fg)",
        }}
      >
        {isDone && <Check className="w-2.5 h-2.5 stroke-[2.5]" />}
      </button>
    );
  };

  const renderMapBranch = (
    list: ListCollection,
    depth: number,
    ancestorContinuations: boolean[],
    isLastSibling: boolean,
    visited: Set<string>,
  ): React.ReactNode => {
    if (visited.has(list.id)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(list.id);

    const childLists = (listChildrenMap.get(list.id) || []).filter(
      (c) =>
        resolved.includedListIds.has(c.id) &&
        (!normalizedSearch ||
          c.title.toLowerCase().includes(normalizedSearch) ||
          getSubtreeItems(c.id).length > 0),
    );
    const directItems = (directItemsByList.get(list.id) || []).filter(
      itemMatchesSearch,
    );
    const hasBranch = childLists.length > 0 || directItems.length > 0;
    const isExpanded = normalizedSearch ? hasBranch : !collapsedMapNodes[list.id];
    const subtreeCount = getSubtreeItems(list.id).length;

    return (
      <div key={list.id} className="relative">
        <div className="flex items-stretch">
          {depth > 0 && (
            <div className="flex items-stretch shrink-0" aria-hidden="true">
              {ancestorContinuations.map((hasLine, idx) => (
                <div key={idx} className="relative w-6 shrink-0">
                  {hasLine && (
                    <span
                      className="absolute top-0 bottom-0 left-3 w-px"
                      style={{ backgroundColor: "var(--spine-line)" }}
                    />
                  )}
                </div>
              ))}
              <div className="relative w-6 shrink-0">
                <span
                  className="absolute top-0 left-3 w-3 h-1/2 border-l border-b rounded-bl-md"
                  style={{ borderColor: "var(--spine-line)" }}
                />
                {!isLastSibling && (
                  <span
                    className="absolute top-1/2 bottom-0 left-3 w-px"
                    style={{ backgroundColor: "var(--spine-line)" }}
                  />
                )}
              </div>
            </div>
          )}

          <div className="flex-1 min-w-0 py-1">
            <div
              className="group relative flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors hover:border-[var(--border-strong)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {hasBranch && isExpanded && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 -bottom-[5px] w-px h-[5px]"
                  style={{ backgroundColor: "var(--spine-line)" }}
                />
              )}
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {hasBranch ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedMapNodes((prev) => ({
                        ...prev,
                        [list.id]: !prev[list.id],
                      }))
                    }
                    className="w-6 h-6 -ml-1 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                    style={{ color: "var(--text-muted)" }}
                    aria-label={
                      isExpanded
                        ? `Collapse ${list.title}`
                        : `Expand ${list.title}`
                    }
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                ) : (
                  <span className="w-6 h-6 -ml-1 flex items-center justify-center shrink-0">
                    <span
                      className="w-1.5 h-1.5 rounded-full opacity-35"
                      style={{ backgroundColor: "var(--text-muted)" }}
                    />
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setDrilledListId(list.id)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <DynamicIcon
                    name={resolveSpaceOrListIcon(list.icon, "ListChecks")}
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span
                    className="font-display text-[13.5px] font-semibold truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {list.title}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {subtreeCount} {subtreeCount === 1 ? "item" : "items"}
                </span>
                <button
                  type="button"
                  onClick={() => onCreateItem(list.id)}
                  title={`New item in ${list.title}`}
                  aria-label={`New item in ${list.title}`}
                  className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <Plus className="w-3 h-3" />
                  <span>Item</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {hasBranch && isExpanded && (
          <div>
            {childLists.map((child, idx) =>
              renderMapBranch(
                child,
                depth + 1,
                depth > 0
                  ? [...ancestorContinuations, !isLastSibling]
                  : ancestorContinuations,
                idx === childLists.length - 1 && directItems.length === 0,
                nextVisited,
              ),
            )}

            {directItems.length > 0 && (
              <div className="max-h-[260px] overflow-y-auto overscroll-auto pr-1">
                {directItems.map((item, idx) => {
                  const isLastItem = idx === directItems.length - 1;
                  const isSpacePinned = resolved.pinnedItemIdSet.has(item.id);
                  const isDone =
                    !isReferenceList(listMap.get(item.listId)) &&
                    item.status === "done";
                  return (
                    <div key={item.id} className="flex items-stretch">
                      <div
                        className="flex items-stretch shrink-0"
                        aria-hidden="true"
                      >
                        {(depth > 0
                          ? [...ancestorContinuations, !isLastSibling]
                          : ancestorContinuations
                        ).map((hasLine, cIdx) => (
                          <div key={cIdx} className="relative w-6 shrink-0">
                            {hasLine && (
                              <span
                                className="absolute top-0 bottom-0 left-3 w-px"
                                style={{ backgroundColor: "var(--spine-line)" }}
                              />
                            )}
                          </div>
                        ))}
                        <div className="relative w-6 shrink-0">
                          <span
                            className="absolute top-0 left-3 w-3 h-1/2 border-l border-b rounded-bl-md"
                            style={{ borderColor: "var(--spine-line)" }}
                          />
                          {!isLastItem && (
                            <span
                              className="absolute top-1/2 bottom-0 left-3 w-px"
                              style={{ backgroundColor: "var(--spine-line)" }}
                            />
                          )}
                        </div>
                      </div>

                      <div className="flex-1 min-w-0 py-0.5">
                        <div
                          onClick={(e) =>
                            onOpenItem(item.id, {
                              newTab: e.ctrlKey || e.metaKey,
                            })
                          }
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onOpenItem(item.id);
                            }
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {renderItemLeadingControl(item, true)}
                            <span
                              className={`text-xs font-medium truncate ${
                                isDone ? "line-through opacity-60" : ""
                              }`}
                              style={{ color: "var(--text-primary)" }}
                            >
                              {item.title || "Untitled Item"}
                            </span>
                            {isSpacePinned && (
                              <Pin
                                className="w-2.5 h-2.5 shrink-0"
                                style={{ color: "var(--accent)" }}
                              />
                            )}
                          </span>
                          <span
                            className="text-[11px] font-mono tabular-nums shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {formatShortDate(item.updatedAt || item.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Toggleable Pinned Items Strip */}
      {showPinnedStrip &&
        !activeDrilledList &&
        resolved.pinnedStripItems.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
                style={{ color: "var(--text-muted)" }}
              >
                <Pin className="w-3 h-3" style={{ color: "var(--accent)" }} />
                <span>Pinned Items</span>
              </span>
              <span
                className="text-[11px] font-mono tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {resolved.pinnedStripItems.length}
              </span>
            </div>

            <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {resolved.pinnedStripItems.map((item) => {
                const parentList = listMap.get(item.listId) || null;
                const isExplicitPin = resolved.pinnedItemIdSet.has(item.id);
                const isDone =
                  !isReferenceList(parentList) && item.status === "done";
                return (
                  <div
                    key={item.id}
                    className="group relative min-w-[185px] max-w-[235px] shrink-0 rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        if (activeLayout === "split") {
                          setSplitSelectedItemId(item.id);
                          setSplitSelectedListId(item.listId || "__all__");
                          setMobileSplitPane("editor");
                        } else {
                          onOpenItem(item.id, {
                            newTab: e.ctrlKey || e.metaKey,
                          });
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onOpenItem(item.id);
                        }
                      }}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      {renderItemLeadingControl(item, true)}
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-xs font-medium truncate ${
                            isDone ? "line-through opacity-60" : ""
                          }`}
                          style={{ color: "var(--text-primary)" }}
                        >
                          {item.title || "Untitled Item"}
                        </div>
                        <div
                          className="text-[10.5px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {parentList ? parentList.title : "Pinned item"}
                        </div>
                      </div>
                    </div>
                    {isExplicitPin && (
                      <button
                        type="button"
                        onClick={() => onUnpinItemFromSpace(space.id, item.id)}
                        title="Remove from Space pinned items"
                        aria-label={`Unpin ${item.title || "item"} from Space`}
                        className="w-5 h-5 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-opacity"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <PinOff className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

      {/* Interactive Drill-Down Breadcrumb Bar inside Space */}
      {activeDrilledList && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-1 flex-wrap min-w-0">
            <button
              type="button"
              onClick={() => setDrilledListId(null)}
              className="hover:underline font-medium cursor-pointer inline-flex items-center gap-1"
              style={{ color: "var(--text-secondary)" }}
            >
              <DynamicIcon name={spaceIconName} className="w-3.5 h-3.5" />
              <span>{space.name}</span>
            </button>
            {drilledBreadcrumbs.map((l, idx) => {
              const isLast = idx === drilledBreadcrumbs.length - 1;
              return (
                <React.Fragment key={l.id}>
                  <ChevronRight
                    className="w-3.5 h-3.5 shrink-0 opacity-60"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <button
                    type="button"
                    onClick={() => setDrilledListId(l.id)}
                    className={`truncate max-w-[190px] hover:underline cursor-pointer ${
                      isLast ? "font-semibold" : "font-medium"
                    }`}
                    style={{
                      color: isLast
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                    }}
                  >
                    {l.title}
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onCreateItem(activeDrilledList.id)}
              className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
              style={{ color: "var(--accent)" }}
            >
              <Plus className="w-3 h-3" />
              <span>Item here</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenList(activeDrilledList.id)}
              className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
              style={{ color: "var(--text-secondary)" }}
            >
              <span>Open List</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Space Controls Toolbar: Search + Sort + Per-Space 5-Layout Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <div
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border flex-1 max-w-sm"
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
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter lists, items, or tags in Space..."
              aria-label="Filter inside Space"
              className="flex-1 min-w-0 bg-transparent text-xs outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear Space filter"
                className="opacity-70 hover:opacity-100 cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SpaceSortMode)}
            aria-label="Sort items in Space"
            className="h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <option value="updated">Recent</option>
            <option value="status">Incomplete first</option>
            <option value="order">Custom order</option>
            <option value="title">Title A–Z</option>
          </select>

          {activeLayout === "map" &&
            mapExpandableIds.length > 0 &&
            !normalizedSearch && (
              <button
                type="button"
                onClick={toggleAllMapNodes}
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {areAllMapCollapsed ? (
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronsDownUp className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {areAllMapCollapsed ? "Expand all" : "Collapse all"}
                </span>
              </button>
            )}
        </div>

        {/* Per-Space Layout Switcher */}
        <div
          role="tablist"
          aria-label="Space layout"
          className="inline-flex items-center h-8 p-0.5 rounded-lg border overflow-x-auto no-scrollbar max-w-full shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {LAYOUT_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeLayout === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() =>
                  onUpdateSpace(space.id, { defaultLayout: tab.id })
                }
                className="h-6.5 px-2.5 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : undefined,
                  color: active ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty Space Setup Callout */}
      {isEmptySpace ? (
        <div
          className="rounded-xl border border-dashed py-14 px-4 text-center space-y-3"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <p
            className="text-sm font-medium"
            style={{ color: "var(--text-primary)" }}
          >
            This Space has no lists, pinned items, or rules yet
          </p>
          <p className="text-xs max-w-md mx-auto">
            Pick lists (including all nested sublists), pin key items, or add tag
            and status filters—or drag lists and items onto this Space in the
            sidebar.
          </p>
          <button
            type="button"
            onClick={() => onEditSpace(space)}
            className="h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Configure Space</span>
          </button>
        </div>
      ) : activeLayout === "bento" ? (
        /* LAYOUT 1: Portal Bento Cards */
        <div className="space-y-4">
          {activeDrilledList && (
            <div
              className="rounded-xl border p-4 space-y-3"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <DynamicIcon
                    name={resolveSpaceOrListIcon(
                      activeDrilledList.icon,
                      "ListChecks",
                    )}
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <h3
                    className="font-display text-sm font-semibold truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Direct items in {activeDrilledList.title}
                  </h3>
                  <span
                    className="text-xs font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {(
                      directItemsByList.get(activeDrilledList.id) || []
                    ).filter(itemMatchesSearch).length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onCreateItem(activeDrilledList.id)}
                  className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Item</span>
                </button>
              </div>

              {(directItemsByList.get(activeDrilledList.id) || []).filter(
                itemMatchesSearch,
              ).length === 0 ? (
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  No direct items in this list.
                </p>
              ) : (
                <div
                  className="divide-y"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  {(directItemsByList.get(activeDrilledList.id) || [])
                    .filter(itemMatchesSearch)
                    .map((item) => {
                      const isDone =
                        !isReferenceList(activeDrilledList) &&
                        item.status === "done";
                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          onClick={(e) =>
                            onOpenItem(item.id, {
                              newTab: e.ctrlKey || e.metaKey,
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onOpenItem(item.id);
                            }
                          }}
                          className="w-full py-2 px-1 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] rounded-md transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {renderItemLeadingControl(item, true)}
                            <span
                              className={`text-xs font-medium truncate ${
                                isDone ? "line-through opacity-60" : ""
                              }`}
                              style={{ color: "var(--text-primary)" }}
                            >
                              {item.title || "Untitled Item"}
                            </span>
                          </span>
                          <span
                            className="text-[11px] font-mono tabular-nums shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {formatShortDate(item.updatedAt || item.createdAt)}
                          </span>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* Portal Bento Grid of Lists */}
          {displayLists.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {displayLists.map((list) => {
                const subLists = (listChildrenMap.get(list.id) || []).filter(
                  (c) => resolved.includedListIds.has(c.id),
                );
                const subtreeItems = getSubtreeItems(list.id);
                const isCardExpanded = Boolean(expandedCards[list.id]);
                const visibleItems = isCardExpanded
                  ? subtreeItems
                  : subtreeItems.slice(0, itemsPerCard);
                const remainingCount = Math.max(
                  0,
                  subtreeItems.length - visibleItems.length,
                );
                const latestUpdatedMs = subtreeItems.reduce(
                  (acc, it) =>
                    Math.max(
                      acc,
                      new Date(it.updatedAt || it.createdAt).getTime() || 0,
                    ),
                  new Date(list.createdAt).getTime() || 0,
                );

                return (
                  <div
                    key={list.id}
                    className="rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors hover:border-[var(--border-strong)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="space-y-3 min-w-0">
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setDrilledListId(list.id)}
                          className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer group/list"
                        >
                          <span
                            className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--accent)",
                            }}
                          >
                            <DynamicIcon
                              name={resolveSpaceOrListIcon(
                                list.icon,
                                "ListChecks",
                              )}
                              className="w-4 h-4"
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div
                              className="font-display text-[14.5px] font-semibold truncate group-hover/list:underline"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {list.title}
                            </div>
                            <div
                              className="text-[11px] font-mono tabular-nums truncate mt-0.5"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {subtreeItems.length}{" "}
                              {subtreeItems.length === 1 ? "item" : "items"}
                              {latestUpdatedMs > 0
                                ? ` · ${formatShortDate(
                                    new Date(latestUpdatedMs).toISOString(),
                                  )}`
                                : ""}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onCreateItem(list.id)}
                          title={`New item in ${list.title}`}
                          aria-label={`New item in ${list.title}`}
                          className="w-7 h-7 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 transition-colors"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Clickable Sublist Chips */}
                      {subLists.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {subLists.map((sub) => {
                            const subCount = getSubtreeItems(sub.id).length;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => setDrilledListId(sub.id)}
                                className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 hover:border-[var(--accent)] hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                                style={{
                                  backgroundColor: "var(--bg-canvas)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-secondary)",
                                }}
                              >
                                <DynamicIcon
                                  name={resolveSpaceOrListIcon(
                                    sub.icon,
                                    "FolderOpen",
                                  )}
                                  className="w-3 h-3 shrink-0"
                                  style={{ color: "var(--accent)" }}
                                />
                                <span className="truncate max-w-[120px]">
                                  {sub.title}
                                </span>
                                <span
                                  className="font-mono tabular-nums text-[10px]"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {subCount}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Items List */}
                      <div
                        className="border-t pt-2 space-y-0.5"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        {visibleItems.length === 0 ? (
                          <div
                            className="py-3 text-center text-xs"
                            style={{ color: "var(--text-muted)" }}
                          >
                            No items yet
                          </div>
                        ) : (
                          visibleItems.map((item) => {
                            const isPinned = resolved.pinnedItemIdSet.has(
                              item.id,
                            );
                            const parentList = listMap.get(item.listId);
                            const isDone =
                              !isReferenceList(parentList) &&
                              item.status === "done";
                            return (
                              <div
                                key={item.id}
                                role="button"
                                tabIndex={0}
                                onClick={(e) =>
                                  onOpenItem(item.id, {
                                    newTab: e.ctrlKey || e.metaKey,
                                  })
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    onOpenItem(item.id);
                                  }
                                }}
                                className="w-full px-1.5 py-1.5 rounded-md flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  {renderItemLeadingControl(item, true)}
                                  <span
                                    className={`text-xs truncate ${
                                      isDone ? "line-through opacity-60" : ""
                                    }`}
                                    style={{ color: "var(--text-primary)" }}
                                  >
                                    {item.title || "Untitled Item"}
                                  </span>
                                  {isPinned && (
                                    <Pin
                                      className="w-2.5 h-2.5 shrink-0"
                                      style={{ color: "var(--accent)" }}
                                    />
                                  )}
                                </span>
                                <span
                                  className="text-[10.5px] font-mono tabular-nums shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {formatShortDate(
                                    item.updatedAt || item.createdAt,
                                  )}
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* View All / Collapse Card Footer */}
                    {subtreeItems.length > itemsPerCard && (
                      <div
                        className="pt-2 border-t flex items-center justify-between text-xs"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCards((prev) => ({
                              ...prev,
                              [list.id]: !prev[list.id],
                            }))
                          }
                          className="font-medium hover:underline cursor-pointer"
                          style={{ color: "var(--accent)" }}
                        >
                          {isCardExpanded
                            ? "Show fewer"
                            : `View all ${subtreeItems.length} items (+${remainingCount})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrilledListId(list.id)}
                          className="text-[11px] hover:underline cursor-pointer inline-flex items-center gap-0.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <span>Drill in</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Extra Pinned & Rule-Matched Items Card */}
          {visibleStandaloneItems.length > 0 && (
            <div
              className="rounded-xl border p-4 space-y-2.5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <h3
                    className="font-display text-sm font-semibold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Pinned & Rule-Matched Items
                  </h3>
                  <span
                    className="text-xs font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {visibleStandaloneItems.length}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-1">
                {visibleStandaloneItems.map((item) => {
                  const parentList = listMap.get(item.listId) || null;
                  const isDone =
                    !isReferenceList(parentList) && item.status === "done";
                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={(e) =>
                        onOpenItem(item.id, { newTab: e.ctrlKey || e.metaKey })
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onOpenItem(item.id);
                        }
                      }}
                      className="px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {renderItemLeadingControl(item, true)}
                        <span
                          className={`text-xs font-medium truncate ${
                            isDone ? "line-through opacity-60" : ""
                          }`}
                          style={{ color: "var(--text-primary)" }}
                        >
                          {item.title || "Untitled Item"}
                        </span>
                        {parentList && (
                          <span
                            className="text-[11px] truncate hidden sm:inline"
                            style={{ color: "var(--text-muted)" }}
                          >
                            · {parentList.title}
                          </span>
                        )}
                      </span>
                      <span
                        className="text-[10.5px] font-mono tabular-nums shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {formatShortDate(item.updatedAt || item.createdAt)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : activeLayout === "map" ? (
        /* LAYOUT 2: Unified Map Spine Tree */
        <div className="space-y-3">
          {displayLists.length === 0 && visibleStandaloneItems.length === 0 ? (
            <div
              className="rounded-xl border border-dashed py-10 text-center text-xs"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              No matching lists or items in this view.
            </div>
          ) : (
            <div className="space-y-1">
              {displayLists.map((l, idx) =>
                renderMapBranch(
                  l,
                  0,
                  [],
                  idx === displayLists.length - 1,
                  new Set<string>(),
                ),
              )}

              {visibleStandaloneItems.length > 0 && (
                <div
                  className="mt-3 rounded-xl border p-3 space-y-1.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div
                    className="px-1 text-xs font-semibold flex items-center justify-between gap-2"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <span className="flex items-center gap-1.5">
                      <Sparkles
                        className="w-3.5 h-3.5"
                        style={{ color: "var(--accent)" }}
                      />
                      <span>Pinned & Rule-Matched Items</span>
                    </span>
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {visibleStandaloneItems.length}
                    </span>
                  </div>
                  <div className="space-y-0.5 max-h-[260px] overflow-y-auto overscroll-auto pr-1">
                    {visibleStandaloneItems.map((item) => (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        onClick={(e) =>
                          onOpenItem(item.id, {
                            newTab: e.ctrlKey || e.metaKey,
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onOpenItem(item.id);
                          }
                        }}
                        className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {renderItemLeadingControl(item, true)}
                          <span
                            className="text-xs truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {item.title || "Untitled Item"}
                          </span>
                        </span>
                        <span
                          className="text-[11px] font-mono tabular-nums shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {formatShortDate(item.updatedAt || item.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : activeLayout === "kanban" ? (
        /* LAYOUT 3: Kanban Columns (Lists as Draggable Swimlanes) */
        <div className="flex items-start gap-3 overflow-x-auto pb-2">
          {(activeDrilledList
            ? [activeDrilledList, ...displayLists]
            : displayLists
          ).map((list) => {
            const colItems = activeDrilledList
              ? list.id === activeDrilledList.id
                ? (directItemsByList.get(list.id) || []).filter(
                    itemMatchesSearch,
                  )
                : getSubtreeItems(list.id)
              : getSubtreeItems(list.id);
            const isDropActive = kanbanDropColKey === list.id;

            return (
              <div
                key={list.id}
                onDragOver={(e) => {
                  if (
                    e.dataTransfer.types.includes(
                      "application/x-kanso-space-kanban-item-id",
                    )
                  ) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setKanbanDropColKey(list.id);
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setKanbanDropColKey((prev) =>
                      prev === list.id ? null : prev,
                    );
                  }
                }}
                onDrop={(e) => {
                  const itemId =
                    e.dataTransfer.getData(
                      "application/x-kanso-space-kanban-item-id",
                    ) || kanbanDragItemId;
                  setKanbanDropColKey(null);
                  setKanbanDragItemId(null);
                  if (!itemId) return;
                  e.preventDefault();
                  onMoveItemToList(itemId, list.id);
                }}
                className={`w-[280px] shrink-0 rounded-xl border flex flex-col max-h-[68vh] transition-colors ${
                  isDropActive ? "ring-1 ring-[var(--accent)]" : ""
                }`}
                style={{
                  backgroundColor: isDropActive
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: isDropActive
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                }}
              >
                <div
                  className="px-3 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <button
                    type="button"
                    onClick={() => setDrilledListId(list.id)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer hover:underline"
                  >
                    <DynamicIcon
                      name={resolveSpaceOrListIcon(list.icon, "ListChecks")}
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <span
                      className="font-display text-xs font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {list.title}
                    </span>
                  </button>
                  <span
                    className="text-[11px] font-mono tabular-nums shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {colItems.length}
                  </span>
                </div>

                <div className="p-2 space-y-1.5 overflow-y-auto flex-1 min-h-[80px]">
                  {colItems.length === 0 ? (
                    <div
                      className="py-6 text-center text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Drop an item here
                    </div>
                  ) : (
                    colItems.map((item) => {
                      const subList =
                        item.listId && item.listId !== list.id
                          ? listMap.get(item.listId)
                          : null;
                      const parentList = listMap.get(item.listId);
                      const isDone =
                        !isReferenceList(parentList) && item.status === "done";
                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(
                              "application/x-kanso-space-kanban-item-id",
                              item.id,
                            );
                            e.dataTransfer.effectAllowed = "move";
                            setKanbanDragItemId(item.id);
                          }}
                          onDragEnd={() => {
                            setKanbanDragItemId(null);
                            setKanbanDropColKey(null);
                          }}
                          onClick={(e) =>
                            onOpenItem(item.id, {
                              newTab: e.ctrlKey || e.metaKey,
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onOpenItem(item.id);
                            }
                          }}
                          className="rounded-lg border p-2.5 space-y-1.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div className="flex items-start gap-2">
                            <span className="mt-0.5 shrink-0">
                              {renderItemLeadingControl(item, true)}
                            </span>
                            <span
                              className={`text-xs font-medium leading-snug line-clamp-2 ${
                                isDone ? "line-through opacity-60" : ""
                              }`}
                              style={{ color: "var(--text-primary)" }}
                            >
                              {item.title || "Untitled Item"}
                            </span>
                          </div>
                          {getListItemProvider(item) && (
                            <p
                              className="text-[11px] truncate pl-5"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {getListItemProvider(item)}
                            </p>
                          )}
                          <div
                            className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <span className="truncate font-sans">
                              {subList ? subList.title : ""}
                            </span>
                            <span className="shrink-0">
                              {formatShortDate(item.updatedAt || item.createdAt)}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div
                  className="p-1.5 border-t shrink-0"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <button
                    type="button"
                    onClick={() => onCreateItem(list.id)}
                    className="w-full h-7 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add item</span>
                  </button>
                </div>
              </div>
            );
          })}

          {visibleStandaloneItems.length > 0 && (
            <div
              className="w-[280px] shrink-0 rounded-xl border flex flex-col max-h-[68vh]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div
                className="px-3 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Sparkles
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span
                    className="font-display text-xs font-semibold truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Pinned & Rules
                  </span>
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {visibleStandaloneItems.length}
                </span>
              </div>
              <div className="p-2 space-y-1.5 overflow-y-auto flex-1">
                {visibleStandaloneItems.map((item) => (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    onClick={(e) =>
                      onOpenItem(item.id, { newTab: e.ctrlKey || e.metaKey })
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onOpenItem(item.id);
                      }
                    }}
                    className="w-full text-left rounded-lg border p-2.5 space-y-1 hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 shrink-0">
                        {renderItemLeadingControl(item, true)}
                      </span>
                      <span
                        className="text-xs font-medium line-clamp-2"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {item.title || "Untitled Item"}
                      </span>
                    </div>
                    <div
                      className="text-[10.5px] font-mono tabular-nums text-right"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {formatShortDate(item.updatedAt || item.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : activeLayout === "split" ? (
        /* LAYOUT 4: 2-Pane Split Workspace */
        <>
          <div
            className="rounded-xl border overflow-hidden flex flex-col md:flex-row min-h-[520px] h-[calc(100dvh-13rem)] md:h-[calc(100vh-14.5rem)]"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {/* Left Pane */}
            <div
              className={`${
                mobileSplitPane === "list" ? "flex" : "hidden"
              } md:flex w-full md:w-[30%] md:min-w-[240px] shrink-0 flex-1 md:flex-none min-h-0 flex-col md:border-r`}
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {/* Sticky Header Scope Picker */}
              <div
                className="sticky top-0 z-10 shrink-0 px-2.5 py-2 border-b flex items-center gap-1.5"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSplitScopeQuery("");
                    setSplitScopePickerOpen(true);
                  }}
                  aria-haspopup="dialog"
                  aria-expanded={splitScopePickerOpen}
                  title="Choose list or scope"
                  className="flex-1 min-w-0 min-h-[40px] md:min-h-[34px] px-2.5 rounded-lg border flex items-center justify-between gap-2 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <span className="flex items-center gap-2 min-w-0 flex-1">
                    {effectiveSplitScopeMeta.kind === "all" ? (
                      <FolderOpen
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    ) : effectiveSplitScopeMeta.kind === "standalone" ? (
                      <Sparkles
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    ) : (
                      <DynamicIcon
                        name={effectiveSplitScopeMeta.icon}
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                    <span className="text-xs font-semibold truncate">
                      {effectiveSplitScopeMeta.label}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {effectiveSplitScopeMeta.count}
                    </span>
                    <ChevronsUpDown
                      className="w-3.5 h-3.5 opacity-70"
                      style={{ color: "var(--text-muted)" }}
                    />
                  </span>
                </button>

                {effectiveSplitScopeMeta.listId && (
                  <button
                    type="button"
                    onClick={() => onCreateItem(effectiveSplitScopeMeta.listId!)}
                    title="New item in current scope"
                    aria-label="New item in current scope"
                    className="w-10 h-10 md:w-[34px] md:h-[34px] rounded-lg border inline-flex items-center justify-center transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Scrollable Items List */}
              <div
                className="flex-1 min-h-0 overflow-y-auto divide-y overscroll-contain"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {splitItemsList.length === 0 ? (
                  <div
                    className="p-6 text-center space-y-2.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <FileText className="w-5 h-5 mx-auto opacity-45" />
                    <p className="text-xs">No items in this selection.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSplitScopeQuery("");
                        setSplitScopePickerOpen(true);
                      }}
                      className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Switch List</span>
                    </button>
                  </div>
                ) : (
                  splitItemsList.map((it) => {
                    const active = effectiveSplitItem?.id === it.id;
                    const parentList = listMap.get(it.listId) || null;
                    const isPinned = resolved.pinnedItemIdSet.has(it.id);
                    const isDone =
                      !isReferenceList(parentList) && it.status === "done";
                    return (
                      <div
                        key={it.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setSplitSelectedItemId(it.id);
                          setMobileSplitPane("editor");
                        }}
                        onDoubleClick={() => onOpenItem(it.id, { preview: false })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSplitSelectedItemId(it.id);
                            setMobileSplitPane("editor");
                          }
                        }}
                        className="w-full min-h-[48px] md:min-h-0 px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer flex items-center justify-between gap-2"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "transparent",
                        }}
                      >
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <span className="mt-0.5 shrink-0">
                            {renderItemLeadingControl(it, true)}
                          </span>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`text-xs font-medium truncate ${
                                  isDone ? "line-through opacity-60" : ""
                                }`}
                                style={{
                                  color: active
                                    ? "var(--accent)"
                                    : "var(--text-primary)",
                                }}
                              >
                                {it.title || "Untitled Item"}
                              </span>
                              {isPinned && (
                                <Pin
                                  className="w-2.5 h-2.5 shrink-0"
                                  style={{ color: "var(--accent)" }}
                                />
                              )}
                            </div>
                            <div
                              className="text-[10.5px] font-mono tabular-nums truncate"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {formatShortDate(it.updatedAt || it.createdAt)}
                              {parentList &&
                              effectiveSplitScopeMeta.kind !== "list"
                                ? ` · ${parentList.title}`
                                : ""}
                            </div>
                          </div>
                        </div>
                        <ChevronRight
                          className="w-3.5 h-3.5 shrink-0 opacity-45 md:hidden"
                          style={{ color: "var(--text-muted)" }}
                        />
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Pane */}
            <div
              className={`${
                mobileSplitPane === "editor" ? "flex" : "hidden"
              } md:flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden`}
              style={{ backgroundColor: "var(--bg-canvas)" }}
            >
              {/* Mobile-only Master-Detail Bar */}
              <div
                className="flex md:hidden items-center justify-between gap-2 px-3 py-1.5 border-b shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => setMobileSplitPane("list")}
                  className="min-h-[36px] px-2 -ml-1 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer min-w-0"
                  style={{ color: "var(--text-primary)" }}
                >
                  <ArrowLeft
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span className="truncate">
                    {effectiveSplitScopeMeta.label}
                  </span>
                </button>

                {splitItemsList.length > 0 && effectiveSplitItemIndex >= 0 && (
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className="text-[11px] font-mono tabular-nums mr-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {effectiveSplitItemIndex + 1}/{splitItemsList.length}
                    </span>
                    <button
                      type="button"
                      disabled={effectiveSplitItemIndex <= 0}
                      onClick={() => {
                        const prev = splitItemsList[effectiveSplitItemIndex - 1];
                        if (prev) setSplitSelectedItemId(prev.id);
                      }}
                      aria-label="Previous item"
                      className="w-8 h-8 rounded-lg border flex items-center justify-center disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={
                        effectiveSplitItemIndex >= splitItemsList.length - 1
                      }
                      onClick={() => {
                        const next = splitItemsList[effectiveSplitItemIndex + 1];
                        if (next) setSplitSelectedItemId(next.id);
                      }}
                      aria-label="Next item"
                      className="w-8 h-8 rounded-lg border flex items-center justify-center disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {effectiveSplitItem ? (
                <ListItemTabEditor
                  key={effectiveSplitItem.id}
                  item={effectiveSplitItem}
                  lists={lists}
                  linkedPaneOpenDesktop={splitLinkedPaneOpen}
                  onToggleDesktopLinkedPane={() =>
                    setSplitLinkedPaneOpen((v) => !v)
                  }
                  onSelectParentListHome={(lid) => onOpenList(lid)}
                  onJumpToBookLocation={onJumpToBookLocation}
                  onJumpToNote={onJumpToNote}
                  onItemDeleted={() => setSplitSelectedItemId(null)}
                />
              ) : (
                <div
                  className="flex-1 flex items-center justify-center p-6 text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  Select an item to read or edit inline.
                </div>
              )}
            </div>
          </div>

          {/* Scope Picker Modal / Bottom Sheet */}
          {splitScopePickerOpen && (
            <div
              className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-4 bg-black/50 backdrop-blur-[2px] overscroll-none"
              onClick={() => setSplitScopePickerOpen(false)}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Choose list scope"
                onClick={(e) => e.stopPropagation()}
                className="w-full md:max-w-md max-h-[82dvh] md:max-h-[75vh] rounded-t-2xl md:rounded-2xl border-t border-x md:border flex flex-col overflow-hidden pb-safe md:pb-0 animate-folio-sheet-up md:animate-none"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <div className="pt-2.5 pb-1 flex justify-center shrink-0 md:hidden">
                  <div
                    className="w-10 h-1 rounded-full"
                    style={{ backgroundColor: "var(--border-strong)" }}
                  />
                </div>

                <div
                  className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="min-w-0">
                    <h2
                      className="font-display text-sm sm:text-base font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Choose Scope
                    </h2>
                    <p
                      className="text-[11px] truncate mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {space.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSplitScopePickerOpen(false)}
                    aria-label="Close scope picker"
                    className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {orderedIncludedLists.length > 5 && (
                  <div
                    className="px-3 py-2 border-b shrink-0"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div
                      className="flex items-center gap-2 h-9 md:h-8 px-2.5 rounded-lg border"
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
                        value={splitScopeQuery}
                        onChange={(e) => setSplitScopeQuery(e.target.value)}
                        placeholder="Filter lists..."
                        aria-label="Filter lists in scope picker"
                        className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                        style={{ color: "var(--text-primary)" }}
                      />
                      {splitScopeQuery && (
                        <button
                          type="button"
                          onClick={() => setSplitScopeQuery("")}
                          aria-label="Clear filter"
                          className="opacity-70 hover:opacity-100 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 space-y-0.5">
                  {(!normalizedScopeQuery ||
                    `all in ${activeDrilledList ? activeDrilledList.title : "space"}`
                      .toLowerCase()
                      .includes(normalizedScopeQuery)) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSplitSelectedListId("__all__");
                        setSplitSelectedItemId(null);
                        setMobileSplitPane("list");
                        setSplitScopePickerOpen(false);
                      }}
                      className="w-full min-h-[44px] md:min-h-[36px] px-3 rounded-xl flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                      style={{
                        backgroundColor:
                          effectiveSplitScopeKey === "__all__"
                            ? "var(--accent-soft)"
                            : undefined,
                        color:
                          effectiveSplitScopeKey === "__all__"
                            ? "var(--accent)"
                            : "var(--text-primary)",
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <FolderOpen className="w-4 h-4 shrink-0" />
                        <span className="text-xs font-medium truncate">
                          All in{" "}
                          {activeDrilledList ? activeDrilledList.title : "Space"}
                        </span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono tabular-nums">
                          {scopedMatchedItems.length}
                        </span>
                        {effectiveSplitScopeKey === "__all__" && (
                          <Check className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </span>
                    </button>
                  )}

                  {orderedIncludedLists
                    .filter(
                      ({ list }) =>
                        !normalizedScopeQuery ||
                        list.title.toLowerCase().includes(normalizedScopeQuery),
                    )
                    .map(({ list, depth }) => {
                      const isSelected = effectiveSplitScopeKey === list.id;
                      const count = getSubtreeItems(list.id).length;
                      return (
                        <button
                          key={list.id}
                          type="button"
                          onClick={() => {
                            setSplitSelectedListId(list.id);
                            setSplitSelectedItemId(null);
                            setMobileSplitPane("list");
                            setSplitScopePickerOpen(false);
                          }}
                          className="w-full min-h-[44px] md:min-h-[36px] pr-3 rounded-xl flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                          style={{
                            paddingLeft: `${
                              (normalizedScopeQuery ? 0 : depth) * 14 + 12
                            }px`,
                            backgroundColor: isSelected
                              ? "var(--accent-soft)"
                              : undefined,
                            color: isSelected
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <DynamicIcon
                              name={resolveSpaceOrListIcon(
                                list.icon,
                                "ListChecks",
                              )}
                              className="w-4 h-4 shrink-0"
                              style={{
                                color: isSelected
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                              }}
                            />
                            <span className="text-xs font-medium truncate">
                              {list.title}
                            </span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span
                              className="text-[11px] font-mono tabular-nums"
                              style={{
                                color: isSelected
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                              }}
                            >
                              {count}
                            </span>
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 shrink-0" />
                            )}
                          </span>
                        </button>
                      );
                    })}

                  {visibleStandaloneItems.length > 0 &&
                    (!normalizedScopeQuery ||
                      "pinned & rules".includes(normalizedScopeQuery)) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSplitSelectedListId("__standalone__");
                          setSplitSelectedItemId(null);
                          setMobileSplitPane("list");
                          setSplitScopePickerOpen(false);
                        }}
                        className="w-full min-h-[44px] md:min-h-[36px] px-3 rounded-xl flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                        style={{
                          backgroundColor:
                            effectiveSplitScopeKey === "__standalone__"
                              ? "var(--accent-soft)"
                              : undefined,
                          color:
                            effectiveSplitScopeKey === "__standalone__"
                              ? "var(--accent)"
                              : "var(--text-primary)",
                        }}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Sparkles className="w-4 h-4 shrink-0" />
                          <span className="text-xs font-medium truncate">
                            Pinned & Rules
                          </span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-mono tabular-nums">
                            {visibleStandaloneItems.length}
                          </span>
                          {effectiveSplitScopeKey === "__standalone__" && (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          )}
                        </span>
                      </button>
                    )}
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        /* LAYOUT 5: Items Feed Grouped by List */
        <div className="space-y-3">
          {feedGroups.length === 0 ? (
            <div
              className="rounded-xl border border-dashed py-12 text-center text-xs"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              No items match the current filter.
            </div>
          ) : (
            feedGroups.map((group) => {
              const groupIsReference = isReferenceList(group.list);
              return (
                <div
                  key={group.key}
                  className="rounded-xl border overflow-hidden"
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
                    <div className="flex items-center gap-2 min-w-0">
                      {group.list ? (
                        <button
                          type="button"
                          onClick={() => setDrilledListId(group.list!.id)}
                          className="flex items-center gap-2 min-w-0 hover:underline cursor-pointer"
                        >
                          <DynamicIcon
                            name={resolveSpaceOrListIcon(
                              group.list.icon,
                              "ListChecks",
                            )}
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                          <span
                            className="text-xs font-semibold truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {group.title}
                          </span>
                        </button>
                      ) : (
                        <span className="flex items-center gap-2 min-w-0">
                          <Sparkles
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                          <span
                            className="text-xs font-semibold truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {group.title}
                          </span>
                        </span>
                      )}
                      {group.path && (
                        <span
                          className="text-[11px] truncate hidden sm:inline"
                          style={{ color: "var(--text-muted)" }}
                        >
                          · {group.path}
                        </span>
                      )}
                      <span
                        className="text-[11px] font-mono tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        · {group.items.length}
                      </span>
                    </div>

                    {group.list && (
                      <button
                        type="button"
                        onClick={() => onCreateItem(group.list!.id)}
                        className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Item</span>
                      </button>
                    )}
                  </div>

                  <div
                    className="divide-y"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {group.items.map((item) => {
                      const isPinned = resolved.pinnedItemIdSet.has(item.id);
                      const parentList = listMap.get(item.listId);
                      const itemIsReference =
                        group.list ? groupIsReference : isReferenceList(parentList);
                      const isDone = !itemIsReference && item.status === "done";
                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          onClick={(e) =>
                            onOpenItem(item.id, {
                              newTab: e.ctrlKey || e.metaKey,
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onOpenItem(item.id);
                            }
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            {renderItemLeadingControl(item, true)}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`text-xs font-medium truncate ${
                                    isDone ? "line-through opacity-60" : ""
                                  }`}
                                  style={{ color: "var(--text-primary)" }}
                                >
                                  {item.title || "Untitled Item"}
                                </span>
                                {isPinned && (
                                  <Pin
                                    className="w-3 h-3 shrink-0"
                                    style={{ color: "var(--accent)" }}
                                  />
                                )}
                              </div>
                              {(getListItemProvider(item) || item.contentPreview) && (
                                <p
                                  className="text-[11px] truncate mt-0.5"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {getListItemProvider(item) || item.contentPreview}
                                </p>
                              )}
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-3 shrink-0 text-[11px] font-mono tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {!itemIsReference && item.status !== "inbox" && (
                              <span className="hidden sm:inline font-sans">
                                {STATUS_LABELS[item.status]}
                              </span>
                            )}
                            {(item.tags || []).length > 0 && (
                              <span className="hidden md:inline truncate max-w-[160px] font-sans">
                                {item.tags!.slice(0, 2).map((t) => `#${t}`).join(" ")}
                              </span>
                            )}
                            <span>
                              {formatShortDate(item.updatedAt || item.createdAt)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
