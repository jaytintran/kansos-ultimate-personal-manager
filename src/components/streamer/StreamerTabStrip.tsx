import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Library,
  ListMusic,
  Pencil,
  Pin,
  PinOff,
  Plus,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { StreamPreset } from "../../types";
import { DynamicIcon } from "../IconLibrary";
import {
  ActiveStreamSlotDrag,
  isStreamSlotDragEvent,
  isVaultStreamDragEvent,
  readStreamSlotDragPayload,
  readVaultStreamDragId,
  StreamSlotDropHover,
} from "../../utils/streamerSlotDrag";

export const STREAMER_TAB_DRAG_MIME = "application/x-kanso-stream-tab-id";

interface StreamerTabStripProps {
  presets: StreamPreset[];
  openPresetIds: string[];
  previewPresetId?: string | null;
  scratchTabOpen: boolean;
  activeTabKey: string | null;
  scratchSlotsCount: number;
  playingCountByTab: Record<string, number>;
  activeSlotDrag?: ActiveStreamSlotDrag | null;
  hoveredSlotDropTabKey?: string | null;
  onSlotDropHoverChange?: (
    hover: StreamSlotDropHover | null,
    clearIfTabKey?: string,
  ) => void;
  onDropStreamSlotToTab?: (
    drag: ActiveStreamSlotDrag,
    targetTabKey: string,
    mode: "move" | "copy",
  ) => void;
  onDropVaultStreamToTab?: (streamId: string, targetTabKey: string) => void;
  onSelectTab: (tabKey: string) => void;
  onPromotePreviewTab?: (presetId: string) => void;
  onCloseTab: (tabKey: string) => void;
  onCloseOtherTabs: (keepTabKey: string) => void;
  onCloseAllTabs: () => void;
  onReorderTabs: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  onCreateNewTab: () => void;
  onOpenScratchMix: () => void;
  onTogglePinPreset: (presetId: string) => void;
  onRenamePreset: (presetId: string, name: string) => void;
  onDuplicateAsNewTab: (tabKey: string) => void;
  onOpenPlaylistSheet?: () => void;
}

export const StreamerTabStrip: React.FC<StreamerTabStripProps> = ({
  presets,
  openPresetIds,
  previewPresetId = null,
  scratchTabOpen,
  activeTabKey,
  scratchSlotsCount,
  playingCountByTab,
  activeSlotDrag = null,
  hoveredSlotDropTabKey = null,
  onSlotDropHoverChange,
  onDropStreamSlotToTab,
  onDropVaultStreamToTab,
  onSelectTab,
  onPromotePreviewTab,
  onCloseTab,
  onCloseOtherTabs,
  onCloseAllTabs,
  onReorderTabs,
  onCreateNewTab,
  onOpenScratchMix,
  onTogglePinPreset,
  onRenamePreset,
  onDuplicateAsNewTab,
  onOpenPlaylistSheet,
}) => {
  const presetMap = useMemo(() => {
    const map = new Map<string, StreamPreset>();
    for (const p of presets) map.set(p.id, p);
    return map;
  }, [presets]);

  const openPresets = useMemo(
    () =>
      openPresetIds
        .map((id) => presetMap.get(id))
        .filter((p): p is StreamPreset => Boolean(p)),
    [openPresetIds, presetMap],
  );

  const totalTabCount = (scratchTabOpen ? 1 : 0) + openPresets.length;

  const activeDragTabIdRef = useRef<string | null>(null);
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    tabId: string;
    position: "before" | "after";
  } | null>(null);
  const [slotDropTabKey, setSlotDropTabKey] = useState<string | null>(null);

  const [renamingPresetId, setRenamingPresetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  const [contextMenu, setContextMenu] = useState<{
    tabKey: string;
    x: number;
    y: number;
  } | null>(null);
  const [tabsMenuOpen, setTabsMenuOpen] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const tabsMenuRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const mobileTabRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const renameInputRef = useRef<HTMLInputElement | null>(null);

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
  }, [updateScrollState, openPresets.length, scratchTabOpen]);

  const scrollTabsBy = (delta: number) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: "smooth" });
  };

  const clearDragState = useCallback(() => {
    activeDragTabIdRef.current = null;
    setDraggingTabId(null);
    setDropTarget(null);
    setSlotDropTabKey(null);
    onSlotDropHoverChange?.(null);
  }, [onSlotDropHoverChange]);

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
    const mobileEl = mobileTabRefs.current.get(activeTabKey);
    if (mobileEl) {
      mobileEl.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "nearest",
      });
    }
  }, [activeTabKey]);

  useEffect(() => {
    if (!renamingPresetId) return;
    const timer = window.setTimeout(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }, 15);
    return () => window.clearTimeout(timer);
  }, [renamingPresetId]);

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

  const openContextMenuAt = (e: React.MouseEvent, tabKey: string) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 204;
    const menuHeight = 220;
    const x =
      typeof window !== "undefined"
        ? Math.min(e.clientX, window.innerWidth - menuWidth - 8)
        : e.clientX;
    const y =
      typeof window !== "undefined"
        ? Math.min(e.clientY, window.innerHeight - menuHeight - 8)
        : e.clientY;
    setContextMenu({
      tabKey,
      x: Math.max(8, x),
      y: Math.max(8, y),
    });
  };

  const commitRename = (presetId: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      onRenamePreset(presetId, trimmed);
    }
    setRenamingPresetId(null);
    setRenameDraft("");
  };

  const contextPreset =
    contextMenu && contextMenu.tabKey !== "scratch"
      ? presetMap.get(contextMenu.tabKey) ?? null
      : null;

  const renderOpenTabsMenuContent = () => (
    <>
      <div
        className="px-2 py-1 flex items-center justify-between text-[11px] font-semibold border-b mb-1"
        style={{
          color: "var(--text-muted)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <span>Open Tabs ({totalTabCount})</span>
        {totalTabCount > 0 && (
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

      {!scratchTabOpen && (
        <button
          type="button"
          onClick={() => {
            setTabsMenuOpen(false);
            onOpenScratchMix();
          }}
          className="w-full flex items-center gap-1.5 rounded-lg px-2 py-2 md:py-1.5 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{ color: "var(--accent)" }}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span className="font-medium">Open Scratch Mix Tab</span>
        </button>
      )}

      {scratchTabOpen && (
        <div
          className="group flex items-center gap-1 rounded-lg px-2 py-2 md:py-1.5 transition-colors hover:bg-[var(--bg-surface-hover)]"
          style={{
            backgroundColor:
              activeTabKey === "scratch"
                ? "var(--accent-soft)"
                : "transparent",
          }}
        >
          <button
            type="button"
            onClick={() => {
              setTabsMenuOpen(false);
              onSelectTab("scratch");
            }}
            className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
            style={{
              color:
                activeTabKey === "scratch"
                  ? "var(--accent)"
                  : "var(--text-primary)",
            }}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0 opacity-80" />
            <span className="truncate font-medium">Scratch Mix</span>
            {(playingCountByTab["scratch"] || 0) > 0 && (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: "var(--accent)" }}
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => onCloseTab("scratch")}
            aria-label="Close Scratch Mix tab"
            className="p-1 md:p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5 md:w-3 md:h-3" />
          </button>
        </div>
      )}

      {openPresets.map((preset) => {
        const isActive = activeTabKey === preset.id;
        const playingCount = playingCountByTab[preset.id] || 0;
        return (
          <div
            key={preset.id}
            className="group flex items-center gap-1 rounded-lg px-2 py-2 md:py-1.5 transition-colors hover:bg-[var(--bg-surface-hover)]"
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
                onSelectTab(preset.id);
              }}
              className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
              style={{
                color: isActive ? "var(--accent)" : "var(--text-primary)",
              }}
            >
              {preset.pinned ? (
                <Pin className="w-3 h-3 shrink-0 opacity-80" />
              ) : (
                <ListMusic className="w-3.5 h-3.5 shrink-0 opacity-80" />
              )}
              <span
                className={`truncate ${
                  previewPresetId === preset.id ? "italic font-normal" : ""
                }`}
              >
                {preset.name}
              </span>
              {playingCount > 0 && (
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: "var(--accent)" }}
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => onCloseTab(preset.id)}
              aria-label={`Close ${preset.name}`}
              className="p-1 md:p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5 md:w-3 md:h-3" />
            </button>
          </div>
        );
      })}
    </>
  );

  return (
    <>
      <div
        role="tablist"
        aria-label="Open playlist tabs"
        className="border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] select-none shrink-0"
      >
        {/* Mobile-only (< md): Unified Playlist Sheet Trigger + Horizontal Scrollable Tab Cards + New Tab */}
        <div className="md:hidden h-10 px-2 flex items-center gap-1">
          {onOpenPlaylistSheet && (
            <button
              type="button"
              onClick={onOpenPlaylistSheet}
              aria-label={`Browse all playlists (${presets.length}) and open tabs (${totalTabCount})`}
              title="All playlists & folders"
              className="h-8 px-2.5 rounded-lg border inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <Library
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span>Playlists</span>
            </button>
          )}

          <div className="flex-1 min-w-0 h-full flex items-center gap-1 overflow-x-auto no-scrollbar">
            {totalTabCount === 0 && (
              <button
                type="button"
                onClick={onOpenPlaylistSheet || onCreateNewTab}
                className="h-8 px-2.5 rounded-lg border border-dashed text-[11px] font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <ListMusic className="w-3.5 h-3.5 shrink-0" />
                <span>Pick a playlist...</span>
              </button>
            )}

            {scratchTabOpen && (() => {
              const isActive = activeTabKey === "scratch";
              const playingCount = playingCountByTab["scratch"] || 0;
              return (
                <div
                  ref={(el) => {
                    if (el) mobileTabRefs.current.set("scratch", el);
                    else mobileTabRefs.current.delete("scratch");
                  }}
                  role="tab"
                  aria-selected={isActive}
                  className={`h-8 w-[144px] rounded-lg border inline-flex items-center shrink-0 transition-colors whitespace-nowrap ${
                    isActive
                      ? "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] font-medium"
                      : "bg-transparent border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]/70"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTab("scratch")}
                    className={`flex-1 min-w-0 h-full flex items-center gap-1.5 text-xs cursor-pointer ${
                      isActive ? "pl-2.5 pr-1" : "px-2.5"
                    }`}
                  >
                    <SlidersHorizontal
                      className="w-3 h-3 shrink-0"
                      style={{
                        color: isActive ? "var(--accent)" : "var(--text-muted)",
                      }}
                    />
                    <span className="truncate">Scratch Mix</span>
                    {playingCount > 0 && (
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0 animate-pulse"
                        style={{ backgroundColor: "var(--accent)" }}
                        title={`${playingCount} playing`}
                      />
                    )}
                  </button>
                  {isActive && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab("scratch");
                      }}
                      aria-label="Close Scratch Mix tab"
                      className="h-6 w-6 mr-1 rounded-md flex items-center justify-center shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })()}

            {scratchTabOpen && openPresets.length > 0 && (
              <span
                aria-hidden="true"
                className="h-3.5 w-px bg-[var(--border-subtle)] mx-0.5 shrink-0"
              />
            )}

            {openPresets.map((preset, idx) => {
              const isActive = activeTabKey === preset.id;
              const prevPreset = idx > 0 ? openPresets[idx - 1] : null;
              const showDividerBefore =
                !isActive &&
                prevPreset !== null &&
                activeTabKey !== prevPreset.id;
              const playingCount = playingCountByTab[preset.id] || 0;
              return (
                <React.Fragment key={preset.id}>
                  {showDividerBefore && (
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-px bg-[var(--border-subtle)] shrink-0"
                    />
                  )}
                <div
                  ref={(el) => {
                    if (el) mobileTabRefs.current.set(preset.id, el);
                    else mobileTabRefs.current.delete(preset.id);
                  }}
                  role="tab"
                  aria-selected={isActive}
                  className={`h-8 w-[144px] rounded-lg border inline-flex items-center shrink-0 transition-colors whitespace-nowrap ${
                    isActive
                      ? "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] font-medium"
                      : "bg-transparent border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]/70"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTab(preset.id)}
                    className={`flex-1 min-w-0 h-full flex items-center gap-1.5 text-xs cursor-pointer ${
                      isActive ? "pl-2.5 pr-1" : "px-2.5"
                    }`}
                  >
                    {preset.icon ? (
                      <DynamicIcon
                        name={preset.icon}
                        className="w-3 h-3 shrink-0"
                        style={{
                          color: isActive || preset.pinned
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      />
                    ) : preset.pinned ? (
                      <Pin
                        className="w-3 h-3 shrink-0"
                        style={{
                          color: isActive
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      />
                    ) : (
                      <ListMusic
                        className="w-3 h-3 shrink-0"
                        style={{
                          color: isActive ? "var(--accent)" : "var(--text-muted)",
                        }}
                      />
                    )}
                    {preset.icon && preset.pinned && (
                      <Pin
                        className="w-2.5 h-2.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                    <span
                      className={`truncate ${
                        previewPresetId === preset.id ? "italic font-normal" : ""
                      }`}
                    >
                      {preset.name}
                    </span>
                    {playingCount > 0 && (
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0 animate-pulse"
                        style={{ backgroundColor: "var(--accent)" }}
                        title={`${playingCount} playing`}
                      />
                    )}
                  </button>
                  {isActive && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab(preset.id);
                      }}
                      aria-label={`Close ${preset.name}`}
                      className="h-6 w-6 mr-1 rounded-md flex items-center justify-center shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                </React.Fragment>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onCreateNewTab}
            title="New playlist tab"
            aria-label="New playlist tab"
            className="h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Tablet & Desktop (>= md): Horizontal Draggable Tab Strip */}
        <div className="hidden md:flex h-10 lg:h-9 px-2 items-center gap-1">
          {/* Left Scroll Overflow Arrow */}
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollTabsBy(-180)}
              title="Scroll tabs left"
              aria-label="Scroll tabs left"
              className="h-8 w-6 lg:h-7 lg:w-6 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Horizontal Tab Scroller */}
          <div
            ref={scrollerRef}
            onScroll={updateScrollState}
            className="flex-1 min-w-0 h-full flex items-center gap-1 overflow-x-auto no-scrollbar"
          >
            {/* Optional Scratch Mix Tab */}
            {scratchTabOpen && (() => {
              const isScratchSlotDropTarget =
                hoveredSlotDropTabKey === "scratch" ||
                slotDropTabKey === "scratch";
              return (
              <div
                ref={(el) => {
                  if (el) tabRefs.current.set("scratch", el);
                  else tabRefs.current.delete("scratch");
                }}
                role="tab"
                aria-selected={activeTabKey === "scratch"}
                data-stream-slot-drop-tab="scratch"
                data-stream-slot-drop-label="Scratch Mix"
                onDragOver={(e) => {
                  if (isVaultStreamDragEvent(e)) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "copy";
                    setSlotDropTabKey("scratch");
                    onSlotDropHoverChange?.({
                      targetTabKey: "scratch",
                      targetLabel: "Scratch Mix",
                    });
                    return;
                  }
                  if (!isStreamSlotDragEvent(e) && !activeSlotDrag) return;
                  if (activeSlotDrag?.sourceTabKey === "scratch") return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect =
                    e.altKey || e.ctrlKey ? "copy" : "move";
                  setSlotDropTabKey("scratch");
                  onSlotDropHoverChange?.({
                    targetTabKey: "scratch",
                    targetLabel: "Scratch Mix",
                  });
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setSlotDropTabKey((prev) =>
                      prev === "scratch" ? null : prev,
                    );
                    onSlotDropHoverChange?.(null, "scratch");
                  }
                }}
                onDrop={(e) => {
                  if (isVaultStreamDragEvent(e)) {
                    const streamId = readVaultStreamDragId(e);
                    clearDragState();
                    if (!streamId) return;
                    e.preventDefault();
                    e.stopPropagation();
                    onDropVaultStreamToTab?.(streamId, "scratch");
                    return;
                  }
                  if (!isStreamSlotDragEvent(e) && !activeSlotDrag) return;
                  const payload = readStreamSlotDragPayload(
                    e,
                    activeSlotDrag ?? null,
                  );
                  const mode = e.altKey || e.ctrlKey ? "copy" : "move";
                  clearDragState();
                  if (!payload || payload.sourceTabKey === "scratch") return;
                  e.preventDefault();
                  e.stopPropagation();
                  onDropStreamSlotToTab?.(payload, "scratch", mode);
                }}
                onContextMenu={(e) => openContextMenuAt(e, "scratch")}
                onMouseDown={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    onCloseTab("scratch");
                  }
                }}
                className={`relative group h-8 lg:h-7 w-[156px] sm:w-[168px] pl-2.5 pr-1.5 rounded-lg inline-flex items-center gap-1.5 text-xs transition-colors whitespace-nowrap shrink-0 border ${
                  isScratchSlotDropTarget
                    ? "bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium border-[var(--accent)] z-10"
                    : activeTabKey === "scratch"
                      ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium border-[var(--border-subtle)]"
                      : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTab("scratch")}
                  title={`Scratch Mix (${scratchSlotsCount} ${
                    scratchSlotsCount === 1 ? "stream" : "streams"
                  })`}
                  className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer"
                >
                  <SlidersHorizontal
                    className={`w-3 h-3 shrink-0 ${
                      activeTabKey === "scratch"
                        ? "text-[var(--accent)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  />
                  <span className="truncate">Scratch Mix</span>
                  {(playingCountByTab["scratch"] || 0) > 0 && (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0 animate-pulse"
                      style={{ backgroundColor: "var(--accent)" }}
                      title={`${playingCountByTab["scratch"]} playing`}
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab("scratch");
                  }}
                  aria-label="Close Scratch Mix tab"
                  className={`p-1 lg:p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-opacity ${
                    activeTabKey === "scratch"
                      ? "opacity-85 hover:opacity-100"
                      : "opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              );
            })()}

            {scratchTabOpen && openPresets.length > 0 && (
              <div className="h-4 w-px bg-[var(--border-subtle)] self-center mx-0.5 shrink-0" />
            )}

            {/* Open Playlist Tabs (horizontally draggable) */}
            {openPresets.map((preset, idx) => {
              const isActive = activeTabKey === preset.id;
              const prevPreset = idx > 0 ? openPresets[idx - 1] : null;
              const showDividerBefore =
                !isActive &&
                prevPreset !== null &&
                activeTabKey !== prevPreset.id;
              const isPreview = previewPresetId === preset.id;
              const isBeingDragged = draggingTabId === preset.id;
              const isTarget = dropTarget?.tabId === preset.id;
              const isSlotDropTarget =
                hoveredSlotDropTabKey === preset.id ||
                slotDropTabKey === preset.id;
              const isRenaming = renamingPresetId === preset.id;
              const playingCount = playingCountByTab[preset.id] || 0;
              const trackCount =
                preset.slots && preset.slots.length > 0
                  ? preset.slots.length
                  : preset.streamIds.length;

              return (
                <React.Fragment key={preset.id}>
                  {showDividerBefore && (
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-px bg-[var(--border-subtle)] shrink-0"
                    />
                  )}
                <div
                  ref={(el) => {
                    if (el) tabRefs.current.set(preset.id, el);
                    else tabRefs.current.delete(preset.id);
                  }}
                  role="tab"
                  aria-selected={isActive}
                  data-stream-slot-drop-tab={preset.id}
                  data-stream-slot-drop-label={preset.name}
                  draggable={!isRenaming}
                  onDragStart={(e) => {
                    if (isRenaming) {
                      e.preventDefault();
                      return;
                    }
                    e.dataTransfer.setData(STREAMER_TAB_DRAG_MIME, preset.id);
                    e.dataTransfer.effectAllowed = "move";
                    activeDragTabIdRef.current = preset.id;
                    setDraggingTabId(preset.id);
                  }}
                  onDragEnd={clearDragState}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes(STREAMER_TAB_DRAG_MIME)) {
                      if (activeDragTabIdRef.current === preset.id) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      const rect = e.currentTarget.getBoundingClientRect();
                      const position: "before" | "after" =
                        e.clientX < rect.left + rect.width / 2
                          ? "before"
                          : "after";
                      setDropTarget((prev) =>
                        prev?.tabId === preset.id && prev.position === position
                          ? prev
                          : { tabId: preset.id, position },
                      );
                      return;
                    }
                    if (isVaultStreamDragEvent(e)) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "copy";
                      setSlotDropTabKey(preset.id);
                      onSlotDropHoverChange?.({
                        targetTabKey: preset.id,
                        targetLabel: preset.name,
                      });
                      return;
                    }
                    if (isStreamSlotDragEvent(e) || activeSlotDrag) {
                      if (activeSlotDrag?.sourceTabKey === preset.id) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect =
                        e.altKey || e.ctrlKey ? "copy" : "move";
                      setSlotDropTabKey(preset.id);
                      onSlotDropHoverChange?.({
                        targetTabKey: preset.id,
                        targetLabel: preset.name,
                      });
                    }
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setDropTarget((prev) =>
                        prev?.tabId === preset.id ? null : prev,
                      );
                      setSlotDropTabKey((prev) =>
                        prev === preset.id ? null : prev,
                      );
                      onSlotDropHoverChange?.(null, preset.id);
                    }
                  }}
                  onDrop={(e) => {
                    if (e.dataTransfer.types.includes(STREAMER_TAB_DRAG_MIME)) {
                      const draggedId =
                        e.dataTransfer.getData(STREAMER_TAB_DRAG_MIME) ||
                        activeDragTabIdRef.current;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const position: "before" | "after" =
                        e.clientX < rect.left + rect.width / 2
                          ? "before"
                          : "after";
                      clearDragState();
                      if (!draggedId || draggedId === preset.id) return;
                      e.preventDefault();
                      onReorderTabs(draggedId, preset.id, position);
                      return;
                    }
                    if (isVaultStreamDragEvent(e)) {
                      const streamId = readVaultStreamDragId(e);
                      clearDragState();
                      if (!streamId) return;
                      e.preventDefault();
                      e.stopPropagation();
                      onDropVaultStreamToTab?.(streamId, preset.id);
                      return;
                    }
                    if (isStreamSlotDragEvent(e) || activeSlotDrag) {
                      const payload = readStreamSlotDragPayload(
                        e,
                        activeSlotDrag ?? null,
                      );
                      const mode = e.altKey || e.ctrlKey ? "copy" : "move";
                      clearDragState();
                      if (!payload || payload.sourceTabKey === preset.id) {
                        return;
                      }
                      e.preventDefault();
                      e.stopPropagation();
                      onDropStreamSlotToTab?.(payload, preset.id, mode);
                    }
                  }}
                  onContextMenu={(e) => openContextMenuAt(e, preset.id)}
                  onMouseDown={(e) => {
                    if (e.button === 1 && !isRenaming) {
                      e.preventDefault();
                      onCloseTab(preset.id);
                    }
                  }}
                  className={`relative group h-8 lg:h-7 w-[156px] sm:w-[168px] pl-2.5 pr-1.5 rounded-lg inline-flex items-center gap-1.5 text-xs transition-colors whitespace-nowrap shrink-0 border ${
                    isBeingDragged ? "opacity-45" : ""
                  } ${
                    isSlotDropTarget
                      ? "bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium border-[var(--accent)] z-10"
                      : isActive
                        ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium border-[var(--border-subtle)]"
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

                  {isRenaming ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRename(preset.id);
                      }}
                      className="flex-1 min-w-0 flex items-center"
                    >
                      <input
                        ref={renameInputRef}
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => commitRename(preset.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.preventDefault();
                            setRenamingPresetId(null);
                            setRenameDraft("");
                          }
                        }}
                        className="w-full h-6 px-1.5 rounded border text-xs outline-none"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--accent)",
                          color: "var(--text-primary)",
                        }}
                        aria-label={`Rename playlist ${preset.name}`}
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab(preset.id);
                        if (isPreview) {
                          onPromotePreviewTab?.(preset.id);
                        }
                      }}
                      onDoubleClick={() => {
                        if (isPreview) {
                          onPromotePreviewTab?.(preset.id);
                          return;
                        }
                        setRenamingPresetId(preset.id);
                        setRenameDraft(preset.name);
                      }}
                      title={`${preset.name} (${trackCount} ${
                        trackCount === 1 ? "track" : "tracks"
                      })${playingCount > 0 ? ` · ${playingCount} playing` : ""}${
                        isPreview ? " · Preview tab (click to keep open)" : ""
                      }`}
                      className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer"
                    >
                      {preset.icon ? (
                        <DynamicIcon
                          name={preset.icon}
                          className="w-3 h-3 shrink-0"
                          style={{
                            color: isActive || preset.pinned
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        />
                      ) : preset.pinned ? (
                        <Pin
                          className="w-3 h-3 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      ) : (
                        <ListMusic
                          className={`w-3 h-3 shrink-0 ${
                            isActive
                              ? "text-[var(--accent)]"
                              : "text-[var(--text-muted)]"
                          }`}
                        />
                      )}
                      {preset.icon && preset.pinned && (
                        <Pin
                          className="w-2.5 h-2.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      )}
                      <span
                        className={`truncate ${
                          isPreview ? "italic font-normal" : ""
                        }`}
                      >
                        {preset.name}
                      </span>
                      {playingCount > 0 && (
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0 animate-pulse"
                          style={{ backgroundColor: "var(--accent)" }}
                          title={`${playingCount} playing`}
                        />
                      )}
                    </button>
                  )}

                  {!isRenaming && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab(preset.id);
                      }}
                      aria-label={`Close ${preset.name}`}
                      className={`p-1 lg:p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-opacity ${
                        isActive
                          ? "opacity-85 hover:opacity-100"
                          : "opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
                      }`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                </React.Fragment>
              );
            })}

            {/* New Playlist Tab (+) Button */}
            <button
              type="button"
              onClick={onCreateNewTab}
              title="New playlist tab"
              aria-label="New playlist tab"
              className="h-8 w-8 lg:h-7 lg:w-7 ml-0.5 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Right Scroll Overflow Arrow + Open Tabs Dropdown Menu */}
          <div className="flex items-center gap-0.5 shrink-0">
            {canScrollRight && (
              <button
                type="button"
                onClick={() => scrollTabsBy(180)}
                title="Scroll tabs right"
                aria-label="Scroll tabs right"
                className="h-8 w-6 lg:h-7 lg:w-6 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}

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
                  {renderOpenTabsMenuContent()}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right-Click Tab Context Menu */}
      {contextMenu && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Playlist tab actions"
          style={{
            left: `${contextMenu.x}px`,
            top: `${contextMenu.y}px`,
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
          className="fixed z-50 min-w-[200px] rounded-xl border p-1.5 text-xs space-y-0.5"
        >
          {contextPreset && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const targetId = contextPreset.id;
                setContextMenu(null);
                onTogglePinPreset(targetId);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-primary)" }}
            >
              {contextPreset.pinned ? (
                <PinOff className="w-3.5 h-3.5 opacity-75" />
              ) : (
                <Pin className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
              )}
              <span>{contextPreset.pinned ? "Unpin" : "Pin"}</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const targetKey = contextMenu.tabKey;
              setContextMenu(null);
              onDuplicateAsNewTab(targetKey);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-primary)" }}
          >
            <CopyPlus className="w-3.5 h-3.5 opacity-75" />
            <span>Open as Tab</span>
          </button>

          {contextPreset && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const targetPreset = contextPreset;
                setContextMenu(null);
                setRenamingPresetId(targetPreset.id);
                setRenameDraft(targetPreset.name);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-primary)" }}
            >
              <Pencil className="w-3.5 h-3.5 opacity-75" />
              <span>Rename</span>
            </button>
          )}

          <div
            className="my-1 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />

          <button
            type="button"
            role="menuitem"
            disabled={totalTabCount <= 1}
            onClick={() => {
              const targetKey = contextMenu.tabKey;
              setContextMenu(null);
              onCloseOtherTabs(targetKey);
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
            <span>Close All</span>
          </button>
        </div>
      )}
    </>
  );
};
