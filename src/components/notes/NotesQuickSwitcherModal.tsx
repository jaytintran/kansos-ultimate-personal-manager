import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BookOpen,
  CalendarDays,
  CornerDownLeft,
  FolderOpen,
  FolderTree,
  Library,
  ListChecks,
  Search,
  X,
} from "lucide-react";
import {
  getEffectiveEntryContent,
  useNoteBodiesSearchCache,
} from "../../lib/bodyStore";
import { getNotebookAncestorChain } from "../../lib/noteGraphUtils";
import {
  resolveNoteSpace,
  resolveSpaceOrNotebookIcon,
} from "../../lib/noteSpaceUtils";
import {
  findMatchingNoteSnippets,
  type MatchingSnippetItem,
  type QuickSwitcherSearchHighlight,
} from "../../lib/quickSwitcherUtils";
import type { Entry, NoteNotebook, NoteSpace } from "../../types";
import { isVisibleOnTimeline } from "../../utils/date";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { HighlightedText } from "../ui/HighlightedText";
import type { NotesScope } from "./NotesLeftSidebar";

export type { QuickSwitcherSearchHighlight };

interface QuickSwitcherItem {
  id: string;
  kind: "smart" | "space" | "notebook" | "note";
  title: string;
  subtitle?: string;
  scope?: NotesScope;
  noteId?: string;
  spaceIcon?: string;
  notebookIcon?: string;
  noteIcon?: string;
  smartIcon?: React.ComponentType<{
    className?: string;
    style?: React.CSSProperties;
  }>;
  matchingSnippets?: MatchingSnippetItem[];
  tags?: string[];
  score?: number;
}

interface NotesQuickSwitcherModalProps {
  open: boolean;
  onClose: () => void;
  allNotes: Entry[];
  nonTimelineCount?: number;
  timelineNotesCount?: number;
  archivedCount: number;
  bookNotesCount: number;
  listNotesCount: number;
  unfiledCount: number;
  notebooks: NoteNotebook[];
  spaces?: NoteSpace[];
  onSelectScope: (
    scope: NotesScope,
    options?: { preview?: boolean; newTab?: boolean },
  ) => void;
  onOpenNote: (
    noteId: string,
    options?: {
      newTab?: boolean;
      preview?: boolean;
      searchHighlight?: QuickSwitcherSearchHighlight;
    },
  ) => void;
}

export const NotesQuickSwitcherModal: React.FC<
  NotesQuickSwitcherModalProps
> = ({
  open,
  onClose,
  allNotes,
  nonTimelineCount,
  timelineNotesCount,
  archivedCount,
  bookNotesCount,
  listNotesCount,
  unfiledCount,
  notebooks,
  spaces = [],
  onSelectScope,
  onOpenNote,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [expandedSnippetNoteIds, setExpandedSnippetNoteIds] = useState<Set<string>>(
    () => new Set(),
  );
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const noteBodiesMap = useNoteBodiesSearchCache(open);

  const notebookMap = useMemo(
    () => new Map(notebooks.map((nb) => [nb.id, nb])),
    [notebooks],
  );

  const noteMap = useMemo(
    () => new Map(allNotes.map((n) => [n.id, n])),
    [allNotes],
  );

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedIndex(0);
    setExpandedSnippetNoteIds(new Set());
    const id = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(id);
  }, [open]);

  const resolvedTimelineCount = useMemo(
    () =>
      timelineNotesCount ??
      allNotes.filter((n) => isVisibleOnTimeline(n)).length,
    [timelineNotesCount, allNotes],
  );

  const resolvedAllCount = useMemo(
    () => nonTimelineCount ?? Math.max(0, allNotes.length - resolvedTimelineCount),
    [nonTimelineCount, allNotes.length, resolvedTimelineCount],
  );

  const baseItems = useMemo<QuickSwitcherItem[]>(() => {
    const smartItems: QuickSwitcherItem[] = [
      {
        id: "smart:all",
        kind: "smart",
        title: "All Notes",
        subtitle: `${resolvedAllCount} notes`,
        scope: { kind: "all" },
        smartIcon: BookOpen,
      },
      {
        id: "smart:notebooks",
        kind: "smart",
        title: "Notebooks",
        subtitle: `${notebooks.length} ${notebooks.length === 1 ? "notebook" : "notebooks"}`,
        scope: { kind: "notebooks" },
        smartIcon: FolderTree,
      },
      {
        id: "smart:timeline",
        kind: "smart",
        title: "Timeline",
        subtitle: `${resolvedTimelineCount} notes`,
        scope: { kind: "timeline" },
        smartIcon: CalendarDays,
      },
      {
        id: "smart:book_notes",
        kind: "smart",
        title: "Book Notes",
        subtitle: `${bookNotesCount} notes`,
        scope: { kind: "book_notes" },
        smartIcon: Library,
      },
      {
        id: "smart:list_notes",
        kind: "smart",
        title: "From Lists",
        subtitle: `${listNotesCount} notes`,
        scope: { kind: "list_notes" },
        smartIcon: ListChecks,
      },
      {
        id: "smart:unfiled",
        kind: "smart",
        title: "Unfiled",
        subtitle: `${unfiledCount} notes`,
        scope: { kind: "unfiled" },
        smartIcon: FolderOpen,
      },
      {
        id: "smart:archive",
        kind: "smart",
        title: "Archive",
        subtitle: `${archivedCount} archived`,
        scope: { kind: "archive" },
        smartIcon: Archive,
      },
    ];

    const spaceItems: QuickSwitcherItem[] = spaces.map((sp) => {
      const resolved = resolveNoteSpace({
        space: sp,
        notebooks,
        notebookMap,
        allNotes,
      });
      return {
        id: `sp:${sp.id}`,
        kind: "space",
        title: sp.name,
        subtitle: `Space · ${resolved.allMatchedNotes.length} ${
          resolved.allMatchedNotes.length === 1 ? "page" : "pages"
        }`,
        scope: { kind: "space", spaceId: sp.id },
        spaceIcon: resolveSpaceOrNotebookIcon(sp.icon, "LayoutGrid"),
      };
    });

    const notebookItems: QuickSwitcherItem[] = notebooks.map((nb) => {
      const ancestors = getNotebookAncestorChain(nb.id, notebookMap);
      const path = ancestors.map((a) => a.name).join(" / ");
      return {
        id: `nb:${nb.id}`,
        kind: "notebook",
        title: nb.name,
        subtitle: path ? `in ${path}` : "Notebook",
        scope: { kind: "notebook", notebookId: nb.id },
        notebookIcon: nb.icon || "BookOpen",
      };
    });

    const sortedNotes = [...allNotes].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return (
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
      );
    });

    const noteItems: QuickSwitcherItem[] = sortedNotes.map((note) => {
      const nb = note.notebookId ? notebookMap.get(note.notebookId) : null;
      const parent = note.parentId ? noteMap.get(note.parentId) : null;
      const parts: string[] = [];
      if (nb) parts.push(nb.name);
      if (parent) parts.push(parent.title || "Untitled Note");
      const locationLabel =
        parts.length > 0
          ? parts.join(" / ")
          : isVisibleOnTimeline(note)
            ? "Timeline"
            : "Unfiled";
      return {
        id: `note:${note.id}`,
        kind: "note",
        title: note.title || "Untitled Note",
        subtitle: locationLabel,
        noteId: note.id,
        noteIcon: note.icon,
        tags: note.tags,
      };
    });

    return [...spaceItems, ...notebookItems, ...smartItems, ...noteItems];
  }, [
    allNotes,
    resolvedAllCount,
    resolvedTimelineCount,
    archivedCount,
    bookNotesCount,
    listNotesCount,
    unfiledCount,
    notebooks,
    spaces,
    notebookMap,
    noteMap,
  ]);

  const rawQuery = query.trim();
  const normalizedQuery = rawQuery.toLowerCase();

  const filteredItems = useMemo(() => {
    if (!normalizedQuery) {
      return baseItems.slice(0, 30);
    }

    const matched: QuickSwitcherItem[] = [];

    for (const item of baseItems) {
      if (item.kind !== "note") {
        const hay = `${item.title} ${item.subtitle || ""}`.toLowerCase();
        if (hay.includes(normalizedQuery)) {
          matched.push({ ...item, score: 50 });
        }
        continue;
      }

      const note = item.noteId ? noteMap.get(item.noteId) : undefined;
      if (!note) continue;

      const titleMatch = item.title.toLowerCase().includes(normalizedQuery);
      const subtitleMatch = (item.subtitle || "")
        .toLowerCase()
        .includes(normalizedQuery);
      const tagMatch = (note.tags || []).some((t) =>
        t.toLowerCase().includes(normalizedQuery),
      );

      const bodyRec = noteBodiesMap.get(note.id);
      const html = bodyRec?.content || getEffectiveEntryContent(note);
      const matchingSnippets = findMatchingNoteSnippets(
        html,
        normalizedQuery,
        note.contentPreview,
      );

      if (titleMatch || subtitleMatch || tagMatch || matchingSnippets.length > 0) {
        const score =
          (titleMatch ? 100 : 0) +
          (matchingSnippets.length > 0 ? 40 + Math.min(matchingSnippets.length, 10) : 0) +
          (tagMatch ? 20 : 0) +
          (subtitleMatch ? 10 : 0);
        matched.push({
          ...item,
          matchingSnippets,
          score,
        });
      }
    }

    return matched
      .sort((a, b) => (b.score || 0) - (a.score || 0))
      .slice(0, 40);
  }, [baseItems, normalizedQuery, noteMap, noteBodiesMap]);

  useEffect(() => {
    setSelectedIndex(0);
    setExpandedSnippetNoteIds(new Set());
  }, [query]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-qs-idx="${selectedIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex, open]);

  if (!open) return null;

  const activateItem = (
    item: QuickSwitcherItem,
    newTab = false,
    snippet?: MatchingSnippetItem,
  ) => {
    onClose();
    if (item.kind === "note" && item.noteId) {
      const searchHighlight: QuickSwitcherSearchHighlight | undefined =
        rawQuery.length > 0
          ? {
              query: rawQuery,
              targetMatchIndex: snippet ? snippet.matchIndex : 0,
              targetSnippetText: snippet?.text,
              targetSnippetOrdinal: snippet?.snippetOrdinal ?? 0,
            }
          : undefined;
      onOpenNote(item.noteId, { newTab, searchHighlight });
    } else if (item.scope) {
      onSelectScope(item.scope);
    }
  };

  const hasActiveQuery = normalizedQuery.length > 0;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-start justify-center sm:pt-[10vh] sm:px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Master Search"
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
      >
        {/* Search Input (inset rounded dock on mobile for thumb reach, top on desktop) */}
        <div
          className="px-3.5 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] sm:px-4 sm:py-0 sm:h-12 sm:pb-0 flex items-center gap-2 border-t sm:border-t-0 sm:border-b shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <div className="flex-1 min-w-0 h-11 sm:h-auto px-3 sm:px-0 rounded-xl sm:rounded-none border sm:border-0 border-[var(--border-subtle)] bg-[var(--bg-canvas)] sm:bg-transparent flex items-center gap-2.5 transition-colors focus-within:border-[var(--accent)]">
            <Search
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  onClose();
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setSelectedIndex((prev) =>
                    filteredItems.length === 0
                      ? 0
                      : (prev + 1) % filteredItems.length,
                  );
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setSelectedIndex((prev) =>
                    filteredItems.length === 0
                      ? 0
                      : (prev - 1 + filteredItems.length) % filteredItems.length,
                  );
                } else if (e.key === "Enter") {
                  const target = filteredItems[selectedIndex];
                  if (target) {
                    e.preventDefault();
                    activateItem(target, e.ctrlKey || e.metaKey);
                  }
                }
              }}
              placeholder="Search notes..."
              aria-label="Search notes, text, and notebooks"
              className="flex-1 min-w-0 bg-transparent text-[15px] sm:text-sm outline-none placeholder:text-[var(--text-muted)]"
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
                className="h-7 w-7 sm:h-6 sm:w-6 rounded-full inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Master Search"
            className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div
          ref={listRef}
          className={`flex-1 min-h-0 sm:max-h-[60vh] overflow-y-auto p-2.5 sm:p-2 ${
            hasActiveQuery ? "space-y-1.5" : "space-y-0.5"
          }`}
        >
          {filteredItems.length === 0 ? (
            <div
              className="py-10 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No pages, paragraphs, or notebooks match &ldquo;{rawQuery}&rdquo;
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const SmartIcon = item.smartIcon;
              const matches = item.matchingSnippets || [];
              const isSnippetsExpanded = Boolean(
                item.noteId && expandedSnippetNoteIds.has(item.noteId),
              );
              const visibleMatches = isSnippetsExpanded
                ? matches
                : matches.slice(0, 3);
              const extraMatchesCount = isSnippetsExpanded
                ? 0
                : Math.max(0, matches.length - 3);

              if (hasActiveQuery && item.kind === "note") {
                return (
                  <div
                    key={item.id}
                    role="group"
                    data-qs-idx={idx}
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
                          icon={item.noteIcon}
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
                        {matches.length > 0 && (
                          <span
                            className="text-[10.5px] font-mono tabular-nums px-1.5 py-0.5 rounded"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              color: "var(--accent)",
                            }}
                          >
                            {matches.length}{" "}
                            {matches.length === 1 ? "match" : "matches"}
                          </span>
                        )}
                        {item.subtitle && (
                          <span
                            className="text-[11px] truncate max-w-[150px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {item.subtitle}
                          </span>
                        )}
                        {isSelected && (
                          <CornerDownLeft
                            className="w-3 h-3 shrink-0"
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
                            title="Jump to this section in note"
                            className="w-full text-left text-[11.5px] leading-relaxed rounded-md px-2 py-1 border border-transparent hover:border-[var(--accent)]/45 hover:bg-[var(--bg-surface-hover)] transition-colors line-clamp-2 cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            <HighlightedText text={snippet.text} query={rawQuery} />
                          </button>
                        ))}
                        {extraMatchesCount > 0 && item.noteId && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const idToExpand = item.noteId!;
                              setExpandedSnippetNoteIds((prev) => {
                                const next = new Set(prev);
                                next.add(idToExpand);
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

              return (
                <button
                  key={item.id}
                  type="button"
                  data-qs-idx={idx}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={(e) => activateItem(item, e.ctrlKey || e.metaKey)}
                  className="w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: isSelected
                      ? "var(--accent-soft)"
                      : "transparent",
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.kind === "smart" && SmartIcon ? (
                      <SmartIcon
                        className="w-4 h-4 shrink-0"
                        style={{
                          color: isSelected
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      />
                    ) : item.kind === "space" ? (
                      <DynamicIcon
                        name={item.spaceIcon || "LayoutGrid"}
                        className="w-4 h-4 shrink-0"
                        style={{
                          color: isSelected
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      />
                    ) : item.kind === "notebook" ? (
                      <DynamicIcon
                        name={item.notebookIcon || "BookOpen"}
                        className="w-4 h-4 shrink-0"
                        style={{
                          color: isSelected
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      />
                    ) : (
                      <NotePageIcon
                        icon={item.noteIcon}
                        className="w-4 h-4 shrink-0"
                        style={{
                          color: isSelected
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      />
                    )}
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
                    {item.subtitle && (
                      <span
                        className="text-[11px] truncate max-w-[160px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {item.subtitle}
                      </span>
                    )}
                    {isSelected && (
                      <CornerDownLeft
                        className="w-3 h-3 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Mobile Top Bar / Desktop Footer Hint */}
        <div
          className="px-4 h-[52px] sm:h-auto sm:px-4 sm:py-2 border-b sm:border-b-0 sm:border-t flex items-center justify-between gap-2 shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-elevated)",
            color: "var(--text-muted)",
          }}
        >
          <div className="flex sm:hidden items-center justify-between w-full gap-3">
            <h2
              className="font-display text-lg font-semibold tracking-tight truncate"
              style={{ color: "var(--text-primary)" }}
            >
              Search Notes
            </h2>
            <div className="flex items-center gap-2 shrink-0">
              {hasActiveQuery && (
                <span className="text-xs tabular-nums">
                  {filteredItems.length}{" "}
                  {filteredItems.length === 1 ? "result" : "results"}
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Master Search"
                className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                style={{ color: "var(--text-secondary)" }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="hidden sm:flex items-center justify-between w-full text-[11px]">
            <span>Up/Down to navigate · Enter to open</span>
            <span>Ctrl+Enter opens note in new tab</span>
          </div>
        </div>
      </div>
    </div>
  );
};
