import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  ArchiveRestore,
  ArrowUpDown,
  Check,
  CheckCheck,
  Copy,
  LayoutGrid,
  List,
  Minus,
  Palette,
  Pin,
  PinOff,
  Plus,
  Search,
  StickyNote,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { ScratchpadCard } from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { ScratchpadKeepCard } from "./ScratchpadKeepCard";
import {
  getAllScratchpadLabels,
  normalizeScratchpadLabel,
  SCRATCHPAD_DARK,
  SCRATCHPAD_LIGHT,
  toggleScratchpadCheckboxLine,
} from "./scratchpadUtils";

export { SCRATCHPAD_DARK, SCRATCHPAD_LIGHT };

type ScratchpadViewMode = "grid" | "list";
type ScratchpadSortMode = "custom" | "pinned" | "newest" | "color";
type ScratchpadShelf = "notes" | "archive";

const VIEW_STORAGE_KEY = "kanso_focus_scratchpad_view_v1";
const SORT_STORAGE_KEY = "kanso_focus_scratchpad_sort_v1";

function loadViewMode(): ScratchpadViewMode {
  if (typeof window === "undefined") return "grid";
  try {
    const v = window.localStorage.getItem(VIEW_STORAGE_KEY);
    if (v === "grid" || v === "list") return v;
  } catch {
    // Ignore
  }
  return "grid";
}

function loadSortMode(): ScratchpadSortMode {
  if (typeof window === "undefined") return "pinned";
  try {
    const v = window.localStorage.getItem(SORT_STORAGE_KEY);
    if (v === "custom" || v === "pinned" || v === "newest" || v === "color") {
      return v;
    }
  } catch {
    // Ignore
  }
  return "pinned";
}

function getMasonryColCount(): number {
  if (typeof window === "undefined") return 3;
  if (window.innerWidth >= 1024) return 3;
  if (window.innerWidth >= 640) return 2;
  return 1;
}

interface FocusScratchpadTabProps {
  scratchpads: ScratchpadCard[];
  isDark: boolean;
  bulkDockContainer?: HTMLElement | null;
  onUpdateScratchpad: (id: string, patch: Partial<ScratchpadCard>) => void;
  onBatchUpdateScratchpads: (
    ids: string[],
    patchOrUpdater:
      | Partial<ScratchpadCard>
      | ((card: ScratchpadCard) => Partial<ScratchpadCard>),
  ) => void;
  onDeleteScratchpads: (ids: string[]) => void;
  onDuplicateScratchpads: (ids: string[]) => ScratchpadCard[];
  onReorderScratchpads: (sortOrderById: Record<string, number>) => void;
  onOpenCreateModal: (options?: {
    initialChecklist?: boolean;
    initialPaletteIndex?: number;
    initialLabels?: string[];
  }) => void;
  onOpenEditModal: (card: ScratchpadCard) => void;
}

export const FocusScratchpadTab: React.FC<FocusScratchpadTabProps> = ({
  scratchpads,
  isDark,
  bulkDockContainer,
  onUpdateScratchpad,
  onBatchUpdateScratchpads,
  onDeleteScratchpads,
  onDuplicateScratchpads,
  onReorderScratchpads,
  onOpenCreateModal,
  onOpenEditModal,
}) => {
  const palette = isDark ? SCRATCHPAD_DARK : SCRATCHPAD_LIGHT;

  const [viewMode, setViewMode] = useState<ScratchpadViewMode>(() =>
    loadViewMode(),
  );
  const [sortMode, setSortMode] = useState<ScratchpadSortMode>(() =>
    loadSortMode(),
  );
  const [shelf, setShelf] = useState<ScratchpadShelf>("notes");
  const [searchQuery, setSearchQuery] = useState("");
  const [colorFilter, setColorFilter] = useState<number | null>(null);
  const [labelFilter, setLabelFilter] = useState<string | null>(null);
  const [masonryColCount, setMasonryColCount] = useState<number>(() =>
    getMasonryColCount(),
  );

  // Bulk edit selection state (triggered by click/tap-and-hold)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkPopover, setBulkPopover] = useState<"color" | "labels" | null>(
    null,
  );
  const [bulkLabelInput, setBulkLabelInput] = useState("");
  const bulkToolbarRef = useRef<HTMLDivElement | null>(null);

  const selectionMode = selectedIds.size > 0;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setMasonryColCount(getMasonryColCount());
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, viewMode);
    } catch {
      // Ignore
    }
  }, [viewMode]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(SORT_STORAGE_KEY, sortMode);
    } catch {
      // Ignore
    }
  }, [sortMode]);

  // Prune stale selected IDs if cards were deleted or moved
  useEffect(() => {
    if (selectedIds.size === 0) return;
    const existing = new Set(scratchpads.map((c) => c.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (existing.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [scratchpads, selectedIds.size]);

  useEffect(() => {
    if (!selectionMode) {
      setBulkPopover(null);
      setBulkLabelInput("");
    }
  }, [selectionMode]);

  useEffect(() => {
    if (!bulkPopover) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (
        bulkToolbarRef.current &&
        !bulkToolbarRef.current.contains(e.target as Node)
      ) {
        setBulkPopover(null);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [bulkPopover]);

  const allLabels = useMemo(
    () => getAllScratchpadLabels(scratchpads),
    [scratchpads],
  );

  // Reset label filter if label no longer exists anywhere
  useEffect(() => {
    if (labelFilter && !allLabels.includes(labelFilter)) {
      setLabelFilter(null);
    }
  }, [labelFilter, allLabels]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setBulkPopover(null);
    setBulkLabelInput("");
  }, []);

  useBackHandler(
    selectionMode && bulkPopover !== null,
    BACK_PRIORITY.POPOVER,
    () => {
      setBulkPopover(null);
    },
  );

  useBackHandler(selectionMode, BACK_PRIORITY.SUBSCREEN + 5, () => {
    clearSelection();
  });

  useBackHandler(
    !selectionMode && shelf === "archive",
    BACK_PRIORITY.SUBSCREEN + 4,
    () => {
      setShelf("notes");
    },
  );

  const activeCount = useMemo(
    () => scratchpads.filter((c) => !c.archived).length,
    [scratchpads],
  );
  const archivedCount = useMemo(
    () => scratchpads.filter((c) => Boolean(c.archived)).length,
    [scratchpads],
  );

  const sortedAll = useMemo(() => {
    const list = [...scratchpads];
    if (sortMode === "custom") {
      return list.sort((a, b) => {
        const ao =
          typeof a.sortOrder === "number" && Number.isFinite(a.sortOrder)
            ? a.sortOrder
            : Number.MAX_SAFE_INTEGER;
        const bo =
          typeof b.sortOrder === "number" && Number.isFinite(b.sortOrder)
            ? b.sortOrder
            : Number.MAX_SAFE_INTEGER;
        if (ao !== bo) return ao - bo;
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      });
    }
    if (sortMode === "newest") {
      return list.sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      );
    }
    if (sortMode === "color") {
      return list.sort((a, b) => {
        const ac = a.paletteIndex % palette.length;
        const bc = b.paletteIndex % palette.length;
        if (ac !== bc) return ac - bc;
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      });
    }
    // Default: pinned first, then newest
    return list.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [scratchpads, sortMode, palette.length]);

  const visibleCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedAll.filter((card) => {
      const isArchived = Boolean(card.archived);
      if (shelf === "archive" ? !isArchived : isArchived) return false;
      if (
        colorFilter !== null &&
        card.paletteIndex % palette.length !== colorFilter
      ) {
        return false;
      }
      if (labelFilter && !(card.labels ?? []).includes(labelFilter)) {
        return false;
      }
      if (q) {
        const inTitle = (card.title || "").toLowerCase().includes(q);
        const inBody = card.content.toLowerCase().includes(q);
        const inLabels = (card.labels ?? []).some((l) =>
          l.toLowerCase().includes(q),
        );
        if (!inTitle && !inBody && !inLabels) return false;
      }
      return true;
    });
  }, [
    sortedAll,
    shelf,
    searchQuery,
    colorFilter,
    labelFilter,
    palette.length,
  ]);

  const pinnedSectionCards = useMemo(() => {
    if (shelf === "archive") return [];
    return visibleCards.filter((c) => c.pinned);
  }, [visibleCards, shelf]);

  const otherSectionCards = useMemo(() => {
    if (shelf === "archive") return visibleCards;
    return visibleCards.filter((c) => !c.pinned);
  }, [visibleCards, shelf]);

  const buildMasonryCols = useCallback(
    (items: ScratchpadCard[]) => {
      const count = Math.max(1, masonryColCount);
      const cols: ScratchpadCard[][] = Array.from({ length: count }, () => []);
      items.forEach((card, idx) => {
        cols[idx % count].push(card);
      });
      return cols;
    },
    [masonryColCount],
  );

  const pinnedMasonryCols = useMemo(
    () => buildMasonryCols(pinnedSectionCards),
    [buildMasonryCols, pinnedSectionCards],
  );
  const otherMasonryCols = useMemo(
    () => buildMasonryCols(otherSectionCards),
    [buildMasonryCols, otherSectionCards],
  );

  // Drag-and-drop reordering state
  const activeDragIdRef = useRef<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    position: "before" | "after";
  } | null>(null);

  const clearDrag = useCallback(() => {
    activeDragIdRef.current = null;
    setDraggingId(null);
    setDropTarget(null);
  }, []);

  useEffect(() => {
    window.addEventListener("dragend", clearDrag);
    window.addEventListener("drop", clearDrag);
    return () => {
      window.removeEventListener("dragend", clearDrag);
      window.removeEventListener("drop", clearDrag);
    };
  }, [clearDrag]);

  const handleReorderCards = useCallback(
    (draggedId: string, targetId: string, position: "before" | "after") => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      const ids = sortedAll.map((c) => c.id);
      if (!ids.includes(draggedId) || !ids.includes(targetId)) return;
      const remaining = ids.filter((id) => id !== draggedId);
      const targetIndex = remaining.indexOf(targetId);
      if (targetIndex === -1) return;
      const insertIndex = position === "before" ? targetIndex : targetIndex + 1;
      const nextIds = [
        ...remaining.slice(0, insertIndex),
        draggedId,
        ...remaining.slice(insertIndex),
      ];
      if (nextIds.every((id, idx) => id === ids[idx]) && sortMode === "custom") {
        return;
      }
      const sortOrderById: Record<string, number> = {};
      nextIds.forEach((id, idx) => {
        sortOrderById[id] = idx;
      });
      setSortMode("custom");
      onReorderScratchpads(sortOrderById);
    },
    [sortedAll, sortMode, onReorderScratchpads],
  );

  const handleToggleCheckbox = useCallback(
    (cardId: string, lineIdx: number) => {
      const card = scratchpads.find((c) => c.id === cardId);
      if (!card) return;
      const nextContent = toggleScratchpadCheckboxLine(card.content, lineIdx);
      if (nextContent !== card.content) {
        onUpdateScratchpad(cardId, { content: nextContent });
      }
    },
    [scratchpads, onUpdateScratchpad],
  );

  const handleEnterBulkMode = useCallback((cardId: string) => {
    setSelectedIds(new Set([cardId]));
  }, []);

  const handleToggleSelect = useCallback((cardId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(cardId)) next.delete(cardId);
      else next.add(cardId);
      return next;
    });
  }, []);

  const selectedArray = useMemo(() => Array.from(selectedIds), [selectedIds]);
  const selectedCards = useMemo(
    () => scratchpads.filter((c) => selectedIds.has(c.id)),
    [scratchpads, selectedIds],
  );
  const allSelectedPinned =
    selectedCards.length > 0 && selectedCards.every((c) => c.pinned);
  const allVisibleSelected =
    visibleCards.length > 0 &&
    visibleCards.every((c) => selectedIds.has(c.id));

  const handleBulkSelectAll = () => {
    if (allVisibleSelected) {
      clearSelection();
    } else {
      setSelectedIds(new Set(visibleCards.map((c) => c.id)));
    }
  };

  const handleBulkPinToggle = () => {
    const nextPinned = !allSelectedPinned;
    onBatchUpdateScratchpads(selectedArray, (card) => ({
      pinned: nextPinned,
      archived: nextPinned ? undefined : card.archived,
    }));
  };

  const handleBulkColorChange = (idx: number) => {
    onBatchUpdateScratchpads(selectedArray, { paletteIndex: idx });
    setBulkPopover(null);
  };

  const handleBulkArchiveToggle = () => {
    if (shelf === "archive") {
      onBatchUpdateScratchpads(selectedArray, { archived: undefined });
    } else {
      onBatchUpdateScratchpads(selectedArray, {
        archived: true,
        pinned: false,
      });
    }
    clearSelection();
  };

  const handleBulkDuplicate = () => {
    onDuplicateScratchpads(selectedArray);
    clearSelection();
  };

  const handleBulkDelete = () => {
    onDeleteScratchpads(selectedArray);
    clearSelection();
  };

  const getBulkLabelState = (
    lbl: string,
  ): "all" | "some" | "none" => {
    if (selectedCards.length === 0) return "none";
    let count = 0;
    for (const c of selectedCards) {
      if ((c.labels ?? []).includes(lbl)) count += 1;
    }
    if (count === 0) return "none";
    if (count === selectedCards.length) return "all";
    return "some";
  };

  const handleBulkLabelToggle = (rawLabel: string) => {
    const clean = normalizeScratchpadLabel(rawLabel);
    if (!clean) return;
    const state = getBulkLabelState(clean);
    const shouldAdd = state !== "all";
    onBatchUpdateScratchpads(selectedArray, (card) => {
      const current = card.labels ?? [];
      if (shouldAdd) {
        if (current.includes(clean)) return {};
        return { labels: [...current, clean] };
      }
      const filtered = current.filter((l) => l !== clean);
      return { labels: filtered.length > 0 ? filtered : undefined };
    });
  };

  const cleanBulkNewLabel = normalizeScratchpadLabel(bulkLabelInput);
  const canCreateBulkLabel =
    cleanBulkNewLabel.length > 0 &&
    !allLabels.some((l) => l.toLowerCase() === cleanBulkNewLabel.toLowerCase());

  const hasFilters =
    searchQuery.trim().length > 0 ||
    colorFilter !== null ||
    labelFilter !== null;

  const renderCardOrRow = (
    card: ScratchpadCard,
    variant: "grid" | "list",
  ) => {
    const isBeingDragged = draggingId === card.id;
    const isDrop = dropTarget?.id === card.id;

    return (
      <ScratchpadKeepCard
        key={card.id}
        card={card}
        variant={variant}
        isDark={isDark}
        selectionMode={selectionMode}
        selected={selectedIds.has(card.id)}
        draggable={sortedAll.length > 1 && !selectionMode}
        isBeingDragged={isBeingDragged}
        dropPosition={isDrop ? dropTarget.position : null}
        onOpen={onOpenEditModal}
        onToggleSelect={handleToggleSelect}
        onEnterBulkMode={handleEnterBulkMode}
        onToggleCheckbox={handleToggleCheckbox}
        onDragStart={(e) => {
          if (
            selectionMode ||
            (e.target instanceof HTMLElement &&
              e.target.closest('button, [role="checkbox"], a'))
          ) {
            e.preventDefault();
            return;
          }
          e.dataTransfer.setData("application/x-kanso-scratchpad-id", card.id);
          e.dataTransfer.effectAllowed = "move";
          activeDragIdRef.current = card.id;
          setDraggingId(card.id);
        }}
        onDragEnd={clearDrag}
        onDragOver={(e) => {
          if (
            !e.dataTransfer.types.includes("application/x-kanso-scratchpad-id")
          ) {
            return;
          }
          if (activeDragIdRef.current === card.id) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          const rect = e.currentTarget.getBoundingClientRect();
          const position: "before" | "after" =
            variant === "grid"
              ? e.clientX < rect.left + rect.width / 2
                ? "before"
                : "after"
              : e.clientY < rect.top + rect.height / 2
                ? "before"
                : "after";
          setDropTarget((prev) =>
            prev?.id === card.id && prev.position === position
              ? prev
              : { id: card.id, position },
          );
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setDropTarget((prev) => (prev?.id === card.id ? null : prev));
          }
        }}
        onDrop={(e) => {
          if (
            !e.dataTransfer.types.includes("application/x-kanso-scratchpad-id")
          ) {
            return;
          }
          const draggedId =
            e.dataTransfer.getData("application/x-kanso-scratchpad-id") ||
            activeDragIdRef.current;
          const rect = e.currentTarget.getBoundingClientRect();
          const position: "before" | "after" =
            variant === "grid"
              ? e.clientX < rect.left + rect.width / 2
                ? "before"
                : "after"
              : e.clientY < rect.top + rect.height / 2
                ? "before"
                : "after";
          clearDrag();
          if (!draggedId || draggedId === card.id) return;
          e.preventDefault();
          handleReorderCards(draggedId, card.id, position);
        }}
      />
    );
  };

  const renderSectionCollection = (
    items: ScratchpadCard[],
    cols: ScratchpadCard[][],
  ) => {
    if (viewMode === "grid") {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 items-start">
          {cols.map((colCards, colIdx) => (
            <div key={colIdx} className="flex flex-col gap-3.5 min-w-0">
              {colCards.map((card) => renderCardOrRow(card, "grid"))}
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-2 max-w-3xl">
        {items.map((card) => renderCardOrRow(card, "list"))}
      </div>
    );
  };

  const defaultCreatePalette =
    colorFilter !== null ? colorFilter : scratchpads.length % 5;
  const defaultCreateLabels = labelFilter ? [labelFilter] : undefined;

  const bulkDockMarkup = selectionMode ? (
    <div className="px-3 pb-2.5 pt-1 lg:px-8 lg:pb-0 lg:pt-0">
      <div
        ref={bulkToolbarRef}
        className="max-w-2xl mx-auto pointer-events-auto relative rounded-2xl border px-2 py-1.5 sm:px-3 sm:py-2 flex items-center gap-1.5 sm:gap-2 shadow-2xl backdrop-blur-md"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--bg-elevated) 94%, transparent)",
          borderColor:
            "color-mix(in srgb, var(--accent) 45%, var(--border-strong))",
          boxShadow:
            "0 12px 32px -8px rgba(0, 0, 0, 0.32), 0 0 0 1px color-mix(in srgb, var(--accent) 18%, transparent)",
        }}
        role="region"
        aria-label="Bulk edit sticky notes"
      >
        {/* Fixed Left: Close + Minimal Numeric Count */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={clearSelection}
            className="h-9 w-9 rounded-xl flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-primary)" }}
            aria-label="Exit bulk edit"
            title="Exit bulk edit"
          >
            <X className="w-4 h-4" />
          </button>
          <span
            className="min-w-[24px] h-6 px-1.5 rounded-lg inline-flex items-center justify-center text-xs font-semibold font-mono tabular-nums shrink-0"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
            aria-label={`${selectedIds.size} selected`}
          >
            {selectedIds.size}
          </span>
        </div>

        <span
          className="h-5 w-px shrink-0"
          style={{ backgroundColor: "var(--border-subtle)" }}
          aria-hidden="true"
        />

        {/* Scrollable Single-Row Actions */}
        <div className="flex-1 min-w-0 flex items-center sm:justify-end gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={handleBulkSelectAll}
            className="h-9 px-2 sm:px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 whitespace-nowrap"
            style={{
              color: allVisibleSelected
                ? "var(--accent)"
                : "var(--text-secondary)",
              backgroundColor: allVisibleSelected
                ? "var(--accent-soft)"
                : "transparent",
            }}
            title={allVisibleSelected ? "Deselect all" : "Select all"}
            aria-label={allVisibleSelected ? "Deselect all" : "Select all"}
          >
            <CheckCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{allVisibleSelected ? "None" : "All"}</span>
          </button>

          <button
            type="button"
            onClick={handleBulkPinToggle}
            className="h-9 w-9 sm:w-auto sm:px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 whitespace-nowrap"
            style={{ color: "var(--text-primary)" }}
            title={allSelectedPinned ? "Unpin selected" : "Pin selected"}
            aria-label={allSelectedPinned ? "Unpin selected" : "Pin selected"}
          >
            {allSelectedPinned ? (
              <PinOff className="w-4 h-4 shrink-0" />
            ) : (
              <Pin className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden md:inline">
              {allSelectedPinned ? "Unpin" : "Pin"}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setBulkPopover((p) => (p === "color" ? null : "color"))
            }
            className="h-9 w-9 sm:w-auto sm:px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 whitespace-nowrap"
            style={{
              backgroundColor:
                bulkPopover === "color" ? "var(--accent-soft)" : "transparent",
              color:
                bulkPopover === "color"
                  ? "var(--accent)"
                  : "var(--text-primary)",
            }}
            title="Change color"
            aria-label="Change color of selected"
          >
            <Palette className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">Color</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setBulkPopover((p) => (p === "labels" ? null : "labels"))
            }
            className="h-9 w-9 sm:w-auto sm:px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 whitespace-nowrap"
            style={{
              backgroundColor:
                bulkPopover === "labels" ? "var(--accent-soft)" : "transparent",
              color:
                bulkPopover === "labels"
                  ? "var(--accent)"
                  : "var(--text-primary)",
            }}
            title="Labels"
            aria-label="Edit labels for selected"
          >
            <Tag className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">Labels</span>
          </button>

          <button
            type="button"
            onClick={handleBulkDuplicate}
            className="h-9 w-9 sm:w-auto sm:px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 whitespace-nowrap"
            style={{ color: "var(--text-primary)" }}
            title="Make a copy"
            aria-label="Make a copy of selected"
          >
            <Copy className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">Copy</span>
          </button>

          <button
            type="button"
            onClick={handleBulkArchiveToggle}
            className="h-9 w-9 sm:w-auto sm:px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 whitespace-nowrap"
            style={{ color: "var(--text-primary)" }}
            title={
              shelf === "archive"
                ? "Unarchive selected"
                : "Archive selected"
            }
            aria-label={
              shelf === "archive"
                ? "Unarchive selected"
                : "Archive selected"
            }
          >
            {shelf === "archive" ? (
              <ArchiveRestore className="w-4 h-4 shrink-0" />
            ) : (
              <Archive className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden md:inline">
              {shelf === "archive" ? "Unarchive" : "Archive"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleBulkDelete}
            className="h-9 w-9 sm:w-auto sm:px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 whitespace-nowrap"
            style={{ color: "var(--danger)" }}
            title="Delete selected"
            aria-label="Delete selected"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">Delete</span>
          </button>
        </div>

        {/* Upward Bulk Color Popover */}
        {bulkPopover === "color" && (
          <div
            className="absolute bottom-full right-2 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 mb-2.5 z-40 rounded-xl border p-2.5 shadow-2xl flex items-center gap-2"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
          >
            {palette.map((sw, idx) => (
              <button
                key={sw.name}
                type="button"
                onClick={() => handleBulkColorChange(idx)}
                className="w-8 h-8 rounded-full border-2 transition-transform hover:scale-105 cursor-pointer"
                style={{
                  backgroundColor: sw.bg,
                  borderColor: sw.border,
                }}
                title={sw.name}
                aria-label={`Set color ${sw.name}`}
              />
            ))}
          </div>
        )}

        {/* Upward Bulk Labels Popover */}
        {bulkPopover === "labels" && (
          <div
            className="absolute bottom-full right-2 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 mb-2.5 z-40 w-64 rounded-xl border shadow-2xl overflow-hidden flex flex-col max-h-72"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
          >
            <div
              className="px-3 py-2 border-b flex items-center gap-2"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <Tag
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={bulkLabelInput}
                onChange={(e) => setBulkLabelInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canCreateBulkLabel) {
                    e.preventDefault();
                    handleBulkLabelToggle(cleanBulkNewLabel);
                    setBulkLabelInput("");
                  }
                }}
                placeholder="Add or filter labels..."
                autoFocus
                className="flex-1 min-w-0 bg-transparent outline-none text-xs"
                style={{ color: "var(--text-primary)" }}
              />
            </div>

            <div className="overflow-y-auto p-1.5 space-y-0.5">
              {allLabels
                .filter(
                  (l) =>
                    !bulkLabelInput.trim() ||
                    l
                      .toLowerCase()
                      .includes(bulkLabelInput.trim().toLowerCase()),
                )
                .map((lbl) => {
                  const state = getBulkLabelState(lbl);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => handleBulkLabelToggle(lbl)}
                      className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    >
                      <span
                        className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor:
                            state !== "none"
                              ? "var(--accent)"
                              : "transparent",
                          borderColor:
                            state !== "none"
                              ? "var(--accent)"
                              : "var(--border-strong)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        {state === "all" && (
                          <Check className="w-2.5 h-2.5" strokeWidth={3} />
                        )}
                        {state === "some" && (
                          <Minus className="w-2.5 h-2.5" strokeWidth={3} />
                        )}
                      </span>
                      <span className="truncate">{lbl}</span>
                    </button>
                  );
                })}

              {canCreateBulkLabel && (
                <button
                  type="button"
                  onClick={() => {
                    handleBulkLabelToggle(cleanBulkNewLabel);
                    setBulkLabelInput("");
                  }}
                  className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg text-left text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    Create &ldquo;{cleanBulkNewLabel}&rdquo;
                  </span>
                </button>
              )}

              {allLabels.length === 0 && !canCreateBulkLabel && (
                <p
                  className="px-2.5 py-2 text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  Type a label name above to tag selected notes.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className={`space-y-4 ${selectionMode ? "pb-16 lg:pb-12" : ""}`}>
      {/* Search, Shelf Toggle, Sort, Grid/List & + New Toolbar */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="order-1 flex-1 min-w-[200px] lg:max-w-sm h-9 px-3 rounded-xl border flex items-center gap-2"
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
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes & labels..."
              className="flex-1 min-w-0 bg-transparent outline-none text-xs sm:text-sm"
              style={{ color: "var(--text-primary)" }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="order-3 lg:order-2 w-full sm:w-auto flex flex-wrap items-center gap-2 lg:ml-auto">
            {/* Notes vs Archive Shelf Switcher */}
            <div
              className="h-9 inline-flex items-center rounded-xl border p-0.5 shrink-0"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
              role="tablist"
              aria-label="Scratchpad shelf"
            >
              <button
                type="button"
                role="tab"
                aria-selected={shelf === "notes"}
                onClick={() => setShelf("notes")}
                className="h-7.5 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor:
                    shelf === "notes" ? "var(--bg-surface)" : "transparent",
                  color:
                    shelf === "notes"
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  boxShadow: shelf === "notes" ? "var(--shadow-card)" : "none",
                }}
              >
                <StickyNote className="w-3.5 h-3.5" />
                <span>Notes</span>
                <span className="font-mono tabular-nums text-[10px] opacity-70">
                  {activeCount}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={shelf === "archive"}
                onClick={() => setShelf("archive")}
                className="h-7.5 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor:
                    shelf === "archive" ? "var(--bg-surface)" : "transparent",
                  color:
                    shelf === "archive"
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  boxShadow:
                    shelf === "archive" ? "var(--shadow-card)" : "none",
                }}
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Archive</span>
                {archivedCount > 0 && (
                  <span className="font-mono tabular-nums text-[10px] opacity-70">
                    {archivedCount}
                  </span>
                )}
              </button>
            </div>

            {/* Sort selector */}
            <label
              className="h-9 px-2.5 rounded-xl border inline-flex items-center gap-1.5 text-xs"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <ArrowUpDown
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <select
                value={sortMode}
                onChange={(e) =>
                  setSortMode(e.target.value as ScratchpadSortMode)
                }
                className="bg-transparent outline-none text-xs font-medium cursor-pointer"
                style={{ color: "var(--text-primary)" }}
                aria-label="Sort sticky cards"
              >
                <option value="pinned">Pinned First</option>
                <option value="newest">Newest</option>
                <option value="color">By Color</option>
                <option value="custom">Custom Order</option>
              </select>
            </label>

            {/* Grid / List Toggle */}
            <div
              className="h-9 inline-flex items-center rounded-xl border p-0.5 shrink-0"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
              role="group"
              aria-label="Scratchpad layout"
            >
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className="h-7.5 px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor:
                    viewMode === "grid" ? "var(--bg-surface)" : "transparent",
                  color:
                    viewMode === "grid"
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  boxShadow: viewMode === "grid" ? "var(--shadow-card)" : "none",
                }}
                aria-pressed={viewMode === "grid"}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className="h-7.5 px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor:
                    viewMode === "list" ? "var(--bg-surface)" : "transparent",
                  color:
                    viewMode === "list"
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  boxShadow: viewMode === "list" ? "var(--shadow-card)" : "none",
                }}
                aria-pressed={viewMode === "list"}
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">List</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onOpenCreateModal({
                initialChecklist: false,
                initialPaletteIndex: defaultCreatePalette,
                initialLabels: defaultCreateLabels,
              })
            }
            className="order-2 lg:order-3 h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-opacity hover:opacity-90 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        {/* Dedicated Scratchpad Labels Filter Chips + Color Filter Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Color filter dots */}
            <button
              type="button"
              onClick={() => setColorFilter(null)}
              className="h-7 px-2 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor:
                  colorFilter === null
                    ? "var(--bg-surface-subtle)"
                    : "transparent",
                borderColor:
                  colorFilter === null
                    ? "var(--border-strong)"
                    : "var(--border-subtle)",
                color:
                  colorFilter === null
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
              }}
            >
              All colors
            </button>

            <div className="inline-flex items-center gap-1.5 pl-0.5">
              {palette.map((sw, idx) => {
                const active = colorFilter === idx;
                return (
                  <button
                    key={sw.name}
                    type="button"
                    onClick={() =>
                      setColorFilter((prev) => (prev === idx ? null : idx))
                    }
                    className="w-5 h-5 rounded-full border transition-transform cursor-pointer"
                    style={{
                      backgroundColor: sw.border,
                      borderColor: active ? "var(--text-primary)" : "transparent",
                      transform: active ? "scale(1.18)" : "scale(1)",
                    }}
                    title={`Filter by ${sw.name}`}
                    aria-label={`Filter by ${sw.name}`}
                    aria-pressed={active}
                  />
                );
              })}
            </div>

            {allLabels.length > 0 && (
              <>
                <span
                  className="h-4 w-px mx-1"
                  style={{ backgroundColor: "var(--border-subtle)" }}
                />
                <button
                  type="button"
                  onClick={() => setLabelFilter(null)}
                  className="h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor:
                      labelFilter === null
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                    borderColor:
                      labelFilter === null
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    color:
                      labelFilter === null
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  All labels
                </button>
                {allLabels.map((lbl) => {
                  const active = labelFilter === lbl;
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() =>
                        setLabelFilter((prev) => (prev === lbl ? null : lbl))
                      }
                      className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: active ? "var(--accent)" : "var(--text-secondary)",
                      }}
                    >
                      <Tag className="w-2.5 h-2.5 opacity-70" />
                      <span>{lbl}</span>
                    </button>
                  );
                })}
              </>
            )}
          </div>

          <span
            className="text-[11px] font-mono tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            {visibleCards.length}{" "}
            {shelf === "archive" ? "archived" : "notes"} · hold to select
          </span>
        </div>
      </div>

      {/* Empty State */}
      {visibleCards.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed py-12 px-4 text-center space-y-2"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          {shelf === "archive" ? (
            <Archive className="w-7 h-7 mx-auto opacity-50" />
          ) : (
            <StickyNote className="w-7 h-7 mx-auto opacity-50" />
          )}
          <p className="text-sm font-medium">
            {hasFilters
              ? "No matching notes"
              : shelf === "archive"
                ? "Your Archive is empty"
                : "Notes you add appear here"}
          </p>
          <p className="text-xs">
            {hasFilters
              ? "Try clearing your search, color, or label filters."
              : shelf === "archive"
                ? "Finished notes you archive will stay tucked away here."
                : "Tap + New to capture ideas, checklists, or snippets."}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setColorFilter(null);
                setLabelFilter(null);
              }}
              className="mt-1 h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Reset filters
            </button>
          )}
        </div>
      ) : shelf === "notes" && pinnedSectionCards.length > 0 ? (
        <div className="space-y-6">
          <section className="space-y-2.5">
            <h3
              className="text-[11px] font-semibold uppercase tracking-wider px-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              Pinned
            </h3>
            {renderSectionCollection(pinnedSectionCards, pinnedMasonryCols)}
          </section>

          {otherSectionCards.length > 0 && (
            <section className="space-y-2.5">
              <h3
                className="text-[11px] font-semibold uppercase tracking-wider px-0.5"
                style={{ color: "var(--text-muted)" }}
              >
                Others
              </h3>
              {renderSectionCollection(otherSectionCards, otherMasonryCols)}
            </section>
          )}
        </div>
      ) : (
        renderSectionCollection(otherSectionCards, otherMasonryCols)
      )}

      {/* Floating Bottom Bulk Edit Dock (Mobile & Desktop) */}
      {bulkDockMarkup &&
        (bulkDockContainer ? (
          createPortal(bulkDockMarkup, bulkDockContainer)
        ) : (
          <div className="fixed inset-x-0 bottom-3 z-40 pointer-events-none">
            {bulkDockMarkup}
          </div>
        ))}
    </div>
  );
};
