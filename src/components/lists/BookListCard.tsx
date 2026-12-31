import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FileText,
  MoreHorizontal,
} from "lucide-react";
import { COVER_PALETTES } from "../../lib/formatters";
import type { BookRecord } from "../../types/library";
import { isReferenceList } from "../../lib/listSpaceUtils";
import { formatCompactDayHeading } from "../../utils/date";
import { normalizeExternalUrl } from "../../utils/listBookLinks";
import { useListItemCover } from "../../utils/listItemCovers";
import { BookCover } from "../library/BookCover";
import {
  DEFAULT_LISTS_ITEM_VISIBILITY,
  useTouchLongPress,
  type CommonItemHandlersProps,
} from "./ListItemVisuals";

export interface BookListCardProps extends CommonItemHandlersProps {
  linkedBook?: BookRecord | null;
}

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return url;
  }
}

export const BookListCard: React.FC<BookListCardProps> = ({
  item,
  itemList,
  todayKey,
  isCustomSort,
  isDragging,
  isDropTarget,
  dropPosition,
  isSelectedForEdit,
  isSearchHighlighted = false,
  isChecked,
  selectionActive,
  visibility = DEFAULT_LISTS_ITEM_VISIBILITY,
  truncateTitles = true,
  snippet,
  linkedNotesCount = 0,
  bookLink,
  linkedBook = null,
  statusMeta,
  isStatusMenuOpen = false,
  renderStatusButton,
  dragHandle,
  dragBindings,
  onOpenInspector,
  onOpenTab,
  onToggleSelection,
  onOpenContextMenu,
  onOpenMobileActionSheet,
  onJumpToBook,
  onCopyUrl,
}) => {
  const isResourceItem = isReferenceList(itemList);
  const { src: itemCoverSrc } = useListItemCover(item, {
    disabled: Boolean(linkedBook),
  });
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const validUrl = item.url ? normalizeExternalUrl(item.url) : null;
  const urlMode = visibility.urlDisplay ?? "domain";
  const isDone = !isResourceItem && item.status === "done";
  const isDropped = !isResourceItem && item.status === "dropped";

  const authorText = useMemo(() => {
    const raw = item.provider?.trim() || linkedBook?.author?.trim() || "";
    return raw;
  }, [item.provider, linkedBook?.author]);

  const paletteIndex = useMemo(() => {
    if (linkedBook) return linkedBook.coverPaletteIndex;
    return hashString(item.title || item.id);
  }, [linkedBook, item.title, item.id]);

  const fallbackPalette =
    COVER_PALETTES[Math.abs(paletteIndex) % COVER_PALETTES.length];

  const showCoverImage =
    !linkedBook && Boolean(itemCoverSrc && failedSrc !== itemCoverSrc);

  const dueKey = item.scheduledAt ? item.scheduledAt.slice(0, 10) : "";
  const isOverdue =
    Boolean(dueKey) &&
    dueKey < todayKey &&
    !isResourceItem &&
    item.status !== "done" &&
    item.status !== "dropped";
  const dueLabel = dueKey ? formatCompactDayHeading(dueKey) : null;
  const createdKey = item.createdAt ? item.createdAt.slice(0, 10) : "";
  const createdLabel = createdKey ? formatCompactDayHeading(createdKey) : null;

  const longPress = useTouchLongPress(
    (x: number, y: number) => {
      if (onOpenMobileActionSheet) {
        onOpenMobileActionSheet(item);
        return;
      }
      onOpenContextMenu({
        clientX: x,
        clientY: y,
        preventDefault: () => {},
        stopPropagation: () => {},
      } as React.MouseEvent);
    },
    isDragging,
  );

  const metaParts: React.ReactNode[] = [];
  if (linkedBook?.format) {
    metaParts.push(
      <span key="format" className="font-mono uppercase shrink-0">
        {linkedBook.format}
      </span>,
    );
  }
  if (linkedBook) {
    metaParts.push(
      <span key="progress" className="font-mono tabular-nums shrink-0">
        {linkedBook.status === "finished"
          ? "Done"
          : linkedBook.progress > 0
            ? `${linkedBook.progress}%`
            : "Unread"}
      </span>,
    );
  }
  if (visibility.dueDate && dueLabel) {
    metaParts.push(
      <span
        key="due"
        className="font-mono tabular-nums shrink-0"
        style={{ color: isOverdue ? "var(--danger)" : undefined }}
      >
        {dueLabel}
      </span>,
    );
  }
  if (visibility.createdDate && createdLabel) {
    metaParts.push(
      <span key="created" className="font-mono tabular-nums shrink-0">
        {createdLabel}
      </span>,
    );
  }
  if (visibility.linkedNotes && linkedNotesCount > 0) {
    metaParts.push(
      <span
        key="notes"
        className="inline-flex items-center gap-0.5 font-mono tabular-nums shrink-0"
      >
        <FileText className="w-2.5 h-2.5" />
        {linkedNotesCount}
      </span>,
    );
  }

  const showLibraryJump =
    urlMode !== "off" && Boolean(bookLink && linkedBook && onJumpToBook);
  const showExternalUrl =
    urlMode !== "off" && Boolean(validUrl) && !showLibraryJump;
  const showTags =
    visibility.tags && Boolean(item.tags && item.tags.length > 0);
  const showTopics =
    visibility.topics && Boolean(item.topics && item.topics.length > 0);

  const handleCardPrimaryClick = (e: React.MouseEvent) => {
    if (longPress.consumeLongPress()) return;
    if (selectionActive) {
      e.preventDefault();
      onToggleSelection();
      return;
    }
    if (e.metaKey || e.ctrlKey) {
      e.preventDefault();
      onOpenTab(true);
      return;
    }
    onOpenInspector();
  };

  return (
    <article
      data-list-item-id={item.id}
      {...(dragBindings as React.HTMLAttributes<HTMLElement>)}
      onTouchStart={longPress.onTouchStart}
      onTouchMove={longPress.onTouchMove}
      onTouchEnd={longPress.onTouchEnd}
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenContextMenu(e);
      }}
      className={`group relative flex flex-col min-w-0 transition-all duration-150 ${
        isDragging ? "opacity-45 scale-[0.98]" : ""
      } ${isDropped ? "opacity-70" : ""}`}
    >
      {/* Insertion indicator while drag-reordering */}
      {isDropTarget && dropPosition && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-0.5 bottom-10 w-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
            dropPosition === "before" ? "left-0.5" : "right-0.5"
          }`}
        />
      )}

      {/* 3:4 Portrait Book Cover */}
      <div
        onClick={handleCardPrimaryClick}
        onDoubleClick={(e) => {
          if (selectionActive) return;
          e.preventDefault();
          e.stopPropagation();
          onToggleSelection();
        }}
        className={`relative cursor-pointer rounded-[5px] transition-transform duration-150 ease-out group-hover:-translate-y-0.5 ${
          isChecked
            ? "ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-canvas)]"
            : isSearchHighlighted
              ? "ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-canvas)]"
              : isSelectedForEdit
                ? "ring-2 ring-[var(--text-primary)]/45 ring-offset-2 ring-offset-[var(--bg-canvas)]"
                : isDropTarget
                  ? "ring-1 ring-[var(--accent)]/60 ring-offset-2 ring-offset-[var(--bg-canvas)]"
                  : ""
        }`}
      >
        {linkedBook ? (
          <BookCover
            title={linkedBook.title || item.title}
            author={linkedBook.author || authorText}
            format={linkedBook.format}
            coverDataUrl={linkedBook.coverDataUrl}
            paletteIndex={linkedBook.coverPaletteIndex}
            coverStyle={linkedBook.coverStyle}
            size="md"
          />
        ) : showCoverImage && itemCoverSrc ? (
          <div className="relative overflow-hidden rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] aspect-[3/4]">
            <img
              src={itemCoverSrc}
              alt={`Cover of ${item.title}`}
              draggable={false}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setFailedSrc(itemCoverSrc)}
              className={`w-full h-full object-cover select-none ${isDone ? "opacity-75" : ""}`}
            />
          </div>
        ) : (
          <div
            className="relative overflow-hidden rounded-[4px] border border-[var(--border-subtle)] aspect-[3/4] flex flex-col justify-between p-3.5 select-none"
            style={{
              background: `linear-gradient(90deg, ${fallbackPalette.spine} 0%, ${fallbackPalette.spine} 5%, ${fallbackPalette.bg} 7%, ${fallbackPalette.bg} 100%)`,
              color: fallbackPalette.ink,
            }}
          >
            {/* Subtle book spine crease matching Library's editorial covers */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-[7%] w-px opacity-25"
              style={{ backgroundColor: fallbackPalette.ink }}
            />
            <div className="pl-2.5 flex items-center justify-between gap-2">
              <span
                className="text-[9px] font-mono uppercase tracking-[0.14em] truncate"
                style={{ color: fallbackPalette.accent }}
              >
                {itemList?.title || "Book"}
              </span>
              <BookOpen
                className="w-3 h-3 shrink-0"
                style={{ color: fallbackPalette.accent }}
              />
            </div>
            <div className="pl-2.5 space-y-1.5 min-w-0">
              <div className="font-display text-sm font-semibold leading-snug line-clamp-4">
                {item.title || "Untitled Book"}
              </div>
              {authorText && (
                <div className="text-[11px] opacity-80 truncate">
                  {authorText}
                </div>
              )}
            </div>
            <div className="pl-2.5 pt-2 border-t border-current/15 flex items-center justify-between text-[9px] font-mono uppercase tracking-[0.08em] opacity-70">
              <span>{statusMeta.chipLabel}</span>
            </div>
          </div>
        )}

        {/* Reading progress bar when linked to a Library book */}
        {linkedBook && linkedBook.progress > 0 && (
          <div
            aria-label={`Reading progress ${linkedBook.progress}%`}
            className="absolute inset-x-0 bottom-0 h-1 bg-black/30 overflow-hidden rounded-b-[4px]"
          >
            <div
              className="h-full bg-[var(--accent)]"
              style={{
                width: `${Math.min(100, Math.max(2, linkedBook.progress))}%`,
              }}
            />
          </div>
        )}

        {/* Status Icon + Selection Checkbox (top-left of cover) */}
        <div
          className={`absolute top-2 left-2 flex items-center gap-1.5 ${
            isStatusMenuOpen ? "z-30" : "z-10"
          }`}
        >
          {visibility.status && !isResourceItem && !(selectionActive || isChecked) && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-6 h-6 rounded-md flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-xs"
            >
              {renderStatusButton()}
            </div>
          )}

          {visibility.checkbox && (
            <button
              type="button"
              aria-label={isChecked ? `Deselect ${item.title}` : `Select ${item.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelection();
              }}
              className={`w-6 h-6 rounded flex items-center justify-center border cursor-pointer transition-opacity ${
                isChecked
                  ? "opacity-100 bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]"
                  : selectionActive
                    ? "opacity-100 bg-[var(--bg-elevated)] border-[var(--border-strong)] text-transparent hover:border-[var(--accent)]"
                    : "opacity-0 group-hover:opacity-100 focus:opacity-100 bg-[var(--bg-elevated)] border-[var(--border-strong)] text-transparent hover:border-[var(--accent)]"
              }`}
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          )}
        </div>

        {/* Desktop Hover Quick Actions (top-right, lg+) */}
        <div
          className="hidden lg:flex absolute top-2 right-2 items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
        >
          {showLibraryJump && bookLink && onJumpToBook && (
            <button
              type="button"
              title="Open in Library"
              aria-label={`Open ${item.title} in Library`}
              onClick={(e) => {
                e.stopPropagation();
                onJumpToBook(bookLink);
              }}
              className="w-7 h-7 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
          {visibility.moreActions && (
            <button
              type="button"
              title="More actions"
              aria-label={`More actions for ${item.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onOpenContextMenu(e);
              }}
              className="w-7 h-7 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Mobile Quick Action Button (<lg) */}
        {onOpenMobileActionSheet && !selectionActive && visibility.moreActions && (
          <button
            type="button"
            aria-label={`More actions for ${item.title}`}
            onClick={(e) => {
              e.stopPropagation();
              onOpenMobileActionSheet(item);
            }}
            className="lg:hidden absolute top-0 right-0 w-10 h-10 flex items-start justify-end p-1.5 cursor-pointer"
          >
            <span className="w-7 h-7 rounded-md flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] shadow-xs">
              <MoreHorizontal className="w-3.5 h-3.5" />
            </span>
          </button>
        )}

        {/* Reorder Grip Badge on Desktop hover in Custom Order mode */}
        {isCustomSort && visibility.dragHandle && dragHandle && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="hidden lg:flex absolute bottom-2.5 left-2 w-6 h-6 rounded items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <span className="pl-1 flex items-center justify-center">
              {dragHandle}
            </span>
          </div>
        )}
      </div>

      {/* Clean Unboxed Metadata Below Cover (mirrors Library BookGrid) */}
      <div className="mt-2.5 min-w-0 flex flex-col gap-0.5">
        <button
          type="button"
          onClick={handleCardPrimaryClick}
          onDoubleClick={(e) => {
            if (selectionActive) return;
            e.preventDefault();
            e.stopPropagation();
            onToggleSelection();
          }}
          className={`text-left w-full font-sans text-sm font-medium leading-snug text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors cursor-pointer ${
            truncateTitles ? "line-clamp-2" : "break-words"
          } ${isDone ? "opacity-65 line-through" : ""}`}
        >
          {item.title || "Untitled Book"}
        </button>

        {visibility.subtitle && authorText && (
          <p className="text-xs text-[var(--text-secondary)] truncate">
            {authorText}
          </p>
        )}

        {visibility.content && snippet && (
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)] line-clamp-1">
            {snippet}
          </p>
        )}

        {!visibility.hideGridFooter && (
          <>
            {metaParts.length > 0 && (
              <div className="mt-0.5 flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] text-[var(--text-muted)] truncate">
                {metaParts.map((part, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    {part}
                  </React.Fragment>
                ))}
              </div>
            )}

            {showTags && item.tags && item.tags.length > 0 && (
              <p
                className="mt-0.5 text-[11px] text-[var(--text-muted)] truncate"
                title={item.tags.join(", ")}
              >
                {item.tags.slice(0, 3).join(" · ")}
                {item.tags.length > 3 ? ` +${item.tags.length - 3}` : ""}
              </p>
            )}

            {showTopics && item.topics && item.topics.length > 0 && (
              <p
                className="text-[11px] text-[var(--text-muted)] truncate opacity-85"
                title={item.topics.join(", ")}
              >
                {item.topics.slice(0, 2).join(" · ")}
                {item.topics.length > 2 ? ` +${item.topics.length - 2}` : ""}
              </p>
            )}
          </>
        )}

        {showLibraryJump && bookLink && onJumpToBook && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onJumpToBook(bookLink);
            }}
            className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer self-start"
            style={{ color: "var(--accent)" }}
          >
            <BookOpen className="w-3 h-3 shrink-0" />
            <span>Open in Library</span>
          </button>
        )}

        {showExternalUrl && validUrl && (
          <div className="mt-0.5 flex items-center gap-1 min-w-0">
            <a
              href={validUrl}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-[11px] hover:underline truncate min-w-0"
              style={{ color: "var(--accent)" }}
              title={validUrl}
            >
              <ExternalLink className="w-3 h-3 shrink-0" />
              {urlMode !== "icon" && (
                <span className="truncate">
                  {urlMode === "full" ? validUrl : getHostname(validUrl)}
                </span>
              )}
            </a>
            {onCopyUrl && (
              <button
                type="button"
                aria-label="Copy URL"
                title="Copy URL"
                onClick={(e) => {
                  e.stopPropagation();
                  onCopyUrl(validUrl);
                }}
                className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-opacity"
                style={{ color: "var(--text-muted)" }}
              >
                <Copy className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
};
