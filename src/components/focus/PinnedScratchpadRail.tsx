import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Maximize2,
  Pin,
  Plus,
  Send,
  StickyNote,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { ScratchpadCard } from "../../types";
import { SCRATCHPAD_DARK, SCRATCHPAD_LIGHT } from "./FocusScratchpadTab";
import {
  isScratchpadSingleLinePlain,
  ScratchpadEditor,
} from "./ScratchpadEditor";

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
  onDeleteScratchpad: (id: string) => void;
  onReorderScratchpads: (sortOrderById: Record<string, number>) => void;
  onPromoteToXActive: (id: string) => void;
  onPromoteToTimeline: (id: string) => void;
  onQuickAddPinned: () => string;
}

export const PinnedScratchpadRail: React.FC<PinnedScratchpadRailProps> = ({
  pinnedCards,
  isDark,
  onUpdateScratchpad,
  onDeleteScratchpad,
  onReorderScratchpads,
  onPromoteToXActive,
  onPromoteToTimeline,
  onQuickAddPinned,
}) => {
  const palette = isDark ? SCRATCHPAD_DARK : SCRATCHPAD_LIGHT;
  const railRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const [collapsed, setCollapsed] = useState<boolean>(() =>
    loadCollapsedState(),
  );
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);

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

  const expandedCard = expandedCardId
    ? pinnedCards.find((c) => c.id === expandedCardId) ?? null
    : null;

  useEffect(() => {
    if (expandedCardId && !expandedCard) {
      setExpandedCardId(null);
    }
  }, [expandedCardId, expandedCard]);

  useEffect(() => {
    if (!expandedCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExpandedCardId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expandedCard]);

  // Drag & drop horizontal reorder state (desktop HTML5 + mobile top-handle / 280ms long-press)
  const activeDragIdRef = useRef<string | null>(null);
  const touchHoldTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{
    cardId: string;
    startX: number;
    startY: number;
    pointerId: number;
    element: HTMLElement;
  } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    cardId: string;
    position: "before" | "after";
  } | null>(null);

  const clearTouchHoldTimer = useCallback(() => {
    if (touchHoldTimerRef.current !== null) {
      window.clearTimeout(touchHoldTimerRef.current);
      touchHoldTimerRef.current = null;
    }
    touchStartRef.current = null;
  }, []);

  const clearDragState = useCallback(() => {
    clearTouchHoldTimer();
    activeDragIdRef.current = null;
    setDraggingId(null);
    setDropTarget(null);
  }, [clearTouchHoldTimer]);

  useEffect(() => {
    window.addEventListener("dragend", clearDragState);
    window.addEventListener("drop", clearDragState);
    return () => {
      clearTouchHoldTimer();
      window.removeEventListener("dragend", clearDragState);
      window.removeEventListener("drop", clearDragState);
    };
  }, [clearDragState, clearTouchHoldTimer]);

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

  const resolveHorizontalTouchDrop = useCallback(
    (
      clientX: number,
      activeId: string,
    ): { cardId: string; position: "before" | "after" } | null => {
      const others = pinnedCards.filter((c) => c.id !== activeId);
      if (others.length === 0) return null;

      for (const card of others) {
        const el = cardRefs.current.get(card.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (clientX >= rect.left && clientX <= rect.right) {
          return {
            cardId: card.id,
            position: clientX < rect.left + rect.width / 2 ? "before" : "after",
          };
        }
      }

      const firstEl = cardRefs.current.get(others[0].id);
      if (firstEl && clientX < firstEl.getBoundingClientRect().left) {
        return { cardId: others[0].id, position: "before" };
      }
      const lastCard = others[others.length - 1];
      const lastEl = cardRefs.current.get(lastCard.id);
      if (lastEl && clientX > lastEl.getBoundingClientRect().right) {
        return { cardId: lastCard.id, position: "after" };
      }
      return null;
    },
    [pinnedCards],
  );

  const handleNewPin = () => {
    if (collapsed) {
      setCollapsed(false);
    }
    const newId = onQuickAddPinned();
    requestAnimationFrame(() => {
      railRef.current?.scrollTo({ left: 0, behavior: "smooth" });
      if (newId) {
        requestAnimationFrame(() => {
          const el = cardRefs.current.get(newId);
          el?.querySelector("textarea")?.focus();
        });
      }
    });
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
              Pin sticky cards in Scratchpad or click + New Pin to keep quick
              thoughts visible while focusing.
            </p>
          </div>
        ) : (
          <div
            ref={railRef}
            className="flex flex-nowrap items-stretch gap-2.5 overflow-x-auto pb-1.5 snap-x snap-mandatory"
          >
            {pinnedCards.map((card) => {
              const pal = palette[card.paletteIndex % palette.length];
              const canRoute = isScratchpadSingleLinePlain(card.content);
              const isBeingDragged = draggingId === card.id;
              const isDropTarget = dropTarget?.cardId === card.id;
              const canReorder = pinnedCards.length > 1;

              return (
                <div
                  key={card.id}
                  ref={(el) => {
                    if (el) cardRefs.current.set(card.id, el);
                    else cardRefs.current.delete(card.id);
                  }}
                  draggable={canReorder}
                  onDragStart={(e) => {
                    if (
                      e.target instanceof HTMLElement &&
                      e.target.closest("textarea, input, button, a")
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
                    if (activeDragIdRef.current === card.id) {
                      return;
                    }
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
                    if (!draggedId || draggedId === card.id) {
                      return;
                    }
                    e.preventDefault();
                    handleReorderCards(draggedId, card.id, position);
                  }}
                  onPointerDown={(e) => {
                    if (e.pointerType === "mouse" || !canReorder) return;
                    if (
                      e.target instanceof HTMLElement &&
                      e.target.closest("textarea, input, button, a")
                    ) {
                      return;
                    }
                    clearTouchHoldTimer();
                    const cardEl = e.currentTarget;
                    const pointerId = e.pointerId;
                    touchStartRef.current = {
                      cardId: card.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      pointerId,
                      element: cardEl,
                    };
                    touchHoldTimerRef.current = window.setTimeout(() => {
                      touchHoldTimerRef.current = null;
                      const start = touchStartRef.current;
                      if (!start || start.cardId !== card.id) return;
                      activeDragIdRef.current = card.id;
                      setDraggingId(card.id);
                      setDropTarget(null);
                      try {
                        start.element.setPointerCapture(start.pointerId);
                      } catch {
                        // Ignore if pointer capture is unavailable
                      }
                      if (
                        typeof navigator !== "undefined" &&
                        typeof navigator.vibrate === "function"
                      ) {
                        navigator.vibrate(15);
                      }
                    }, 280);
                  }}
                  onPointerMove={(e) => {
                    if (e.pointerType === "mouse") return;
                    const start = touchStartRef.current;
                    if (
                      draggingId !== card.id &&
                      start?.cardId === card.id
                    ) {
                      const dist = Math.hypot(
                        e.clientX - start.startX,
                        e.clientY - start.startY,
                      );
                      if (dist > 8) {
                        clearTouchHoldTimer();
                      }
                      return;
                    }
                    if (draggingId !== card.id) return;
                    e.preventDefault();
                    setDropTarget(
                      resolveHorizontalTouchDrop(e.clientX, card.id),
                    );
                  }}
                  onPointerUp={(e) => {
                    if (e.pointerType === "mouse") return;
                    clearTouchHoldTimer();
                    if (draggingId === card.id) {
                      const resolved =
                        resolveHorizontalTouchDrop(e.clientX, card.id) ??
                        dropTarget;
                      clearDragState();
                      if (resolved && resolved.cardId !== card.id) {
                        handleReorderCards(
                          card.id,
                          resolved.cardId,
                          resolved.position,
                        );
                      }
                    }
                  }}
                  onPointerCancel={clearDragState}
                  className={`${
                    pinnedCards.length === 1
                      ? "w-full sm:w-[310px]"
                      : "w-[80vw] max-w-[310px] sm:w-[310px]"
                  } shrink-0 snap-start rounded-xl border flex flex-col overflow-hidden transition-opacity ${
                    isBeingDragged
                      ? "touch-none select-none opacity-55 shadow-md"
                      : ""
                  }`}
                  style={{
                    backgroundColor: pal.bg,
                    borderColor: pal.border,
                    color: pal.text,
                    boxShadow: isDropTarget
                      ? dropTarget.position === "before"
                        ? "inset 3.5px 0 0 var(--accent)"
                        : "inset -3.5px 0 0 var(--accent)"
                      : undefined,
                  }}
                >
                  {/* Uniform Capped-Height Scrollable Body */}
                  <div className="h-[160px] overflow-y-auto overscroll-contain px-3 pt-2.5 pb-1.5">
                    <ScratchpadEditor
                      minRows={4}
                      value={card.content}
                      onChange={(nextContent) =>
                        onUpdateScratchpad(card.id, { content: nextContent })
                      }
                      placeholder="Quick pinned thought or - []..."
                      className="text-xs sm:text-sm leading-relaxed"
                      textColor={pal.text}
                      bgColor={pal.bg}
                    />
                  </div>

                  {/* Pinned Card Footer */}
                  <div className="mt-auto flex items-center justify-between gap-1.5 px-2.5 py-1.5 border-t border-black/10 dark:border-white/10 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateScratchpad(card.id, { pinned: false })
                      }
                      className="h-6 px-1.5 rounded text-[11px] font-medium inline-flex items-center gap-1 opacity-75 hover:opacity-100 cursor-pointer"
                      title="Unpin from Today rail"
                    >
                      <Pin className="w-3 h-3" />
                      <span>Unpin</span>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {canRoute && (
                        <>
                          <button
                            type="button"
                            onClick={() => onPromoteToXActive(card.id)}
                            className="h-6 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/15 cursor-pointer"
                            title="Send to X-Active"
                          >
                            <Target className="w-3 h-3" />
                            <span>Active</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onPromoteToTimeline(card.id)}
                            className="h-6 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/15 cursor-pointer"
                            title="Promote to Timeline Note"
                          >
                            <Send className="w-3 h-3" />
                            <span>Note</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedCardId(card.id);
                        }}
                        className="h-6 w-6 rounded-md flex items-center justify-center opacity-70 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 transition-all cursor-pointer"
                        title="Expand pad editor"
                        aria-label="Expand pad editor"
                      >
                        <Maximize2 className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteScratchpad(card.id);
                        }}
                        className="h-6 w-6 rounded-md flex items-center justify-center opacity-70 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 transition-all cursor-pointer"
                        style={{ color: "var(--danger)" }}
                        title="Delete pad"
                        aria-label="Delete pad"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}

      {/* Pop-Out Lightbox Editor Modal */}
      {expandedCard &&
        (() => {
          const pal = palette[expandedCard.paletteIndex % palette.length];
          const canRoute = isScratchpadSingleLinePlain(expandedCard.content);
          return (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Expanded Pinned Scratchpad"
            >
              <div
                className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
                onClick={() => setExpandedCardId(null)}
              />
              <div
                className="relative z-10 w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
                style={{
                  backgroundColor: pal.bg,
                  borderColor: pal.border,
                  color: pal.text,
                }}
              >
                <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-black/10 dark:border-white/10 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <StickyNote className="w-4 h-4 shrink-0 opacity-80" />
                    <span className="font-display text-sm font-bold tracking-tight truncate">
                      Pinned Scratchpad
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateScratchpad(expandedCard.id, { pinned: false });
                        setExpandedCardId(null);
                      }}
                      className="h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/15 cursor-pointer"
                    >
                      <Pin className="w-3 h-3" />
                      <span>Unpin</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteScratchpad(expandedCard.id);
                        setExpandedCardId(null);
                      }}
                      className="h-7 w-7 rounded-lg flex items-center justify-center opacity-75 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                      style={{ color: "var(--danger)" }}
                      title="Delete pad"
                      aria-label="Delete pad"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedCardId(null)}
                      className="h-7 w-7 rounded-lg flex items-center justify-center opacity-75 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                      aria-label="Close expanded pad"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 overscroll-contain">
                  <ScratchpadEditor
                    minRows={8}
                    value={expandedCard.content}
                    onChange={(nextContent) =>
                      onUpdateScratchpad(expandedCard.id, {
                        content: nextContent,
                      })
                    }
                    placeholder="Write a quick note, checklist (- [] ), or brain dump..."
                    className="text-sm leading-relaxed"
                    textColor={pal.text}
                    bgColor={pal.bg}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-black/10 dark:border-white/10 shrink-0">
                  <div className="flex items-center gap-1.5">
                    {canRoute && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onPromoteToXActive(expandedCard.id);
                            setExpandedCardId(null);
                          }}
                          className="h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/15 cursor-pointer"
                        >
                          <Target className="w-3.5 h-3.5" />
                          <span>Send to Active</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onPromoteToTimeline(expandedCard.id);
                            setExpandedCardId(null);
                          }}
                          className="h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/15 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Note</span>
                        </button>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedCardId(null)}
                    className="h-7 px-3 rounded-lg text-xs font-semibold bg-black/12 dark:bg-white/12 hover:bg-black/20 dark:hover:bg-white/20 cursor-pointer ml-auto"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
    </section>
  );
};
