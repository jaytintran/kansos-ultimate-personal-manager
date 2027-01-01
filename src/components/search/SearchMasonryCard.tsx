import React, { useState } from "react";
import {
  ArrowUpRight,
  Check,
  Link2,
  PanelTop,
  Pin,
  Quote,
} from "lucide-react";
import { useResolvedBookCover } from "../../lib/coverStore";
import { useListItemCover } from "../../utils/listItemCovers";
import {
  extractDomainLabel,
  formatRelativeDate,
  getBannerPalette,
  type ResolvedSearchCard,
} from "../../lib/searchSpaces";

interface SearchMasonryCardProps {
  card: ResolvedSearchCard;
  isSelected: boolean;
  isActivePeek: boolean;
  onPeek: (card: ResolvedSearchCard) => void;
  onOpenInTab: (card: ResolvedSearchCard) => void;
  onJumpToView: (card: ResolvedSearchCard) => void;
  onToggleComplete?: (card: ResolvedSearchCard) => void;
}

export const SearchMasonryCard: React.FC<SearchMasonryCardProps> = React.memo(
  ({
    card,
    isSelected,
    isActivePeek,
    onPeek,
    onOpenInTab,
    onJumpToView,
    onToggleComplete,
  }) => {
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const resolvedBookCover = useResolvedBookCover(card.book?.coverDataUrl);
    const { src: resolvedListItemCover } = useListItemCover(
      card.entityKind === "list_item" ? card.listItem : null,
      { disabled: card.entityKind !== "list_item" },
    );

    const visualSrc =
      card.entityKind === "book" || card.entityKind === "highlight"
        ? resolvedBookCover || undefined
        : card.entityKind === "list_item"
          ? resolvedListItemCover || card.coverUrl || resolvedBookCover || undefined
          : card.coverUrl;
    const isBookCoverAspect =
      card.entityKind === "book" ||
      (card.entityKind === "list_item" &&
        !resolvedListItemCover &&
        !card.coverUrl &&
        Boolean(resolvedBookCover));
    const imgFailed = Boolean(visualSrc && failedSrc === visualSrc);

    const showBanner = Boolean(
      (visualSrc && !imgFailed) ||
        (card.entityKind === "list_item" && card.url) ||
        card.entityKind === "book",
    );

    const palette = getBannerPalette(card.paletteSeed);
    const domain = extractDomainLabel(card.url);
    const isChecklist =
      card.entityKind === "list_item" &&
      card.list?.listType !== "reference" &&
      !card.url;
    const isTask =
      card.entityKind === "entry" && card.entry?.type === "task";
    const isQuoteCard =
      card.entityKind === "highlight" ||
      (card.entityKind === "note" && Boolean(card.quote) && !card.excerpt);

    const metaParts: string[] = [];
    if (card.sourceLabel && card.sourceLabel !== card.title) {
      metaParts.push(card.sourceLabel);
    }
    if (card.tags.length > 0) {
      metaParts.push(
        card.tags
          .slice(0, 2)
          .map((t) => `#${t}`)
          .join(" "),
      );
    } else if (card.topics.length > 0) {
      metaParts.push(card.topics.slice(0, 2).join(" / "));
    }
    if (card.wordCount && card.wordCount > 0) {
      metaParts.push(`${card.wordCount}w`);
    }
    const relTime = formatRelativeDate(card.updatedAtMs);
    if (relTime) metaParts.push(relTime);

    const activeRing = isActivePeek || isSelected;

    return (
      <article
        data-search-card-id={`${card.entityKind}:${card.entityId}`}
        role="button"
        tabIndex={0}
        aria-selected={activeRing}
        onClick={() => onPeek(card)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (e.shiftKey) {
              onOpenInTab(card);
            } else {
              onPeek(card);
            }
          }
        }}
        className="group relative break-inside-avoid mb-4 rounded-xl border overflow-hidden transition-transform duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] hover:-translate-y-0.5"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: activeRing ? "var(--accent)" : "var(--border-subtle)",
          boxShadow: activeRing
            ? "0 0 0 1px var(--accent)"
            : "none",
        }}
      >
        {/* Optional Media Header (Book Cover / Reference Image / YouTube / Serene Banner) */}
        {showBanner && (
          <div
            className={
              isBookCoverAspect
                ? "relative w-full aspect-[3/4] max-h-64 overflow-hidden"
                : "relative w-full aspect-[16/10] max-h-44 overflow-hidden"
            }
            style={{ background: palette.bg }}
          >
            {visualSrc && !imgFailed ? (
              <img
                src={visualSrc}
                alt={card.title}
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={() => setFailedSrc(visualSrc)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div
                className="w-full h-full flex flex-col justify-between p-4"
                style={{ color: palette.fg }}
              >
                <div className="flex items-center justify-between text-[11px] opacity-80">
                  <span className="truncate">{domain || card.typeLabel}</span>
                  {card.url && <Link2 className="w-3.5 h-3.5 shrink-0" />}
                </div>
                <div className="text-sm font-semibold leading-snug line-clamp-2">
                  {card.title}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Quiet Hover Quick Actions (Open as internal tab + minimal icon-only jump to view) */}
        <div
          className="absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 z-10"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => onOpenInTab(card)}
            title="Open in new tab"
            aria-label={`Open ${card.title} in new tab`}
            className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer transition-colors"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <PanelTop className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onJumpToView(card)}
            title={`Open in ${card.viewLabel}`}
            aria-label={`Open in ${card.viewLabel}`}
            className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer transition-colors"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-4 flex flex-col gap-2">
          {/* Quiet unboxed kicker */}
          <div
            className="flex items-center gap-1.5 text-[11px] font-medium pr-14"
            style={{ color: "var(--text-muted)" }}
          >
            <span className="truncate">{card.typeLabel}</span>
            {card.statusLabel &&
              card.statusLabel !== "active" &&
              card.entityKind === "list_item" && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize truncate">{card.statusLabel.replace("-", " ")}</span>
                </>
              )}
            {card.pinned && (
              <>
                <span aria-hidden="true">·</span>
                <Pin className="w-3 h-3 shrink-0" />
              </>
            )}
          </div>

          {/* Quote-forward treatment for book highlights */}
          {isQuoteCard && card.quote ? (
            <div className="flex flex-col gap-2">
              <Quote
                className="w-4 h-4 opacity-50"
                style={{ color: "var(--text-muted)" }}
              />
              <p
                className="text-[14px] leading-relaxed font-serif line-clamp-6"
                style={{ color: "var(--text-primary)" }}
              >
                {card.quote}
              </p>
              <div
                className="text-xs truncate"
                style={{ color: "var(--text-secondary)" }}
              >
                {card.title}
                {card.bookAuthor ? ` · ${card.bookAuthor}` : ""}
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5">
              {(isChecklist || isTask) && onToggleComplete && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleComplete(card);
                  }}
                  aria-label={card.completed ? "Mark incomplete" : "Mark done"}
                  className="mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: card.completed
                      ? "var(--accent)"
                      : "transparent",
                    borderColor: card.completed
                      ? "var(--accent)"
                      : "var(--border-strong)",
                    color: card.completed
                      ? "var(--accent-contrast, #ffffff)"
                      : "transparent",
                  }}
                >
                  <Check className="w-3 h-3" />
                </button>
              )}
              <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                <h3
                  className={`text-[15px] font-semibold leading-snug line-clamp-2 ${
                    card.completed ? "line-through opacity-60" : ""
                  }`}
                  style={{ color: "var(--text-primary)" }}
                >
                  {card.title}
                </h3>
                {card.excerpt && (
                  <p
                    className="text-[13px] leading-relaxed line-clamp-4"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {card.excerpt}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Embedded quote preview on notes that have both quote & excerpt */}
          {!isQuoteCard && card.quote && (
            <p
              className="text-xs italic font-serif line-clamp-2 pt-1 border-t"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              “{card.quote}”
            </p>
          )}

          {/* Unboxed Zero-Pill Metadata Footer */}
          {metaParts.length > 0 && (
            <div
              className="pt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {metaParts.map((part, idx) => (
                <React.Fragment key={`${part}-${idx}`}>
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <span className="truncate max-w-[160px]">{part}</span>
                </React.Fragment>
              ))}
              {card.linkedCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {card.linkedCount}{" "}
                    {card.entityKind === "ai_chat" ? "turns" : "linked"}
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </article>
    );
  },
);

SearchMasonryCard.displayName = "SearchMasonryCard";
