import React, { useCallback, useMemo, useRef } from "react";
import { Archive, Check, Pin } from "lucide-react";
import { ScratchpadCard } from "../../types";
import {
  parseScratchpadPreviewLines,
  SCRATCHPAD_DARK,
  SCRATCHPAD_LIGHT,
} from "./scratchpadUtils";

interface ScratchpadKeepCardProps {
  card: ScratchpadCard;
  variant: "grid" | "list" | "rail";
  isDark: boolean;
  selectionMode?: boolean;
  selected?: boolean;
  draggable?: boolean;
  isBeingDragged?: boolean;
  dropPosition?: "before" | "after" | null;
  cardRef?: (el: HTMLDivElement | null) => void;
  onOpen: (card: ScratchpadCard) => void;
  onToggleSelect?: (id: string) => void;
  onEnterBulkMode?: (id: string) => void;
  onToggleCheckbox: (id: string, lineIdx: number) => void;
  onDragStart?: React.DragEventHandler<HTMLDivElement>;
  onDragEnd?: React.DragEventHandler<HTMLDivElement>;
  onDragOver?: React.DragEventHandler<HTMLDivElement>;
  onDragLeave?: React.DragEventHandler<HTMLDivElement>;
  onDrop?: React.DragEventHandler<HTMLDivElement>;
  onTouchRailPointerDown?: React.PointerEventHandler<HTMLDivElement>;
  onTouchRailPointerMove?: React.PointerEventHandler<HTMLDivElement>;
  onTouchRailPointerUp?: React.PointerEventHandler<HTMLDivElement>;
  onTouchRailPointerCancel?: React.PointerEventHandler<HTMLDivElement>;
}

const LONG_PRESS_MS = 420;

export const ScratchpadKeepCard: React.FC<ScratchpadKeepCardProps> = ({
  card,
  variant,
  isDark,
  selectionMode = false,
  selected = false,
  draggable = false,
  isBeingDragged = false,
  dropPosition = null,
  cardRef,
  onOpen,
  onToggleSelect,
  onEnterBulkMode,
  onToggleCheckbox,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  onTouchRailPointerDown,
  onTouchRailPointerMove,
  onTouchRailPointerUp,
  onTouchRailPointerCancel,
}) => {
  const palette = isDark ? SCRATCHPAD_DARK : SCRATCHPAD_LIGHT;
  const pal = palette[((card.paletteIndex % palette.length) + palette.length) % palette.length];

  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdStartRef.current = null;
  }, []);

  const parsedLines = useMemo(
    () => parseScratchpadPreviewLines(card.content),
    [card.content],
  );
  const hasAnyChecklist = useMemo(
    () => parsedLines.some((l) => l.kind === "checkbox"),
    [parsedLines],
  );

  const maxLines = variant === "list" ? 4 : 7;
  const visibleLines = useMemo(() => {
    if (!hasAnyChecklist) return parsedLines;
    // Filter out empty trailing lines for cleaner checklist preview while preserving indices
    const nonEmpty = parsedLines.filter(
      (l) => l.kind === "checkbox" || l.text.trim().length > 0,
    );
    return nonEmpty.slice(0, maxLines);
  }, [hasAnyChecklist, parsedLines, maxLines]);

  const hiddenItemCount = useMemo(() => {
    if (!hasAnyChecklist) return 0;
    const nonEmpty = parsedLines.filter(
      (l) => l.kind === "checkbox" || l.text.trim().length > 0,
    );
    return Math.max(0, nonEmpty.length - maxLines);
  }, [hasAnyChecklist, parsedLines, maxLines]);

  const labels = card.labels ?? [];
  const visibleLabels = labels.slice(0, 2);
  const overflowLabelCount = Math.max(0, labels.length - 2);

  const titleText = card.title?.trim() || "";
  const isEmpty = !titleText && !card.content.trim();

  const dropShadow = useMemo(() => {
    if (dropPosition) {
      if (variant === "list") {
        return dropPosition === "before"
          ? "inset 0 2.5px 0 var(--accent)"
          : "inset 0 -2.5px 0 var(--accent)";
      }
      return dropPosition === "before"
        ? "inset 3px 0 0 var(--accent)"
        : "inset -3px 0 0 var(--accent)";
    }
    if (selected) {
      return "0 0 0 2px var(--accent)";
    }
    return undefined;
  }, [dropPosition, selected, variant]);

  const handlePointerDown: React.PointerEventHandler<HTMLDivElement> = (e) => {
    onTouchRailPointerDown?.(e);
    if (!onEnterBulkMode || selectionMode) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (
      e.target instanceof HTMLElement &&
      e.target.closest('button, [role="checkbox"], input, textarea, a')
    ) {
      return;
    }
    clearHoldTimer();
    holdStartRef.current = { x: e.clientX, y: e.clientY };
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      holdStartRef.current = null;
      suppressClickRef.current = true;
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.vibrate === "function"
      ) {
        navigator.vibrate(14);
      }
      onEnterBulkMode(card.id);
    }, LONG_PRESS_MS);
  };

  const handlePointerMove: React.PointerEventHandler<HTMLDivElement> = (e) => {
    onTouchRailPointerMove?.(e);
    if (!holdStartRef.current) return;
    const dist = Math.hypot(
      e.clientX - holdStartRef.current.x,
      e.clientY - holdStartRef.current.y,
    );
    if (dist > 8) {
      clearHoldTimer();
    }
  };

  const handlePointerUp: React.PointerEventHandler<HTMLDivElement> = (e) => {
    onTouchRailPointerUp?.(e);
    clearHoldTimer();
  };

  const handlePointerCancel: React.PointerEventHandler<HTMLDivElement> = (e) => {
    onTouchRailPointerCancel?.(e);
    clearHoldTimer();
  };

  const handleClick: React.MouseEventHandler<HTMLDivElement> = (e) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (selectionMode) {
      onToggleSelect?.(card.id);
      return;
    }
    onOpen(card);
  };

  const cardSizeClass =
    variant === "rail"
      ? "shrink-0 snap-start rounded-xl border p-3.5 flex flex-col gap-2 cursor-pointer transition-all duration-150"
      : variant === "list"
        ? "group relative rounded-xl border px-3.5 py-3 flex flex-col gap-2 cursor-pointer transition-all duration-150"
        : "group relative rounded-2xl border p-3.5 flex flex-col gap-2.5 cursor-pointer transition-all duration-150";

  return (
    <div
      ref={cardRef}
      data-search-target-id={card.id}
      role="button"
      tabIndex={0}
      aria-label={
        titleText
          ? `Open sticky note ${titleText}`
          : "Open sticky note"
      }
      aria-pressed={selectionMode ? selected : undefined}
      draggable={draggable && !selectionMode}
      onDragStart={(e) => {
        clearHoldTimer();
        onDragStart?.(e);
      }}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onContextMenu={(e) => {
        if (!onEnterBulkMode) return;
        e.preventDefault();
        if (selectionMode) {
          onToggleSelect?.(card.id);
        } else {
          onEnterBulkMode(card.id);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          if (
            e.target instanceof HTMLElement &&
            e.target !== e.currentTarget
          ) {
            return;
          }
          e.preventDefault();
          if (selectionMode) {
            onToggleSelect?.(card.id);
          } else {
            onOpen(card);
          }
        }
      }}
      onClick={handleClick}
      className={`${cardSizeClass} ${
        isDark
          ? "hover:ring-1 hover:ring-white/25"
          : "hover:ring-1 hover:ring-black/15"
      } hover:shadow-sm ${
        isBeingDragged ? "opacity-45 scale-[0.98]" : ""
      } select-none sm:select-text`}
      style={{
        backgroundColor: pal.bg,
        borderColor: selected ? "var(--accent)" : pal.border,
        color: pal.text,
        boxShadow: dropShadow,
      }}
    >
      {/* Bulk selection corner badge */}
      {selectionMode && (
        <div
          className="absolute -top-2 -left-2 z-10 w-6 h-6 rounded-full border-2 flex items-center justify-center shadow-sm transition-transform"
          style={{
            backgroundColor: selected ? "var(--accent)" : "var(--bg-elevated)",
            borderColor: selected ? "var(--accent)" : "var(--border-strong)",
            color: selected ? "var(--accent-fg)" : "transparent",
          }}
          aria-hidden="true"
        >
          {selected && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
        </div>
      )}

      {/* Optional Title + quiet status glyphs */}
      {(titleText || (variant === "list" && (card.pinned || card.archived))) && (
        <div className="flex items-start justify-between gap-2">
          {titleText ? (
            <h3
              className={`font-display font-semibold tracking-tight leading-snug break-words ${
                variant === "list"
                  ? "text-sm line-clamp-1"
                  : "text-[14px] line-clamp-2"
              }`}
            >
              {titleText}
            </h3>
          ) : (
            <span />
          )}
          {variant === "list" && (card.pinned || card.archived) && (
            <span className="inline-flex items-center gap-1 opacity-55 shrink-0 pt-0.5">
              {card.pinned && <Pin className="w-3 h-3" />}
              {card.archived && <Archive className="w-3 h-3" />}
            </span>
          )}
        </div>
      )}

      {/* Body Preview */}
      {isEmpty ? (
        <p className="text-xs sm:text-sm italic opacity-55">Empty note</p>
      ) : !hasAnyChecklist ? (
        <div
          className={`text-[13px] sm:text-sm leading-relaxed whitespace-pre-wrap break-words opacity-90 ${
            variant === "list" ? "line-clamp-3" : "line-clamp-7"
          }`}
        >
          {card.content.trim()}
        </div>
      ) : (
        <div className="space-y-1">
          {visibleLines.map((line) => {
            if (line.kind === "checkbox") {
              return (
                <div
                  key={`cb-${line.lineIdx}`}
                  className="flex items-start gap-2 min-w-0"
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={line.checked}
                    aria-label={
                      line.text
                        ? `Toggle "${line.text}"`
                        : "Toggle checklist item"
                    }
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (selectionMode) {
                        onToggleSelect?.(card.id);
                        return;
                      }
                      onToggleCheckbox(card.id, line.lineIdx);
                    }}
                    className="w-4 h-4 mt-[2px] rounded-[4px] border-[1.5px] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: line.checked ? pal.text : "transparent",
                      borderColor: line.checked
                        ? pal.text
                        : `color-mix(in srgb, ${pal.text} 55%, transparent)`,
                      color: pal.bg,
                    }}
                  >
                    {line.checked && (
                      <Check className="w-2.5 h-2.5" strokeWidth={3} />
                    )}
                  </button>
                  <span
                    className={`text-[13px] sm:text-sm leading-snug break-words min-w-0 ${
                      variant === "list" ? "line-clamp-1" : "line-clamp-2"
                    } ${line.checked ? "line-through opacity-55" : ""}`}
                  >
                    {line.text || (
                      <span className="opacity-45 italic">Empty item</span>
                    )}
                  </span>
                </div>
              );
            }
            return (
              <p
                key={`pl-${line.lineIdx}`}
                className={`text-[13px] sm:text-sm leading-snug break-words opacity-90 ${
                  variant === "list" ? "line-clamp-1" : "line-clamp-2"
                }`}
              >
                {line.text}
              </p>
            );
          })}

          {hiddenItemCount > 0 && (
            <p className="text-[11px] font-medium opacity-60 pt-0.5 font-mono tabular-nums">
              +{hiddenItemCount} more {hiddenItemCount === 1 ? "item" : "items"}
            </p>
          )}
        </div>
      )}

      {/* Subtle Label Chips capped to 2 */}
      {visibleLabels.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {visibleLabels.map((lbl) => (
            <span
              key={lbl}
              className="inline-flex items-center max-w-[140px] truncate px-2 py-0.5 rounded-md text-[11px] font-medium"
              style={{
                backgroundColor: isDark
                  ? "rgba(255,255,255,0.09)"
                  : "rgba(0,0,0,0.06)",
                color: pal.text,
              }}
            >
              {lbl}
            </span>
          ))}
          {overflowLabelCount > 0 && (
            <span className="text-[11px] font-mono tabular-nums opacity-65 px-1">
              +{overflowLabelCount}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
