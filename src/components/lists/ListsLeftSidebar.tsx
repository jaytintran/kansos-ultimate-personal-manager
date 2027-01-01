import React, { useMemo, useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ExternalLink,
  FolderKanban,
  FolderPlus,
  Globe,
  GraduationCap,
  Hash,
  Layers,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  SquarePlay,
  Trash2,
  UserRound,
} from "lucide-react";
import { DynamicIcon, ListIcon as CollectionIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import {
  DEFAULT_LIST_COLOR,
  resolveSpaceOrListIcon,
} from "../../lib/listSpaceUtils";
import { buildListTreeIndex, wouldCreateListCycle } from "../../lib/listTree";
import type { ListCollection, ListItemStatus, ListSpace } from "../../types";
import type { CustomSmartView } from "../../lib/customSmartViews";
import {
  WorkspaceSidebarDualSearch,
  WorkspaceSidebarHeader,
} from "../workspace/UnifiedWorkspaceChrome";

export const DEFAULT_LISTS_SIDEBAR_WIDTH = 252;
export const MIN_LISTS_SIDEBAR_WIDTH = 200;
export const MAX_LISTS_SIDEBAR_WIDTH = 380;

export type ListsSmartHubKind =
  | "status"
  | "topics"
  | "tags"
  | "provider"
  | "domain"
  | "courses"
  | "books"
  | "projects"
  | "youtube";

export type ListsSidebarScope =
  | { kind: "list"; listId: string }
  | { kind: "smart"; status: ListItemStatus }
  | { kind: "smart_hub"; hub: ListsSmartHubKind; selected?: string | null }
  | { kind: "custom_smart"; smartViewId: string }
  | { kind: "space"; spaceId: string };

export interface ListsSelectOptions {
  newTab?: boolean;
  activate?: boolean;
}

export interface ListsWorkspaceTreeProps {
  lists: ListCollection[];
  spaces?: ListSpace[];
  listItemCounts: Map<string, number>;
  directListItemCounts?: Map<string, number>;
  spaceMatchedCountMap?: Map<string, number>;
  globalStatusCounts: Record<ListItemStatus, number>;
  smartHubCounts?: {
    status: number;
    topics: number;
    tags: number;
    provider: number;
    domain?: number;
    courses?: number;
    books?: number;
    projects?: number;
    youtube?: number;
  };
  customSmartViews?: CustomSmartView[];
  onOpenCustomSmartViewsModal?: (editId?: string) => void;
  statusOrder: ListItemStatus[];
  statusMeta: Record<
    ListItemStatus,
    {
      label: string;
      chipLabel: string;
      color: string;
      icon: React.ComponentType<{
        className?: string;
        style?: React.CSSProperties;
      }>;
    }
  >;
  scope: ListsSidebarScope;
  isScopeActiveOnCanvas?: boolean;
  sectionsCollapsed: { smart: boolean; spaces: boolean; lists: boolean };
  expandedListIds: Record<string, boolean>;
  onToggleExpandList: (listId: string) => void;
  onExpandAllLists?: () => void;
  onCollapseAllLists?: () => void;
  onToggleSection: (section: "smart" | "spaces" | "lists") => void;
  onOpenQuickSwitcher?: () => void;
  onOpenSettings?: () => void;
  onOpenDisplayGrid?: () => void;
  onSelectScope: (
    scope: ListsSidebarScope,
    options?: ListsSelectOptions,
  ) => void;
  onCreateList: () => void;
  onCreateSublist: (parentList: ListCollection) => void;
  onEditList: (list: ListCollection) => void;
  onRenameList?: (listId: string, newTitle: string) => void;
  onUpdateListAppearance?: (
    listId: string,
    patch: { icon?: string; color?: string },
  ) => void;
  onDeleteList: (list: ListCollection) => void;
  onReorderList: (
    draggedId: string,
    targetId: string,
    position: "before" | "after" | "inside",
  ) => void;
  onCreateSpace?: () => void;
  onEditSpace?: (space: ListSpace) => void;
  onDeleteSpace?: (space: ListSpace) => void;
  onReorderSpace?: (
    draggedSpaceId: string,
    targetSpaceId: string,
    position: "before" | "after",
  ) => void;
  onAddItemToSpace?: (
    spaceId: string,
    payload: { listId?: string; itemIds?: string[] },
  ) => void;
  onMoveItemToList: (itemId: string, targetListId: string) => void;
  onChangeItemStatus: (itemId: string, targetStatus: ListItemStatus) => void;
  activeDragItemIdRef: React.MutableRefObject<string | null>;
  onClearAllDragStates: () => void;
}

interface ListsLeftSidebarProps extends ListsWorkspaceTreeProps {
  sidebarWidth: number;
  isCollapsedDesktop: boolean;
  onSidebarWidthChange: (width: number) => void;
}

function extractDraggedListItemIds(
  e: React.DragEvent,
  fallbackId: string | null,
): string[] {
  const multiRaw = e.dataTransfer.getData("application/x-kanso-list-item-ids");
  if (multiRaw) {
    try {
      const parsed = JSON.parse(multiRaw);
      if (Array.isArray(parsed)) {
        const clean = parsed.filter((x): x is string => typeof x === "string");
        if (clean.length > 0) return clean;
      }
    } catch {
      // ignore invalid json
    }
  }
  const single =
    e.dataTransfer.getData("application/x-kanso-list-item-id") || fallbackId;
  return single ? [single] : [];
}

function hasDraggedListItemType(types: DOMStringList | readonly string[]): boolean {
  const list = Array.from(types);
  return (
    list.includes("application/x-kanso-list-item-id") ||
    list.includes("application/x-kanso-list-item-ids")
  );
}

export const ListsWorkspaceTree: React.FC<
  ListsWorkspaceTreeProps & { variant: "sidebar" | "tab" }
> = ({
  variant,
  lists,
  spaces = [],
  listItemCounts,
  directListItemCounts,
  spaceMatchedCountMap,
  globalStatusCounts,
  smartHubCounts,
  customSmartViews = [],
  onOpenCustomSmartViewsModal,
  statusOrder,
  statusMeta,
  scope,
  isScopeActiveOnCanvas = true,
  sectionsCollapsed,
  expandedListIds,
  onToggleExpandList,
  onExpandAllLists,
  onCollapseAllLists,
  onToggleSection,
  onOpenQuickSwitcher,
  onSelectScope,
  onCreateList,
  onCreateSublist,
  onEditList,
  onRenameList,
  onUpdateListAppearance,
  onDeleteList,
  onReorderList,
  onCreateSpace,
  onEditSpace,
  onDeleteSpace,
  onReorderSpace,
  onAddItemToSpace,
  onMoveItemToList,
  onChangeItemStatus,
  activeDragItemIdRef,
  onClearAllDragStates,
}) => {
  const isTab = variant === "tab";
  const [sidebarFilterQuery, setSidebarFilterQuery] = useState("");
  const normalizedSidebarFilter = sidebarFilterQuery.trim().toLowerCase();
  const [renamingListId, setRenamingListId] = useState<string | null>(null);
  const [renamingListTitle, setRenamingListTitle] = useState("");
  const [sidebarIconListId, setSidebarIconListId] = useState<string | null>(
    null,
  );

  const commitListRename = (list: ListCollection) => {
    const trimmed = renamingListTitle.trim() || "Untitled";
    if (trimmed !== list.title && onRenameList) {
      onRenameList(list.id, trimmed);
    }
    setRenamingListId(null);
    setRenamingListTitle("");
  };

  // Drag & drop highlights inside sidebar
  const dragListRowIdRef = useRef<string | null>(null);
  const dragSpaceIdRef = useRef<string | null>(null);
  const [draggingListRowId, setDraggingListRowId] = useState<string | null>(
    null,
  );
  const [listRowDropTarget, setListRowDropTarget] = useState<{
    listId: string;
    position: "before" | "after" | "inside";
  } | null>(null);
  const [spaceDropTarget, setSpaceDropTarget] = useState<{
    id: string;
    mode: "before" | "after";
  } | null>(null);
  const [itemDropHighlightKey, setItemDropHighlightKey] = useState<
    string | null
  >(null);

  // Right-click context menu for sidebar list, smart & space rows
  const [listRowContextMenu, setListRowContextMenu] = useState<{
    list: ListCollection;
    x: number;
    y: number;
  } | null>(null);
  const [smartRowContextMenu, setSmartRowContextMenu] = useState<{
    hub: ListsSmartHubKind;
    label: string;
    x: number;
    y: number;
  } | null>(null);
  const [spaceRowContextMenu, setSpaceRowContextMenu] = useState<{
    space: ListSpace;
    x: number;
    y: number;
  } | null>(null);

  const treeIndex = useMemo(() => buildListTreeIndex(lists), [lists]);

  const expandableListIds = useMemo(
    () =>
      lists
        .filter((l) => (treeIndex.childrenMap.get(l.id) || []).length > 0)
        .map((l) => l.id),
    [lists, treeIndex.childrenMap],
  );
  const hasAnyNestedLists = expandableListIds.length > 0;
  const areAllListsExpanded =
    hasAnyNestedLists &&
    expandableListIds.every((id) => Boolean(expandedListIds[id]));

  const resetSidebarDrag = () => {
    dragListRowIdRef.current = null;
    dragSpaceIdRef.current = null;
    setDraggingListRowId(null);
    setListRowDropTarget(null);
    setSpaceDropTarget(null);
    setItemDropHighlightKey(null);
  };

  const computeListRowDropPosition = (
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

    if (wouldCreateListCycle(draggedId, candidateParentId, treeIndex.byId)) {
      return null;
    }
    return rawPos;
  };

  const visibleListIds = useMemo(() => {
    if (!normalizedSidebarFilter) return null;
    const matched = new Set<string>();
    const check = (node: ListCollection): boolean => {
      const selfMatches = node.title
        .toLowerCase()
        .includes(normalizedSidebarFilter);
      const kids = treeIndex.childrenMap.get(node.id) || [];
      let anyKid = false;
      for (const kid of kids) {
        if (check(kid)) anyKid = true;
      }
      if (selfMatches || anyKid) {
        matched.add(node.id);
        return true;
      }
      return false;
    };
    for (const root of treeIndex.rootLists) {
      check(root);
    }
    return matched;
  }, [normalizedSidebarFilter, treeIndex]);

  const filteredSpaces = useMemo(() => {
    if (!normalizedSidebarFilter) return spaces;
    return spaces.filter((sp) =>
      sp.name.toLowerCase().includes(normalizedSidebarFilter),
    );
  }, [normalizedSidebarFilter, spaces]);

  const renderListNode = (
    list: ListCollection,
    depth: number,
  ): React.ReactNode => {
    if (visibleListIds && !visibleListIds.has(list.id)) return null;
    const children = (treeIndex.childrenMap.get(list.id) || []).filter(
      (c) => !visibleListIds || visibleListIds.has(c.id),
    );
    const hasChildren = children.length > 0;
    const isExpanded =
      Boolean(expandedListIds[list.id]) || Boolean(normalizedSidebarFilter);

    const active =
      isScopeActiveOnCanvas && scope.kind === "list" && scope.listId === list.id;
    const totalCount = listItemCounts.get(list.id) || 0;
    const directCount = directListItemCounts?.get(list.id) ?? totalCount;
    const accentHex = list.color || DEFAULT_LIST_COLOR;
    const selectedColor = accentHex;
    const selectedBg = `color-mix(in srgb, ${accentHex} 13%, transparent)`;
    const isDefaultFolderIcon = !list.icon || list.icon === "Folder";
    const resolvedListIcon =
      isDefaultFolderIcon && (active || (hasChildren && isExpanded))
        ? "FolderOpen"
        : list.icon;
    const isBeingDragged = draggingListRowId === list.id;
    const dropKey = `list:${list.id}`;
    const isItemDropHover = itemDropHighlightKey === dropKey;
    const isOrderDropTarget = listRowDropTarget?.listId === list.id;
    const dropPos = isOrderDropTarget ? listRowDropTarget?.position : null;

    return (
      <div key={list.id} className="space-y-0.5">
        <div
          draggable={!isTab && renamingListId !== list.id}
          onDragStart={(e) => {
            if (isTab || renamingListId === list.id) {
              e.preventDefault();
              return;
            }
            e.dataTransfer.setData("application/x-kanso-list-tab-id", list.id);
            e.dataTransfer.effectAllowed = "move";
            dragListRowIdRef.current = list.id;
            setDraggingListRowId(list.id);
          }}
          onDragEnd={() => {
            resetSidebarDrag();
            onClearAllDragStates();
          }}
          onDragOver={(e) => {
            const types = e.dataTransfer.types;
            if (hasDraggedListItemType(types)) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setItemDropHighlightKey(dropKey);
              return;
            }
            if (types.includes("application/x-kanso-list-tab-id")) {
              const pos = computeListRowDropPosition(
                e,
                dragListRowIdRef.current,
                list,
              );
              if (!pos) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setListRowDropTarget((prev) =>
                prev?.listId === list.id && prev.position === pos
                  ? prev
                  : { listId: list.id, position: pos },
              );
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setItemDropHighlightKey((prev) =>
                prev === dropKey ? null : prev,
              );
              setListRowDropTarget((prev) =>
                prev?.listId === list.id ? null : prev,
              );
            }
          }}
          onDrop={(e) => {
            const types = e.dataTransfer.types;
            if (hasDraggedListItemType(types)) {
              const itemIds = extractDraggedListItemIds(
                e,
                activeDragItemIdRef.current,
              );
              resetSidebarDrag();
              onClearAllDragStates();
              if (itemIds.length === 0) return;
              e.preventDefault();
              itemIds.forEach((id) => onMoveItemToList(id, list.id));
              return;
            }
            if (types.includes("application/x-kanso-list-tab-id")) {
              const draggedId =
                e.dataTransfer.getData("application/x-kanso-list-tab-id") ||
                dragListRowIdRef.current;
              const pos = computeListRowDropPosition(e, draggedId, list);
              resetSidebarDrag();
              onClearAllDragStates();
              if (!draggedId || !pos) return;
              e.preventDefault();
              onReorderList(draggedId, list.id, pos);
            }
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            setListRowContextMenu({
              list,
              x: e.clientX,
              y: e.clientY,
            });
          }}
          className={`group relative flex items-center gap-1.5 pr-2 rounded-lg transition-colors ${
            active ? "" : "hover:bg-[var(--bg-surface-hover)]"
          } ${
            isTab
              ? "min-h-[36px] py-1.5 text-[13px]"
              : "min-h-[28px] py-0.5 text-[12.5px]"
          } ${isBeingDragged ? "opacity-45" : ""} ${
            isItemDropHover || dropPos === "inside"
              ? "ring-1 ring-[var(--accent)]"
              : ""
          }`}
          style={{
            paddingLeft: `${(isTab ? 10 : 8) + Math.min(depth, 6) * (isTab ? 16 : 14)}px`,
            backgroundColor:
              isItemDropHover || dropPos === "inside"
                ? "var(--accent-soft)"
                : active
                  ? selectedBg
                  : undefined,
            boxShadow:
              dropPos === "before"
                ? "inset 0 2px 0 var(--accent)"
                : dropPos === "after"
                  ? "inset 0 -2px 0 var(--accent)"
                  : undefined,
          }}
        >
          {/* Expand/collapse chevron — ONLY explicit chevron click expands/collapses */}
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpandList(list.id);
              }}
              aria-label={
                isExpanded
                  ? `Collapse ${list.title} sublists`
                  : `Expand ${list.title} sublists`
              }
              className={`${
                isTab ? "w-5 h-5" : "w-4 h-4 -ml-0.5"
              } flex items-center justify-center rounded hover:bg-[var(--bg-surface)] shrink-0 cursor-pointer`}
              style={{ color: "var(--text-muted)" }}
            >
              {isExpanded ? (
                <ChevronDown className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"} />
              ) : (
                <ChevronRight className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"} />
              )}
            </button>
          ) : hasAnyNestedLists ? (
            <span
              className={isTab ? "w-5 shrink-0" : "w-3.5 shrink-0"}
              aria-hidden="true"
            />
          ) : null}

          <div className="flex-1 min-w-0 flex items-center gap-1.5 py-0.5">
            <span
              className="relative shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              {onUpdateListAppearance ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSidebarIconListId((prev) =>
                      prev === list.id ? null : list.id,
                    );
                  }}
                  title="Change list icon"
                  aria-label={`Change icon for ${list.title}`}
                  className={`${
                    isTab ? "w-6 h-6" : "w-5 h-5 -ml-0.5"
                  } rounded flex items-center justify-center hover:bg-[var(--bg-surface)] transition-colors cursor-pointer`}
                >
                  <CollectionIcon
                    name={resolvedListIcon}
                    className={isTab ? "w-4 h-4 shrink-0" : "w-3.5 h-3.5 shrink-0"}
                    style={{
                      color:
                        active || isItemDropHover ? selectedColor : accentHex,
                    }}
                  />
                </button>
              ) : (
                <CollectionIcon
                  name={resolvedListIcon}
                  className={isTab ? "w-4 h-4 shrink-0" : "w-3.5 h-3.5 shrink-0"}
                  style={{
                    color:
                      active || isItemDropHover ? selectedColor : accentHex,
                  }}
                />
              )}
              {onUpdateListAppearance && (
                <IconPickerPopover
                  open={sidebarIconListId === list.id}
                  onClose={() => setSidebarIconListId(null)}
                  value={list.icon}
                  onChange={(nextIcon) =>
                    onUpdateListAppearance(list.id, { icon: nextIcon })
                  }
                  accentColor={accentHex}
                  title="List Icon"
                  align="left"
                />
              )}
            </span>

            {renamingListId === list.id ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`relative flex-1 min-w-0 grid items-center font-medium ${
                  isTab ? "text-[13px]" : "text-xs"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="truncate invisible pointer-events-none select-none"
                >
                  {renamingListTitle || "Untitled"}
                </span>
                <input
                  type="text"
                  autoFocus
                  value={renamingListTitle}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setRenamingListTitle(e.target.value)}
                  onBlur={() => commitListRename(list)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitListRename(list);
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      e.stopPropagation();
                      setRenamingListId(null);
                      setRenamingListTitle("");
                    }
                  }}
                  placeholder="Untitled"
                  aria-label="List title"
                  className={`absolute inset-0 w-full h-full appearance-none bg-transparent border-0 ring-0 focus:ring-0 focus:outline-none focus-visible:outline-none outline-none p-0 m-0 font-medium ${
                    isTab ? "text-[13px]" : "text-xs"
                  }`}
                  style={{ color: "var(--text-primary)" }}
                />
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  if (e.ctrlKey || e.metaKey) {
                    onSelectScope(
                      { kind: "list", listId: list.id },
                      { newTab: true, activate: false },
                    );
                    return;
                  }
                  onSelectScope({ kind: "list", listId: list.id });
                }}
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    onSelectScope(
                      { kind: "list", listId: list.id },
                      { newTab: true, activate: false },
                    );
                  }
                }}
                onDoubleClick={(e) => {
                  if (!onRenameList) return;
                  e.stopPropagation();
                  setRenamingListId(list.id);
                  setRenamingListTitle(list.title);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    if (e.ctrlKey || e.metaKey) {
                      onSelectScope(
                        { kind: "list", listId: list.id },
                        { newTab: true, activate: false },
                      );
                    } else {
                      onSelectScope({ kind: "list", listId: list.id });
                    }
                  }
                }}
                className="flex-1 min-w-0 flex items-center text-left cursor-pointer"
                title={
                  onRenameList
                    ? `${list.title} · Double-click to rename`
                    : hasChildren
                      ? `${list.title} (${directCount} direct, ${totalCount} total)`
                      : list.title
                }
              >
                <span
                  className={`truncate ${active ? "font-semibold" : "font-normal"}`}
                  style={{
                    color:
                      active || isItemDropHover
                        ? selectedColor
                        : "var(--text-secondary)",
                  }}
                >
                  {list.title}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {isTab && (
              <div className="flex items-center gap-0.5 opacity-75">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCreateSublist(list);
                  }}
                  title={`New sublist in ${list.title}`}
                  aria-label={`New sublist in ${list.title}`}
                  className="w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditList(list);
                  }}
                  title="Edit list"
                  aria-label={`Edit ${list.title}`}
                  className="w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Pencil className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteList(list);
                  }}
                  title="Delete list"
                  aria-label={`Delete ${list.title}`}
                  className="w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                </button>
              </div>
            )}
            <span
              className="font-mono tabular-nums text-[11px] min-w-[20px] text-right"
              style={{
                color:
                  active || isItemDropHover
                    ? selectedColor
                    : "var(--text-muted)",
              }}
            >
              {totalCount}
            </span>
          </div>
        </div>

        {/* Recursive Children */}
        {hasChildren && isExpanded && (
          <div className="space-y-0.5">
            {children.map((child) => renderListNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const renderedRootNodes = treeIndex.rootLists
    .map((root) => renderListNode(root, 0))
    .filter(Boolean);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Master Search + Local Sidebar Filter Toggle */}
      <WorkspaceSidebarDualSearch
        storageKey="kanso_lists_sidebar_search_mode_v1"
        isMobile={isTab}
        masterPlaceholder="Master Search"
        localPlaceholder="Filter Sidebar..."
        localQuery={sidebarFilterQuery}
        onLocalQueryChange={setSidebarFilterQuery}
        onOpenMasterSearch={onOpenQuickSwitcher}
      />

      {/* Scrollable Sections */}
      <div
        className={`flex-1 min-h-0 overflow-y-auto ${
          isTab ? "px-3.5 py-3.5 pb-6 space-y-4" : "px-2 py-2.5 space-y-3"
        }`}
      >
        {/* Section 1: Cross-List Smart Views (Unified borderless 2-col grid matching Notes) */}
        <div className="space-y-1.5">
          <div className="px-1.5 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => onToggleSection("smart")}
              className={`flex-1 min-w-0 flex items-center gap-1 font-semibold uppercase tracking-wider cursor-pointer text-left ${
                isTab ? "text-[11px]" : "text-[10.5px]"
              }`}
              style={{ color: "var(--text-muted)" }}
            >
              <span className="truncate">Smart Views</span>
              {sectionsCollapsed.smart ? (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
            {onOpenCustomSmartViewsModal && (
              <button
                type="button"
                onClick={() => onOpenCustomSmartViewsModal()}
                title="Create & manage custom Smart Views"
                aria-label="Manage custom Smart Views"
                className="h-5 w-5 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!sectionsCollapsed.smart && (
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  {
                    hub: "status" as ListsSmartHubKind,
                    label: "Status",
                    icon: CheckCircle2,
                  },
                  {
                    hub: "topics" as ListsSmartHubKind,
                    label: "Topics",
                    icon: Layers,
                  },
                  {
                    hub: "tags" as ListsSmartHubKind,
                    label: "Tags",
                    icon: Hash,
                  },
                  {
                    hub: "provider" as ListsSmartHubKind,
                    label: "Provider",
                    icon: UserRound,
                  },
                  {
                    hub: "domain" as ListsSmartHubKind,
                    label: "Weblinks",
                    icon: Globe,
                  },
                  {
                    hub: "courses" as ListsSmartHubKind,
                    label: "Courses",
                    icon: GraduationCap,
                  },
                  {
                    hub: "books" as ListsSmartHubKind,
                    label: "Books",
                    icon: BookOpen,
                  },
                  {
                    hub: "projects" as ListsSmartHubKind,
                    label: "Projects",
                    icon: FolderKanban,
                  },
                  {
                    hub: "youtube" as ListsSmartHubKind,
                    label: "YouTube",
                    icon: SquarePlay,
                  },
                ] as const
              ).map((entry) => {
                const Icon = entry.icon;
                const active =
                  isScopeActiveOnCanvas &&
                  ((scope.kind === "smart_hub" && scope.hub === entry.hub) ||
                    (scope.kind === "smart" && entry.hub === "status"));
                const nextScope: ListsSidebarScope = {
                  kind: "smart_hub",
                  hub: entry.hub,
                  selected: null,
                };

                return (
                  <button
                    key={entry.hub}
                    type="button"
                    title={entry.label}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setSmartRowContextMenu({
                        hub: entry.hub,
                        label: entry.label,
                        x: e.clientX,
                        y: e.clientY,
                      });
                    }}
                    onClick={(e) => {
                      if (e.ctrlKey || e.metaKey) {
                        onSelectScope(nextScope, {
                          newTab: true,
                          activate: false,
                        });
                        return;
                      }
                      onSelectScope(nextScope);
                    }}
                    onAuxClick={(e) => {
                      if (e.button === 1) {
                        e.preventDefault();
                        onSelectScope(nextScope, {
                          newTab: true,
                          activate: false,
                        });
                      }
                    }}
                    className={`flex items-center justify-between gap-1.5 rounded-lg transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] min-w-0 ${
                      isTab
                        ? "min-h-[36px] px-2.5 py-2 text-xs"
                        : "min-h-[28px] px-2 py-1 text-[12px]"
                    }`}
                    style={{
                      color: active
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span
                        className={`truncate ${
                          active ? "font-semibold" : "font-medium"
                        }`}
                      >
                        {entry.label}
                      </span>
                    </span>
                  </button>
                );
              })}

              {customSmartViews.map((cv) => {
                const active =
                  isScopeActiveOnCanvas &&
                  scope.kind === "custom_smart" &&
                  scope.smartViewId === cv.id;
                const nextScope: ListsSidebarScope = {
                  kind: "custom_smart",
                  smartViewId: cv.id,
                };
                return (
                  <button
                    key={cv.id}
                    type="button"
                    title={`${cv.name} (Right-click to edit)`}
                    onContextMenu={(e) => {
                      if (!onOpenCustomSmartViewsModal) return;
                      e.preventDefault();
                      onOpenCustomSmartViewsModal(cv.id);
                    }}
                    onClick={(e) => {
                      if (e.ctrlKey || e.metaKey) {
                        onSelectScope(nextScope, {
                          newTab: true,
                          activate: false,
                        });
                        return;
                      }
                      onSelectScope(nextScope);
                    }}
                    onAuxClick={(e) => {
                      if (e.button === 1) {
                        e.preventDefault();
                        onSelectScope(nextScope, {
                          newTab: true,
                          activate: false,
                        });
                      }
                    }}
                    className={`flex items-center justify-between gap-1.5 rounded-lg transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] min-w-0 ${
                      isTab
                        ? "min-h-[36px] px-2.5 py-2 text-xs"
                        : "min-h-[28px] px-2 py-1 text-[12px]"
                    }`}
                    style={{
                      color: active
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <DynamicIcon
                        name={cv.icon || "ListChecks"}
                        className="w-3.5 h-3.5 shrink-0"
                        style={
                          active
                            ? { color: "var(--accent)" }
                            : cv.color
                              ? { color: cv.color }
                              : undefined
                        }
                      />
                      <span
                        className={`truncate ${
                          active ? "font-semibold" : "font-medium"
                        }`}
                      >
                        {cv.name}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Section 2: Spaces (Dedicated section above Lists & Sublists) */}
        {(spaces.length > 0 || onCreateSpace) && (
          <>
            <div
              className="border-t mx-1"
              style={{ borderColor: "var(--border-subtle)" }}
            />
            <div className="space-y-1">
              <div className="px-1.5 py-0.5 rounded-md flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onToggleSection("spaces")}
                  className={`flex items-center gap-1 font-semibold uppercase tracking-wider cursor-pointer ${
                    isTab ? "text-[11px]" : "text-[10.5px]"
                  }`}
                  style={{ color: "var(--text-muted)" }}
                >
                  {sectionsCollapsed.spaces ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>Spaces</span>
                </button>
                {onCreateSpace && (
                  <button
                    type="button"
                    onClick={onCreateSpace}
                    title="New space"
                    aria-label="New space"
                    className={`${
                      isTab ? "h-7 w-7" : "h-5 w-5"
                    } flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
                    style={{ color: "var(--text-muted)" }}
                  >
                    <Plus className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"} />
                  </button>
                )}
              </div>

              {!sectionsCollapsed.spaces && (
                <div className={isTab ? "space-y-1" : "space-y-0.5"}>
                  {filteredSpaces.map((sp) => {
                    const active =
                      isScopeActiveOnCanvas &&
                      scope.kind === "space" &&
                      scope.spaceId === sp.id;
                    const count = spaceMatchedCountMap?.get(sp.id) ?? 0;
                    const dropKey = `space:${sp.id}`;
                    const isItemDropHover = itemDropHighlightKey === dropKey;
                    const reorderMode =
                      spaceDropTarget?.id === sp.id
                        ? spaceDropTarget.mode
                        : null;
                    const iconName = resolveSpaceOrListIcon(
                      sp.icon,
                      "LayoutGrid",
                    );

                    return (
                      <div
                        key={sp.id}
                        role="button"
                        tabIndex={0}
                        draggable={!isTab}
                        onDragStart={(e) => {
                          if (isTab) {
                            e.preventDefault();
                            return;
                          }
                          e.stopPropagation();
                          e.dataTransfer.setData(
                            "application/x-kanso-list-space-id",
                            sp.id,
                          );
                          e.dataTransfer.effectAllowed = "move";
                          dragSpaceIdRef.current = sp.id;
                        }}
                        onDragEnd={() => {
                          resetSidebarDrag();
                          onClearAllDragStates();
                        }}
                        onDragOver={(e) => {
                          const types = e.dataTransfer.types;
                          if (
                            types.includes("application/x-kanso-list-tab-id") ||
                            hasDraggedListItemType(types)
                          ) {
                            e.preventDefault();
                            e.stopPropagation();
                            e.dataTransfer.dropEffect = "link";
                            setItemDropHighlightKey((prev) =>
                              prev === dropKey ? prev : dropKey,
                            );
                            return;
                          }
                          if (
                            types.includes("application/x-kanso-list-space-id")
                          ) {
                            if (dragSpaceIdRef.current === sp.id) return;
                            e.preventDefault();
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            const mode: "before" | "after" =
                              e.clientY < rect.top + rect.height / 2
                                ? "before"
                                : "after";
                            setSpaceDropTarget((prev) =>
                              prev?.id === sp.id && prev.mode === mode
                                ? prev
                                : { id: sp.id, mode },
                            );
                          }
                        }}
                        onDragLeave={(e) => {
                          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                            setItemDropHighlightKey((prev) =>
                              prev === dropKey ? null : prev,
                            );
                            setSpaceDropTarget((prev) =>
                              prev?.id === sp.id ? null : prev,
                            );
                          }
                        }}
                        onDrop={(e) => {
                          const types = e.dataTransfer.types;
                          if (
                            types.includes("application/x-kanso-list-tab-id")
                          ) {
                            const listId =
                              e.dataTransfer.getData(
                                "application/x-kanso-list-tab-id",
                              ) || dragListRowIdRef.current;
                            resetSidebarDrag();
                            onClearAllDragStates();
                            if (!listId) return;
                            e.preventDefault();
                            e.stopPropagation();
                            onAddItemToSpace?.(sp.id, { listId });
                            return;
                          }
                          if (hasDraggedListItemType(types)) {
                            const itemIds = extractDraggedListItemIds(
                              e,
                              activeDragItemIdRef.current,
                            );
                            resetSidebarDrag();
                            onClearAllDragStates();
                            if (itemIds.length === 0) return;
                            e.preventDefault();
                            e.stopPropagation();
                            onAddItemToSpace?.(sp.id, { itemIds });
                            return;
                          }
                          if (
                            types.includes("application/x-kanso-list-space-id")
                          ) {
                            const draggedSpaceId =
                              e.dataTransfer.getData(
                                "application/x-kanso-list-space-id",
                              ) || dragSpaceIdRef.current;
                            const rect = e.currentTarget.getBoundingClientRect();
                            const mode: "before" | "after" =
                              e.clientY < rect.top + rect.height / 2
                                ? "before"
                                : "after";
                            resetSidebarDrag();
                            onClearAllDragStates();
                            if (!draggedSpaceId || draggedSpaceId === sp.id) {
                              return;
                            }
                            e.preventDefault();
                            e.stopPropagation();
                            onReorderSpace?.(draggedSpaceId, sp.id, mode);
                          }
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSpaceRowContextMenu({
                            space: sp,
                            x: e.clientX,
                            y: e.clientY,
                          });
                        }}
                        onClick={(e) =>
                          onSelectScope(
                            { kind: "space", spaceId: sp.id },
                            { newTab: e.ctrlKey || e.metaKey },
                          )
                        }
                        onAuxClick={(e) => {
                          if (e.button === 1) {
                            e.preventDefault();
                            onSelectScope(
                              { kind: "space", spaceId: sp.id },
                              { newTab: true, activate: false },
                            );
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelectScope(
                              { kind: "space", spaceId: sp.id },
                              { newTab: e.ctrlKey || e.metaKey },
                            );
                          }
                        }}
                        title={sp.description || sp.name}
                        className={`group relative w-full flex items-center justify-between gap-2 rounded-lg transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] ${
                          isTab
                            ? "min-h-[36px] px-2.5 py-2 text-[13px]"
                            : "min-h-[30px] px-2 py-1 text-[12.5px]"
                        } ${
                          isItemDropHover ? "ring-1 ring-[var(--accent)]" : ""
                        }`}
                        style={{
                          backgroundColor:
                            isItemDropHover || active
                              ? "var(--accent-soft)"
                              : undefined,
                          color:
                            isItemDropHover || active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                        }}
                      >
                        {reorderMode && (
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none absolute left-1.5 right-1.5 h-[2px] rounded-full bg-[var(--accent)] z-20 ${
                              reorderMode === "before" ? "top-0" : "bottom-0"
                            }`}
                          />
                        )}

                        <span className="flex items-center gap-2 min-w-0 flex-1">
                          <DynamicIcon
                            name={iconName}
                            className="w-3.5 h-3.5 shrink-0"
                            style={{
                              color:
                                isItemDropHover || active
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                            }}
                          />
                          <span
                            className={`truncate ${
                              active ? "font-medium" : "font-normal"
                            }`}
                            style={{
                              color:
                                isItemDropHover || active
                                  ? "var(--accent)"
                                  : "var(--text-primary)",
                            }}
                          >
                            {sp.name}
                          </span>
                        </span>

                        <span className="flex items-center gap-1 shrink-0">
                          {!isTab && onEditSpace && (
                            <span className="hidden lg:inline-flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEditSpace(sp);
                                }}
                                title="Edit space"
                                aria-label={`Edit ${sp.name}`}
                                className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                style={{ color: "var(--text-muted)" }}
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </span>
                          )}
                          {isTab && onEditSpace && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const rect =
                                  e.currentTarget.getBoundingClientRect();
                                setSpaceRowContextMenu({
                                  space: sp,
                                  x: rect.right,
                                  y: rect.bottom + 4,
                                });
                              }}
                              aria-label={`Actions for ${sp.name}`}
                              className="h-7 w-7 rounded flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <MoreVertical className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <span
                            className="text-[11px] font-mono tabular-nums"
                            style={{
                              color:
                                isItemDropHover || active
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                            }}
                          >
                            {count}
                          </span>
                        </span>
                      </div>
                    );
                  })}

                  {spaces.length === 0 && onCreateSpace && (
                    <button
                      type="button"
                      onClick={onCreateSpace}
                      className="w-full px-2 py-1.5 rounded-lg text-xs text-left flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Create custom space</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* Section Divider */}
        <div
          className="border-t mx-1"
          style={{ borderColor: "var(--border-subtle)" }}
        />

        {/* Section 3: Lists & Sublists (Nested Tree) */}
        <div className="space-y-1.5">
          <div className="px-1.5 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => onToggleSection("lists")}
              className={`flex items-center gap-1 font-semibold uppercase tracking-wider cursor-pointer min-w-0 ${
                isTab ? "text-[11px]" : "text-[10.5px]"
              }`}
              style={{ color: "var(--text-muted)" }}
            >
              {sectionsCollapsed.lists ? (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">Lists & Sublists</span>
            </button>

            <div className="flex items-center gap-0.5 shrink-0">
              {hasAnyNestedLists &&
                (onExpandAllLists || onCollapseAllLists) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (areAllListsExpanded) {
                        onCollapseAllLists?.();
                      } else {
                        onExpandAllLists?.();
                      }
                    }}
                    title={
                      areAllListsExpanded
                        ? "Collapse all sublists"
                        : "Expand all sublists"
                    }
                    aria-label={
                      areAllListsExpanded
                        ? "Collapse all sublists"
                        : "Expand all sublists"
                    }
                    className={`${
                      isTab ? "w-8 h-8" : "w-5 h-5"
                    } flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
                    style={{ color: "var(--text-muted)" }}
                  >
                    {areAllListsExpanded ? (
                      <ChevronsDownUp
                        className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"}
                      />
                    ) : (
                      <ChevronsUpDown
                        className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"}
                      />
                    )}
                  </button>
                )}

              <button
                type="button"
                onClick={onCreateList}
                title="New list"
                aria-label="New list"
                className={`${
                  isTab ? "w-8 h-8" : "w-5 h-5"
                } flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
                style={{ color: "var(--text-muted)" }}
              >
                <Plus className={isTab ? "w-4 h-4" : "w-3 h-3"} />
              </button>
            </div>
          </div>

          {!sectionsCollapsed.lists && (
            <div className={isTab ? "space-y-1" : "space-y-0.5"}>
              {renderedRootNodes}

              {renderedRootNodes.length === 0 && (
                <p
                  className="px-2 py-2 text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  No lists yet
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sidebar List Row Right-Click Context Menu */}
      {listRowContextMenu && (
        <div
          className="fixed inset-0 z-[80]"
          onClick={() => setListRowContextMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setListRowContextMenu(null);
          }}
        >
          <div
            className="fixed w-48 rounded-xl border p-1 space-y-0.5"
            onClick={(e) => e.stopPropagation()}
            style={{
              left:
                typeof window !== "undefined"
                  ? Math.min(
                      Math.max(12, listRowContextMenu.x),
                      window.innerWidth - 204,
                    )
                  : listRowContextMenu.x,
              top:
                typeof window !== "undefined"
                  ? Math.min(
                      Math.max(12, listRowContextMenu.y),
                      window.innerHeight - 196,
                    )
                  : listRowContextMenu.y,
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div
              className="px-2.5 py-1 text-[11px] font-semibold truncate border-b mb-0.5"
              style={{
                color: "var(--text-muted)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {listRowContextMenu.list.title}
            </div>
            <button
              type="button"
              onClick={() => {
                const target = listRowContextMenu.list;
                setListRowContextMenu(null);
                onSelectScope({ kind: "list", listId: target.id });
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-primary)" }}
            >
              <ExternalLink className="w-3.5 h-3.5 opacity-75" />
              <span>Open List</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const target = listRowContextMenu.list;
                setListRowContextMenu(null);
                onSelectScope(
                  { kind: "list", listId: target.id },
                  { newTab: true, activate: true },
                );
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-primary)" }}
            >
              <ExternalLink className="w-3.5 h-3.5 opacity-75" />
              <span>Open in New Tab</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const target = listRowContextMenu.list;
                setListRowContextMenu(null);
                onCreateSublist(target);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-primary)" }}
            >
              <FolderPlus className="w-3.5 h-3.5 opacity-75" />
              <span>New Sublist</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const target = listRowContextMenu.list;
                setListRowContextMenu(null);
                onEditList(target);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-primary)" }}
            >
              <Pencil className="w-3.5 h-3.5 opacity-75" />
              <span>Rename / Edit</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const target = listRowContextMenu.list;
                setListRowContextMenu(null);
                onDeleteList(target);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--danger)" }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete List</span>
            </button>
          </div>
        </div>
      )}

      {/* Sidebar Space Context Menu */}
      {spaceRowContextMenu && (
        <div
          className="fixed inset-0 z-[80]"
          onClick={() => setSpaceRowContextMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setSpaceRowContextMenu(null);
          }}
        >
          <div
            className="fixed w-48 rounded-xl border p-1 space-y-0.5"
            onClick={(e) => e.stopPropagation()}
            style={{
              left:
                typeof window !== "undefined"
                  ? Math.min(
                      Math.max(12, spaceRowContextMenu.x),
                      window.innerWidth - 204,
                    )
                  : spaceRowContextMenu.x,
              top:
                typeof window !== "undefined"
                  ? Math.min(
                      Math.max(12, spaceRowContextMenu.y),
                      window.innerHeight - 170,
                    )
                  : spaceRowContextMenu.y,
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div
              className="px-2.5 py-1 text-[11px] font-semibold truncate border-b mb-0.5"
              style={{
                color: "var(--text-muted)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {spaceRowContextMenu.space.name}
            </div>
            <button
              type="button"
              onClick={() => {
                const sp = spaceRowContextMenu.space;
                setSpaceRowContextMenu(null);
                onSelectScope({ kind: "space", spaceId: sp.id });
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-primary)" }}
            >
              <ExternalLink className="w-3.5 h-3.5 opacity-75" />
              <span>Open Space</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const sp = spaceRowContextMenu.space;
                setSpaceRowContextMenu(null);
                onSelectScope(
                  { kind: "space", spaceId: sp.id },
                  { newTab: true, activate: true },
                );
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-primary)" }}
            >
              <ExternalLink className="w-3.5 h-3.5 opacity-75" />
              <span>Open in New Tab</span>
            </button>
            {onEditSpace && (
              <button
                type="button"
                onClick={() => {
                  const sp = spaceRowContextMenu.space;
                  setSpaceRowContextMenu(null);
                  onEditSpace(sp);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{ color: "var(--text-primary)" }}
              >
                <Pencil className="w-3.5 h-3.5 opacity-75" />
                <span>Edit Space</span>
              </button>
            )}
            {onDeleteSpace && (
              <button
                type="button"
                onClick={() => {
                  const sp = spaceRowContextMenu.space;
                  setSpaceRowContextMenu(null);
                  onDeleteSpace(sp);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{ color: "var(--danger)" }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Space</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sidebar Smart View Right-Click Context Menu */}
      {smartRowContextMenu && (
        <div
          className="fixed inset-0 z-[80]"
          onClick={() => setSmartRowContextMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setSmartRowContextMenu(null);
          }}
        >
          <div
            className="fixed w-44 rounded-xl border p-1 space-y-0.5"
            onClick={(e) => e.stopPropagation()}
            style={{
              left:
                typeof window !== "undefined"
                  ? Math.min(
                      Math.max(12, smartRowContextMenu.x),
                      window.innerWidth - 190,
                    )
                  : smartRowContextMenu.x,
              top:
                typeof window !== "undefined"
                  ? Math.min(
                      Math.max(12, smartRowContextMenu.y),
                      window.innerHeight - 110,
                    )
                  : smartRowContextMenu.y,
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div
              className="px-2.5 py-1 text-[11px] font-semibold truncate border-b mb-0.5"
              style={{
                color: "var(--text-muted)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {smartRowContextMenu.label}
            </div>
            <button
              type="button"
              onClick={() => {
                const hub = smartRowContextMenu.hub;
                setSmartRowContextMenu(null);
                onSelectScope({ kind: "smart_hub", hub, selected: null });
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-primary)" }}
            >
              <ExternalLink className="w-3.5 h-3.5 opacity-75" />
              <span>Open View</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const hub = smartRowContextMenu.hub;
                setSmartRowContextMenu(null);
                onSelectScope(
                  { kind: "smart_hub", hub, selected: null },
                  { newTab: true, activate: true },
                );
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-primary)" }}
            >
              <ExternalLink className="w-3.5 h-3.5 opacity-75" />
              <span>Open in New Tab</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const ListsLeftSidebar: React.FC<ListsLeftSidebarProps> = ({
  sidebarWidth,
  isCollapsedDesktop,
  onSidebarWidthChange,
  ...treeProps
}) => {
  const [isResizing, setIsResizing] = useState(false);

  const handleStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarWidth;
    setIsResizing(true);

    const onMove = (ev: PointerEvent) => {
      const next = Math.min(
        MAX_LISTS_SIDEBAR_WIDTH,
        Math.max(MIN_LISTS_SIDEBAR_WIDTH, startWidth + (ev.clientX - startX)),
      );
      onSidebarWidthChange(next);
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  if (isCollapsedDesktop) return null;

  return (
    <div className="hidden lg:block h-full shrink-0">
      <aside
        aria-label="Lists navigation sidebar"
        className="relative h-full flex flex-col border-r shrink-0 select-none"
        style={{
          width: sidebarWidth,
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Unified Sidebar Top Bar */}
        <WorkspaceSidebarHeader
          label="Workspace"
          onOpenSettings={treeProps.onOpenSettings}
          settingsTitle="Lists Settings"
          onOpenDisplayGrid={treeProps.onOpenDisplayGrid}
          displayGridTitle="Global Display"
          onCreate={treeProps.onCreateList}
          createTitle="New List"
          createAriaLabel="New list"
        />

        <ListsWorkspaceTree {...treeProps} variant="sidebar" />

        {/* Desktop Drag-Resize Divider */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize lists sidebar"
          title="Drag to resize · Double-click to reset"
          onPointerDown={handleStartResize}
          onDoubleClick={() => onSidebarWidthChange(DEFAULT_LISTS_SIDEBAR_WIDTH)}
          className={`absolute top-0 right-[-3px] bottom-0 w-1.5 cursor-col-resize z-20 transition-colors ${
            isResizing
              ? "bg-[var(--accent)]/60"
              : "bg-transparent hover:bg-[var(--accent)]/35"
          }`}
        />
      </aside>
    </div>
  );
};
