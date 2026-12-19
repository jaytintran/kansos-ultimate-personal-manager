import { BookOpen, Library, X } from "lucide-react";
import React from "react";
import type { BookRecord } from "../../types/library";

interface ReaderTabStripProps {
  openBooks: BookRecord[];
  activeBookId: string | null; // null means Library view is active
  onSelectLibrary: () => void;
  onSelectBook: (bookId: string) => void;
  onCloseBookTab: (bookId: string) => void;
}

export const ReaderTabStrip: React.FC<ReaderTabStripProps> = ({
  openBooks,
  activeBookId,
  onSelectLibrary,
  onSelectBook,
  onCloseBookTab,
}) => {
  if (openBooks.length === 0) return null;

  const isLibraryActive = activeBookId === null;

  return (
    <div
      role="tablist"
      aria-label="Open books"
      className="border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] select-none shrink-0"
    >
      <div className="h-10 lg:h-9 px-2 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {/* Persistent Library Tab */}
        <button
          type="button"
          role="tab"
          aria-selected={isLibraryActive}
          onClick={onSelectLibrary}
          className={`h-8 lg:h-7 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
            isLibraryActive
              ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]"
              : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
          }`}
        >
          <Library className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span>Library</span>
        </button>

        <div className="h-4 w-px bg-[var(--border-subtle)] mx-0.5 shrink-0" />

        {/* Open Book Tabs */}
        {openBooks.map((book, idx) => {
          const isActive = activeBookId === book.id;
          const prevBook = idx > 0 ? openBooks[idx - 1] : null;
          const showDividerBefore =
            !isActive && prevBook !== null && activeBookId !== prevBook.id;

          return (
            <React.Fragment key={book.id}>
              {showDividerBefore && (
                <span
                  aria-hidden="true"
                  className="h-3.5 w-px bg-[var(--border-subtle)] shrink-0"
                />
              )}
              <div
                role="tab"
                aria-selected={isActive}
                className={`group h-8 lg:h-7 w-[156px] sm:w-[172px] pl-2.5 pr-1.5 rounded-lg inline-flex items-center gap-1.5 text-xs transition-colors whitespace-nowrap shrink-0 border ${
                  isActive
                    ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium border-[var(--border-subtle)]"
                    : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectBook(book.id)}
                  title={`${book.title} — ${book.author}`}
                  className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer"
                >
                  <BookOpen
                    className={`w-3 h-3 shrink-0 ${
                      isActive
                        ? "text-[var(--accent)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  />
                  <span className="truncate">{book.title}</span>
                </button>

                <span className="font-mono-tabular text-[10px] uppercase text-[var(--text-muted)] hidden sm:inline shrink-0">
                  {book.format}
                </span>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseBookTab(book.id);
                  }}
                  aria-label={`Close ${book.title}`}
                  className={`h-5 w-5 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-opacity ${
                    isActive
                      ? "opacity-85 hover:opacity-100"
                      : "opacity-75 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
