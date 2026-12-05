import {
  AlertTriangle,
  Check,
  Cloud,
  CloudDownload,
  GripVertical,
  Info,
  Loader2,
  MoreHorizontal,
  Pencil,
  Star,
  X,
} from "lucide-react";
import React, { useCallback } from "react";
import type { LibraryPointerDropTarget } from "../../hooks/useLibraryBookDrag";
import type { BookRecord, CoverSize } from "../../types/library";
import { BookCover } from "./BookCover";

interface BookShelfWallProps {
  books: BookRecord[];
  selectedIds: Set<string>;
  isSelectionMode: boolean;
  coverSize: CoverSize;
  showProgressBar: boolean;
  inspectorOpen: boolean;
  inspectedBookId: string | null;
  isCustomSort?: boolean;
  isDraggingBooks?: boolean;
  activeDragBookIds?: Set<string>;
  activePointerDropTarget?: LibraryPointerDropTarget | null;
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
  missingBookIds?: Set<string>;
  brokenAndroidBookIds?: Set<string>;
  downloadingBookIds?: Set<string>;
  canDownloadCloudBooks?: boolean;
  onRelinkBook?: (book: BookRecord) => void;
  onDownloadBook?: (book: BookRecord) => void;
}

const WALL_COLUMNS_BY_SIZE: Record<CoverSize, string> = {
  compact:
    "grid-cols-4 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-8 xl:grid-cols-10 gap-2 sm:gap-2.5",
  standard:
    "grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-2.5 sm:gap-3.5",
  large:
    "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4",
};

interface BookShelfWallCardProps {
  book: BookRecord;
  isSelected: boolean;
  isSelectionMode: boolean;
  isInspected: boolean;
  isBeingDragged: boolean;
  reorderPosition: "before" | "after" | null;
  isDraggingBooks: boolean;
  coverSize: CoverSize;
  showProgressBar: boolean;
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

const BookShelfWallCard = React.memo<BookShelfWallCardProps>(
  ({
    book,
    isSelected,
    isSelectionMode,
    isInspected,
    isBeingDragged,
    reorderPosition,
    isDraggingBooks,
    coverSize,
    showProgressBar,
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
    const intrinsicHeight =
      coverSize === "compact"
        ? "auto 160px"
        : coverSize === "large"
          ? "auto 250px"
          : "auto 200px";

    return (
      <article
        title={`${book.title}${book.author ? ` — ${book.author}` : ""}`}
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
        className={`group relative min-w-0 ${
          isDraggingBooks ? "" : "transition-all duration-150"
        } ${isCustomSort ? "cursor-grab active:cursor-grabbing" : ""} ${
          isBeingDragged ? "opacity-45 scale-[0.97]" : ""
        }`}
      >
        {isDropTarget && reorderPosition && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-0.5 bottom-0.5 w-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
              reorderPosition === "before" ? "left-0.5" : "right-0.5"
            }`}
          />
        )}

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
            size={
              coverSize === "compact"
                ? "sm"
                : coverSize === "large"
                  ? "lg"
                  : "md"
            }
          />

          {/* Subtle bottom reading progress strip */}
          {showProgressBar && book.progress > 0 && (
            <div
              aria-label={`Reading progress ${book.progress}%`}
              className="absolute inset-x-0 bottom-0 h-1 bg-black/35 overflow-hidden rounded-b-[4px]"
            >
              <div
                className="h-full bg-[var(--accent)]"
                style={{
                  width: `${Math.min(100, Math.max(3, book.progress))}%`,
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
            className={`absolute top-1.5 left-1.5 w-5 h-5 sm:w-6 sm:h-6 rounded flex items-center justify-center border cursor-pointer ${
              isDraggingBooks ? "" : "transition-opacity"
            } ${
              isSelected
                ? "opacity-100 bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]"
                : isSelectionMode
                  ? "opacity-100 bg-[var(--bg-elevated)] border-[var(--border-strong)] text-transparent hover:border-[var(--accent)]"
                  : "opacity-0 group-hover:opacity-100 focus:opacity-100 bg-[var(--bg-elevated)] border-[var(--border-strong)] text-transparent hover:border-[var(--accent)]"
            }`}
          >
            <Check className="w-3 h-3 stroke-[2.5]" />
          </button>

          {/* Desktop Hover Quick Actions (top-right, lg+ only) */}
          <div
            data-no-book-drag="true"
            className={`hidden lg:flex absolute top-1.5 right-1.5 items-center gap-1 ${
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
              className="w-6 h-6 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
            >
              <Star
                className={`w-3 h-3 ${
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
              className="w-6 h-6 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <Info className="w-3 h-3" />
            </button>
            <button
              type="button"
              title="Edit metadata"
              aria-label={`Edit metadata for ${book.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onEditBook(book);
              }}
              className="w-6 h-6 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <Pencil className="w-3 h-3" />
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
                className="w-6 h-6 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Mobile Quick Action Trigger (<lg) */}
          {onQuickAction && !isSelectionMode && (
            <button
              type="button"
              data-no-book-drag="true"
              aria-label={`More actions for ${book.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onQuickAction(book);
              }}
              className="lg:hidden absolute top-0 right-0 w-9 h-9 flex items-start justify-end p-1 cursor-pointer"
            >
              <span className="w-5.5 h-5.5 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] shadow-xs">
                <MoreHorizontal className="w-3.5 h-3.5" />
              </span>
            </button>
          )}

          {/* Subtle Reorder Grip Badge in Custom Order mode */}
          {isCustomSort && (
            <span
              aria-hidden="true"
              title="Drag to reorder"
              className="hidden lg:flex absolute bottom-2 left-1.5 w-5 h-5 rounded items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
            >
              <GripVertical className="w-3 h-3" />
            </span>
          )}

          {/* Subtle Favorite Badge on Mobile Cover when favorited */}
          {book.isFavorite && !isSelectionMode && (
            <span
              aria-hidden="true"
              className="lg:hidden absolute top-1 left-1 w-5 h-5 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
            >
              <Star className="w-2.5 h-2.5 fill-[var(--accent)] text-[var(--accent)]" />
            </span>
          )}

          {/* Missing / Cloud Download Corner Badge */}
          {isMissing &&
            (isBrokenAndroid ? (
              <button
                type="button"
                data-no-book-drag="true"
                title="Linked file missing — tap to relink"
                aria-label={`Relink ${book.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRelinkBook?.(book);
                }}
                className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--warning)] shadow-xs cursor-pointer"
              >
                <AlertTriangle className="w-3 h-3" />
              </button>
            ) : canDownloadCloudBooks && onDownloadBook ? (
              <button
                type="button"
                data-no-book-drag="true"
                disabled={isDownloading}
                title="Download book file from Cloudflare R2"
                aria-label={`Download ${book.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onDownloadBook(book);
                }}
                className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent)] shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {isDownloading ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <CloudDownload className="w-3 h-3" />
                )}
              </button>
            ) : (
              <span
                title="Stored in Cloud (not downloaded to this device)"
                aria-label="Cloud-only book"
                className="absolute bottom-1.5 right-1.5 w-5 h-5 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent)] shadow-xs pointer-events-none"
              >
                <Cloud className="w-3 h-3" />
              </span>
            ))}
        </div>
      </article>
    );
  },
);

export const BookShelfWall: React.FC<BookShelfWallProps> = React.memo(
  ({
    books,
    selectedIds,
    isSelectionMode,
    coverSize,
    showProgressBar,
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
    const handlePrimaryClick = useCallback(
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
      <div className={`grid ${WALL_COLUMNS_BY_SIZE[coverSize]}`}>
        {books.map((book) => {
          const isSelected = selectedIds.has(book.id);
          const isInspected = inspectorOpen && inspectedBookId === book.id;
          const isBeingDragged = Boolean(activeDragBookIds?.has(book.id));
          const reorderPosition =
            activePointerDropTarget?.kind === "book-reorder" &&
            activePointerDropTarget.bookId === book.id
              ? activePointerDropTarget.position
              : null;

          return (
            <BookShelfWallCard
              key={book.id}
              book={book}
              isSelected={isSelected}
              isSelectionMode={isSelectionMode}
              isInspected={isInspected}
              isBeingDragged={isBeingDragged}
              reorderPosition={reorderPosition}
              isDraggingBooks={isDraggingBooks}
              coverSize={coverSize}
              showProgressBar={showProgressBar}
              isCustomSort={isCustomSort}
              isMissing={Boolean(missingBookIds?.has(book.id))}
              isBrokenAndroid={Boolean(brokenAndroidBookIds?.has(book.id))}
              isDownloading={Boolean(downloadingBookIds?.has(book.id))}
              canDownloadCloudBooks={canDownloadCloudBooks}
              onPrimaryClick={handlePrimaryClick}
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
