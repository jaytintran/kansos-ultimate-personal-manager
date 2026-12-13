import { BookOpen, Info } from "lucide-react";
import React from "react";
import { formatRelativeDate } from "../../lib/formatters";
import type { BookRecord } from "../../types/library";
import { BookCover } from "./BookCover";

interface ContinueReadingShelfProps {
  books: BookRecord[];
  totalHighlightsCount: number;
  onOpenBook: (book: BookRecord) => void;
  onInspectBook: (book: BookRecord) => void;
  onOpenHighlightsHub: () => void;
}

export const ContinueReadingShelf: React.FC<ContinueReadingShelfProps> = ({
  books,
  onOpenBook,
  onInspectBook,
}) => {
  const activeReads = books
    .filter(
      (b) =>
        b.status === "reading" ||
        (b.lastReadAt !== null && b.status !== "finished"),
    )
    .sort((a, b) => (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt))
    .slice(0, 6);

  if (activeReads.length === 0) {
    return null;
  }

  const [spotlightBook, ...nextUpBooks] = activeReads;

  return (
    <section aria-label="Continue reading" className="mb-7">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display text-sm font-semibold tracking-tight text-[var(--text-primary)]">
          Continue Reading
        </h2>
        <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
          {activeReads.length} in progress
        </span>
      </div>

      <div
        data-folio-carousel="true"
        className="flex items-stretch gap-3.5 overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1"
      >
        {/* Featured Spotlight Card */}
        <article className="group w-[320px] sm:w-[404px] shrink-0 snap-start rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition-colors duration-150 p-3.5 sm:p-4 flex items-stretch gap-3.5 sm:gap-4">
          <button
            type="button"
            onClick={() => onOpenBook(spotlightBook)}
            className="w-16 sm:w-[74px] shrink-0 self-center cursor-pointer transition-transform duration-150 group-hover:-translate-y-0.5"
            aria-label={`Continue reading ${spotlightBook.title}`}
          >
            <BookCover
              title={spotlightBook.title}
              author={spotlightBook.author}
              format={spotlightBook.format}
              coverDataUrl={spotlightBook.coverDataUrl}
              paletteIndex={spotlightBook.coverPaletteIndex}
              coverStyle={spotlightBook.coverStyle}
              size="md"
            />
          </button>

          <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="block text-[10.5px] font-medium text-[var(--accent)] mb-0.5">
                  Current Read
                </span>
                <button
                  type="button"
                  onClick={() => onOpenBook(spotlightBook)}
                  className="text-left w-full font-display text-[15px] sm:text-base font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] line-clamp-2 leading-snug cursor-pointer transition-colors duration-150"
                  title={spotlightBook.title}
                >
                  {spotlightBook.title}
                </button>
                <p
                  className="text-xs text-[var(--text-secondary)] truncate mt-0.5"
                  title={spotlightBook.author}
                >
                  {spotlightBook.author}
                </p>
                {spotlightBook.currentLocation?.label && (
                  <p
                    className="text-[11px] text-[var(--text-muted)] truncate mt-0.5"
                    title={spotlightBook.currentLocation.label}
                  >
                    {spotlightBook.currentLocation.label}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onInspectBook(spotlightBook)}
                title="Book details"
                aria-label={`Details for ${spotlightBook.title}`}
                className="w-7 h-7 -mt-0.5 -mr-1 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors duration-150 cursor-pointer shrink-0"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="h-1.5 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-200"
                  style={{
                    width: `${Math.min(100, Math.max(3, spotlightBook.progress))}%`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-center gap-1.5 text-[11px]">
                  <span className="font-mono-tabular font-semibold text-[var(--text-primary)] shrink-0">
                    {spotlightBook.progress}%
                  </span>
                  <span className="text-[var(--text-muted)] shrink-0">·</span>
                  <span className="text-[var(--text-muted)] truncate">
                    {formatRelativeDate(spotlightBook.lastReadAt)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenBook(spotlightBook)}
                  className="h-7 px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Resume</span>
                </button>
              </div>
            </div>
          </div>
        </article>

        {/* Compact Next-Up Queue Cards */}
        {nextUpBooks.map((book) => (
          <article
            key={book.id}
            className="group w-[262px] sm:w-[280px] shrink-0 snap-start rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition-colors duration-150 p-3 flex items-stretch gap-3"
          >
            <button
              type="button"
              onClick={() => onOpenBook(book)}
              className="w-12 shrink-0 self-center cursor-pointer transition-transform duration-150 group-hover:-translate-y-0.5"
              aria-label={`Continue reading ${book.title}`}
            >
              <BookCover
                title={book.title}
                author={book.author}
                format={book.format}
                coverDataUrl={book.coverDataUrl}
                paletteIndex={book.coverPaletteIndex}
                coverStyle={book.coverStyle}
                size="sm"
              />
            </button>

            <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-1.5">
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onOpenBook(book)}
                    className="text-left w-full font-sans text-[13px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] line-clamp-2 leading-snug cursor-pointer transition-colors duration-150"
                    title={book.title}
                  >
                    {book.title}
                  </button>
                  <p
                    className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5"
                    title={book.currentLocation?.label || book.author}
                  >
                    {book.currentLocation?.label || book.author}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onInspectBook(book)}
                  title="Book details"
                  aria-label={`Details for ${book.title}`}
                  className="w-6 h-6 -mt-0.5 -mr-1 rounded-md inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors duration-150 cursor-pointer shrink-0"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="h-1 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-200"
                    style={{
                      width: `${Math.min(100, Math.max(3, book.progress))}%`,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-1 text-[11px]">
                    <span className="font-mono-tabular font-medium text-[var(--text-primary)] shrink-0">
                      {book.progress}%
                    </span>
                    <span className="text-[var(--text-muted)] shrink-0">·</span>
                    <span className="text-[var(--text-muted)] truncate">
                      {formatRelativeDate(book.lastReadAt)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenBook(book)}
                    className="h-6 px-2 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] text-[11px] font-medium inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-3 h-3" />
                    <span>Resume</span>
                  </button>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
