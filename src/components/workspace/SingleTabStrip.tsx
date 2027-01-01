import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AppWindow,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Menu,
  PanelLeft,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { BottomSheet } from "../ui/BottomSheet";
import {
  MobileScopeSearchBar,
  MobileSearchMenuButton,
} from "./MobileSearchMenu";
import { SingleTabMobileSwitcher } from "./SingleTabMobileSwitcher";

export interface SingleTabDropTarget {
  acceptsMimeTypes: string[];
  onDropDataTransfer: (dt: DataTransfer) => void;
}

export interface SingleTabDisplayItem {
  tabId: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  isSplitPartner?: boolean;
  strikethrough?: boolean;
  dropTarget?: SingleTabDropTarget;
  /** Optional rich snippet text shown in the mobile browser-style card preview */
  previewText?: string;
  /** Optional compact list of short lines (e.g., top items in a list or notebook) */
  previewLines?: string[];
  /** Optional short badge shown at bottom-left of the mobile card preview */
  previewBadge?: string;
}

interface SingleTabStripProps {
  ariaLabel: string;
  tabs: SingleTabDisplayItem[];
  activeTabId: string | null;
  desktopSidebarCollapsed: boolean;
  onToggleDesktopSidebar: () => void;
  mobileTitle: string;
  onOpenMobileTreeDrawer: () => void;
  onOpenSearch?: () => void;
  scopeSearchValue?: string;
  onScopeSearchChange?: (value: string) => void;
  scopeSearchPlaceholder?: string;
  scopeSearchAriaLabel?: string;
  mobileCanGoBack?: boolean;
  onMobileGoBack?: () => void;
  canGoBack?: boolean;
  canGoForward?: boolean;
  onGoBack?: () => void;
  onGoForward?: () => void;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onCloseOtherTabs: (keepTabId: string) => void;
  onCloseAllTabs: () => void;
  onDuplicateTab?: (tabId: string) => void;
  onReorderTabs: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  onOpenNewTabHub: () => void;
  onToggleSplitTab?: (tabId: string) => void;
  tabSheetTitle?: string;
}

const SINGLE_TAB_DRAG_MIME = "application/x-kanso-single-tab-id";

export const SingleTabStrip: React.FC<SingleTabStripProps> = ({
  ariaLabel,
  tabs,
  activeTabId,
  desktopSidebarCollapsed,
  onToggleDesktopSidebar,
  mobileTitle,
  onOpenMobileTreeDrawer,
  onOpenSearch,
  scopeSearchValue,
  onScopeSearchChange,
  scopeSearchPlaceholder = "Search in current view...",
  scopeSearchAriaLabel = "Search in current view",
  mobileCanGoBack = false,
  onMobileGoBack,
  canGoBack = false,
  canGoForward = false,
  onGoBack,
  onGoForward,
  onSelectTab,
  onCloseTab,
  onCloseOtherTabs,
  onCloseAllTabs,
  onDuplicateTab,
  onReorderTabs,
  onOpenNewTabHub,
  onToggleSplitTab,
  tabSheetTitle = "Open Tabs",
}) => {
  const { workspace } = useWorkspace();
  const useBottomCardsMobile =
    (workspace.settings.mobileTabStripStyle ?? "bottom-cards") ===
    "bottom-cards";
  const totalTabCount = tabs.length;
  const activeTabDisplay = tabs.find((t) => t.tabId === activeTabId) ?? null;

  const activeDragTabIdRef = useRef<string | null>(null);
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    tabId: string;
    position: "before" | "after";
  } | null>(null);
  const [entityDropTabId, setEntityDropTabId] = useState<string | null>(null);

  const [contextMenu, setContextMenu] = useState<{
    tabId: string;
    label: string;
    isSplitPartner: boolean;
    x: number;
    y: number;
  } | null>(null);

  const [desktopTabsMenuOpen, setDesktopTabsMenuOpen] = useState(false);
  const [mobileTabsSheetOpen, setMobileTabsSheetOpen] = useState(false);
  const [mobileScopeSearchOpen, setMobileScopeSearchOpen] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const desktopTabsMenuRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useBackHandler(mobileTabsSheetOpen, BACK_PRIORITY.SHEET, () =>
    setMobileTabsSheetOpen(false),
  );
  useBackHandler(
    Boolean(contextMenu) || desktopTabsMenuOpen,
    BACK_PRIORITY.POPOVER,
    () => {
      setContextMenu(null);
      setDesktopTabsMenuOpen(false);
    },
  );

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
  }, [updateScrollState, totalTabCount]);

  const scrollTabsBy = (delta: number) => {
    scrollerRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  const clearDragState = useCallback(() => {
    activeDragTabIdRef.current = null;
    setDraggingTabId(null);
    setDropTarget(null);
    setEntityDropTabId(null);
  }, []);

  useEffect(() => {
    if (!activeTabId) return;
    tabRefs.current.get(activeTabId)?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "nearest",
    });
  }, [activeTabId]);

  useEffect(() => {
    if (!contextMenu && !desktopTabsMenuOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (desktopTabsMenuRef.current?.contains(target)) return;
      setContextMenu(null);
      setDesktopTabsMenuOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setContextMenu(null);
        setDesktopTabsMenuOpen(false);
      }
    };
    const handleWindowBlur = () => {
      setContextMenu(null);
      setDesktopTabsMenuOpen(false);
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
  }, [contextMenu, desktopTabsMenuOpen]);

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
    tab: SingleTabDisplayItem,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 204;
    const menuHeight = 196;
    const x =
      typeof window !== "undefined"
        ? Math.min(e.clientX, window.innerWidth - menuWidth - 8)
        : e.clientX;
    const y =
      typeof window !== "undefined"
        ? Math.min(e.clientY, window.innerHeight - menuHeight - 8)
        : e.clientY;
    setContextMenu({
      tabId: tab.tabId,
      label: tab.title,
      isSplitPartner: Boolean(tab.isSplitPartner),
      x: Math.max(8, x),
      y: Math.max(8, y),
    });
  };

  return (
    <>
      {/* Mobile Bar (< lg): Switchable between new Bottom Strip + Cards and Classic Top Bar */}
      {useBottomCardsMobile ? (
        <div
          role="region"
          aria-label={ariaLabel}
          className="order-last lg:order-none lg:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] select-none shrink-0"
        >
          {onScopeSearchChange && (
            <MobileScopeSearchBar
              open={mobileScopeSearchOpen}
              value={scopeSearchValue ?? ""}
              onChange={onScopeSearchChange}
              onClose={() => setMobileScopeSearchOpen(false)}
              placeholder={scopeSearchPlaceholder}
              ariaLabel={scopeSearchAriaLabel}
            />
          )}
          <div className="px-3.5 py-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenMobileTreeDrawer}
              aria-label="Open workspace sidebar"
              title="Workspace tree"
              className="h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
            >
              <PanelLeft className="w-4 h-4 shrink-0" />
            </button>

            {mobileCanGoBack && onMobileGoBack && (
              <button
                type="button"
                onClick={onMobileGoBack}
                aria-label="Go back"
                title="Back"
                className="h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileTabsSheetOpen(true)}
              aria-label={`Active tab: ${mobileTitle} (${totalTabCount} open). Tap to manage tabs.`}
              aria-expanded={mobileTabsSheetOpen}
              className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border inline-flex items-center gap-1.5 text-xs font-medium text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: activeTabDisplay
                  ? "var(--text-primary)"
                  : "var(--text-muted)",
              }}
            >
              {activeTabDisplay && (
                <span
                  className="shrink-0 inline-flex items-center justify-center"
                  style={{ color: "var(--accent)" }}
                >
                  {activeTabDisplay.icon}
                </span>
              )}
              <span className="truncate flex-1">{mobileTitle}</span>
              <span
                className="inline-flex items-center gap-1 pl-1.5 ml-0.5 border-l font-mono tabular-nums text-[11px] shrink-0"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <span>{totalTabCount}</span>
                <AppWindow className="w-3.5 h-3.5 shrink-0" />
              </span>
            </button>

            {onOpenSearch && onScopeSearchChange ? (
              <MobileSearchMenuButton
                onOpenMasterSearch={onOpenSearch}
                onOpenScopeSearch={() => setMobileScopeSearchOpen(true)}
                hasActiveScopeQuery={(scopeSearchValue ?? "").trim().length > 0}
                isScopeSearchOpen={mobileScopeSearchOpen}
              />
            ) : onOpenSearch ? (
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Search workspace"
                title="Search"
                className="h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <Search className="w-4 h-4 shrink-0" />
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <header
          aria-label={ariaLabel}
          className="lg:hidden h-[52px] px-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] flex items-center gap-1 select-none shrink-0"
        >
          <button
            type="button"
            onClick={onOpenMobileTreeDrawer}
            aria-label="Open workspace sidebar"
            title="Workspace tree"
            className="h-10 w-10 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          {mobileCanGoBack && onMobileGoBack && (
            <button
              type="button"
              onClick={onMobileGoBack}
              aria-label="Go back"
              title="Back"
              className="h-9 w-9 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

          <div className="flex-1 min-w-0 px-1 flex items-center">
            <span
              className="text-sm font-semibold truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {mobileTitle}
            </span>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {onOpenSearch && (
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Search workspace"
                title="Search"
                className="h-10 w-10 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenNewTabHub}
              aria-label="New tab"
              title="New tab"
              className="h-10 w-10 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <Plus className="w-4.5 h-4.5" />
            </button>

            <button
              type="button"
              onClick={() => setMobileTabsSheetOpen(true)}
              aria-label={`Open tabs (${totalTabCount})`}
              aria-expanded={mobileTabsSheetOpen}
              title="Open tabs"
              className="h-9 min-w-[44px] px-2.5 ml-0.5 rounded-lg border inline-flex items-center justify-center gap-1 text-xs font-mono font-semibold tabular-nums shrink-0 transition-colors cursor-pointer"
              style={{
                backgroundColor: mobileTabsSheetOpen
                  ? "var(--accent-soft)"
                  : "var(--bg-canvas)",
                borderColor: mobileTabsSheetOpen
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: mobileTabsSheetOpen
                  ? "var(--accent)"
                  : "var(--text-primary)",
              }}
            >
              <span>{totalTabCount}</span>
            </button>
          </div>
        </header>
      )}

      {/* Desktop Unified 1-Row Tab Strip (lg+) */}
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="hidden lg:flex h-9 px-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] items-center gap-1 select-none shrink-0"
      >
        {/* Far-left Sidebar Drawer Toggle */}
        <button
          type="button"
          onClick={onToggleDesktopSidebar}
          title={desktopSidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
          aria-label={desktopSidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
          className={`h-7 w-7 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
            !desktopSidebarCollapsed
              ? "text-[var(--text-primary)] bg-[var(--bg-surface-hover)]/80"
              : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          }`}
        >
          <PanelLeft className="w-3.5 h-3.5" />
        </button>

        {/* Per-Tab History Back / Forward */}
        {(onGoBack || onGoForward) && (
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={onGoBack}
              disabled={!canGoBack}
              title="Back in tab"
              aria-label="Back in tab"
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onGoForward}
              disabled={!canGoForward}
              title="Forward in tab"
              aria-label="Forward in tab"
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="h-4 w-px bg-[var(--border-subtle)] mx-0.5 shrink-0" />

        {canScrollLeft && totalTabCount > 0 && (
          <button
            type="button"
            onClick={() => scrollTabsBy(-180)}
            title="Scroll tabs left"
            aria-label="Scroll tabs left"
            className="h-7 w-6 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Horizontal Tab Scroller */}
        <div
          ref={scrollerRef}
          onScroll={updateScrollState}
          className="flex-1 min-w-0 h-full px-0.5 flex items-center gap-1 overflow-x-auto no-scrollbar"
        >
          {tabs.map((tab, tabIdx) => {
            const isActive = activeTabId === tab.tabId;
            const isSplit = Boolean(tab.isSplitPartner);
            const prevTab = tabIdx > 0 ? tabs[tabIdx - 1] : null;
            const prevIsElevated = prevTab
              ? activeTabId === prevTab.tabId || Boolean(prevTab.isSplitPartner)
              : true;
            const showDividerBefore = !isActive && !isSplit && !prevIsElevated;
            const isBeingDragged = draggingTabId === tab.tabId;
            const isReorderTarget = dropTarget?.tabId === tab.tabId;
            const isEntityDropHover = entityDropTabId === tab.tabId;

            return (
              <React.Fragment key={tab.tabId}>
                {showDividerBefore && (
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-px bg-[var(--border-subtle)] shrink-0"
                  />
                )}
              <div
                ref={(el) => {
                  if (el) tabRefs.current.set(tab.tabId, el);
                  else tabRefs.current.delete(tab.tabId);
                }}
                role="tab"
                aria-selected={isActive}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(SINGLE_TAB_DRAG_MIME, tab.tabId);
                  e.dataTransfer.effectAllowed = "move";
                  activeDragTabIdRef.current = tab.tabId;
                  setDraggingTabId(tab.tabId);
                }}
                onDragEnd={clearDragState}
                onDragOver={(e) => {
                  const dtTypes = e.dataTransfer.types;
                  if (dtTypes.includes(SINGLE_TAB_DRAG_MIME)) {
                    if (activeDragTabIdRef.current === tab.tabId) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    const rect = e.currentTarget.getBoundingClientRect();
                    const position: "before" | "after" =
                      e.clientX < rect.left + rect.width / 2
                        ? "before"
                        : "after";
                    setDropTarget((prev) =>
                      prev?.tabId === tab.tabId && prev.position === position
                        ? prev
                        : { tabId: tab.tabId, position },
                    );
                    return;
                  }
                  if (
                    tab.dropTarget &&
                    tab.dropTarget.acceptsMimeTypes.some((m) =>
                      dtTypes.includes(m),
                    )
                  ) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setEntityDropTabId(tab.tabId);
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDropTarget((prev) =>
                      prev?.tabId === tab.tabId ? null : prev,
                    );
                    setEntityDropTabId((prev) =>
                      prev === tab.tabId ? null : prev,
                    );
                  }
                }}
                onDrop={(e) => {
                  const dtTypes = e.dataTransfer.types;
                  if (dtTypes.includes(SINGLE_TAB_DRAG_MIME)) {
                    const draggedId =
                      e.dataTransfer.getData(SINGLE_TAB_DRAG_MIME) ||
                      activeDragTabIdRef.current;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const position: "before" | "after" =
                      e.clientX < rect.left + rect.width / 2
                        ? "before"
                        : "after";
                    clearDragState();
                    if (!draggedId || draggedId === tab.tabId) return;
                    e.preventDefault();
                    onReorderTabs(draggedId, tab.tabId, position);
                    return;
                  }
                  if (
                    tab.dropTarget &&
                    tab.dropTarget.acceptsMimeTypes.some((m) =>
                      dtTypes.includes(m),
                    )
                  ) {
                    e.preventDefault();
                    tab.dropTarget.onDropDataTransfer(e.dataTransfer);
                    clearDragState();
                  }
                }}
                onContextMenu={(e) => openContextMenuAt(e, tab)}
                onMouseDown={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    onCloseTab(tab.tabId);
                  }
                }}
                className={`relative group h-7 w-[164px] pl-2.5 pr-1.5 rounded-lg inline-flex items-center gap-1.5 text-xs transition-colors whitespace-nowrap shrink-0 border ${
                  isBeingDragged ? "opacity-45" : ""
                } ${
                  isEntityDropHover
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)] font-medium"
                    : isActive
                      ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium border-[var(--border-subtle)]"
                      : isSplit
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium border-[var(--border-subtle)]"
                        : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                }`}
              >
                {isReorderTarget && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[var(--accent)] z-20 ${
                      dropTarget.position === "before" ? "left-0" : "right-0"
                    }`}
                  />
                )}

                <button
                  type="button"
                  onClick={() => onSelectTab(tab.tabId)}
                  title={
                    tab.subtitle
                      ? `${tab.title} — ${tab.subtitle}`
                      : tab.title
                  }
                  className="flex-1 min-w-0 h-full inline-flex items-center gap-1.5 text-left cursor-pointer"
                >
                  {isSplit ? (
                    <Columns2 className="w-3 h-3 shrink-0 text-[var(--accent)]" />
                  ) : (
                    <span className="shrink-0 flex items-center">
                      {tab.icon}
                    </span>
                  )}
                  <span
                    className={`truncate ${
                      tab.strikethrough ? "line-through opacity-70" : ""
                    }`}
                  >
                    {tab.title}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.tabId);
                  }}
                  aria-label={`Close ${tab.title}`}
                  className={`h-5 w-5 inline-flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-opacity ${
                    isActive || isSplit
                      ? "opacity-85 hover:opacity-100"
                      : "opacity-0 group-hover:opacity-100 focus:opacity-100"
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              </React.Fragment>
            );
          })}

          {/* New Tab (+) Hub Button */}
          <button
            type="button"
            onClick={onOpenNewTabHub}
            title="New tab (Cmd/Ctrl+T)"
            aria-label="New tab"
            className="h-7 px-2 ml-0.5 rounded-lg inline-flex items-center gap-1 shrink-0 transition-colors text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {totalTabCount === 0 && (
              <span className="font-medium">New tab</span>
            )}
          </button>
        </div>

        {/* Right Overflow & Desktop All Tabs Popover */}
        {totalTabCount > 0 && (
          <div className="flex items-center gap-0.5 shrink-0">
            {canScrollRight && (
              <button
                type="button"
                onClick={() => scrollTabsBy(180)}
                title="Scroll tabs right"
                aria-label="Scroll tabs right"
                className="h-7 w-6 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}

            <div ref={desktopTabsMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setDesktopTabsMenuOpen((o) => !o)}
                title="Open tabs menu"
                aria-label="Open tabs menu"
                aria-expanded={desktopTabsMenuOpen}
                className={`h-7 px-1.5 rounded-md inline-flex items-center gap-1 text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                  desktopTabsMenuOpen
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                }`}
              >
                <span>{totalTabCount}</span>
                <ChevronDown className="w-3 h-3" />
              </button>

              {desktopTabsMenuOpen && (
                <div
                  role="menu"
                  aria-label="All open tabs"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                  className="absolute right-0 top-full mt-1 z-50 w-68 max-h-80 overflow-y-auto rounded-xl border p-1.5 text-xs space-y-0.5"
                >
                  <div
                    className="px-2 py-1 flex items-center justify-between text-[11px] font-semibold border-b mb-1"
                    style={{
                      color: "var(--text-muted)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <span>Open Tabs ({totalTabCount})</span>
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopTabsMenuOpen(false);
                        onCloseAllTabs();
                      }}
                      className="font-medium hover:underline cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Close all
                    </button>
                  </div>

                  {tabs.map((tab) => {
                    const isActive = activeTabId === tab.tabId;
                    return (
                      <div
                        key={tab.tabId}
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
                            setDesktopTabsMenuOpen(false);
                            onSelectTab(tab.tabId);
                          }}
                          className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                          style={{
                            color: isActive
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          <span className="shrink-0">{tab.icon}</span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">
                              {tab.title}
                            </div>
                            {tab.subtitle && (
                              <div
                                className="text-[11px] truncate"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {tab.subtitle}
                              </div>
                            )}
                          </div>
                          {tab.isSplitPartner && (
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
                          onClick={() => onCloseTab(tab.tabId)}
                          aria-label={`Close ${tab.title}`}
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
          </div>
        )}
      </div>

      {/* Desktop Right-Click Context Menu (Equal Tabs — No Pin/Unpin) */}
      {contextMenu && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Tab actions"
          style={{
            left: `${contextMenu.x}px`,
            top: `${contextMenu.y}px`,
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
          className="fixed z-50 min-w-[196px] rounded-xl border p-1.5 text-xs space-y-0.5"
        >
          {onToggleSplitTab &&
            totalTabCount >= 2 &&
            activeTabId !== contextMenu.tabId && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const targetId = contextMenu.tabId;
                  setContextMenu(null);
                  onToggleSplitTab(targetId);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-primary)" }}
              >
                <Columns2 className="w-3.5 h-3.5 opacity-75" />
                <span>
                  {contextMenu.isSplitPartner
                    ? "Close Split View"
                    : "Open in Split View"}
                </span>
              </button>
            )}

          {onDuplicateTab && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const targetId = contextMenu.tabId;
                setContextMenu(null);
                onDuplicateTab(targetId);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-primary)" }}
            >
              <Copy className="w-3.5 h-3.5 opacity-75" />
              <span>Duplicate Tab</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const targetId = contextMenu.tabId;
              setContextMenu(null);
              onCloseTab(targetId);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-primary)" }}
          >
            <span>Close Tab</span>
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={totalTabCount <= 1}
            onClick={() => {
              const targetId = contextMenu.tabId;
              setContextMenu(null);
              onCloseOtherTabs(targetId);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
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
            className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-primary)" }}
          >
            <span>Close All Tabs</span>
          </button>
        </div>
      )}

      {/* Mobile Open Tabs Switcher: Full-Screen Browser Cards vs Classic BottomSheet */}
      {useBottomCardsMobile ? (
        <SingleTabMobileSwitcher
          open={mobileTabsSheetOpen}
          onClose={() => setMobileTabsSheetOpen(false)}
          title={tabSheetTitle}
          tabs={tabs}
          activeTabId={activeTabId}
          onSelectTab={onSelectTab}
          onCloseTab={onCloseTab}
          onCloseAllTabs={onCloseAllTabs}
          onCreateNewTab={onOpenNewTabHub}
          onOpenSidebarDrawer={onOpenMobileTreeDrawer}
        />
      ) : (
        <BottomSheet
          isOpen={mobileTabsSheetOpen}
          onClose={() => setMobileTabsSheetOpen(false)}
          ariaLabel={tabSheetTitle}
          title={tabSheetTitle}
          subtitle={`${totalTabCount} open ${totalTabCount === 1 ? "tab" : "tabs"}`}
          maxHeightClass="max-h-[85dvh]"
          footer={
            <div className="p-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileTabsSheetOpen(false);
                  onOpenNewTabHub();
                }}
                className="flex-1 h-10 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-4 h-4" />
                <span>New Tab</span>
              </button>
              {totalTabCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileTabsSheetOpen(false);
                    onCloseAllTabs();
                  }}
                  className="h-10 px-4 rounded-xl border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  Close All
                </button>
              )}
            </div>
          }
        >
          <div className="p-3 space-y-2">
            {tabs.length === 0 ? (
              <div
                className="py-10 px-4 text-center rounded-xl border text-xs"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                No open tabs yet. Tap New Tab below to open a page or view.
              </div>
            ) : (
              tabs.map((tab) => {
                const isActive = activeTabId === tab.tabId;
                return (
                  <div
                    key={tab.tabId}
                    className="min-h-[54px] px-3 py-2 rounded-xl border flex items-center gap-2.5 transition-colors"
                    style={{
                      backgroundColor: isActive
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: isActive
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMobileTabsSheetOpen(false);
                        onSelectTab(tab.tabId);
                      }}
                      className="flex-1 min-w-0 min-h-[38px] flex items-center gap-3 text-left cursor-pointer"
                    >
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          color: isActive
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {tab.icon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-sm font-medium truncate ${
                            tab.strikethrough ? "line-through opacity-75" : ""
                          }`}
                          style={{
                            color: isActive
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          {tab.title}
                        </div>
                        {tab.subtitle && (
                          <div
                            className="text-xs truncate"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {tab.subtitle}
                          </div>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onCloseTab(tab.tabId)}
                      aria-label={`Close ${tab.title}`}
                      className="h-10 w-10 -mr-1 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </BottomSheet>
      )}
    </>
  );
};
