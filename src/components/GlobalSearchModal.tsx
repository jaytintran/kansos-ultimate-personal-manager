import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Clock,
  CornerDownLeft,
  History,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  useAiChatBodiesSearchCache,
  useContactBodiesSearchCache,
  useListItemBodiesSearchCache,
  useNoteBodiesSearchCache,
} from "../lib/bodyStore";
import {
  buildEmptyGlobalSearchState,
  buildGlobalSearchResults,
  buildNoteQuickSearchHighlight,
  clearRecentGlobalSearches,
  GLOBAL_SEARCH_SCOPES,
  type GlobalSearchAction,
  type GlobalSearchResultItem,
  type GlobalSearchScope,
  loadRecentGlobalSearches,
  removeRecentGlobalSearch,
  saveRecentGlobalSearch,
} from "../lib/globalSearchIndex";
import type { MatchingSnippetItem } from "../lib/quickSwitcherUtils";
import { VIEW_META_MAP } from "../lib/viewNavigation";
import type { KansoWorkspace, ViewId } from "../types";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import { DynamicIcon, ListIcon, NotePageIcon } from "./IconLibrary";
import { HighlightedText } from "./ui/HighlightedText";

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  workspace: KansoWorkspace;
  hiddenViewsSet: Set<ViewId>;
  onExecuteAction: (
    action: GlobalSearchAction,
    options?: {
      newTab?: boolean;
      noteSearchHighlight?: ReturnType<typeof buildNoteQuickSearchHighlight>;
    },
  ) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onClose,
  workspace,
  hiddenViewsSet,
  onExecuteAction,
}) => {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<GlobalSearchScope>("all");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    loadRecentGlobalSearches(),
  );
  const [expandedSnippetNoteIds, setExpandedSnippetNoteIds] = useState<
    Set<string>
  >(() => new Set());

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useBackHandler(open, BACK_PRIORITY.MODAL, onClose);

  // Lazy IndexedDB hydration: strictly loaded while modal is open
  const noteBodiesMap = useNoteBodiesSearchCache(open);
  const listItemBodiesMap = useListItemBodiesSearchCache(open);
  const contactBodiesMap = useContactBodiesSearchCache(open);
  const aiChatBodiesMap = useAiChatBodiesSearchCache(open);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setScope("all");
    setSelectedIndex(0);
    setExpandedSnippetNoteIds(new Set());
    setRecentSearches(loadRecentGlobalSearches());
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  const visibleScopes = useMemo(
    () =>
      GLOBAL_SEARCH_SCOPES.filter((opt) => {
        if (!opt.views) return true;
        return opt.views.some((v) => !hiddenViewsSet.has(v));
      }),
    [hiddenViewsSet],
  );

  const rawQuery = query.trim();
  const hasActiveQuery = rawQuery.length > 0;

  const emptyState = useMemo(() => {
    if (!open || hasActiveQuery) {
      return { viewShortcuts: [], recentItems: [] };
    }
    return buildEmptyGlobalSearchState({
      workspace,
      hiddenViewsSet,
      scope,
    });
  }, [open, hasActiveQuery, workspace, hiddenViewsSet, scope]);

  const searchResults = useMemo(() => {
    if (!open || !hasActiveQuery) return [];
    return buildGlobalSearchResults({
      workspace,
      hiddenViewsSet,
      scope,
      query: rawQuery,
      noteBodiesMap,
      listItemBodiesMap,
      contactBodiesMap,
      aiChatBodiesMap,
    });
  }, [
    open,
    hasActiveQuery,
    workspace,
    hiddenViewsSet,
    scope,
    rawQuery,
    noteBodiesMap,
    listItemBodiesMap,
    contactBodiesMap,
    aiChatBodiesMap,
  ]);

  const flatNavigableItems = useMemo<GlobalSearchResultItem[]>(() => {
    if (hasActiveQuery) return searchResults;
    return [...emptyState.recentItems, ...emptyState.viewShortcuts];
  }, [hasActiveQuery, searchResults, emptyState]);

  useEffect(() => {
    setSelectedIndex(0);
    setExpandedSnippetNoteIds(new Set());
  }, [query, scope]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-gs-idx="${selectedIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex, open]);

  if (!open) return null;

  const activateItem = (
    item: GlobalSearchResultItem,
    modKey = false,
    snippet?: MatchingSnippetItem,
  ) => {
    if (rawQuery) {
      setRecentSearches(saveRecentGlobalSearch(rawQuery));
    }
    const noteSearchHighlight =
      item.kind === "note" && rawQuery
        ? buildNoteQuickSearchHighlight(rawQuery, snippet)
        : undefined;
    onClose();
    onExecuteAction(item.action, {
      newTab: modKey,
      noteSearchHighlight,
    });
  };

  const renderLeadingIcon = (
    item: GlobalSearchResultItem,
    isSelected: boolean,
  ) => {
    const iconColor = isSelected ? "var(--accent)" : "var(--text-muted)";
    if (item.kind === "note") {
      return (
        <NotePageIcon
          icon={item.dynamicIcon}
          className="w-4 h-4 shrink-0"
          style={{ color: iconColor }}
        />
      );
    }
    if (item.kind === "list_scope" || item.kind === "list_item") {
      if (item.dynamicIcon) {
        return (
          <ListIcon
            name={item.dynamicIcon}
            className="w-4 h-4 shrink-0"
            style={{
              color: isSelected
                ? "var(--accent)"
                : item.accentColor || "var(--text-muted)",
            }}
          />
        );
      }
    }
    if (item.dynamicIcon) {
      return (
        <DynamicIcon
          name={item.dynamicIcon}
          className="w-4 h-4 shrink-0"
          style={{
            color: isSelected
              ? "var(--accent)"
              : item.accentColor || "var(--text-muted)",
          }}
        />
      );
    }
    const ViewIcon = VIEW_META_MAP[item.viewId]?.icon || Search;
    return (
      <ViewIcon
        className="w-4 h-4 shrink-0"
        style={{
          color: isSelected
            ? "var(--accent)"
            : item.accentColor || "var(--text-muted)",
        }}
      />
    );
  };

  const renderStandardRow = (
    item: GlobalSearchResultItem,
    idx: number,
  ) => {
    const isSelected = idx === selectedIndex;
    const metaLabel =
      item.kind === "view"
        ? item.subtitle
        : [item.domainLabel, item.subtitle].filter(Boolean).join(" · ");

    return (
      <button
        key={item.id}
        type="button"
        data-gs-idx={idx}
        onMouseEnter={() => setSelectedIndex(idx)}
        onClick={(e) => activateItem(item, e.ctrlKey || e.metaKey)}
        className="w-full px-2.5 py-2 rounded-xl flex flex-col gap-1 text-left transition-colors cursor-pointer"
        style={{
          backgroundColor: isSelected ? "var(--accent-soft)" : "transparent",
        }}
      >
        <div className="w-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {renderLeadingIcon(item, isSelected)}
            <span
              className="text-xs font-medium truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {hasActiveQuery ? (
                <HighlightedText text={item.title} query={rawQuery} />
              ) : (
                item.title
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {metaLabel && (
              <span
                className="text-[11px] truncate max-w-[190px] sm:max-w-[240px] tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {metaLabel}
              </span>
            )}
            {isSelected && (
              <CornerDownLeft
                className="w-3.5 h-3.5 shrink-0 hidden sm:block"
                style={{ color: "var(--accent)" }}
              />
            )}
          </div>
        </div>

        {hasActiveQuery && item.snippet && (
          <p
            className="pl-6.5 text-[11.5px] leading-relaxed line-clamp-2"
            style={{ color: "var(--text-secondary)" }}
          >
            <HighlightedText text={item.snippet} query={rawQuery} />
          </p>
        )}
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-start justify-center sm:pt-[8vh] sm:px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Global Master Search"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full h-[100dvh] sm:h-auto sm:max-h-[84vh] sm:max-w-3xl sm:rounded-2xl sm:border overflow-hidden flex flex-col-reverse sm:flex-col animate-folio-sheet-up sm:animate-none"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setSelectedIndex((prev) =>
              flatNavigableItems.length === 0
                ? 0
                : (prev + 1) % flatNavigableItems.length,
            );
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setSelectedIndex((prev) =>
              flatNavigableItems.length === 0
                ? 0
                : (prev - 1 + flatNavigableItems.length) %
                  flatNavigableItems.length,
            );
          } else if (e.key === "Enter") {
            const target = flatNavigableItems[selectedIndex];
            if (target) {
              e.preventDefault();
              activateItem(target, e.ctrlKey || e.metaKey);
            }
          }
        }}
      >
        {/* 1. Search Input (bottom-pinned on mobile for thumb reach, top on desktop) */}
        <div
          className="px-3.5 py-2.5 sm:py-0 sm:h-13 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] sm:pb-0 flex items-center gap-2.5 border-t sm:border-t-0 sm:border-b shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <Search
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search everything across Kanso: notes, lists, tasks, books, contacts..."
            className="flex-1 min-w-0 bg-transparent text-base sm:text-sm outline-none"
            style={{ color: "var(--text-primary)" }}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="h-9 sm:h-7 px-2.5 sm:px-2 rounded-lg text-xs sm:text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Global Search"
            className="hidden sm:flex h-7 w-7 items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2. Scope Tabs (right above input on mobile, right below input on desktop) */}
        <div
          className="px-3 py-1.5 flex items-center gap-1 overflow-x-auto border-t sm:border-t-0 sm:border-b shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          {visibleScopes.map((opt) => {
            const active = scope === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setScope(opt.id);
                  inputRef.current?.focus();
                }}
                className="h-8 sm:h-7 px-2.5 rounded-lg text-xs sm:text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* 3. Scrollable Results & Empty State */}
        <div
          ref={listRef}
          className="flex-1 min-h-0 sm:max-h-[58vh] overflow-y-auto p-2.5 sm:p-2.5 space-y-3"
        >
          {!hasActiveQuery ? (
            <>
              {/* Recent Searches */}
              {recentSearches.length > 0 && (
                <section className="space-y-1.5">
                  <div className="px-2 flex items-center justify-between">
                    <span
                      className="text-[10.5px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <History className="w-3 h-3" />
                      Recent Searches
                    </span>
                    <button
                      type="button"
                      onClick={() => setRecentSearches(clearRecentGlobalSearches())}
                      className="text-[11px] hover:underline cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-1">
                    {recentSearches.map((term) => (
                      <div
                        key={term}
                        className="inline-flex items-center rounded-lg border transition-colors"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setQuery(term);
                            inputRef.current?.focus();
                          }}
                          className="pl-2.5 pr-1.5 py-1.5 sm:py-1 text-xs flex items-center gap-1.5 cursor-pointer"
                          style={{ color: "var(--text-primary)" }}
                        >
                          <Clock
                            className="w-3 h-3 shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          />
                          <span className="truncate max-w-[180px]">{term}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setRecentSearches(removeRecentGlobalSearch(term))
                          }
                          aria-label={`Remove recent search ${term}`}
                          className="pr-2 pl-0.5 py-1.5 sm:py-1 hover:text-[var(--text-primary)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Recent Items */}
              {emptyState.recentItems.length > 0 && (
                <section className="space-y-1">
                  <div className="px-2 flex items-center justify-between">
                    <span
                      className="text-[10.5px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Sparkles className="w-3 h-3" />
                      Recently Updated
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {emptyState.recentItems.map((item, idx) =>
                      renderStandardRow(item, idx),
                    )}
                  </div>
                </section>
              )}

              {/* Quick View Shortcuts */}
              {emptyState.viewShortcuts.length > 0 && (
                <section className="space-y-1">
                  <div className="px-2">
                    <span
                      className="text-[10.5px] font-semibold uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Quick View Shortcuts
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {emptyState.viewShortcuts.map((item, offsetIdx) =>
                      renderStandardRow(
                        item,
                        emptyState.recentItems.length + offsetIdx,
                      ),
                    )}
                  </div>
                </section>
              )}
            </>
          ) : searchResults.length === 0 ? (
            <div
              className="py-12 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No items across Kanso match &ldquo;{rawQuery}&rdquo;
            </div>
          ) : (
            <div className="space-y-1">
              {searchResults.map((item, idx) => {
                const isSelected = idx === selectedIndex;

                // Notes reuse the exact expandable multi-paragraph Notes Master Search flow
                if (item.kind === "note") {
                  const matches = item.matchingSnippets || [];
                  const noteId =
                    item.action.kind === "note_item"
                      ? item.action.payload.noteId
                      : undefined;
                  const isSnippetsExpanded = Boolean(
                    noteId && expandedSnippetNoteIds.has(noteId),
                  );
                  const visibleMatches = isSnippetsExpanded
                    ? matches
                    : matches.slice(0, 3);
                  const extraMatchesCount = isSnippetsExpanded
                    ? 0
                    : Math.max(0, matches.length - 3);

                  return (
                    <div
                      key={item.id}
                      role="group"
                      data-gs-idx={idx}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className="w-full rounded-xl border p-2.5 text-left transition-colors space-y-1.5"
                      style={{
                        backgroundColor: isSelected
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: isSelected
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={(e) => activateItem(item, e.ctrlKey || e.metaKey)}
                        className="w-full flex items-center justify-between gap-2.5 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <NotePageIcon
                            icon={item.dynamicIcon}
                            className="w-4 h-4 shrink-0"
                            style={{
                              color: isSelected
                                ? "var(--accent)"
                                : "var(--text-muted)",
                            }}
                          />
                          <span
                            className="text-xs font-semibold truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            <HighlightedText text={item.title} query={rawQuery} />
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className="text-[11px] truncate max-w-[180px] tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {matches.length > 0
                              ? `${matches.length} ${matches.length === 1 ? "match" : "matches"} · Note${item.subtitle ? ` · ${item.subtitle}` : ""}`
                              : `Note${item.subtitle ? ` · ${item.subtitle}` : ""}`}
                          </span>
                          {isSelected && (
                            <CornerDownLeft
                              className="w-3 h-3 shrink-0 hidden sm:block"
                              style={{ color: "var(--accent)" }}
                            />
                          )}
                        </div>
                      </button>

                      {visibleMatches.length > 0 && (
                        <div className="space-y-1 pl-6">
                          {visibleMatches.map((snippet, pIdx) => (
                            <button
                              key={pIdx}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                activateItem(
                                  item,
                                  e.ctrlKey || e.metaKey,
                                  snippet,
                                );
                              }}
                              title="Jump to this paragraph in note"
                              className="w-full text-left text-[11.5px] leading-relaxed rounded-md px-2 py-1 border border-transparent hover:border-[var(--accent)]/45 hover:bg-[var(--bg-surface-hover)] transition-colors line-clamp-2 cursor-pointer"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                color: "var(--text-secondary)",
                              }}
                            >
                              <HighlightedText
                                text={snippet.text}
                                query={rawQuery}
                              />
                            </button>
                          ))}
                          {extraMatchesCount > 0 && noteId && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedSnippetNoteIds((prev) => {
                                  const next = new Set(prev);
                                  next.add(noteId);
                                  return next;
                                });
                              }}
                              className="text-[10.5px] font-mono tabular-nums pl-1 hover:underline cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              +{extraMatchesCount} more matching{" "}
                              {extraMatchesCount === 1
                                ? "paragraph"
                                : "paragraphs"}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }

                return renderStandardRow(item, idx);
              })}
            </div>
          )}
        </div>

        {/* 4. Mobile Top Header Bar / Desktop Footer Hints */}
        <div
          className="px-4 py-3 sm:px-3.5 sm:py-2 border-b sm:border-b-0 sm:border-t flex items-center justify-between gap-2 shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
            color: "var(--text-muted)",
          }}
        >
          <div className="flex sm:hidden items-center justify-between w-full gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Search
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span
                className="font-display text-sm font-semibold truncate"
                style={{ color: "var(--text-primary)" }}
              >
                Global Search
              </span>
              {hasActiveQuery && (
                <span className="text-[11px] font-mono tabular-nums">
                  {searchResults.length}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Global Search"
              className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
              style={{ color: "var(--text-secondary)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="hidden sm:flex items-center justify-between w-full text-[11px] tabular-nums">
            <span>
              {hasActiveQuery
                ? `${searchResults.length} results · ↑↓ navigate · Enter open`
                : "↑↓ navigate · Enter open · Esc close"}
            </span>
            <span>Ctrl+Enter opens Notes / Lists / AI Chats in new tab</span>
          </div>
        </div>
      </div>
    </div>
  );
};
