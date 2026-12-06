import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Plus, StickyNote } from "lucide-react";
import { ScratchpadCard } from "../../types";
import { ScratchpadKeepCard } from "./ScratchpadKeepCard";
import { toggleScratchpadCheckboxLine } from "./scratchpadUtils";

const COLLAPSED_STORAGE_KEY = "kanso_pinned_scratchpad_collapsed_v1";

function loadCollapsedState(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(COLLAPSED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

interface PinnedScratchpadRailProps {
  pinnedCards: ScratchpadCard[];
  isDark: boolean;
  onUpdateScratchpad: (id: string, patch: Partial<ScratchpadCard>) => void;
  onReorderScratchpads: (sortOrderById: Record<string, number>) => void;
  onOpenCard: (card: ScratchpadCard) => void;
  onQuickAddPinned: () => void;
}

export const PinnedScratchpadRail: React.FC<PinnedScratchpadRailProps> = ({
  pinnedCards,
  isDark,
  onUpdateScratchpad,
  onReorderScratchpads,
  onOpenCard,
  onQuickAddPinned,
}) => {
  const railRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const [collapsed, setCollapsed] = useState<boolean>(() =>
    loadCollapsedState(),
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        COLLAPSED_STORAGE_KEY,
        collapsed ? "true" : "false",
      );
    } catch {
      // Ignore storage failures
    }
  }, [collapsed]);

  // Drag & drop horizontal reorder state
  const activeDragIdRef = useRef<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    cardId: string;
    position: "before" | "after";
  } | null>(null);

  const clearDragState = useCallback(() => {
    activeDragIdRef.current = null;
    setDraggingId(null);
    setDropTarget(null);
  }, []);

  useEffect(() => {
    window.addEventListener("dragend", clearDragState);
    window.addEventListener("drop", clearDragState);
    return () => {
      window.removeEventListener("dragend", clearDragState);
      window.removeEventListener("drop", clearDragState);
    };
  }, [clearDragState]);

  const handleReorderCards = useCallback(
    (draggedId: string, targetId: string, position: "before" | "after") => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      const ids = pinnedCards.map((c) => c.id);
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
      if (nextIds.every((id, idx) => id === ids[idx])) return;

      const sortOrderById: Record<string, number> = {};
      nextIds.forEach((id, idx) => {
        sortOrderById[id] = idx;
      });
      onReorderScratchpads(sortOrderById);
    },
    [pinnedCards, onReorderScratchpads],
  );

  const handleToggleCheckbox = useCallback(
    (cardId: string, lineIdx: number) => {
      const card = pinnedCards.find((c) => c.id === cardId);
      if (!card) return;
      const nextContent = toggleScratchpadCheckboxLine(card.content, lineIdx);
      if (nextContent !== card.content) {
        onUpdateScratchpad(cardId, { content: nextContent });
      }
    },
    [pinnedCards, onUpdateScratchpad],
  );

  const handleNewPin = () => {
    if (collapsed) {
      setCollapsed(false);
    }
    onQuickAddPinned();
  };

  return (
    <section className="space-y-2.5">
      {/* Header with Collapse Toggle & New Pin */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
          className="flex items-center gap-1.5 min-w-0 rounded-lg py-0.5 pr-2 -ml-1 pl-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          title={
            collapsed ? "Expand Pinned Scratchpad" : "Collapse Pinned Scratchpad"
          }
        >
          {collapsed ? (
            <ChevronRight
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
          ) : (
            <ChevronDown
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
          )}
          <StickyNote
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
          <h2 className="font-display text-sm font-bold tracking-tight truncate">
            Pinned Scratchpad
          </h2>
          <span
            className="text-xs font-mono tabular-nums shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            {pinnedCards.length}
          </span>
        </button>

        <button
          type="button"
          onClick={handleNewPin}
          className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] shrink-0 cursor-pointer"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--accent)",
          }}
        >
          <Plus className="w-3 h-3" />
          <span>New Pin</span>
        </button>
      </div>

      {!collapsed &&
        (pinnedCards.length === 0 ? (
          <div
            className="rounded-xl border border-dashed px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <p className="text-xs">
              Pin notes in Scratchpad or tap + New Pin to keep Keep-style cards
              handy while focusing.
            </p>
          </div>
        ) : (
          <div
            ref={railRef}
            className="flex flex-nowrap items-start gap-2.5 overflow-x-auto pb-1.5 snap-x snap-mandatory"
          >
            {pinnedCards.map((card) => {
              const isBeingDragged = draggingId === card.id;
              const isDropTarget = dropTarget?.cardId === card.id;
              const canReorder = pinnedCards.length > 1;
              const widthClass =
                pinnedCards.length === 1
                  ? "w-full sm:w-[290px]"
                  : "w-[78vw] max-w-[290px] sm:w-[290px]";

              return (
                <div key={card.id} className={`${widthClass} shrink-0 snap-start`}>
                  <ScratchpadKeepCard
                    card={card}
                    variant="rail"
                    isDark={isDark}
                    draggable={canReorder}
                    isBeingDragged={isBeingDragged}
                    dropPosition={isDropTarget ? dropTarget.position : null}
                    cardRef={(el) => {
                      if (el) cardRefs.current.set(card.id, el);
                      else cardRefs.current.delete(card.id);
                    }}
                    onOpen={onOpenCard}
                    onToggleCheckbox={handleToggleCheckbox}
                    onDragStart={(e) => {
                      if (
                        e.target instanceof HTMLElement &&
                        e.target.closest('button, [role="checkbox"], a')
                      ) {
                        e.preventDefault();
                        return;
                      }
                      e.dataTransfer.setData(
                        "application/x-kanso-pinned-pad-id",
                        card.id,
                      );
                      e.dataTransfer.effectAllowed = "move";
                      activeDragIdRef.current = card.id;
                      setDraggingId(card.id);
                    }}
                    onDragEnd={clearDragState}
                    onDragOver={(e) => {
                      if (
                        !e.dataTransfer.types.includes(
                          "application/x-kanso-pinned-pad-id",
                        )
                      ) {
                        return;
                      }
                      if (activeDragIdRef.current === card.id) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      const rect = e.currentTarget.getBoundingClientRect();
                      const position: "before" | "after" =
                        e.clientX < rect.left + rect.width / 2
                          ? "before"
                          : "after";
                      setDropTarget((prev) =>
                        prev?.cardId === card.id && prev.position === position
                          ? prev
                          : { cardId: card.id, position },
                      );
                    }}
                    onDragLeave={(e) => {
                      if (
                        !e.currentTarget.contains(e.relatedTarget as Node)
                      ) {
                        setDropTarget((prev) =>
                          prev?.cardId === card.id ? null : prev,
                        );
                      }
                    }}
                    onDrop={(e) => {
                      if (
                        !e.dataTransfer.types.includes(
                          "application/x-kanso-pinned-pad-id",
                        )
                      ) {
                        return;
                      }
                      const draggedId =
                        e.dataTransfer.getData(
                          "application/x-kanso-pinned-pad-id",
                        ) || activeDragIdRef.current;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const position: "before" | "after" =
                        e.clientX < rect.left + rect.width / 2
                          ? "before"
                          : "after";
                      clearDragState();
                      if (!draggedId || draggedId === card.id) return;
                      e.preventDefault();
                      handleReorderCards(draggedId, card.id, position);
                    }}
                  />
                </div>
              );
            })}
          </div>
        ))}
    </section>
  );
};
