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
  X,
} from "lucide-react";
import React, { useCallback, useMemo } from "react";
import type { LibraryPointerDropTarget } from "../../hooks/useLibraryBookDrag";
import type {
  BookRecord,
  CardDetailOptions,
  CategoryRecord,
  CoverSize,
} from "../../types/library";
import { BookCover } from "./BookCover";

interface BookGridProps {
  books: BookRecord[];
  categories: CategoryRecord[];
  selectedIds: Set<string>;
  isSelectionMode: boolean;
  coverSize: CoverSize;
  cardDetails: CardDetailOptions;
  inspectorOpen: boolean;
  inspectedBookId: string | null;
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
  onInspectBook: (book: BookRecord) => void;
  onEditBook: (book: BookRecord) => void;
  onToggleFavorite: (book: BookRecord) => void;
  onToggleSelect: (bookId: string, shiftKey: boolean) => void;
  onRemoveFromFolder?: (book: BookRecord) => void;
  onQuickAction?: (book: BookRecord) => void;
  onContextMenuBook?: (book: BookRecord, e: React.MouseEvent) => void;
  missingBookIds?: Set<string>;
  brokenAndroidBookIds?: Set<string>;
  downloadingBookIds?: Set<string>;
  canDownloadCloudBooks?: boolean;
  onRelinkBook?: (book: BookRecord) => void;
  onDownloadBook?: (book: BookRecord) => void;
}

const GRID_COLUMNS_BY_SIZE: Record<CoverSize, string> = {
  compact:
    "grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-x-2.5 sm:gap-x-4 gap-y-5 sm:gap-y-7",
  standard:
    "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-x-3.5 sm:gap-x-6 gap-y-6 sm:gap-y-9",
  large:
    "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-x-5 sm:gap-x-7 gap-y-7 sm:gap-y-10",
};

interface BookGridCardProps {
  book: BookRecord;
  categoryName: string | null;
  isSelected: boolean;
  isSelectionMode: boolean;
  isInspected: boolean;
  isBeingDragged: boolean;
  reorderPosition: "before" | "after" | null;
  isDraggingBooks: boolean;
  coverSize: CoverSize;
  cardDetails: CardDetailOptions;
  isCustomSort: boolean;
  isMissing: boolean;
  isBrokenAndroid: boolean;
  isDownloading: boolean;
  canDownloadCloudBooks: boolean;
  onPrimaryClick: (book: BookRecord, e: React.MouseEvent) => void;
  onBookPointerDown?: (bookId: string, e: React.PointerEvent) => void;
  shouldSuppressClick?: () => boolean;
  onOpenBook: (book: BookRecord) => void;
  onInspectBook: (book: BookRecord) => void;
  onEditBook: (book: BookRecord) => void;
  onToggleFavorite: (book: BookRecord) => void;
  onToggleSelect: (bookId: string, shiftKey: boolean) => void;
  onRemoveFromFolder?: (book: BookRecord) => void;
  onQuickAction?: (book: BookRecord) => void;
  onContextMenuBook?: (book: BookRecord, e: React.MouseEvent) => void;
  onRelinkBook?: (book: BookRecord) => void;
  onDownloadBook?: (book: BookRecord) => void;
}

const BookGridCard = React.memo<BookGridCardProps>(
  ({
    book,
    categoryName,
    isSelected,
    isSelectionMode,
    isInspected,
    isBeingDragged,
    reorderPosition,
    isDraggingBooks,
    coverSize,
    cardDetails,
    isCustomSort,
    isMissing,
    isBrokenAndroid,
    isDownloading,
    canDownloadCloudBooks,
    onPrimaryClick,
    onBookPointerDown,
    shouldSuppressClick,
    onOpenBook,
    onInspectBook,
    onEditBook,
    onToggleFavorite,
    onToggleSelect,
    onRemoveFromFolder,
    onQuickAction,
    onContextMenuBook,
    onRelinkBook,
    onDownloadBook,
  }) => {
    const isDropTarget = reorderPosition !== null;
    const metaParts: React.ReactNode[] = [];
    if (cardDetails.format) {
      metaParts.push(
        <span key="format" className="font-mono-tabular uppercase shrink-0">
          {book.format}
        </span>,
      );
    }
    if (cardDetails.category && categoryName) {
      metaParts.push(
        <span key="category" className="truncate">
          {categoryName}
        </span>,
      );
    }
    if (cardDetails.progress) {
      metaParts.push(
        <span key="progress" className="font-mono-tabular shrink-0">
          {book.status === "finished"
            ? "Done"
            : book.progress > 0
              ? `${book.progress}%`
              : "Unread"}
        </span>,
      );
    }

    const intrinsicHeight =
      coverSize === "compact"
        ? "auto 250px"
        : coverSize === "large"
          ? "auto 380px"
          : "auto 310px";

    return (
      <article
        data-library-reorder-id={isCustomSort ? book.id : undefined}
        data-library-reorder-axis={isCustomSort ? "x" : undefined}
        onPointerDown={(e) => onBookPointerDown?.(book.id, e)}
        onContextMenu={(e) => {
          if (!onContextMenuBook) return;
          e.preventDefault();
          onContextMenuBook(book, e);
        }}
        style={{
          contentVisibility: "auto",
          containIntrinsicSize: intrinsicHeight,
        }}
        className={`group relative flex flex-col min-w-0 ${
          isDraggingBooks ? "" : "transition-all duration-150"
        } ${isCustomSort ? "cursor-grab active:cursor-grabbing" : ""} ${
          isBeingDragged ? "opacity-45 scale-[0.98]" : ""
        }`}
      >
        {/* Insertion line indicator when reordering (kept inside bounds for content-visibility containment) */}
        {isDropTarget && reorderPosition && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-0.5 bottom-10 w-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
              reorderPosition === "before" ? "left-0.5" : "right-0.5"
            }`}
          />
        )}

        {/* 3:4 Cover Container */}
        <div
          onClick={(e) => onPrimaryClick(book, e)}
          onDoubleClick={() => {
            if (!shouldSuppressClick?.()) onOpenBook(book);
          }}
          className={`relative cursor-pointer rounded-[5px] ${
            isDraggingBooks
              ? ""
              : "transition-transform duration-150 ease-out group-hover:-translate-y-0.5"
          } ${
            isSelected
              ? "ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-canvas)]"
              : isDropTarget
                ? "ring-1 ring-[var(--accent)]/60 ring-offset-2 ring-offset-[var(--bg-canvas)]"
                : isInspected
                  ? "ring-2 ring-[var(--text-primary)]/45 ring-offset-2 ring-offset-[var(--bg-canvas)]"
                  : ""
          }`}
        >
          <BookCover
            title={book.title}
            author={book.author}
            format={book.format}
            coverDataUrl={book.coverDataUrl}
            paletteIndex={book.coverPaletteIndex}
            coverStyle={book.coverStyle}
            size={coverSize === "large" ? "lg" : "md"}
          />

          {/* Subtle bottom reading progress bar */}
          {cardDetails.progress && book.progress > 0 && (
            <div
              aria-label={`Reading progress ${book.progress}%`}
              className="absolute inset-x-0 bottom-0 h-1 bg-black/30 overflow-hidden rounded-b-[4px]"
            >
              <div
                className="h-full bg-[var(--accent)]"
                style={{
                  width: `${Math.min(100, Math.max(2, book.progress))}%`,
                }}
              />
            </div>
          )}

          {/* Selection Checkbox (top-left) */}
          <button
            type="button"
            data-no-book-drag="true"
            aria-label={
              isSelected ? `Deselect ${book.title}` : `Select ${book.title}`
            }
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(book.id, e.shiftKey);
            }}
            className={`absolute top-2 left-2 w-6 h-6 rounded flex items-center justify-center border cursor-pointer ${
              isDraggingBooks ? "" : "transition-opacity"
            } ${
              isSelected
                ? "opacity-100 bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]"
                : isSelectionMode
                  ? "opacity-100 bg-[var(--bg-elevated)] border-[var(--border-strong)] text-transparent hover:border-[var(--accent)]"
                  : "opacity-0 group-hover:opacity-100 focus:opacity-100 bg-[var(--bg-elevated)] border-[var(--border-strong)] text-transparent hover:border-[var(--accent)]"
            }`}
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>

          {/* Desktop Hover Quick Actions (top-right, lg+ only) */}
          <div
            data-no-book-drag="true"
            className={`hidden lg:flex absolute top-2 right-2 items-center gap-1 ${
              isDraggingBooks ? "" : "transition-opacity"
            } ${
              book.isFavorite
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
            }`}
          >
            <button
              type="button"
              title={book.isFavorite ? "Remove favorite" : "Mark as favorite"}
              aria-label={
                book.isFavorite
                  ? `Unfavorite ${book.title}`
                  : `Favorite ${book.title}`
              }
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(book);
              }}
              className="w-7 h-7 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
            >
              <Star
                className={`w-3.5 h-3.5 ${
                  book.isFavorite
                    ? "fill-[var(--accent)] text-[var(--accent)]"
                    : ""
                }`}
              />
            </button>
            <button
              type="button"
              title="Inspect book details"
              aria-label={`Inspect ${book.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onInspectBook(book);
              }}
              className="w-7 h-7 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <Info className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Edit metadata"
              aria-label={`Edit metadata for ${book.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onEditBook(book);
              }}
              className="w-7 h-7 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            {onRemoveFromFolder && (
              <button
                type="button"
                title="Remove from folder"
                aria-label={`Remove ${book.title} from folder`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveFromFolder(book);
                }}
                className="w-7 h-7 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Mobile Always-Accessible Quick Action Button (<lg, 44px hitbox) */}
          {onQuickAction && !isSelectionMode && (
            <button
              type="button"
              data-no-book-drag="true"
              aria-label={`More actions for ${book.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onQuickAction(book);
              }}
              className="lg:hidden absolute top-0 right-0 w-10 h-10 sm:w-11 sm:h-11 flex items-start justify-end p-1 sm:p-1.5 cursor-pointer"
            >
              <span
                className={`rounded-md flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] shadow-xs ${
                  coverSize === "compact" ? "w-6 h-6 sm:w-7 sm:h-7" : "w-7 h-7"
                }`}
              >
                <MoreHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
            </button>
          )}

          {/* Subtle Reorder Grip Badge on Desktop hover in Custom Order mode */}
          {isCustomSort && (
            <span
              aria-hidden="true"
              title="Drag to reorder"
              className="hidden lg:flex absolute bottom-2.5 left-2 w-6 h-6 rounded items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
            >
              <GripVertical className="w-3.5 h-3.5" />
            </span>
          )}

          {/* Subtle Favorite Badge on Mobile Cover when favorited */}
          {book.isFavorite && !isSelectionMode && (
            <span
              aria-hidden="true"
              className="lg:hidden absolute top-1.5 left-1.5 w-6 h-6 rounded-md flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
            >
              <Star className="w-3 h-3 fill-[var(--accent)] text-[var(--accent)]" />
            </span>
          )}

          {/* Cloud-Only Indicator Badge on Cover */}
          {isMissing && !isBrokenAndroid && (
            <span
              title="Stored in Cloud (not downloaded to this device)"
              aria-label="Cloud-only book"
              className="absolute bottom-2 right-2 w-6 h-6 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent)] shadow-xs pointer-events-none"
            >
              <Cloud className="w-3.5 h-3.5" />
            </span>
          )}
        </div>

        {/* Clean Unboxed Metadata */}
        <div
          className={
            coverSize === "compact" ? "mt-1.5 sm:mt-2 min-w-0" : "mt-2.5 min-w-0"
          }
        >
          <button
            type="button"
            onClick={(e) => onPrimaryClick(book, e)}
            onDoubleClick={() => {
              if (!shouldSuppressClick?.()) onOpenBook(book);
            }}
            className={`text-left w-full font-sans font-medium leading-snug text-[var(--text-primary)] hover:text-[var(--accent)] line-clamp-2 cursor-pointer ${
              isDraggingBooks ? "" : "transition-colors"
            } ${coverSize === "compact" ? "text-xs sm:text-sm" : "text-sm"}`}
          >
            {book.title}
          </button>

          {cardDetails.subtitle && book.subtitle?.trim() && (
            <p
              className="mt-0.5 text-xs text-[var(--text-secondary)] line-clamp-1"
              title={book.subtitle}
            >
              {book.subtitle}
            </p>
          )}

          {cardDetails.author && (
            <p className="mt-1 text-xs text-[var(--text-secondary)] truncate">
              {book.author}
            </p>
          )}

          {metaParts.length > 0 && (
            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] truncate">
              {metaParts.map((part, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  {part}
                </React.Fragment>
              ))}
            </div>
          )}

          {cardDetails.tags && book.tags.length > 0 && (
            <p
              className="mt-1 text-[11px] text-[var(--text-muted)] truncate"
              title={book.tags.join(", ")}
            >
              {book.tags.slice(0, 3).join(" · ")}
              {book.tags.length > 3 ? ` +${book.tags.length - 3}` : ""}
            </p>
          )}

          {isMissing &&
            (isBrokenAndroid ? (
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-no-book-drag="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRelinkBook?.(book);
                  }}
                  title="Linked file is missing on this device — tap to relink"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--warning)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                >
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>Missing</span>
                  <span aria-hidden="true">·</span>
                  <Link2 className="w-3 h-3 shrink-0" />
                  <span>Relink</span>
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
                    title="Download book file from Cloudflare R2"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline disabled:opacity-60 cursor-pointer"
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
            ) : (
              <div className="mt-1 flex items-center gap-1.5">
                {canDownloadCloudBooks && onDownloadBook ? (
                  <button
                    type="button"
                    data-no-book-drag="true"
                    disabled={isDownloading}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDownloadBook(book);
                    }}
                    title="Download this book from Cloudflare R2 to read offline"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline disabled:opacity-60 cursor-pointer"
                  >
                    {isDownloading ? (
                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                    ) : (
                      <CloudDownload className="w-3 h-3 shrink-0" />
                    )}
                    <span>
                      {isDownloading ? "Downloading…" : "Cloud · Download"}
                    </span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                    <Cloud className="w-3 h-3 shrink-0" />
                    <span>Cloud Only</span>
                  </span>
                )}
              </div>
            ))}
        </div>
      </article>
    );
  },
);

export const BookGrid: React.FC<BookGridProps> = React.memo(
  ({
    books,
    categories,
    selectedIds,
    isSelectionMode,
    coverSize,
    cardDetails,
    inspectorOpen,
    inspectedBookId,
    isCustomSort = false,
    isDraggingBooks = false,
    activeDragBookIds,
    activePointerDropTarget,
    onBookPointerDown,
    shouldSuppressClick,
    onOpenBook,
    onInspectBook,
    onEditBook,
    onToggleFavorite,
    onToggleSelect,
    onRemoveFromFolder,
    onQuickAction,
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

    const handleCardPrimaryClick = useCallback(
      (book: BookRecord, e: React.MouseEvent) => {
        if (shouldSuppressClick?.()) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (isSelectionMode || e.shiftKey || e.metaKey || e.ctrlKey) {
          e.preventDefault();
          onToggleSelect(book.id, e.shiftKey);
          return;
        }
        const isDesktopInspector =
          inspectorOpen &&
          typeof window !== "undefined" &&
          window.innerWidth >= 1280;
        if (isDesktopInspector) {
          onInspectBook(book);
        } else {
          onOpenBook(book);
        }
      },
      [
        shouldSuppressClick,
        isSelectionMode,
        onToggleSelect,
        inspectorOpen,
        onInspectBook,
        onOpenBook,
      ],
    );

    return (
      <div className={`grid ${GRID_COLUMNS_BY_SIZE[coverSize]}`}>
        {books.map((book) => {
          const isSelected = selectedIds.has(book.id);
          const isInspected = inspectorOpen && inspectedBookId === book.id;
          const categoryName = book.categoryId
            ? (categoryNameById.get(book.categoryId) ?? null)
            : null;
          const isBeingDragged = Boolean(activeDragBookIds?.has(book.id));
          const reorderPosition =
            activePointerDropTarget?.kind === "book-reorder" &&
            activePointerDropTarget.bookId === book.id
              ? activePointerDropTarget.position
              : null;

          return (
            <BookGridCard
              key={book.id}
              book={book}
              categoryName={categoryName}
              isSelected={isSelected}
              isSelectionMode={isSelectionMode}
              isInspected={isInspected}
              isBeingDragged={isBeingDragged}
              reorderPosition={reorderPosition}
              isDraggingBooks={isDraggingBooks}
              coverSize={coverSize}
              cardDetails={cardDetails}
              isCustomSort={isCustomSort}
              isMissing={Boolean(missingBookIds?.has(book.id))}
              isBrokenAndroid={Boolean(brokenAndroidBookIds?.has(book.id))}
              isDownloading={Boolean(downloadingBookIds?.has(book.id))}
              canDownloadCloudBooks={canDownloadCloudBooks}
              onPrimaryClick={handleCardPrimaryClick}
              onBookPointerDown={onBookPointerDown}
              shouldSuppressClick={shouldSuppressClick}
              onOpenBook={onOpenBook}
              onInspectBook={onInspectBook}
              onEditBook={onEditBook}
              onToggleFavorite={onToggleFavorite}
              onToggleSelect={onToggleSelect}
              onRemoveFromFolder={onRemoveFromFolder}
              onQuickAction={onQuickAction}
              onContextMenuBook={onContextMenuBook}
              onRelinkBook={onRelinkBook}
              onDownloadBook={onDownloadBook}
            />
          );
        })}
      </div>
    );
  },
);
