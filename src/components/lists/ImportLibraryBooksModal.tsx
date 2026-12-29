import React, { useEffect, useMemo, useState } from "react";
import { BookOpen, Check, Search, X } from "lucide-react";
import type { BookRecord } from "../../types/library";
import { BookCover } from "../library/BookCover";

const BOOK_TRACKING_LIST_TITLES = new Set([
  "book",
  "books",
  "ebook",
  "ebooks",
  "e-book",
  "e-books",
  "audiobook",
  "audiobooks",
]);

export function isBookTrackingListTitle(title?: string | null): boolean {
  if (!title) return false;
  return BOOK_TRACKING_LIST_TITLES.has(title.trim().toLowerCase());
}

interface ImportLibraryBooksModalProps {
  open: boolean;
  listTitle: string;
  books: BookRecord[];
  alreadyLinkedBookIds: Set<string>;
  onClose: () => void;
  onImport: (selectedBooks: BookRecord[]) => void;
}

export const ImportLibraryBooksModal: React.FC<
  ImportLibraryBooksModalProps
> = ({
  open,
  listTitle,
  books,
  alreadyLinkedBookIds,
  onClose,
  onImport,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedIds(new Set());
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const sortedBooks = useMemo(() => {
    return [...books].sort((a, b) =>
      (a.title || "").localeCompare(b.title || "", undefined, {
        sensitivity: "base",
      }),
    );
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sortedBooks;
    return sortedBooks.filter((book) => {
      const titleMatch = (book.title || "").toLowerCase().includes(q);
      const authorMatch = (book.author || "").toLowerCase().includes(q);
      const tagMatch = (book.tags || []).some((t) =>
        t.toLowerCase().includes(q),
      );
      return titleMatch || authorMatch || tagMatch;
    });
  }, [sortedBooks, query]);

  const selectableFilteredBooks = useMemo(
    () => filteredBooks.filter((b) => !alreadyLinkedBookIds.has(b.id)),
    [filteredBooks, alreadyLinkedBookIds],
  );

  const allSelectableChecked =
    selectableFilteredBooks.length > 0 &&
    selectableFilteredBooks.every((b) => selectedIds.has(b.id));

  const selectedCount = selectedIds.size;

  const toggleBook = (bookId: string) => {
    if (alreadyLinkedBookIds.has(bookId)) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(bookId)) {
        next.delete(bookId);
      } else {
        next.add(bookId);
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelectableChecked) {
        for (const book of selectableFilteredBooks) {
          next.delete(book.id);
        }
      } else {
        for (const book of selectableFilteredBooks) {
          next.add(book.id);
        }
      }
      return next;
    });
  };

  const handleConfirm = () => {
    const toImport = sortedBooks.filter(
      (b) => selectedIds.has(b.id) && !alreadyLinkedBookIds.has(b.id),
    );
    if (toImport.length === 0) return;
    onImport(toImport);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Import Library books into ${listTitle}`}
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className="relative z-10 w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border-t border-x sm:border flex flex-col max-h-[85dvh] overflow-hidden animate-folio-sheet-up sm:animate-none"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <span
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>

        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-start justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <BookOpen className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                className="text-sm font-semibold truncate"
                style={{ color: "var(--text-primary)" }}
              >
                Import from Library
              </h2>
              <p
                className="text-xs truncate"
                style={{ color: "var(--text-muted)" }}
              >
                Add books into {listTitle} (starts in Inbox)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search + Select All */}
        <div
          className="px-5 py-3 border-b space-y-2.5 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="h-9 px-2.5 rounded-lg border flex items-center gap-2"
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
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by title, author, or tag…"
              className="flex-1 bg-transparent text-xs focus:outline-none min-w-0"
              style={{ color: "var(--text-primary)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear filter"
                className="w-5 h-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              disabled={selectableFilteredBooks.length === 0}
              onClick={handleToggleSelectAll}
              className="inline-flex items-center gap-2 font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              style={{ color: "var(--text-primary)" }}
            >
              <span
                className="w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors"
                style={{
                  backgroundColor: allSelectableChecked
                    ? "var(--accent)"
                    : "var(--bg-surface)",
                  borderColor: allSelectableChecked
                    ? "var(--accent)"
                    : "var(--border-strong)",
                  color: "var(--accent-fg)",
                }}
              >
                {allSelectableChecked && <Check className="w-3 h-3" />}
              </span>
              <span>
                {allSelectableChecked ? "Deselect All" : "Select All"}
              </span>
            </button>
            <span
              className="text-[11px] font-mono tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {selectedCount} selected · {filteredBooks.length} shown
            </span>
          </div>
        </div>

        {/* Book list */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-1">
          {books.length === 0 ? (
            <div
              className="py-10 px-4 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              Your Library has no books yet.
            </div>
          ) : filteredBooks.length === 0 ? (
            <div
              className="py-10 px-4 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No books match “{query.trim()}”.
            </div>
          ) : (
            filteredBooks.map((book) => {
              const alreadyLinked = alreadyLinkedBookIds.has(book.id);
              const checked = !alreadyLinked && selectedIds.has(book.id);
              return (
                <button
                  key={book.id}
                  type="button"
                  disabled={alreadyLinked}
                  onClick={() => toggleBook(book.id)}
                  className="w-full px-2.5 py-2 rounded-xl flex items-center gap-3 text-left transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:hover:bg-transparent disabled:opacity-65 cursor-pointer disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: checked
                      ? "var(--accent-soft)"
                      : "transparent",
                  }}
                >
                  <span
                    className="w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors"
                    style={{
                      backgroundColor: checked
                        ? "var(--accent)"
                        : "var(--bg-surface)",
                      borderColor: checked
                        ? "var(--accent)"
                        : "var(--border-strong)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    {checked && <Check className="w-3 h-3" />}
                  </span>

                  <BookCover
                    title={book.title}
                    author={book.author || ""}
                    format={book.format}
                    coverDataUrl={book.coverDataUrl}
                    paletteIndex={book.coverPaletteIndex}
                    coverStyle={book.coverStyle}
                    size="sm"
                    className="w-8 shrink-0"
                  />

                  <div className="flex-1 min-w-0">
                    <div
                      className="text-xs font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {book.title || "Untitled Book"}
                    </div>
                    <div
                      className="text-[11px] truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {book.author || "Unknown author"}
                      {book.format ? ` · ${book.format.toUpperCase()}` : ""}
                    </div>
                  </div>

                  {alreadyLinked && (
                    <span
                      className="px-2 py-0.5 rounded-md text-[10px] font-medium shrink-0 border"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      Already in list
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:py-3.5 border-t flex items-center justify-end gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={selectedCount === 0}
            onClick={handleConfirm}
            className="h-9 px-4 rounded-lg text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            {selectedCount > 0
              ? `Import ${selectedCount} ${selectedCount === 1 ? "Book" : "Books"}`
              : "Import Selected"}
          </button>
        </div>
      </div>
    </div>
  );
};
