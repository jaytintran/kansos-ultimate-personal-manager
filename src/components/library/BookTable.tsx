import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Cloud,
  CloudDownload,
  GripVertical,
  Info,
  Link2,
  Loader2,
  Pencil,
  Star,
} from "lucide-react";
import React, { useMemo } from "react";
import type { LibraryPointerDropTarget } from "../../hooks/useLibraryBookDrag";
import {
  flattenFoldersHierarchy,
  formatShortDate,
  getBookFolderIds,
} from "../../lib/formatters";
import type {
  BookRecord,
  CategoryRecord,
  FolderRecord,
  SortDirection,
  SortField,
} from "../../types/library";
import { BookCover } from "./BookCover";

interface BookTableProps {
  books: BookRecord[];
  categories: CategoryRecord[];
  folders: FolderRecord[];
  selectedIds: Set<string>;
  allSelected: boolean;
  inspectorOpen: boolean;
  inspectedBookId: string | null;
  sortField: SortField;
  sortDirection: SortDirection;
  isCustomSort?: boolean;
  isDraggingBooks?: boolean;
  activeDragBookIds?: Set<string>;
  activePointerDropTarget?: LibraryPointerDropTarget | null;
  onBookPointerDown?: (bookId: string, e: React.PointerEvent) => void;
  shouldSuppressClick?: () => boolean;
  missingBookIds?: Set<string>;
  brokenAndroidBookIds?: Set<string>;
  downloadingBookIds?: Set<string>;
  canDownloadCloudBooks?: boolean;
  onReorderBooks?: (
    draggedIds: string[],
    targetBookId: string,
    position: "before" | "after",
  ) => void;
  onSortChange: (field: SortField) => void;
  onToggleSelect: (bookId: string, shiftKey: boolean) => void;
  onToggleSelectAll: () => void;
  onOpenBook: (book: BookRecord) => void;
  onInspectBook: (book: BookRecord) => void;
  onEditBook: (book: BookRecord) => void;
  onRelinkBook?: (book: BookRecord) => void;
  onDownloadBook?: (book: BookRecord) => void;
  onToggleFavorite: (book: BookRecord) => void;
  onContextMenuBook?: (book: BookRecord, e: React.MouseEvent) => void;
}

interface BookTableRowProps {
  book: BookRecord;
  categoryLabel: string;
  folderLabel: string;
  isSelected: boolean;
  isInspected: boolean;
  isBeingDragged: boolean;
  reorderPosition: "before" | "after" | null;
  isDraggingBooks: boolean;
  inspectorOpen: boolean;
  isCustomSort: boolean;
  isMissing: boolean;
  isBrokenAndroid: boolean;
  isDownloading: boolean;
  canDownloadCloudBooks: boolean;
  onBookPointerDown?: (bookId: string, e: React.PointerEvent) => void;
  shouldSuppressClick?: () => boolean;
  onToggleSelect: (bookId: string, shiftKey: boolean) => void;
  onOpenBook: (book: BookRecord) => void;
  onInspectBook: (book: BookRecord) => void;
  onEditBook: (book: BookRecord) => void;
  onRelinkBook?: (book: BookRecord) => void;
  onDownloadBook?: (book: BookRecord) => void;
  onToggleFavorite: (book: BookRecord) => void;
  onContextMenuBook?: (book: BookRecord, e: React.MouseEvent) => void;
}

const BookTableRow = React.memo<BookTableRowProps>(
  ({
    book,
    categoryLabel,
    folderLabel,
    isSelected,
    isInspected,
    isBeingDragged,
    reorderPosition,
    isDraggingBooks,
    inspectorOpen,
    isCustomSort,
    isMissing,
    isBrokenAndroid,
    isDownloading,
    canDownloadCloudBooks,
    onBookPointerDown,
    shouldSuppressClick,
    onToggleSelect,
    onOpenBook,
    onInspectBook,
    onEditBook,
    onRelinkBook,
    onDownloadBook,
    onToggleFavorite,
    onContextMenuBook,
  }) => {
    const rowStyle: React.CSSProperties = {
      contentVisibility: "auto",
      containIntrinsicSize: "auto 46px",
      ...(reorderPosition
        ? {
            boxShadow:
              reorderPosition === "before"
                ? "inset 0 2px 0 var(--accent)"
                : "inset 0 -2px 0 var(--accent)",
          }
        : {}),
    };

    return (
      <tr
        data-library-reorder-id={isCustomSort ? book.id : undefined}
        data-library-reorder-axis={isCustomSort ? "y" : undefined}
        onPointerDown={(e) => onBookPointerDown?.(book.id, e)}
        onContextMenu={(e) => {
          if (!onContextMenuBook) return;
          e.preventDefault();
          onContextMenuBook(book, e);
        }}
        onClick={() => {
          if (shouldSuppressClick?.()) return;
          if (inspectorOpen) onInspectBook(book);
        }}
        onDoubleClick={() => {
          if (!shouldSuppressClick?.()) onOpenBook(book);
        }}
        style={rowStyle}
        className={`h-[46px] ${isDraggingBooks ? "" : "transition-colors"} ${
          isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
        } ${isBeingDragged ? "opacity-45" : ""} ${
          isSelected || isInspected
            ? "bg-[var(--bg-accent-subtle)]"
            : "hover:bg-[var(--bg-surface-hover)]"
        }`}
      >
        <td
          className="px-3 py-2"
          data-no-book-drag="true"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5">
            {isCustomSort && (
              <GripVertical
                aria-hidden="true"
                className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
              />
            )}
            <button
              type="button"
              aria-label={
                isSelected ? `Deselect ${book.title}` : `Select ${book.title}`
              }
              onClick={(e) => onToggleSelect(book.id, e.shiftKey)}
              className={`w-4 h-4 rounded flex items-center justify-center border cursor-pointer ${
                isDraggingBooks ? "" : "transition-colors"
              } ${
                isSelected
                  ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]"
                  : "border-[var(--border-strong)] bg-[var(--bg-input)] text-transparent hover:border-[var(--accent)]"
              }`}
            >
              <Check className="w-3 h-3 stroke-[2.5]" />
            </button>
          </div>
        </td>

        <td className="px-3 py-2 max-w-[280px]">
          <div className="flex items-center gap-3 min-w-0">
            <BookCover
              title={book.title}
              author={book.author}
              format={book.format}
              coverDataUrl={book.coverDataUrl}
              paletteIndex={book.coverPaletteIndex}
              coverStyle={book.coverStyle}
              size="sm"
              className="w-6 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (shouldSuppressClick?.()) return;
                  if (inspectorOpen) onInspectBook(book);
                  else onOpenBook(book);
                }}
                className="block w-full font-sans text-sm font-medium text-[var(--text-primary)] hover:text-[var(--accent)] truncate text-left cursor-pointer"
              >
                {book.title}
              </button>
              {book.subtitle?.trim() && (
                <p
                  className="text-[11px] text-[var(--text-secondary)] truncate leading-snug"
                  title={book.subtitle}
                >
                  {book.subtitle}
                </p>
              )}
              {isMissing &&
                (isBrokenAndroid ? (
                  <button
                    type="button"
                    data-no-book-drag="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRelinkBook?.(book);
                    }}
                    className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--warning)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>Missing · Relink</span>
                  </button>
                ) : canDownloadCloudBooks && onDownloadBook ? (
                  <button
                    type="button"
                    data-no-book-drag="true"
                    disabled={isDownloading}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDownloadBook(book);
                    }}
                    className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline disabled:opacity-60 cursor-pointer"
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
                  <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                    <Cloud className="w-3 h-3 shrink-0" />
                    <span>Cloud Only</span>
                  </span>
                ))}
            </div>
          </div>
        </td>

        <td className="px-3 py-2 text-[var(--text-secondary)] max-w-[180px] truncate">
          {book.author}
        </td>

        <td className="px-3 py-2 font-mono-tabular uppercase text-[11px] text-[var(--text-secondary)]">
          {book.format}
        </td>

        <td className="px-3 py-2 hidden md:table-cell text-[var(--text-secondary)] max-w-[140px] truncate">
          {categoryLabel}
        </td>

        <td
          className="px-3 py-2 hidden lg:table-cell text-[var(--text-secondary)] max-w-[160px] truncate"
          title={folderLabel}
        >
          {folderLabel}
        </td>

        <td
          className="px-3 py-2 hidden xl:table-cell text-[var(--text-muted)] max-w-[180px] truncate"
          title={book.tags.join(", ")}
        >
          {book.tags.length > 0 ? book.tags.join(" · ") : "—"}
        </td>

        <td className="px-3 py-2 text-right font-mono-tabular text-[var(--text-primary)]">
          <div className="inline-flex items-center gap-2 justify-end">
            <div className="w-12 h-1 rounded-full bg-[var(--border-subtle)] overflow-hidden hidden sm:block">
              <div
                className="h-full bg-[var(--accent)]"
                style={{ width: `${book.progress}%` }}
              />
            </div>
            <span className="w-8 text-right">{book.progress}%</span>
          </div>
        </td>

        <td className="px-3 py-2 text-right hidden sm:table-cell font-mono-tabular text-[var(--text-muted)] whitespace-nowrap">
          {formatShortDate(book.addedAt)}
        </td>

        <td
          data-no-book-drag="true"
          className="px-3 py-2 text-right whitespace-nowrap"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleFavorite(book)}
              title={book.isFavorite ? "Unfavorite" : "Favorite"}
              aria-label={`Toggle favorite for ${book.title}`}
              className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-canvas)] cursor-pointer"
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
              onClick={() => onInspectBook(book)}
              title="Inspect book details"
              aria-label={`Inspect ${book.title}`}
              className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
            >
              <Info className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onEditBook(book)}
              title="Edit metadata"
              aria-label={`Edit metadata for ${book.title}`}
              className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            {isMissing && isBrokenAndroid && onRelinkBook && (
              <button
                type="button"
                onClick={() => onRelinkBook(book)}
                title="Relink file from storage"
                aria-label={`Relink ${book.title}`}
                className="p-1.5 rounded text-[var(--warning)] hover:text-[var(--accent)] hover:bg-[var(--bg-canvas)] cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
              </button>
            )}
            {isMissing && canDownloadCloudBooks && onDownloadBook && (
              <button
                type="button"
                disabled={isDownloading}
                onClick={() => onDownloadBook(book)}
                title="Download from Cloudflare R2"
                aria-label={`Download ${book.title}`}
                className="p-1.5 rounded text-[var(--accent)] hover:bg-[var(--bg-canvas)] disabled:opacity-60 cursor-pointer"
              >
                {isDownloading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudDownload className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenBook(book)}
              title="Open in reader"
              aria-label={`Read ${book.title}`}
              className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-canvas)] cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
            </button>
          </div>
        </td>
      </tr>
    );
  },
);

export const BookTable: React.FC<BookTableProps> = React.memo(
  ({
    books,
    categories,
    folders,
    selectedIds,
    allSelected,
    inspectorOpen,
    inspectedBookId,
    sortField,
    sortDirection,
    isCustomSort = false,
    isDraggingBooks = false,
    activeDragBookIds,
    activePointerDropTarget,
    onBookPointerDown,
    shouldSuppressClick,
    missingBookIds,
    brokenAndroidBookIds,
    downloadingBookIds,
    canDownloadCloudBooks = false,
    onSortChange,
    onToggleSelect,
    onToggleSelectAll,
    onOpenBook,
    onInspectBook,
    onEditBook,
    onRelinkBook,
    onDownloadBook,
    onToggleFavorite,
    onContextMenuBook,
  }) => {
    const categoryById = useMemo(
      () => new Map(categories.map((c) => [c.id, c.name])),
      [categories],
    );
    const folderById = useMemo(
      () =>
        new Map(
          flattenFoldersHierarchy(folders).map((item) => [
            item.folder.id,
            item.pathLabel,
          ]),
        ),
      [folders],
    );

    const renderSortIcon = (field: SortField) => {
      if (sortField !== field) return null;
      return sortDirection === "asc" ? (
        <ArrowUp className="w-3 h-3 inline ml-1 text-[var(--accent)]" />
      ) : (
        <ArrowDown className="w-3 h-3 inline ml-1 text-[var(--accent)]" />
      );
    };

    return (
      <div className="w-full overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <table className="w-full min-w-[540px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)] bg-[var(--bg-sidebar)]/55">
              <th className="w-10 px-3 py-2.5">
                <button
                  type="button"
                  onClick={onToggleSelectAll}
                  aria-label={
                    allSelected
                      ? "Deselect all visible books"
                      : "Select all visible books"
                  }
                  className={`w-4 h-4 rounded flex items-center justify-center border transition-colors cursor-pointer ${
                    allSelected
                      ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]"
                      : "border-[var(--border-strong)] bg-[var(--bg-input)] text-transparent hover:border-[var(--accent)]"
                  }`}
                >
                  <Check className="w-3 h-3 stroke-[2.5]" />
                </button>
              </th>
              <th className="px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => onSortChange("title")}
                  className="hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                >
                  Title {renderSortIcon("title")}
                </button>
              </th>
              <th className="px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => onSortChange("author")}
                  className="hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                >
                  Author {renderSortIcon("author")}
                </button>
              </th>
              <th className="px-3 py-2.5 w-20">
                <button
                  type="button"
                  onClick={() => onSortChange("format")}
                  className="hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                >
                  Format {renderSortIcon("format")}
                </button>
              </th>
              <th className="px-3 py-2.5 hidden md:table-cell">Category</th>
              <th className="px-3 py-2.5 hidden lg:table-cell">Folder</th>
              <th className="px-3 py-2.5 hidden xl:table-cell">Tags</th>
              <th className="px-3 py-2.5 text-right w-28">
                <button
                  type="button"
                  onClick={() => onSortChange("progress")}
                  className="hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                >
                  Progress {renderSortIcon("progress")}
                </button>
              </th>
              <th className="px-3 py-2.5 text-right hidden sm:table-cell w-28">
                <button
                  type="button"
                  onClick={() => onSortChange("addedAt")}
                  className="hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                >
                  Added {renderSortIcon("addedAt")}
                </button>
              </th>
              <th className="px-3 py-2.5 text-right w-28">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
            {books.map((book) => {
              const isSelected = selectedIds.has(book.id);
              const isInspected = inspectorOpen && inspectedBookId === book.id;
              const categoryLabel = book.categoryId
                ? categoryById.get(book.categoryId) || "—"
                : "—";
              const folderNames = getBookFolderIds(book)
                .map((id) => folderById.get(id))
                .filter((name): name is string => Boolean(name));
              const folderLabel =
                folderNames.length > 0 ? folderNames.join(" · ") : "—";

              const isBeingDragged = Boolean(activeDragBookIds?.has(book.id));
              const reorderPosition =
                activePointerDropTarget?.kind === "book-reorder" &&
                activePointerDropTarget.bookId === book.id
                  ? activePointerDropTarget.position
                  : null;

              return (
                <BookTableRow
                  key={book.id}
                  book={book}
                  categoryLabel={categoryLabel}
                  folderLabel={folderLabel}
                  isSelected={isSelected}
                  isInspected={isInspected}
                  isBeingDragged={isBeingDragged}
                  reorderPosition={reorderPosition}
                  isDraggingBooks={isDraggingBooks}
                  inspectorOpen={inspectorOpen}
                  isCustomSort={isCustomSort}
                  isMissing={Boolean(missingBookIds?.has(book.id))}
                  isBrokenAndroid={Boolean(brokenAndroidBookIds?.has(book.id))}
                  isDownloading={Boolean(downloadingBookIds?.has(book.id))}
                  canDownloadCloudBooks={canDownloadCloudBooks}
                  onBookPointerDown={onBookPointerDown}
                  shouldSuppressClick={shouldSuppressClick}
                  onToggleSelect={onToggleSelect}
                  onOpenBook={onOpenBook}
                  onInspectBook={onInspectBook}
                  onEditBook={onEditBook}
                  onRelinkBook={onRelinkBook}
                  onDownloadBook={onDownloadBook}
                  onToggleFavorite={onToggleFavorite}
                  onContextMenuBook={onContextMenuBook}
                />
              );
            })}
          </tbody>
        </table>
      </div>
    );
  },
);
