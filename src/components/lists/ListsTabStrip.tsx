import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  FolderTree,
  Pin,
  Plus,
  X,
} from "lucide-react";
import type { ListCollection, ListItem, ListItemStatus } from "../../types";
import { ListIcon as CollectionIcon } from "../IconLibrary";

export const LIST_TAB_PREFIX = "lst:";
export const SMART_STATUS_TAB_PREFIX = "st:";

export function makeListTabKey(listId: string): string {
  return `${LIST_TAB_PREFIX}${listId}`;
}

export function parseListTabKey(tabKey: string | null): string | null {
  if (!tabKey || !tabKey.startsWith(LIST_TAB_PREFIX)) return null;
  const id = tabKey.slice(LIST_TAB_PREFIX.length);
  return id || null;
}

export function makeSmartStatusTabKey(status: ListItemStatus): string {
  return `${SMART_STATUS_TAB_PREFIX}${status}`;
}

export function parseSmartStatusTabKey(
  tabKey: string | null,
): ListItemStatus | null {
  if (!tabKey || !tabKey.startsWith(SMART_STATUS_TAB_PREFIX)) return null;
  const st = tabKey.slice(SMART_STATUS_TAB_PREFIX.length);
  if (
    st === "inbox" ||
    st === "processing" ||
    st === "done" ||
    st === "evergreen" ||
    st === "maybe-later" ||
    st === "dropped"
  ) {
    return st;
  }
  return null;
}

export function isListsScopeTabKey(tabKey: string | null): boolean {
  return Boolean(parseListTabKey(tabKey) || parseSmartStatusTabKey(tabKey));
}

export interface StatusMetaEntry {
  label: string;
  chipLabel: string;
  color: string;
  icon: React.ComponentType<{
    className?: string;
    style?: React.CSSProperties;
  }>;
}

interface PinnedScopeItem {
  tabKey: string;
  kind: "list" | "smart";
  label: string;
  list?: ListCollection;
  status?: ListItemStatus;
}

interface ListsTabStripProps {
  pinnedScopeKeys: string[];
  openItems: ListItem[];
  listsById: Map<string, ListCollection>;
  statusMeta: Record<ListItemStatus, StatusMetaEntry>;
  activeTabKey: string | null; // null = scope canvas; "lst:<id>" / "st:<status>" = pinned scope; "<itemId>" = item tab
  splitItemId?: string | null;
  isWorkspaceActive?: boolean;
  onSelectWorkspace?: () => void;
  onSelectTab: (tabKey: string) => void;
  onCloseTab: (tabKey: string) => void;
  onCloseOtherTabs: (keepItemId: string) => void;
  onCloseAllTabs: () => void;
  onReorderTabs: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  onOpenTargetListPicker: () => void;
  onToggleSplitItem?: (itemId: string) => void;
}

const TAB_DRAG_MIME = "application/x-kanso-list-item-tab-id";

export const ListsTabStrip: React.FC<ListsTabStripProps> = ({
  pinnedScopeKeys,
  openItems,
  listsById,
  statusMeta,
  activeTabKey,
  splitItemId = null,
  isWorkspaceActive = false,
  onSelectWorkspace,
  onSelectTab,
  onCloseTab,
  onCloseOtherTabs,
  onCloseAllTabs,
  onReorderTabs,
  onOpenTargetListPicker,
  onToggleSplitItem,
}) => {
  const pinnedScopes: PinnedScopeItem[] = useMemo(() => {
    const items: PinnedScopeItem[] = [];
    for (const key of pinnedScopeKeys) {
      const listId = parseListTabKey(key);
      if (listId) {
        const list = listsById.get(listId);
        if (list) {
          items.push({
            tabKey: key,
            kind: "list",
            label: list.title,
            list,
          });
        }
        continue;
      }
      const status = parseSmartStatusTabKey(key);
      if (status) {
        items.push({
          tabKey: key,
          kind: "smart",
          label: statusMeta[status].label,
          status,
        });
      }
    }
    return items;
  }, [pinnedScopeKeys, listsById, statusMeta]);

  const hasAnyTabs = pinnedScopes.length > 0 || openItems.length > 0;
  const totalTabCount = pinnedScopes.length + openItems.length;

  const activeDragTabIdRef = useRef<string | null>(null);
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    tabId: string;
    position: "before" | "after";
  } | null>(null);

  const [contextMenu, setContextMenu] = useState<
    | { kind: "item"; itemId: string; x: number; y: number }
    | { kind: "scope"; tabKey: string; label: string; x: number; y: number }
    | null
  >(null);
  const [tabsMenuOpen, setTabsMenuOpen] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const tabsMenuRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScroll - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollerRef.current;
    if (!el) return;
    let rafId = 0;
    const scheduleUpdate = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateScrollState();
      });
    };
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(scheduleUpdate)
        : null;
    ro?.observe(el);
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [updateScrollState, pinnedScopes.length, openItems.length]);

  const scrollTabsBy = (delta: number) => {
    scrollerRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  const clearDragState = useCallback(() => {
    activeDragTabIdRef.current = null;
    setDraggingTabId(null);
    setDropTarget(null);
  }, []);

  useEffect(() => {
    if (!activeTabKey) return;
    const el = tabRefs.current.get(activeTabKey);
    if (el) {
      el.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "nearest",
      });
    }
  }, [activeTabKey]);

  useEffect(() => {
    if (!contextMenu && !tabsMenuOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (tabsMenuRef.current?.contains(target)) return;
      setContextMenu(null);
      setTabsMenuOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setContextMenu(null);
        setTabsMenuOpen(false);
      }
    };
    const handleWindowBlur = () => {
      setContextMenu(null);
      setTabsMenuOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("blur", handleWindowBlur);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [contextMenu, tabsMenuOpen]);

  useEffect(() => {
    window.addEventListener("dragend", clearDragState);
    window.addEventListener("drop", clearDragState);
    return () => {
      window.removeEventListener("dragend", clearDragState);
      window.removeEventListener("drop", clearDragState);
    };
  }, [clearDragState]);

  const openContextMenuAt = (
    e: React.MouseEvent,
    payload:
      | { kind: "item"; itemId: string }
      | { kind: "scope"; tabKey: string; label: string },
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 204;
    const menuHeight = 160;
    const x =
      typeof window !== "undefined"
        ? Math.min(e.clientX, window.innerWidth - menuWidth - 8)
        : e.clientX;
    const y =
      typeof window !== "undefined"
        ? Math.min(e.clientY, window.innerHeight - menuHeight - 8)
        : e.clientY;
    setContextMenu({
      ...payload,
      x: Math.max(8, x),
      y: Math.max(8, y),
    });
  };

  return (
    <>
      <div
        role="tablist"
        aria-label="Open list items"
        className={`border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] select-none shrink-0 ${
          hasAnyTabs ? "block" : "lg:hidden"
        }`}
      >
        <div className="h-10 lg:h-9 px-2 flex items-end gap-1">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollTabsBy(-180)}
              title="Scroll tabs left"
              aria-label="Scroll tabs left"
              className="h-8 w-6 lg:h-7 lg:w-6 mb-0.5 rounded-md inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}

          <div
            ref={scrollerRef}
            onScroll={updateScrollState}
            className="flex-1 min-w-0 h-full flex items-end gap-1 overflow-x-auto no-scrollbar"
          >
            {/* Mobile-Only First Tab: Workspace Tree View */}
            {onSelectWorkspace && (
              <button
                type="button"
                role="tab"
                aria-selected={isWorkspaceActive}
                title="Workspace"
                onClick={onSelectWorkspace}
                className={`lg:hidden h-9 px-3 rounded-t-md inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-t border-x ${
                  isWorkspaceActive
                    ? "bg-[var(--bg-canvas)] text-[var(--text-primary)] border-[var(--border-subtle)] -mb-px"
                    : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                }`}
              >
                <FolderTree
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isWorkspaceActive
                      ? "text-[var(--accent)]"
                      : "text-[var(--text-muted)]"
                  }`}
                />
                <span>Workspace</span>
              </button>
            )}

            {/* Pinned Smart Status & List Tabs */}
            {pinnedScopes.map((item) => {
              const isActive = !isWorkspaceActive && activeTabKey === item.tabKey;
              const SmartIcon =
                item.kind === "smart" && item.status
                  ? statusMeta[item.status].icon
                  : null;
              const smartColor =
                item.kind === "smart" && item.status
                  ? statusMeta[item.status].color
                  : undefined;

              return (
                <div
                  key={item.tabKey}
                  ref={(el) => {
                    if (el) tabRefs.current.set(item.tabKey, el);
                    else tabRefs.current.delete(item.tabKey);
                  }}
                  role="tab"
                  aria-selected={isActive}
                  onContextMenu={(e) =>
                    openContextMenuAt(e, {
                      kind: "scope",
                      tabKey: item.tabKey,
                      label: item.label,
                    })
                  }
                  onMouseDown={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      onCloseTab(item.tabKey);
                    }
                  }}
                  className={`relative group h-9 lg:h-8 max-w-[180px] min-w-[100px] pl-2.5 pr-1.5 rounded-t-md inline-flex items-center gap-1.5 text-xs transition-colors shrink-0 border-t border-x ${
                    isActive
                      ? "bg-[var(--bg-canvas)] text-[var(--text-primary)] font-medium border-[var(--border-subtle)] -mb-px"
                      : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTab(item.tabKey)}
                    title={`Pinned ${item.kind === "smart" ? "view" : "list"}: ${item.label}`}
                    className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer"
                  >
                    <Pin
                      className="w-2.5 h-2.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    {SmartIcon ? (
                      <SmartIcon
                        className="w-3 h-3 shrink-0"
                        style={{ color: smartColor || "var(--text-muted)" }}
                      />
                    ) : (
                      <CollectionIcon
                        name={item.list?.icon || "ListChecks"}
                        className="w-3 h-3 shrink-0"
                        style={{
                          color: item.list?.color || "var(--accent)",
                        }}
                      />
                    )}
                    <span className="truncate">{item.label}</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(item.tabKey);
                    }}
                    aria-label={`Unpin ${item.label}`}
                    className={`p-1 lg:p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-opacity ${
                      isActive
                        ? "opacity-85 hover:opacity-100"
                        : "opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
                    }`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}

            {pinnedScopes.length > 0 && openItems.length > 0 && (
              <div className="h-4 w-px bg-[var(--border-subtle)] self-center mx-0.5 shrink-0" />
            )}

            {/* Open List Item Tabs */}
            {openItems.map((item) => {
              const isActive = !isWorkspaceActive && activeTabKey === item.id;
              const isSplit = !isWorkspaceActive && splitItemId === item.id;
              const isBeingDragged = draggingTabId === item.id;
              const isTarget = dropTarget?.tabId === item.id;
              const label = item.title?.trim() || "Untitled Item";
              const parentList = listsById.get(item.listId);
              const sm = statusMeta[item.status] || statusMeta.inbox;
              const StatusIcon = sm.icon;
              const tabTitle = parentList
                ? `${label} — ${parentList.title}`
                : label;

              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    if (el) tabRefs.current.set(item.id, el);
                    else tabRefs.current.delete(item.id);
                  }}
                  role="tab"
                  aria-selected={isActive}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(TAB_DRAG_MIME, item.id);
                    e.dataTransfer.effectAllowed = "move";
                    activeDragTabIdRef.current = item.id;
                    setDraggingTabId(item.id);
                  }}
                  onDragEnd={clearDragState}
                  onDragOver={(e) => {
                    if (!e.dataTransfer.types.includes(TAB_DRAG_MIME)) return;
                    if (activeDragTabIdRef.current === item.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    const rect = e.currentTarget.getBoundingClientRect();
                    const position: "before" | "after" =
                      e.clientX < rect.left + rect.width / 2 ? "before" : "after";
                    setDropTarget((prev) =>
                      prev?.tabId === item.id && prev.position === position
                        ? prev
                        : { tabId: item.id, position },
                    );
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setDropTarget((prev) =>
                        prev?.tabId === item.id ? null : prev,
                      );
                    }
                  }}
                  onDrop={(e) => {
                    if (!e.dataTransfer.types.includes(TAB_DRAG_MIME)) return;
                    const draggedId =
                      e.dataTransfer.getData(TAB_DRAG_MIME) ||
                      activeDragTabIdRef.current;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const position: "before" | "after" =
                      e.clientX < rect.left + rect.width / 2 ? "before" : "after";
                    clearDragState();
                    if (!draggedId || draggedId === item.id) return;
                    e.preventDefault();
                    onReorderTabs(draggedId, item.id, position);
                  }}
                  onContextMenu={(e) =>
                    openContextMenuAt(e, { kind: "item", itemId: item.id })
                  }
                  onMouseDown={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      onCloseTab(item.id);
                    }
                  }}
                  className={`relative group h-9 lg:h-8 max-w-[200px] sm:max-w-[220px] min-w-[116px] sm:min-w-[124px] pl-2.5 pr-1.5 rounded-t-md inline-flex items-center gap-1.5 text-xs transition-colors shrink-0 border-t border-x ${
                    isBeingDragged ? "opacity-45" : ""
                  } ${
                    isActive
                      ? "bg-[var(--bg-canvas)] text-[var(--text-primary)] font-medium border-[var(--border-subtle)] -mb-px"
                      : isSplit
                        ? "bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] font-medium border-[var(--border-subtle)] -mb-px"
                        : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                  }`}
                >
                  {isTarget && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[var(--accent)] z-20 ${
                        dropTarget.position === "before" ? "left-0" : "right-0"
                      }`}
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    title={isSplit ? `${tabTitle} (Split Pane)` : tabTitle}
                    className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer"
                  >
                    {isSplit ? (
                      <Columns2 className="w-3 h-3 shrink-0 text-[var(--accent)]" />
                    ) : (
                      <StatusIcon
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: sm.color }}
                      />
                    )}
                    <span
                      className={`truncate ${
                        item.status === "done" ? "line-through opacity-70" : ""
                      }`}
                    >
                      {label}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(item.id);
                    }}
                    aria-label={`Close ${label}`}
                    className={`p-1 lg:p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-opacity ${
                      isActive || isSplit
                        ? "opacity-85 hover:opacity-100"
                        : "opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
                    }`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}

            {/* New List Item Tab (+) button on strip */}
            <button
              type="button"
              onClick={onOpenTargetListPicker}
              title="New list item tab"
              aria-label="New list item tab"
              className="h-8 w-8 lg:h-7 lg:w-7 mb-0.5 ml-0.5 rounded-md inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Right Scroll Overflow Arrow + Open Tabs Dropdown Menu */}
          <div className="flex items-center gap-0.5 mb-0.5 shrink-0">
            {canScrollRight && (
              <button
                type="button"
                onClick={() => scrollTabsBy(180)}
                title="Scroll tabs right"
                aria-label="Scroll tabs right"
                className="h-8 w-6 lg:h-7 lg:w-6 rounded-md inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}

            {totalTabCount > 0 && (
              <div ref={tabsMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setTabsMenuOpen((o) => !o)}
                  title="Open tabs menu"
                  aria-label="Open tabs menu"
                  aria-expanded={tabsMenuOpen}
                  className={`h-8 lg:h-7 px-1.5 rounded-md inline-flex items-center gap-1 text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                    tabsMenuOpen
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  }`}
                >
                  <span>{totalTabCount}</span>
                  <ChevronDown className="w-3 h-3" />
                </button>

                {tabsMenuOpen && (
                  <div
                    role="menu"
                    aria-label="All open tabs"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-strong)",
                      boxShadow: "var(--shadow-popover)",
                    }}
                    className="absolute right-0 top-full mt-1 z-50 w-64 max-h-80 overflow-y-auto rounded-xl border p-1.5 text-xs space-y-0.5"
                  >
                    <div
                      className="px-2 py-1 flex items-center justify-between text-[11px] font-semibold border-b mb-1"
                      style={{
                        color: "var(--text-muted)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <span>Open Tabs ({totalTabCount})</span>
                      {openItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setTabsMenuOpen(false);
                            onCloseAllTabs();
                          }}
                          className="font-medium hover:underline cursor-pointer"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Close all
                        </button>
                      )}
                    </div>

                    {pinnedScopes.map((item) => {
                      const isActive =
                        !isWorkspaceActive && activeTabKey === item.tabKey;
                      return (
                        <div
                          key={item.tabKey}
                          className="group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--bg-surface-hover)]"
                          style={{
                            backgroundColor: isActive
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setTabsMenuOpen(false);
                              onSelectTab(item.tabKey);
                            }}
                            className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                            style={{
                              color: isActive
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            <Pin className="w-3 h-3 shrink-0 opacity-75" />
                            <span className="truncate font-medium">
                              {item.label}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onCloseTab(item.tabKey)}
                            aria-label={`Unpin ${item.label}`}
                            className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}

                    {openItems.map((item) => {
                      const isActive =
                        !isWorkspaceActive && activeTabKey === item.id;
                      const isSplit =
                        !isWorkspaceActive && splitItemId === item.id;
                      const label = item.title?.trim() || "Untitled Item";
                      const sm = statusMeta[item.status] || statusMeta.inbox;
                      const StatusIcon = sm.icon;
                      return (
                        <div
                          key={item.id}
                          className="group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--bg-surface-hover)]"
                          style={{
                            backgroundColor: isActive
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setTabsMenuOpen(false);
                              onSelectTab(item.id);
                            }}
                            className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                            style={{
                              color: isActive
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            <StatusIcon
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: sm.color }}
                            />
                            <span className="truncate">{label}</span>
                            {isSplit && (
                              <span
                                className="text-[10px] font-mono shrink-0"
                                style={{ color: "var(--accent)" }}
                              >
                                Split
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onCloseTab(item.id)}
                            aria-label={`Close ${label}`}
                            className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right-Click Tab Context Menu */}
      {contextMenu && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="List tab actions"
          style={{
            left: `${contextMenu.x}px`,
            top: `${contextMenu.y}px`,
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
          className="fixed z-50 min-w-[196px] rounded-xl border p-1.5 text-xs"
        >
          {contextMenu.kind === "item" ? (
            <>
              {onToggleSplitItem &&
                openItems.length >= 2 &&
                activeTabKey !== contextMenu.itemId && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const targetId = contextMenu.itemId;
                      setContextMenu(null);
                      onToggleSplitItem(targetId);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Columns2 className="w-3.5 h-3.5 opacity-75" />
                    <span>
                      {splitItemId === contextMenu.itemId
                        ? "Close Split View"
                        : "Open in Split View"}
                    </span>
                  </button>
                )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const targetId = contextMenu.itemId;
                  setContextMenu(null);
                  onCloseTab(targetId);
                }}
                className="w-full px-2.5 py-2 sm:py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-primary)" }}
              >
                <span>Close Tab</span>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={openItems.length <= 1}
                onClick={() => {
                  const targetId = contextMenu.itemId;
                  setContextMenu(null);
                  onCloseOtherTabs(targetId);
                }}
                className="w-full px-2.5 py-2 sm:py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                style={{ color: "var(--text-primary)" }}
              >
                <span>Close Others</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  onCloseAllTabs();
                }}
                className="w-full px-2.5 py-2 sm:py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-primary)" }}
              >
                <span>Close All Item Tabs</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const targetKey = contextMenu.tabKey;
                  setContextMenu(null);
                  onCloseTab(targetKey);
                }}
                className="w-full px-2.5 py-2 sm:py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-primary)" }}
              >
                <span>Unpin "{contextMenu.label}" Tab</span>
              </button>

              {openItems.length > 0 && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setContextMenu(null);
                    onCloseAllTabs();
                  }}
                  className="w-full px-2.5 py-2 sm:py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <span>Close All Item Tabs</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
};
