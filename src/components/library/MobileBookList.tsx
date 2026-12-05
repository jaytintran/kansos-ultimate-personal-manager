import {
  AlertTriangle,
  Check,
  Cloud,
  CloudDownload,
  GripVertical,
  Info,
  Link2,
  Loader2,
  MoreHorizontal,
  Pencil,
  Star,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LibraryPointerDropTarget } from "../../hooks/useLibraryBookDrag";
import type {
  BookRecord,
  CardDetailOptions,
  CategoryRecord,
} from "../../types/library";
import { BookCover } from "./BookCover";

interface MobileBookListProps {
  books: BookRecord[];
  categories: CategoryRecord[];
  cardDetails: CardDetailOptions;
  selectedIds: Set<string>;
  isSelectionMode: boolean;
  inspectorOpen?: boolean;
  inspectedBookId?: string | null;
  isCustomSort?: boolean;
  isDraggingBooks?: boolean;
  activeDragBookIds?: Set<string>;
  activePointerDropTarget?: LibraryPointerDropTarget | null;
  onBookPointerDown?: (bookId: string, e: React.PointerEvent) => void;
  shouldSuppressClick?: () => boolean;
  onReorderBooks?: (
    draggedIds: string[],
    targetBookId: string,
    position: "before" | "after",
  ) => void;
  onOpenBook: (book: BookRecord) => void;
  onInspectBook?: (book: BookRecord) => void;
  onEditBook?: (book: BookRecord) => void;
  onToggleFavorite?: (book: BookRecord) => void;
  onQuickAction: (book: BookRecord) => void;
  onToggleSelect: (bookId: string, shiftKey: boolean) => void;
  onContextMenuBook?: (book: BookRecord, e: React.MouseEvent) => void;
  missingBookIds?: Set<string>;
  brokenAndroidBookIds?: Set<string>;
  downloadingBookIds?: Set<string>;
  canDownloadCloudBooks?: boolean;
  onRelinkBook?: (book: BookRecord) => void;
  onDownloadBook?: (book: BookRecord) => void;
}

interface MobileBookListRowProps {
  book: BookRecord;
  categoryName: string | null;
  cardDetails: CardDetailOptions;
  isSelected: boolean;
  isSelectionMode: boolean;
  isInspected: boolean;
  inspectorOpen: boolean;
  isCustomSort: boolean;
  isDragging: boolean;
  isAnyDragging: boolean;
  resolvedDropPos: "before" | "after" | null;
  isMissing: boolean;
  isBrokenAndroid: boolean;
  isDownloading: boolean;
  canDownloadCloudBooks: boolean;
  canGripReorder: boolean;
  registerRowRef: (bookId: string, el: HTMLDivElement | null) => void;
  onBookPointerDown?: (bookId: string, e: React.PointerEvent) => void;
  shouldSuppressClick?: () => boolean;
  onOpenBook: (book: BookRecord) => void;
  onInspectBook?: (book: BookRecord) => void;
  onEditBook?: (book: BookRecord) => void;
  onToggleFavorite?: (book: BookRecord) => void;
  onQuickAction: (book: BookRecord) => void;
  onToggleSelect: (bookId: string, shiftKey: boolean) => void;
  onContextMenuBook?: (book: BookRecord, e: React.MouseEvent) => void;
  onRelinkBook?: (book: BookRecord) => void;
  onDownloadBook?: (book: BookRecord) => void;
  onGripPointerDown: (bookId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onGripPointerMove: (bookId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onGripPointerUp: (bookId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onGripPointerCancel: () => void;
  isGripDraggingActive: () => boolean;
}

const MobileBookListRow = React.memo<MobileBookListRowProps>(
  ({
    book,
    categoryName,
    cardDetails,
    isSelected,
    isSelectionMode,
    isInspected,
    inspectorOpen,
    isCustomSort,
    isDragging,
    isAnyDragging,
    resolvedDropPos,
    isMissing,
    isBrokenAndroid,
    isDownloading,
    canDownloadCloudBooks,
    canGripReorder,
    registerRowRef,
    onBookPointerDown,
    shouldSuppressClick,
    onOpenBook,
    onInspectBook,
    onEditBook,
    onToggleFavorite,
    onQuickAction,
    onToggleSelect,
    onContextMenuBook,
    onRelinkBook,
    onDownloadBook,
    onGripPointerDown,
    onGripPointerMove,
    onGripPointerUp,
    onGripPointerCancel,
    isGripDraggingActive,
  }) => {
    const progressLabel =
      book.status === "finished"
        ? "Finished"
        : book.progress > 0
          ? `${book.progress}%`
          : "Unread";

    const rowStyle: React.CSSProperties = {
      contentVisibility: "auto",
      containIntrinsicSize: "auto 84px",
      ...(resolvedDropPos
        ? {
            boxShadow:
              resolvedDropPos === "before"
                ? "inset 0 2px 0 var(--accent)"
                : "inset 0 -2px 0 var(--accent)",
          }
        : {}),
    };

    return (
      <div
        ref={(el) => registerRowRef(book.id, el)}
        data-library-reorder-id={isCustomSort ? book.id : undefined}
        data-library-reorder-axis={isCustomSort ? "y" : undefined}
        onPointerDown={(e) => onBookPointerDown?.(book.id, e)}
        onContextMenu={(e) => {
          if (!onContextMenuBook) return;
          e.preventDefault();
          onContextMenuBook(book, e);
        }}
        onClick={(e) => {
          if (isGripDraggingActive() || shouldSuppressClick?.()) return;
          if (isSelectionMode || e.shiftKey || e.metaKey || e.ctrlKey) {
            onToggleSelect(book.id, e.shiftKey);
            return;
          }
          const isDesktopInspector =
            inspectorOpen &&
            onInspectBook &&
            typeof window !== "undefined" &&
            window.innerWidth >= 1280;
          if (isDesktopInspector) {
            onInspectBook(book);
          } else {
            onOpenBook(book);
          }
        }}
        onDoubleClick={() => {
          if (!isGripDraggingActive() && !shouldSuppressClick?.()) {
            onOpenBook(book);
          }
        }}
        style={rowStyle}
        className={`group flex items-center gap-3 px-4 py-3 min-h-[76px] ${
          isAnyDragging ? "" : "transition-colors"
        } hover:bg-[var(--bg-surface-hover)]/65 active:bg-[var(--bg-surface-hover)] cursor-pointer ${
          isDragging
            ? "opacity-65 bg-[var(--accent-soft)]"
            : isSelected || isInspected
              ? "bg-[var(--bg-accent-subtle)]/60"
              : ""
        }`}
      >
        {/* Touch/Pointer Drag Handle when Custom Order is active */}
        {canGripReorder && (
          <div
            role="button"
            tabIndex={0}
            data-no-book-drag="true"
            aria-label={`Reorder ${book.title}`}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => onGripPointerDown(book.id, e)}
            onPointerMove={(e) => onGripPointerMove(book.id, e)}
            onPointerUp={(e) => onGripPointerUp(book.id, e)}
            onPointerCancel={onGripPointerCancel}
            className="touch-none select-none min-w-[36px] min-h-[44px] -ml-2 flex items-center justify-center rounded-lg text-[var(--text-muted)] active:text-[var(--accent)] cursor-grab active:cursor-grabbing shrink-0"
          >
            <GripVertical className="w-4 h-4" />
          </div>
        )}

        {/* Selection Checkbox (visible when in selection mode) */}
        {isSelectionMode && (
          <button
            type="button"
            data-no-book-drag="true"
            aria-label={
              isSelected ? `Deselect ${book.title}` : `Select ${book.title}`
            }
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(book.id, false);
            }}
            className={`w-6 h-6 rounded flex items-center justify-center border shrink-0 cursor-pointer ${
              isAnyDragging ? "" : "transition-colors"
            } ${
              isSelected
                ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]"
                : "bg-[var(--bg-elevated)] border-[var(--border-strong)] text-transparent"
            }`}
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        )}

        {/* 3:4 Cover Thumbnail */}
        <div className="w-11 shrink-0 relative">
          <BookCover
            title={book.title}
            author={book.author}
            format={book.format}
            coverDataUrl={book.coverDataUrl}
            paletteIndex={book.coverPaletteIndex}
            coverStyle={book.coverStyle}
            size="sm"
          />
        </div>

        {/* Book Details & Clean Unboxed Metadata */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-1.5">
            <h3 className="font-sans text-sm font-medium leading-snug text-[var(--text-primary)] line-clamp-2 flex-1">
              {book.title}
            </h3>
            {book.isFavorite && (
              <Star className="w-3.5 h-3.5 fill-[var(--accent)] text-[var(--accent)] shrink-0 mt-0.5" />
            )}
          </div>

          {cardDetails.subtitle && book.subtitle?.trim() && (
            <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
              {book.subtitle}
            </p>
          )}

          {cardDetails.author && (
            <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
              {book.author}
            </p>
          )}

          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] truncate">
            {cardDetails.format && (
              <span className="font-mono-tabular uppercase shrink-0">
                {book.format}
              </span>
            )}
            {cardDetails.format && cardDetails.progress && (
              <span aria-hidden="true">·</span>
            )}
            {cardDetails.progress && (
              <span className="font-mono-tabular shrink-0">
                {progressLabel}
              </span>
            )}
            {cardDetails.category && categoryName && (
              <>
                {(cardDetails.format || cardDetails.progress) && (
                  <span aria-hidden="true">·</span>
                )}
                <span className="truncate">{categoryName}</span>
              </>
            )}
          </div>

          {cardDetails.tags && book.tags.length > 0 && (
            <p className="mt-1 text-[11px] text-[var(--text-muted)] truncate">
              {book.tags.slice(0, 4).join(" · ")}
              {book.tags.length > 4 ? ` +${book.tags.length - 4}` : ""}
            </p>
          )}

          {cardDetails.progress && book.progress > 0 && (
            <div className="mt-1.5 h-1 w-full max-w-[140px] rounded-full bg-[var(--border-subtle)] overflow-hidden">
              <div
                className="h-full bg-[var(--accent)]"
                style={{
                  width: `${Math.min(100, Math.max(4, book.progress))}%`,
                }}
              />
            </div>
          )}

          {isMissing &&
            (isBrokenAndroid ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-no-book-drag="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRelinkBook?.(book);
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[28px] text-[11px] font-medium text-[var(--warning)] hover:text-[var(--accent)] cursor-pointer"
                >
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>Missing</span>
                  <span aria-hidden="true">·</span>
                  <Link2 className="w-3 h-3 shrink-0" />
                  <span>Tap to Relink</span>
                </button>
                {canDownloadCloudBooks && onDownloadBook && (
                  <button
                    type="button"
                    data-no-book-drag="true"
                    disabled={isDownloading}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDownloadBook(book);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[28px] text-[11px] font-medium text-[var(--accent)] disabled:opacity-60 cursor-pointer"
                  >
                    {isDownloading ? (
                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                    ) : (
                      <CloudDownload className="w-3 h-3 shrink-0" />
                    )}
                    <span>{isDownloading ? "Downloading…" : "Download"}</span>
                  </button>
                )}
              </div>
            ) : canDownloadCloudBooks && onDownloadBook ? (
              <button
                type="button"
                data-no-book-drag="true"
                disabled={isDownloading}
                onClick={(e) => {
                  e.stopPropagation();
                  onDownloadBook(book);
                }}
                className="mt-1.5 inline-flex items-center gap-1.5 min-h-[28px] text-[11px] font-medium text-[var(--accent)] disabled:opacity-60 cursor-pointer"
              >
                {isDownloading ? (
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                ) : (
                  <CloudDownload className="w-3 h-3 shrink-0" />
                )}
                <span>
                  {isDownloading ? "Downloading…" : "Cloud · Tap to Download"}
                </span>
              </button>
            ) : (
              <span className="mt-1.5 inline-flex items-center gap-1.5 min-h-[28px] text-[11px] font-medium text-[var(--text-muted)]">
                <Cloud className="w-3 h-3 shrink-0" />
                <span>Cloud Only</span>
              </span>
            ))}
        </div>

        {/* Desktop Hover / Inline Row Actions (lg+) */}
        <div
          data-no-book-drag="true"
          onClick={(e) => e.stopPropagation()}
          className="hidden lg:flex items-center gap-1 shrink-0"
        >
          {onToggleFavorite && (
            <button
              type="button"
              title={book.isFavorite ? "Unfavorite" : "Favorite"}
              aria-label={`Toggle favorite for ${book.title}`}
              onClick={() => onToggleFavorite(book)}
              className={`p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-canvas)] cursor-pointer transition-opacity ${
                book.isFavorite
                  ? "opacity-100"
                  : "opacity-0 group-hover:opacity-100 focus:opacity-100"
              }`}
            >
              <Star
                className={`w-4 h-4 ${
                  book.isFavorite
                    ? "fill-[var(--accent)] text-[var(--accent)]"
                    : ""
                }`}
              />
            </button>
          )}
          {onInspectBook && (
            <button
              type="button"
              title="Inspect book details"
              aria-label={`Inspect ${book.title}`}
              onClick={() => onInspectBook(book)}
              className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <Info className="w-4 h-4" />
            </button>
          )}
          {onEditBook && (
            <button
              type="button"
              title="Edit metadata"
              aria-label={`Edit metadata for ${book.title}`}
              onClick={() => onEditBook(book)}
              className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}
          {!isSelectionMode && (
            <button
              type="button"
              title="Select book"
              aria-label={`Select ${book.title}`}
              onClick={(e) => onToggleSelect(book.id, e.shiftKey)}
              className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-canvas)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <Check className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Always-Visible 44px Touch Quick Menu Button (<lg) */}
        {!isSelectionMode && (
          <button
            type="button"
            data-no-book-drag="true"
            aria-label={`Actions for ${book.title}`}
            onClick={(e) => {
              e.stopPropagation();
              onQuickAction(book);
            }}
            className="lg:hidden min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-lg text-[var(--text-secondary)] active:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        )}
      </div>
    );
  },
);

export const MobileBookList: React.FC<MobileBookListProps> = React.memo(
  ({
    books,
    categories,
    cardDetails,
    selectedIds,
    isSelectionMode,
    inspectorOpen = false,
    inspectedBookId = null,
    isCustomSort = false,
    isDraggingBooks = false,
    activeDragBookIds,
    activePointerDropTarget,
    onBookPointerDown,
    shouldSuppressClick,
    onReorderBooks,
    onOpenBook,
    onInspectBook,
    onEditBook,
    onToggleFavorite,
    onQuickAction,
    onToggleSelect,
    onContextMenuBook,
    missingBookIds,
    brokenAndroidBookIds,
    downloadingBookIds,
    canDownloadCloudBooks = false,
    onRelinkBook,
    onDownloadBook,
  }) => {
    const categoryNameById = useMemo(
      () => new Map(categories.map((c) => [c.id, c.name])),
      [categories],
    );
    const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [dropTarget, setDropTarget] = useState<{
      bookId: string;
      position: "before" | "after";
    } | null>(null);

    const draggingIdRef = useRef<string | null>(null);
    const dropTargetRef = useRef<{
      bookId: string;
      position: "before" | "after";
    } | null>(null);
    const gripRafRef = useRef<number | null>(null);
    const pendingGripMoveRef = useRef<{
      bookId: string;
      clientY: number;
    } | null>(null);
    const booksRef = useRef(books);
    booksRef.current = books;

    const registerRowRef = useCallback(
      (bookId: string, el: HTMLDivElement | null) => {
        if (el) rowRefs.current.set(bookId, el);
        else rowRefs.current.delete(bookId);
      },
      [],
    );

    const cancelGripRaf = useCallback(() => {
      if (gripRafRef.current !== null) {
        window.cancelAnimationFrame(gripRafRef.current);
        gripRafRef.current = null;
      }
      pendingGripMoveRef.current = null;
    }, []);

    useEffect(() => () => cancelGripRaf(), [cancelGripRaf]);

    const resolveDropTargetAtY = useCallback(
      (
        clientY: number,
        activeId: string,
      ): { bookId: string; position: "before" | "after" } | null => {
        for (const book of booksRef.current) {
          if (book.id === activeId) continue;
          const el = rowRefs.current.get(book.id);
          if (!el) continue;
          const rect = el.getBoundingClientRect();
          if (clientY >= rect.top && clientY <= rect.bottom) {
            return {
              bookId: book.id,
              position:
                clientY < rect.top + rect.height / 2 ? "before" : "after",
            };
          }
        }
        return null;
      },
      [],
    );

    const commitDropTarget = useCallback(
      (next: { bookId: string; position: "before" | "after" } | null) => {
        const curr = dropTargetRef.current;
        if (
          curr?.bookId === next?.bookId &&
          curr?.position === next?.position
        ) {
          return;
        }
        dropTargetRef.current = next;
        setDropTarget(next);
      },
      [],
    );

    const resetPointerDrag = useCallback(() => {
      cancelGripRaf();
      draggingIdRef.current = null;
      dropTargetRef.current = null;
      setDraggingId(null);
      setDropTarget(null);
    }, [cancelGripRaf]);

    const handleGripPointerDown = useCallback(
      (bookId: string, e: React.PointerEvent<HTMLDivElement>) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        cancelGripRaf();
        draggingIdRef.current = bookId;
        dropTargetRef.current = null;
        setDraggingId(bookId);
        setDropTarget(null);
      },
      [cancelGripRaf],
    );

    const handleGripPointerMove = useCallback(
      (bookId: string, e: React.PointerEvent<HTMLDivElement>) => {
        if (draggingIdRef.current !== bookId) return;
        pendingGripMoveRef.current = { bookId, clientY: e.clientY };
        if (gripRafRef.current !== null) return;
        gripRafRef.current = window.requestAnimationFrame(() => {
          gripRafRef.current = null;
          const pending = pendingGripMoveRef.current;
          pendingGripMoveRef.current = null;
          if (!pending || draggingIdRef.current !== pending.bookId) return;
          const next = resolveDropTargetAtY(pending.clientY, pending.bookId);
          commitDropTarget(next);
        });
      },
      [resolveDropTargetAtY, commitDropTarget],
    );

    const handleGripPointerUp = useCallback(
      (bookId: string, e: React.PointerEvent<HTMLDivElement>) => {
        e.stopPropagation();
        cancelGripRaf();
        if (draggingIdRef.current === bookId && onReorderBooks) {
          const finalTarget =
            resolveDropTargetAtY(e.clientY, bookId) ?? dropTargetRef.current;
          if (finalTarget && finalTarget.bookId !== bookId) {
            onReorderBooks(
              [bookId],
              finalTarget.bookId,
              finalTarget.position,
            );
          }
        }
        resetPointerDrag();
      },
      [cancelGripRaf, onReorderBooks, resolveDropTargetAtY, resetPointerDrag],
    );

    const isGripDraggingActive = useCallback(
      () => draggingIdRef.current !== null,
      [],
    );

    const canGripReorder = Boolean(
      isCustomSort && !isSelectionMode && onReorderBooks,
    );
    const isAnyDragging = isDraggingBooks || draggingId !== null;

    return (
      <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)] bg-[var(--bg-surface)] -mx-4 sm:mx-0 sm:rounded-lg sm:border">
        {books.map((book) => {
          const isSelected = selectedIds.has(book.id);
          const isInspected = inspectorOpen && inspectedBookId === book.id;
          const isDragging =
            draggingId === book.id || Boolean(activeDragBookIds?.has(book.id));
          const pointerReorderTarget =
            activePointerDropTarget?.kind === "book-reorder" &&
            activePointerDropTarget.bookId === book.id
              ? activePointerDropTarget
              : null;
          const resolvedDropPos =
            dropTarget?.bookId === book.id
              ? dropTarget.position
              : (pointerReorderTarget?.position ?? null);
          const categoryName = book.categoryId
            ? (categoryNameById.get(book.categoryId) ?? null)
            : null;

          return (
            <MobileBookListRow
              key={book.id}
              book={book}
              categoryName={categoryName}
              cardDetails={cardDetails}
              isSelected={isSelected}
              isSelectionMode={isSelectionMode}
              isInspected={isInspected}
              inspectorOpen={inspectorOpen}
              isCustomSort={isCustomSort}
              isDragging={isDragging}
              isAnyDragging={isAnyDragging}
              resolvedDropPos={resolvedDropPos}
              isMissing={Boolean(missingBookIds?.has(book.id))}
              isBrokenAndroid={Boolean(brokenAndroidBookIds?.has(book.id))}
              isDownloading={Boolean(downloadingBookIds?.has(book.id))}
              canDownloadCloudBooks={canDownloadCloudBooks}
              canGripReorder={canGripReorder}
              registerRowRef={registerRowRef}
              onBookPointerDown={onBookPointerDown}
              shouldSuppressClick={shouldSuppressClick}
              onOpenBook={onOpenBook}
              onInspectBook={onInspectBook}
              onEditBook={onEditBook}
              onToggleFavorite={onToggleFavorite}
              onQuickAction={onQuickAction}
              onToggleSelect={onToggleSelect}
              onContextMenuBook={onContextMenuBook}
              onRelinkBook={onRelinkBook}
              onDownloadBook={onDownloadBook}
              onGripPointerDown={handleGripPointerDown}
              onGripPointerMove={handleGripPointerMove}
              onGripPointerUp={handleGripPointerUp}
              onGripPointerCancel={resetPointerDrag}
              isGripDraggingActive={isGripDraggingActive}
            />
          );
        })}
      </div>
    );
  },
);
