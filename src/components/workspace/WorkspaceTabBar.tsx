import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Copy,
  Pin,
  PinOff,
  Plus,
  X,
  XCircle,
} from "lucide-react";
import { useWorkspaceTabs } from "../../contexts/WorkspaceTabsContext";
import type {
  WorkspaceTab,
  WorkspaceTabView,
} from "../../types/workspaceTabs";
import { useBackHandler, BACK_PRIORITY } from "../../utils/androidBackNav";
import { BottomSheet } from "../ui/BottomSheet";
import { WorkspaceTabIconView } from "./WorkspaceTabIconView";

interface WorkspaceTabBarProps {
  activeView: WorkspaceTabView;
  onSelectTabSideEffects?: (tab: WorkspaceTab) => void;
  onClickActiveTabRoot?: (tab: WorkspaceTab) => void;
}

const VIEW_TAB_SHEET_TITLES: Record<WorkspaceTabView, string> = {
  notes: "Notes Tabs",
  lists: "Lists Tabs",
  "ai-vault": "AI Vault Tabs",
};

export const WorkspaceTabBar: React.FC<WorkspaceTabBarProps> = ({
  activeView,
  onSelectTabSideEffects,
  onClickActiveTabRoot,
}) => {
  const {
    getTabsForView,
    getActiveTabForView,
    openNewTab,
    activateTab,
    closeTab,
    closeOtherTabs,
    togglePinTab,
    duplicateTab,
    reorderTabs,
    goBack,
    goForward,
    canGoBack,
    canGoForward,
  } = useWorkspaceTabs();

  const tabs = getTabsForView(activeView);
  const activeTab = getActiveTabForView(activeView);
  const activeTabId = activeTab.id;

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const tabElRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const contextMenuRef = useRef<HTMLDivElement | null>(null);

  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{
    tabId: string;
    position: "before" | "after";
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    tab: WorkspaceTab;
    x: number;
    y: number;
  } | null>(null);
  const [mobileSwitcherOpen, setMobileSwitcherOpen] = useState(false);

  const pinnedTabs = useMemo(() => tabs.filter((t) => t.isPinned), [tabs]);
  const unpinnedTabs = useMemo(() => tabs.filter((t) => !t.isPinned), [tabs]);

  const canBack = canGoBack(activeTabId);
  const canForward = canGoForward(activeTabId);

  // Ensure active tab stays scrolled into view when switching
  useEffect(() => {
    const el = tabElRefs.current.get(activeTabId);
    if (el) {
      el.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "nearest",
      });
    }
  }, [activeTabId]);

  // Dismiss context menu on outside click or Escape
  useEffect(() => {
    if (!contextMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        contextMenuRef.current &&
        !contextMenuRef.current.contains(e.target as Node)
      ) {
        setContextMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [contextMenu]);

  useBackHandler(Boolean(contextMenu), BACK_PRIORITY.POPOVER, () => {
    setContextMenu(null);
  });
  useBackHandler(mobileSwitcherOpen, BACK_PRIORITY.SHEET, () => {
    setMobileSwitcherOpen(false);
  });

  const handleTabClick = useCallback(
    (tab: WorkspaceTab) => {
      if (tab.id === activeTabId) {
        if (!tab.isHomePicker) {
          onClickActiveTabRoot?.(tab);
        }
        return;
      }
      const target = activateTab(tab.id);
      if (target && onSelectTabSideEffects) {
        onSelectTabSideEffects(target);
      }
    },
    [activeTabId, activateTab, onClickActiveTabRoot, onSelectTabSideEffects],
  );

  const handleBack = useCallback(() => {
    const entry = goBack(activeTabId);
    if (entry && onSelectTabSideEffects) {
      onSelectTabSideEffects({
        ...activeTab,
        activeView: entry.view,
        entityId: entry.entityId,
        scopeKey: entry.scopeKey,
        isHomePicker: entry.isHomePicker,
        title: entry.title,
      });
    }
  }, [goBack, activeTabId, onSelectTabSideEffects, activeTab]);

  const handleForward = useCallback(() => {
    const entry = goForward(activeTabId);
    if (entry && onSelectTabSideEffects) {
      onSelectTabSideEffects({
        ...activeTab,
        activeView: entry.view,
        entityId: entry.entityId,
        scopeKey: entry.scopeKey,
        isHomePicker: entry.isHomePicker,
        title: entry.title,
      });
    }
  }, [goForward, activeTabId, onSelectTabSideEffects, activeTab]);

  const handleOpenNewTab = useCallback(() => {
    const created = openNewTab({
      view: activeView,
      isHomePicker: true,
      activate: true,
    });
    if (onSelectTabSideEffects) {
      onSelectTabSideEffects(created);
    }
  }, [openNewTab, activeView, onSelectTabSideEffects]);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent, tab: WorkspaceTab) => {
      e.preventDefault();
      e.stopPropagation();
      const menuW = 196;
      const menuH = 180;
      const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
      const vh = typeof window !== "undefined" ? window.innerHeight : 768;
      const x = Math.min(Math.max(8, e.clientX), vw - menuW - 8);
      const y = Math.min(Math.max(8, e.clientY), vh - menuH - 8);
      setContextMenu({ tab, x, y });
    },
    [],
  );

  const clearDrag = useCallback(() => {
    setDraggingTabId(null);
    setDropIndicator(null);
  }, []);

  const renderTab = (tab: WorkspaceTab) => {
    const isActive = tab.id === activeTabId;
    const isDragging = draggingTabId === tab.id;
    const dropPos =
      dropIndicator?.tabId === tab.id ? dropIndicator.position : null;

    return (
      <div
        key={tab.id}
        ref={(node) => {
          if (node) tabElRefs.current.set(tab.id, node);
          else tabElRefs.current.delete(tab.id);
        }}
        role="tab"
        aria-selected={isActive}
        tabIndex={0}
        draggable
        title={
          tab.isPinned
            ? `${tab.title} (Pinned)`
            : isActive && !tab.isHomePicker
              ? `${tab.title} (Click to return to root)`
              : tab.title
        }
        onDragStart={(e) => {
          setDraggingTabId(tab.id);
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", tab.id);
        }}
        onDragOver={(e) => {
          if (!draggingTabId || draggingTabId === tab.id) return;
          const dragging = tabs.find((t) => t.id === draggingTabId);
          if (!dragging || dragging.isPinned !== tab.isPinned) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          const rect = e.currentTarget.getBoundingClientRect();
          const position =
            e.clientX < rect.left + rect.width / 2 ? "before" : "after";
          setDropIndicator({ tabId: tab.id, position });
        }}
        onDragLeave={() => {
          setDropIndicator((prev) =>
            prev?.tabId === tab.id ? null : prev,
          );
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (draggingTabId && draggingTabId !== tab.id) {
            const pos = dropPos || "after";
            reorderTabs(draggingTabId, tab.id, pos);
          }
          clearDrag();
        }}
        onDragEnd={clearDrag}
        onClick={() => handleTabClick(tab)}
        onAuxClick={(e) => {
          if (e.button === 1) {
            e.preventDefault();
            closeTab(tab.id);
          }
        }}
        onContextMenu={(e) => handleContextMenu(e, tab)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleTabClick(tab);
          }
        }}
        className={`group relative flex items-center shrink-0 select-none cursor-pointer transition-colors rounded-t-md border-t border-x ${
          tab.isPinned
            ? "h-8 sm:h-7 w-9 sm:w-8 justify-center px-1.5"
            : "h-8 sm:h-7 max-w-[168px] sm:max-w-[192px] min-w-[104px] pl-2.5 pr-1.5 gap-1.5"
        } ${isDragging ? "opacity-50" : "opacity-100"}`}
        style={{
          backgroundColor: isActive
            ? "var(--bg-canvas)"
            : "transparent",
          borderColor: isActive
            ? "var(--border-subtle)"
            : "transparent",
          color: isActive
            ? "var(--text-primary)"
            : "var(--text-secondary)",
        }}
      >
        {dropPos === "before" && (
          <span
            className="absolute left-0 top-1 bottom-1 w-0.5 rounded-full pointer-events-none"
            style={{ backgroundColor: "var(--accent)" }}
          />
        )}
        {dropPos === "after" && (
          <span
            className="absolute right-0 top-1 bottom-1 w-0.5 rounded-full pointer-events-none"
            style={{ backgroundColor: "var(--accent)" }}
          />
        )}

        <WorkspaceTabIconView
          icon={tab.icon}
          fallbackView={tab.activeView}
          className="w-3.5 h-3.5"
        />

        {!tab.isPinned && (
          <>
            <span className="text-xs font-medium truncate flex-1 whitespace-nowrap">
              {tab.title}
            </span>
            <button
              type="button"
              aria-label={`Close ${tab.title}`}
              title="Close tab (Cmd/Ctrl+W)"
              onClick={(e) => {
                e.stopPropagation();
                closeTab(tab.id);
              }}
              onMouseDown={(e) => e.stopPropagation()}
              className={`w-5 h-5 sm:w-4 sm:h-4 rounded flex items-center justify-center shrink-0 transition-opacity hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                isActive
                  ? "opacity-75 hover:opacity-100"
                  : "opacity-0 group-hover:opacity-80 hover:opacity-100"
              }`}
              style={{ color: "var(--text-muted)" }}
            >
              <X className="w-3 h-3" />
            </button>
          </>
        )}

        {isActive && (
          <span
            className="absolute -bottom-px left-0 right-0 h-px pointer-events-none"
            style={{ backgroundColor: "var(--bg-canvas)" }}
          />
        )}
      </div>
    );
  };

  return (
    <>
      <nav
        aria-label={VIEW_TAB_SHEET_TITLES[activeView]}
        className="w-full h-10 sm:h-9 px-2 sm:px-3 border-b flex items-end gap-1.5 shrink-0 select-none"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* History Navigation Controls */}
        <div className="flex items-center gap-0.5 pb-1 shrink-0">
          <button
            type="button"
            onClick={handleBack}
            disabled={!canBack}
            aria-label="Go back in tab history"
            title="Back (Cmd/Ctrl+[)"
            className="w-8 h-8 sm:w-7 sm:h-7 rounded-md flex items-center justify-center transition-colors whitespace-nowrap shrink-0 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleForward}
            disabled={!canForward}
            aria-label="Go forward in tab history"
            title="Forward (Cmd/Ctrl+])"
            className="w-8 h-8 sm:w-7 sm:h-7 rounded-md flex items-center justify-center transition-colors whitespace-nowrap shrink-0 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          className="h-4 w-px mb-2 shrink-0"
          style={{ backgroundColor: "var(--border-subtle)" }}
        />

        {/* Scrollable Horizontal Tab Strip */}
        <div
          ref={scrollContainerRef}
          role="tablist"
          aria-label={`Open ${VIEW_TAB_SHEET_TITLES[activeView].toLowerCase()}`}
          className="flex-1 min-w-0 flex items-end gap-1 overflow-x-auto no-scrollbar pt-1"
        >
          {pinnedTabs.map(renderTab)}
          {pinnedTabs.length > 0 && unpinnedTabs.length > 0 && (
            <div
              className="h-4 w-px mx-0.5 mb-1.5 shrink-0"
              style={{ backgroundColor: "var(--border-subtle)" }}
            />
          )}
          {unpinnedTabs.map(renderTab)}

          <button
            type="button"
            onClick={handleOpenNewTab}
            aria-label="New tab"
            title="New tab (Cmd/Ctrl+T)"
            className="w-8 h-8 sm:w-7 sm:h-7 mb-0.5 rounded-md flex items-center justify-center shrink-0 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Mobile Tab Switcher Trigger */}
        <button
          type="button"
          onClick={() => setMobileSwitcherOpen(true)}
          aria-label={`Switch among ${tabs.length} open tabs`}
          className="sm:hidden h-8 px-2 mb-1 rounded-md border flex items-center gap-1 shrink-0 text-xs font-medium tabular-nums cursor-pointer"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <span>{tabs.length}</span>
          <ChevronDown className="w-3.5 h-3.5 opacity-70" />
        </button>
      </nav>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          role="menu"
          aria-label="Tab actions"
          className="fixed z-50 w-48 rounded-lg border py-1 text-xs"
          style={{
            left: contextMenu.x,
            top: contextMenu.y,
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            boxShadow: "var(--shadow-popover)",
            color: "var(--text-primary)",
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              togglePinTab(contextMenu.tab.id);
              setContextMenu(null);
            }}
            className="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            {contextMenu.tab.isPinned ? (
              <>
                <PinOff className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Unpin Tab</span>
              </>
            ) : (
              <>
                <Pin className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Pin Tab</span>
              </>
            )}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const dup = duplicateTab(contextMenu.tab.id);
              if (dup && onSelectTabSideEffects) {
                onSelectTabSideEffects(dup);
              }
              setContextMenu(null);
            }}
            className="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            <span>Duplicate Tab</span>
          </button>
          <div
            className="my-1 h-px"
            style={{ backgroundColor: "var(--border-subtle)" }}
          />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeTab(contextMenu.tab.id);
              setContextMenu(null);
            }}
            className="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            <span>Close Tab</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={
              tabs.filter((t) => !t.isPinned && t.id !== contextMenu.tab.id)
                .length === 0
            }
            onClick={() => {
              closeOtherTabs(contextMenu.tab.id);
              setContextMenu(null);
            }}
            className="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <XCircle className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            <span>Close Other Tabs</span>
          </button>
        </div>
      )}

      {/* Mobile Bottom Sheet Tab Switcher */}
      <BottomSheet
        isOpen={mobileSwitcherOpen}
        onClose={() => setMobileSwitcherOpen(false)}
        title={VIEW_TAB_SHEET_TITLES[activeView]}
        subtitle={`${tabs.length} open`}
        ariaLabel={`${VIEW_TAB_SHEET_TITLES[activeView]} switcher`}
        maxHeightClass="max-h-[90dvh]"
        headerActions={
          <button
            type="button"
            onClick={() => {
              handleOpenNewTab();
              setMobileSwitcherOpen(false);
            }}
            className="h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Tab</span>
          </button>
        }
      >
        <div className="p-3 space-y-2 overflow-y-auto">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => {
                  handleTabClick(tab);
                  setMobileSwitcherOpen(false);
                }}
                className="flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors"
                style={{
                  backgroundColor: isActive
                    ? "var(--bg-surface-hover)"
                    : "var(--bg-surface)",
                  borderColor: isActive
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                }}
              >
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
                >
                  <WorkspaceTabIconView
                    icon={tab.icon}
                    fallbackView={tab.activeView}
                    className="w-4 h-4"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className="text-sm font-medium truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {tab.title}
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {tab.isHomePicker
                      ? "New Tab Picker"
                      : tab.activeView === "ai-vault"
                        ? "AI Vault"
                        : tab.activeView === "notes"
                          ? "Notes"
                          : "Lists"}
                    {tab.isPinned ? " · Pinned" : ""}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={tab.isPinned ? "Unpin tab" : "Pin tab"}
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePinTab(tab.id);
                  }}
                  className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 hover:bg-[var(--bg-canvas)] cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {tab.isPinned ? (
                    <PinOff className="w-4 h-4" />
                  ) : (
                    <Pin className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  aria-label={`Close ${tab.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.id);
                  }}
                  className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 hover:bg-[var(--bg-canvas)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </BottomSheet>
    </>
  );
};
