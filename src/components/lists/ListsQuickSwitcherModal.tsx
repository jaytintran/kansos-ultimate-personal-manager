import React, { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, FileText, Search, X } from "lucide-react";
import {
  getEffectiveListItemContent,
  useListItemBodiesSearchCache,
} from "../../lib/bodyStore";
import {
  isReferenceList,
  resolveListSpace,
  resolveSpaceOrListIcon,
} from "../../lib/listSpaceUtils";
import { buildListTreeIndex, getListAncestors } from "../../lib/listTree";
import type {
  ListCollection,
  ListItem,
  ListItemStatus,
  ListSpace,
} from "../../types";
import { DynamicIcon, ListIcon as CollectionIcon } from "../IconLibrary";
import type { ListsSidebarScope } from "./ListsLeftSidebar";

export interface StatusMetaEntry {
  label: string;
  chipLabel: string;
  color: string;
  icon: React.ComponentType<{
    className?: string;
    style?: React.CSSProperties;
  }>;
}

interface QuickSwitcherItem {
  id: string;
  kind: "space" | "list" | "smart" | "item";
  title: string;
  subtitle?: string;
  scope?: ListsSidebarScope;
  item?: ListItem;
  spaceIcon?: string;
  listIcon?: string;
  listColor?: string;
  status?: ListItemStatus;
  isReference?: boolean;
  snippet?: string;
  score?: number;
}

interface ListsQuickSwitcherModalProps {
  open: boolean;
  onClose: () => void;
  lists: ListCollection[];
  items: ListItem[];
  spaces?: ListSpace[];
  statusOrder: ListItemStatus[];
  statusMeta: Record<ListItemStatus, StatusMetaEntry>;
  globalStatusCounts: Record<ListItemStatus, number>;
  listItemCounts: Map<string, number>;
  onSelectScope: (
    scope: ListsSidebarScope,
    options?: { newTab?: boolean; activate?: boolean },
  ) => void;
  onRevealItemInList: (item: ListItem, options?: { newTab?: boolean }) => void;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function extractPlainLines(html: string, fallbackPreview?: string): string[] {
  if (html && html.trim()) {
    const withBreaks = html
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h[1-6]|blockquote|tr|pre)>/gi, "\n");
    const stripped = decodeHtmlEntities(withBreaks.replace(/<[^>]+>/g, " "));
    const lines = stripped
      .split(/\n+/)
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    if (lines.length > 0) return lines;
  }
  const preview = fallbackPreview?.trim();
  return preview ? [preview] : [];
}

function renderHighlightedText(text: string, rawQuery: string): React.ReactNode {
  const q = rawQuery.trim();
  if (!q) return text;
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let matchIdx = lowerText.indexOf(lowerQ, cursor);
  let keyCounter = 0;

  while (matchIdx !== -1) {
    if (matchIdx > cursor) {
      parts.push(text.slice(cursor, matchIdx));
    }
    parts.push(
      <mark
        key={keyCounter++}
        className="rounded px-0.5 font-medium"
        style={{
          backgroundColor: "var(--accent-soft)",
          color: "var(--accent)",
        }}
      >
        {text.slice(matchIdx, matchIdx + q.length)}
      </mark>,
    );
    cursor = matchIdx + q.length;
    matchIdx = lowerText.indexOf(lowerQ, cursor);
  }

  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }

  return parts.length > 0 ? parts : text;
}

export const ListsQuickSwitcherModal: React.FC<ListsQuickSwitcherModalProps> = ({
  open,
  onClose,
  lists,
  items,
  spaces = [],
  statusOrder,
  statusMeta,
  globalStatusCounts,
  listItemCounts,
  onSelectScope,
  onRevealItemInList,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const itemBodiesMap = useListItemBodiesSearchCache(open);
  const treeIndex = useMemo(() => buildListTreeIndex(lists), [lists]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 15);
    return () => window.clearTimeout(timer);
  }, [open]);

  const rawQuery = query.trim();
  const normalizedQuery = rawQuery.toLowerCase();

  const results = useMemo<QuickSwitcherItem[]>(() => {
    const spaceItems: QuickSwitcherItem[] = spaces
      .map((sp) => {
        const resolved = resolveListSpace({
          space: sp,
          lists,
          listMap: treeIndex.byId,
          allItems: items,
        });
        return {
          id: `space:${sp.id}`,
          kind: "space" as const,
          title: sp.name,
          subtitle: `Space · ${resolved.allMatchedItems.length} ${
            resolved.allMatchedItems.length === 1 ? "item" : "items"
          }`,
          scope: { kind: "space", spaceId: sp.id } as ListsSidebarScope,
          spaceIcon: resolveSpaceOrListIcon(sp.icon, "LayoutGrid"),
        };
      })
      .filter((entry) => {
        if (!normalizedQuery) return true;
        return (
          entry.title.toLowerCase().includes(normalizedQuery) ||
          (entry.subtitle || "").toLowerCase().includes(normalizedQuery)
        );
      })
      .map((entry) => ({ ...entry, score: 60 }));

    const listResults: QuickSwitcherItem[] = lists
      .map((list) => {
        const ancestors = getListAncestors(list.id, treeIndex.byId);
        const pathLabel =
          ancestors.length > 1
            ? ancestors
                .slice(0, -1)
                .map((a) => a.title)
                .join(" / ")
            : "Top-level list";
        const count = listItemCounts.get(list.id) || 0;
        return {
          id: `list:${list.id}`,
          kind: "list" as const,
          title: list.title,
          subtitle: `${pathLabel} · ${count}`,
          scope: { kind: "list", listId: list.id } as ListsSidebarScope,
          listIcon: list.icon,
          listColor: list.color,
        };
      })
      .filter((entry) => {
        if (!normalizedQuery) return true;
        return (
          entry.title.toLowerCase().includes(normalizedQuery) ||
          (entry.subtitle && entry.subtitle.toLowerCase().includes(normalizedQuery))
        );
      })
      .map((entry) => ({ ...entry, score: 55 }));

    const smartItems: QuickSwitcherItem[] = statusOrder
      .map((st) => ({
        id: `smart:${st}`,
        kind: "smart" as const,
        title: `All ${statusMeta[st].label}`,
        subtitle: `${globalStatusCounts[st] || 0} items`,
        scope: { kind: "smart", status: st } as ListsSidebarScope,
        status: st,
      }))
      .filter(
        (item) =>
          !normalizedQuery || item.title.toLowerCase().includes(normalizedQuery),
      )
      .map((entry) => ({ ...entry, score: 45 }));

    const sortedItems = [...items].sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime(),
    );

    const matchedRecordItems: QuickSwitcherItem[] = [];
    for (const it of sortedItems) {
      const parentList = treeIndex.byId.get(it.listId);
      const isRef = isReferenceList(parentList);
      const ancestors = getListAncestors(it.listId, treeIndex.byId);
      const pathLabel =
        ancestors.length > 0
          ? ancestors.map((a) => a.title).join(" / ")
          : "Unassigned";
      const sm = statusMeta[it.status] || statusMeta.inbox;
      const subtitleLabel = isRef ? pathLabel : `${pathLabel} · ${sm.chipLabel}`;

      if (!normalizedQuery) {
        matchedRecordItems.push({
          id: `item:${it.id}`,
          kind: "item",
          title: it.title.trim() || "Untitled Item",
          subtitle: subtitleLabel,
          item: it,
          status: it.status,
          isReference: isRef,
          score: 30,
        });
        if (matchedRecordItems.length >= 18) break;
        continue;
      }

      const titleMatch = (it.title || "")
        .toLowerCase()
        .includes(normalizedQuery);
      const subMatch = (it.subtitle || "")
        .toLowerCase()
        .includes(normalizedQuery);
      const urlMatch = (it.url || "").toLowerCase().includes(normalizedQuery);
      const parentMatch = pathLabel.toLowerCase().includes(normalizedQuery);
      const tagMatch = (it.tags || []).some((t) =>
        t.toLowerCase().includes(normalizedQuery),
      );

      const bodyHtml =
        itemBodiesMap.get(it.id)?.content || getEffectiveListItemContent(it);
      const lines = extractPlainLines(bodyHtml, it.contentPreview);
      const matchedSnippet = lines.find((line) =>
        line.toLowerCase().includes(normalizedQuery),
      );

      if (
        titleMatch ||
        subMatch ||
        urlMatch ||
        parentMatch ||
        tagMatch ||
        Boolean(matchedSnippet)
      ) {
        const score =
          (titleMatch ? 120 : 0) +
          (subMatch ? 75 : 0) +
          (matchedSnippet ? 55 : 0) +
          (tagMatch ? 40 : 0) +
          (urlMatch ? 35 : 0) +
          (parentMatch ? 20 : 0);
        matchedRecordItems.push({
          id: `item:${it.id}`,
          kind: "item",
          title: it.title.trim() || "Untitled Item",
          subtitle: subtitleLabel,
          item: it,
          status: it.status,
          isReference: isRef,
          snippet: matchedSnippet || (subMatch ? it.subtitle : undefined),
          score,
        });
      }
    }

    if (!normalizedQuery) {
      return [
        ...matchedRecordItems,
        ...spaceItems,
        ...listResults,
        ...smartItems,
      ].slice(0, 36);
    }

    return [
      ...matchedRecordItems,
      ...spaceItems,
      ...listResults,
      ...smartItems,
    ]
      .sort((a, b) => (b.score || 0) - (a.score || 0))
      .slice(0, 44);
  }, [
    spaces,
    lists,
    items,
    treeIndex.byId,
    listItemCounts,
    statusOrder,
    statusMeta,
    globalStatusCounts,
    normalizedQuery,
    itemBodiesMap,
  ]);

  useEffect(() => {
    setSelectedIndex((prev) =>
      results.length === 0 ? 0 : Math.min(prev, results.length - 1),
    );
  }, [results.length]);

  useEffect(() => {
    const el = listRef.current?.querySelector(
      `[data-lqs-idx="${selectedIndex}"]`,
    ) as HTMLElement | null;
    el?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  const activateItem = (entry: QuickSwitcherItem, modKey: boolean) => {
    if (entry.kind === "item" && entry.item) {
      onRevealItemInList(entry.item, { newTab: modKey });
      onClose();
      return;
    }
    if (entry.scope) {
      onSelectScope(entry.scope, { newTab: modKey, activate: true });
      onClose();
    }
  };

  if (!open) return null;

  const hasActiveQuery = normalizedQuery.length > 0;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-start justify-center sm:pt-[10vh] sm:px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Master List Search"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        className="relative z-10 w-full h-[100dvh] sm:h-auto sm:max-h-[82vh] sm:max-w-2xl sm:rounded-2xl sm:border overflow-hidden flex flex-col-reverse sm:flex-col animate-folio-sheet-up sm:animate-none"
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
            setSelectedIndex((i) =>
              results.length === 0 ? 0 : (i + 1) % results.length,
            );
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setSelectedIndex((i) =>
              results.length === 0
                ? 0
                : (i - 1 + results.length) % results.length,
            );
          } else if (e.key === "Enter") {
            e.preventDefault();
            const picked = results[selectedIndex];
            if (picked) activateItem(picked, e.ctrlKey || e.metaKey);
          }
        }}
      >
        {/* Search Input (bottom-pinned on mobile, top on desktop) */}
        <div
          className="px-3.5 py-2.5 sm:py-0 sm:h-12 pb-[calc(0.625rem+env(safe-area-inset-bottom))] sm:pb-0 flex items-center gap-2.5 border-t sm:border-t-0 sm:border-b shrink-0"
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
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Master Search: list items, notes, spaces, lists..."
            className="flex-1 min-w-0 bg-transparent text-base sm:text-sm outline-none"
            style={{ color: "var(--text-primary)" }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="h-8 sm:h-6 px-2.5 sm:px-2 rounded-md text-xs sm:text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Master List Search"
            className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div
          ref={listRef}
          className="flex-1 min-h-0 sm:max-h-[60vh] overflow-y-auto p-2.5 sm:p-2 space-y-1"
        >
          {results.length === 0 ? (
            <div
              className="py-10 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No matching list items, spaces, or lists for &ldquo;{rawQuery}
              &rdquo;.
            </div>
          ) : (
            results.map((entry, idx) => {
              const isSelected = idx === selectedIndex;
              const sm =
                entry.status && !entry.isReference
                  ? statusMeta[entry.status]
                  : null;
              const StatusIcon = sm?.icon;

              return (
                <button
                  key={entry.id}
                  type="button"
                  data-lqs-idx={idx}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={(e) => activateItem(entry, e.ctrlKey || e.metaKey)}
                  className="w-full px-2.5 py-2 rounded-xl flex flex-col gap-1 text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: isSelected
                      ? "var(--accent-soft)"
                      : "transparent",
                  }}
                >
                  <div className="w-full flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {entry.kind === "space" ? (
                        <DynamicIcon
                          name={entry.spaceIcon || "LayoutGrid"}
                          className="w-4 h-4 shrink-0"
                          style={{
                            color: isSelected
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        />
                      ) : entry.kind === "list" ? (
                        <CollectionIcon
                          name={entry.listIcon || "ListChecks"}
                          className="w-4 h-4 shrink-0"
                          style={{
                            color: isSelected
                              ? "var(--accent)"
                              : entry.listColor || "var(--text-muted)",
                          }}
                        />
                      ) : entry.isReference ? (
                        <FileText
                          className="w-4 h-4 shrink-0"
                          style={{
                            color: isSelected
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        />
                      ) : StatusIcon ? (
                        <StatusIcon
                          className="w-4 h-4 shrink-0"
                          style={{ color: sm?.color || "var(--text-muted)" }}
                        />
                      ) : null}

                      <span
                        className="text-xs font-medium truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {hasActiveQuery
                          ? renderHighlightedText(entry.title, rawQuery)
                          : entry.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {entry.subtitle && (
                        <span
                          className="text-[11px] truncate max-w-[200px] font-mono tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {entry.subtitle}
                        </span>
                      )}
                      {isSelected && (
                        <CornerDownLeft
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      )}
                    </div>
                  </div>

                  {hasActiveQuery && entry.snippet && (
                    <p
                      className="pl-6.5 text-[11px] leading-relaxed line-clamp-2"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {renderHighlightedText(entry.snippet, rawQuery)}
                    </p>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Mobile Top Bar / Desktop Footer Hint */}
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
                Master List Search
              </span>
              <span className="text-[11px] font-mono tabular-nums">
                {results.length}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Master List Search"
              className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
              style={{ color: "var(--text-secondary)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="hidden sm:flex items-center justify-between w-full text-[11px]">
            <span>Up/Down to move · Enter to locate item in list</span>
            <span>Ctrl+Enter opens list in new tab</span>
          </div>
        </div>
      </div>
    </div>
  );
};
