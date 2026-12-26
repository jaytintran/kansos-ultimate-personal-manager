import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  FileText,
  FolderOpen,
  FolderPlus,
  List,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { Entry, NoteBodyRecord, NoteNotebook } from "../../types";
import { getNoteEffectiveMeta } from "../../lib/notePreviewCache";
import {
  getNotebookAncestorChain,
  getNotebookDescendantIds,
} from "../../lib/noteGraphUtils";
import { resolveSpaceOrNotebookIcon } from "../../lib/noteSpaceUtils";

const resolveNotebookIconName = (rawIcon?: string): string =>
  resolveSpaceOrNotebookIcon(rawIcon, "BookOpen");
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { TruncatedNoteTitle } from "./TruncatedNoteTitle";
import { SplitNoteEditorPane } from "./SplitNoteEditorPane";

export type SplitPaneDensity = "compact" | "default";

const SPLIT_WIDTH_STORAGE_KEY = "kanso_notes_split_pane_width_v1";
const SPLIT_DENSITY_STORAGE_KEY = "kanso_notes_split_pane_density_v1";
const DEFAULT_SPLIT_WIDTH = 328;
const MIN_SPLIT_WIDTH = 250;
const MAX_SPLIT_WIDTH = 560;

function loadSplitWidth(): number {
  if (typeof localStorage === "undefined") return DEFAULT_SPLIT_WIDTH;
  try {
    const raw = localStorage.getItem(SPLIT_WIDTH_STORAGE_KEY);
    const num = raw ? Number(raw) : NaN;
    if (!Number.isFinite(num)) return DEFAULT_SPLIT_WIDTH;
    return Math.max(MIN_SPLIT_WIDTH, Math.min(MAX_SPLIT_WIDTH, Math.round(num)));
  } catch {
    return DEFAULT_SPLIT_WIDTH;
  }
}

function loadSplitDensity(): SplitPaneDensity {
  if (typeof localStorage === "undefined") return "default";
  try {
    const raw = localStorage.getItem(SPLIT_DENSITY_STORAGE_KEY);
    return raw === "compact" ? "compact" : "default";
  } catch {
    return "default";
  }
}

interface NotebookSplitWorkspaceProps {
  scopeKind: string;
  activeNotebookId: string | null;
  activeNotebook: NoteNotebook | null;
  notebooks: NoteNotebook[];
  notebookMap: Map<string, NoteNotebook>;
  notebookChildrenMap: Map<string, NoteNotebook[]>;
  notebookStatsMap: Map<
    string,
    { totalNotes: number; totalSubNotebooks: number; latestUpdatedMs: number }
  >;
  notes: Entry[];
  allActiveNotes: Entry[];
  noteBodiesMap: Map<string, NoteBodyRecord>;
  selectedNoteId: string | null;
  includeNested: boolean;
  onToggleIncludeNested: (next: boolean) => void;
  showIcon: boolean;
  wrapTitle: boolean;
  subNotebookWrapTitle: boolean;
  connectionsOpen: boolean;
  onSelectNote: (noteId: string) => void;
  onOpenNote: (
    noteId: string,
    options?: { newTab?: boolean; preview?: boolean },
  ) => void;
  onSwitchNotebookScope: (notebookId: string | null) => void;
  onCreateNote: (options?: {
    notebookId?: string | null;
    parentId?: string | null;
  }) => void;
  onCreateSubNotebook: (parentId: string | null) => void;
  onNoteContextMenu: (note: Entry, e: React.MouseEvent) => void;
  onOpenMobileNoteSheet: (note: Entry) => void;
  onTogglePin: (note: Entry) => void;
  onRequestMoveNote: (note: Entry) => void;
  onToggleConnections: (noteId: string) => void;
  onNotebookContextMenu?: (nb: NoteNotebook, e: React.MouseEvent) => void;
}

export const NotebookSplitWorkspace: React.FC<NotebookSplitWorkspaceProps> = ({
  scopeKind,
  activeNotebookId,
  activeNotebook,
  notebooks,
  notebookMap,
  notebookChildrenMap,
  notebookStatsMap,
  notes,
  allActiveNotes,
  noteBodiesMap,
  selectedNoteId,
  includeNested,
  onToggleIncludeNested,
  showIcon,
  wrapTitle,
  subNotebookWrapTitle,
  connectionsOpen,
  onSelectNote,
  onOpenNote,
  onSwitchNotebookScope,
  onCreateNote,
  onCreateSubNotebook,
  onNoteContextMenu,
  onOpenMobileNoteSheet,
  onTogglePin,
  onRequestMoveNote,
  onToggleConnections,
  onNotebookContextMenu,
}) => {
  const [paneWidth, setPaneWidth] = useState<number>(() => loadSplitWidth());
  const [density, setDensity] = useState<SplitPaneDensity>(() => loadSplitDensity());
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true,
  );
  const [isResizing, setIsResizing] = useState(false);
  const [mobilePane, setMobilePane] = useState<"list" | "editor">("list");
  const [inlineQuery, setInlineQuery] = useState("");
  const [scopePickerOpen, setScopePickerOpen] = useState(false);
  const [scopePickerQuery, setScopePickerQuery] = useState("");
  const [subNbCollapsed, setSubNbCollapsed] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const scopePickerRef = useRef<HTMLDivElement>(null);
  const listScrollRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!scopePickerOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        scopePickerRef.current &&
        !scopePickerRef.current.contains(e.target as Node)
      ) {
        setScopePickerOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setScopePickerOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("touchstart", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("touchstart", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [scopePickerOpen]);

  // Reset inline search when switching notebooks
  useEffect(() => {
    setInlineQuery("");
    setScopePickerOpen(false);
  }, [activeNotebookId, scopeKind]);

  const handleSetDensity = (next: SplitPaneDensity) => {
    setDensity(next);
    try {
      localStorage.setItem(SPLIT_DENSITY_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const startResize = (e: React.PointerEvent) => {
    if (!isDesktop) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = paneWidth;
    setIsResizing(true);
    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    let latest = startWidth;
    const onMove = (ev: PointerEvent) => {
      const delta = ev.clientX - startX;
      latest = Math.max(
        MIN_SPLIT_WIDTH,
        Math.min(MAX_SPLIT_WIDTH, Math.round(startWidth + delta)),
      );
      setPaneWidth(latest);
    };
    const onUp = () => {
      setIsResizing(false);
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      try {
        localStorage.setItem(SPLIT_WIDTH_STORAGE_KEY, String(latest));
      } catch {
        // ignore storage errors
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const isSingleNotebookView = scopeKind === "notebook" && Boolean(activeNotebook);
  const parentNotebook = activeNotebook?.parentId
    ? notebookMap.get(activeNotebook.parentId) ?? null
    : null;
  const showSubNbSection =
    isSingleNotebookView || scopeKind === "all";

  const directSubNotebooks = useMemo(() => {
    const baseList = isSingleNotebookView && activeNotebook
      ? notebookChildrenMap.get(activeNotebook.id) || []
      : scopeKind === "all"
        ? notebooks.filter((nb) => !nb.parentId || !notebookMap.has(nb.parentId))
        : [];
    const q = inlineQuery.trim().toLowerCase();
    if (!q) return baseList;
    if (isSingleNotebookView && activeNotebook) {
      const descIds = getNotebookDescendantIds(activeNotebook.id, notebooks);
      return notebooks.filter(
        (nb) => descIds.has(nb.id) && nb.name.toLowerCase().includes(q),
      );
    }
    return baseList.filter((nb) => nb.name.toLowerCase().includes(q));
  }, [
    isSingleNotebookView,
    activeNotebook,
    scopeKind,
    notebookChildrenMap,
    notebooks,
    notebookMap,
    inlineQuery,
  ]);

  const filteredSplitNotes = useMemo(() => {
    const q = inlineQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) => {
      const titleMatch = (n.title || "").toLowerCase().includes(q);
      const tagMatch = (n.tags || []).some((t) => t.toLowerCase().includes(q));
      const meta = getNoteEffectiveMeta(n, noteBodiesMap);
      const bodyMatch = (meta.previewText || "").toLowerCase().includes(q);
      return titleMatch || tagMatch || bodyMatch;
    });
  }, [notes, inlineQuery, noteBodiesMap]);

  // Separate Notes, Book Notes, and List Notes when books/lists are present
  const hasRichTypes = useMemo(
    () =>
      filteredSplitNotes.some(
        (n) => Boolean(n.bookLink) || (n.listItemLinks || []).length > 0,
      ),
    [filteredSplitNotes],
  );

  const noteGroups = useMemo(() => {
    if (!hasRichTypes) {
      return [
        {
          key: "all",
          label: "",
          icon: FileText,
          items: filteredSplitNotes,
        },
      ];
    }
    const regular = filteredSplitNotes.filter(
      (n) => !n.bookLink && (n.listItemLinks || []).length === 0,
    );
    const books = filteredSplitNotes.filter((n) => Boolean(n.bookLink));
    const lists = filteredSplitNotes.filter(
      (n) => !n.bookLink && (n.listItemLinks || []).length > 0,
    );
    return [
      { key: "notes", label: "Notes", icon: FileText, items: regular },
      { key: "books", label: "Book Notes", icon: BookOpen, items: books },
      { key: "lists", label: "List Notes", icon: List, items: lists },
    ].filter((g) => g.items.length > 0);
  }, [hasRichTypes, filteredSplitNotes]);

  const flatOrderedNoteIds = useMemo(() => {
    const ids: string[] = [];
    for (const g of noteGroups) {
      if (hasRichTypes && collapsedGroups[g.key]) continue;
      for (const n of g.items) ids.push(n.id);
    }
    return ids;
  }, [noteGroups, hasRichTypes, collapsedGroups]);

  const subPageCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of allActiveNotes) {
      if (!n.archived && n.parentId) {
        counts.set(n.parentId, (counts.get(n.parentId) || 0) + 1);
      }
    }
    return counts;
  }, [allActiveNotes]);

  const activeNote = useMemo(() => {
    if (selectedNoteId) {
      const exact = filteredSplitNotes.find((n) => n.id === selectedNoteId);
      if (exact) return exact;
    }
    return filteredSplitNotes[0] ?? null;
  }, [filteredSplitNotes, selectedNoteId]);

  const activeSubPages = useMemo(
    () =>
      activeNote
        ? allActiveNotes.filter((n) => !n.archived && n.parentId === activeNote.id)
        : [],
    [activeNote, allActiveNotes],
  );

  const activeNotebookChain = useMemo(
    () =>
      activeNote?.notebookId
        ? getNotebookAncestorChain(activeNote.notebookId, notebookMap)
        : [],
    [activeNote, notebookMap],
  );

  // Flattened tree list for the sticky Scope Picker dropdown
  const scopePickerOptions = useMemo(() => {
    const out: Array<{ nb: NoteNotebook; depth: number; pathLabel: string }> = [];
    const visit = (parentId: string | null, depth: number, prefix: string[]) => {
      const children =
        parentId === null
          ? notebooks.filter((nb) => !nb.parentId || !notebookMap.has(nb.parentId))
          : notebookChildrenMap.get(parentId) || [];
      for (const nb of children) {
        const nextPrefix = [...prefix, nb.name];
        out.push({ nb, depth, pathLabel: nextPrefix.join(" / ") });
        visit(nb.id, depth + 1, nextPrefix);
      }
    };
    visit(null, 0, []);
    const q = scopePickerQuery.trim().toLowerCase();
    if (!q) return out;
    return out.filter(
      (item) =>
        item.nb.name.toLowerCase().includes(q) ||
        item.pathLabel.toLowerCase().includes(q),
    );
  }, [notebooks, notebookMap, notebookChildrenMap, scopePickerQuery]);

  // Show notebook name only when not scoped to a single notebook directly
  const showNotebookLabelOnRow = !isSingleNotebookView || includeNested;

  // ArrowUp / ArrowDown keyboard navigation inside the left pane
  const handleLeftPaneKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    if (flatOrderedNoteIds.length === 0) return;

    e.preventDefault();
    const currentId = activeNote?.id ?? null;
    const idx = currentId ? flatOrderedNoteIds.indexOf(currentId) : -1;
    const nextIdx =
      e.key === "ArrowDown"
        ? idx < 0
          ? 0
          : Math.min(flatOrderedNoteIds.length - 1, idx + 1)
        : idx <= 0
          ? 0
          : idx - 1;
    const nextId = flatOrderedNoteIds[nextIdx];
    if (!nextId) return;
    onSelectNote(nextId);
    const el = rowRefs.current[nextId];
    el?.scrollIntoView({ block: "nearest" });
  };

  const scopeLabel = activeNotebook
    ? activeNotebook.name
    : scopeKind === "all"
      ? "All Notes"
      : scopeKind === "pinned"
        ? "Pinned"
        : scopeKind === "book_notes"
          ? "Book Notes"
          : scopeKind === "list_notes"
            ? "List Notes"
            : scopeKind === "archive"
              ? "Archive"
              : "Notes";

  const scopeIcon = activeNotebook
    ? resolveNotebookIconName(activeNotebook.icon)
    : null;

  const isCompact = density === "compact";

  return (
    <div
      className="flex-1 min-h-0 rounded-xl border overflow-hidden flex flex-col md:flex-row"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: isResizing ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      {/* Left Pane (Resizable on Desktop, Full Master List on Mobile) */}
      <div
        tabIndex={-1}
        onKeyDown={handleLeftPaneKeyDown}
        className={`${
          mobilePane === "list" ? "flex" : "hidden"
        } md:flex w-full shrink-0 flex-1 md:flex-none min-h-0 flex-col md:border-r focus:outline-none relative`}
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          width: isDesktop ? `${paneWidth}px` : undefined,
        }}
      >
        {/* Sticky Scope Picker + Controls Header */}
        <div
          className="sticky top-0 z-20 shrink-0 px-2.5 py-2 border-b space-y-2"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Row 1: Scope Picker Dropdown + New Note Button */}
          <div className="flex items-center gap-1.5 relative" ref={scopePickerRef}>
            <button
              type="button"
              onClick={() => {
                setScopePickerQuery("");
                setScopePickerOpen((v) => !v);
              }}
              aria-haspopup="listbox"
              aria-expanded={scopePickerOpen}
              title="Switch notebook scope"
              className="flex-1 min-w-0 h-9 md:h-8 px-2.5 rounded-lg border flex items-center justify-between gap-2 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: scopePickerOpen
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <span className="flex items-center gap-2 min-w-0 flex-1">
                {scopeIcon ? (
                  <DynamicIcon
                    name={scopeIcon}
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                ) : scopeKind === "all" ? (
                  <FolderOpen
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                ) : (
                  <Sparkles
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                )}
                <span className="text-xs font-semibold truncate">{scopeLabel}</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {filteredSplitNotes.length}
                </span>
                <ChevronsUpDown
                  className="w-3.5 h-3.5 opacity-70"
                  style={{ color: "var(--text-muted)" }}
                />
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onCreateNote({
                  notebookId: activeNotebook?.id ?? null,
                  parentId: null,
                })
              }
              title="New note in current scope"
              aria-label="New note in current scope"
              className="w-9 h-9 md:w-8 md:h-8 rounded-lg border inline-flex items-center justify-center transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Plus className="w-4 h-4" />
            </button>

            {/* In-pane Scope Picker Popover */}
            {scopePickerOpen && (
              <div
                role="listbox"
                aria-label="Switch notebook"
                className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 rounded-xl border shadow-xl overflow-hidden flex flex-col max-h-[340px]"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                }}
              >
                <div
                  className="p-2 border-b flex items-center gap-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Search
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    autoFocus
                    value={scopePickerQuery}
                    onChange={(e) => setScopePickerQuery(e.target.value)}
                    placeholder="Jump to notebook..."
                    className="flex-1 min-w-0 bg-transparent text-xs focus:outline-none"
                    style={{ color: "var(--text-primary)" }}
                  />
                  {scopePickerQuery && (
                    <button
                      type="button"
                      onClick={() => setScopePickerQuery("")}
                      className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="overflow-y-auto p-1 space-y-0.5">
                  {!scopePickerQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        onSwitchNotebookScope(null);
                        setScopePickerOpen(false);
                      }}
                      className="w-full h-8 px-2.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor:
                          scopeKind === "all" ? "var(--accent-soft)" : undefined,
                        color:
                          scopeKind === "all"
                            ? "var(--accent)"
                            : "var(--text-primary)",
                      }}
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                        <span>All Notes</span>
                      </span>
                    </button>
                  )}

                  {scopePickerOptions.length === 0 ? (
                    <div
                      className="px-3 py-4 text-center text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No matching notebooks.
                    </div>
                  ) : (
                    scopePickerOptions.map(({ nb, depth }) => {
                      const active = activeNotebookId === nb.id;
                      const stats = notebookStatsMap.get(nb.id);
                      return (
                        <button
                          key={nb.id}
                          type="button"
                          onClick={() => {
                            onSwitchNotebookScope(nb.id);
                            setScopePickerOpen(false);
                          }}
                          className="w-full min-h-[30px] pr-2.5 py-1 rounded-lg flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                          style={{
                            paddingLeft: `${10 + depth * 14}px`,
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : undefined,
                            color: active
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <DynamicIcon
                              name={resolveNotebookIconName(nb.icon)}
                              className="w-3.5 h-3.5 shrink-0 opacity-85"
                            />
                            <span
                              className={
                                subNotebookWrapTitle
                                  ? "whitespace-normal break-words text-left leading-snug"
                                  : "truncate"
                              }
                            >
                              {nb.name}
                            </span>
                          </span>
                          <span
                            className="text-[10.5px] font-mono tabular-nums shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {stats?.totalNotes ?? 0}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Row 2: Compact Inline Search + Direct/Nested + Density */}
          <div className="flex items-center gap-1.5">
            <div
              className="flex-1 min-w-0 h-7 px-2 rounded-lg border flex items-center gap-1.5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Search
                className="w-3 h-3 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={inlineQuery}
                onChange={(e) => setInlineQuery(e.target.value)}
                placeholder="Filter notes…"
                aria-label="Filter notes in split pane"
                className="flex-1 min-w-0 bg-transparent text-[11.5px] focus:outline-none"
                style={{ color: "var(--text-primary)" }}
              />
              {inlineQuery && (
                <button
                  type="button"
                  onClick={() => setInlineQuery("")}
                  aria-label="Clear filter"
                  className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {isSingleNotebookView && (
              <div
                className="inline-grid grid-cols-2 p-0.5 rounded-lg border shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                role="group"
                aria-label="Note scope depth"
              >
                <button
                  type="button"
                  onClick={() => onToggleIncludeNested(false)}
                  aria-pressed={!includeNested}
                  title="Show only notes directly in this notebook"
                  className="h-5 px-1.5 rounded text-[10px] font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: !includeNested
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: !includeNested
                      ? "var(--accent)"
                      : "var(--text-muted)",
                  }}
                >
                  Direct
                </button>
                <button
                  type="button"
                  onClick={() => onToggleIncludeNested(true)}
                  aria-pressed={includeNested}
                  title="Include notes from nested sub-notebooks"
                  className="h-5 px-1.5 rounded text-[10px] font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: includeNested
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: includeNested
                      ? "var(--accent)"
                      : "var(--text-muted)",
                  }}
                >
                  All
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleSetDensity(isCompact ? "default" : "compact")}
              title={
                isCompact
                  ? "Switch to Default row density"
                  : "Switch to Compact row density"
              }
              aria-label={`Row density: ${isCompact ? "Compact" : "Default"}`}
              className="h-7 px-1.5 rounded-lg border text-[10px] font-medium shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                backgroundColor: isCompact
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: isCompact
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: isCompact ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {isCompact ? "Compact" : "Default"}
            </button>
          </div>
        </div>

        {/* Scrollable Left Pane Body */}
        <div
          ref={listScrollRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain"
        >
          {/* Breadcrumb Back to Parent */}
          {isSingleNotebookView && parentNotebook && (
            <button
              type="button"
              onClick={() => onSwitchNotebookScope(parentNotebook.id)}
              className="w-full px-3 py-1.5 border-b flex items-center gap-1.5 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <ArrowLeft className="w-3 h-3 shrink-0" />
              <span className="truncate">Back to {parentNotebook.name}</span>
            </button>
          )}

          {/* Collapsible Sub-Notebooks Section */}
          {showSubNbSection && (directSubNotebooks.length > 0 || isSingleNotebookView) && (
            <div
              className="border-b"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="px-3 py-1.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSubNbCollapsed((v) => !v)}
                  aria-expanded={!subNbCollapsed}
                  className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] cursor-pointer hover:text-[var(--text-primary)]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {subNbCollapsed ? (
                    <ChevronRight className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                  <span>
                    {isSingleNotebookView ? "Sub-notebooks" : "Notebooks"}
                  </span>
                  <span className="font-mono tabular-nums opacity-75">
                    {directSubNotebooks.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCreateSubNotebook(activeNotebook?.id ?? null)
                  }
                  title={
                    isSingleNotebookView
                      ? "New sub-notebook"
                      : "New notebook"
                  }
                  aria-label={
                    isSingleNotebookView
                      ? "New sub-notebook"
                      : "New notebook"
                  }
                  className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <FolderPlus className="w-3 h-3" />
                </button>
              </div>

              {!subNbCollapsed && directSubNotebooks.length > 0 && (
                <div className="px-1.5 pb-1.5 space-y-0.5">
                  {directSubNotebooks.map((nb) => {
                    const stats = notebookStatsMap.get(nb.id);
                    return (
                      <button
                        key={nb.id}
                        type="button"
                        onClick={() => onSwitchNotebookScope(nb.id)}
                        onContextMenu={(e) => {
                          if (onNotebookContextMenu) {
                            e.preventDefault();
                            onNotebookContextMenu(nb, e);
                          }
                        }}
                        className={`w-full px-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                          isCompact ? "py-1" : "py-1.5"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0 flex-1">
                          <DynamicIcon
                            name={resolveNotebookIconName(nb.icon)}
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                          <span
                            className={`text-xs font-medium min-w-0 ${
                              subNotebookWrapTitle
                                ? "whitespace-normal break-words leading-snug"
                                : "truncate"
                            }`}
                            style={{ color: "var(--text-primary)" }}
                          >
                            {nb.name}
                          </span>
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          <span
                            className="text-[10.5px] font-mono tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {stats?.totalNotes ?? 0}
                            {stats && stats.totalSubNotebooks > 0
                              ? ` · ${stats.totalSubNotebooks}s`
                              : ""}
                          </span>
                          <ChevronRight
                            className="w-3 h-3 opacity-45"
                            style={{ color: "var(--text-muted)" }}
                          />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Notes List (Grouped when Books/Lists exist) */}
          {filteredSplitNotes.length === 0 ? (
            <div
              className="p-6 text-center space-y-2.5"
              style={{ color: "var(--text-muted)" }}
            >
              <FileText className="w-5 h-5 mx-auto opacity-45" />
              <p className="text-xs">
                {inlineQuery.trim()
                  ? "No notes match your filter."
                  : isSingleNotebookView && !includeNested && directSubNotebooks.length > 0
                    ? "No direct notes here. Browse a sub-notebook above or switch to All."
                    : "No notes in this notebook yet."}
              </p>
              <div className="flex items-center justify-center gap-2">
                {inlineQuery.trim() ? (
                  <button
                    type="button"
                    onClick={() => setInlineQuery("")}
                    className="h-7 px-2.5 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    Clear filter
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onCreateNote({
                        notebookId: activeNotebook?.id ?? null,
                        parentId: null,
                      })
                    }
                    className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3 h-3" />
                    <span>New Note</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div>
              {noteGroups.map((group) => {
                const GroupIcon = group.icon;
                const isGroupCollapsed = hasRichTypes && Boolean(collapsedGroups[group.key]);
                return (
                  <div key={group.key}>
                    {hasRichTypes && (
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedGroups((prev) => ({
                            ...prev,
                            [group.key]: !prev[group.key],
                          }))
                        }
                        aria-expanded={!isGroupCollapsed}
                        className="w-full px-3 py-1.5 border-b flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em]">
                          {isGroupCollapsed ? (
                            <ChevronRight className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                          <GroupIcon className="w-3 h-3" />
                          <span>{group.label}</span>
                        </span>
                        <span className="text-[10.5px] font-mono tabular-nums">
                          {group.items.length}
                        </span>
                      </button>
                    )}

                    {!isGroupCollapsed && (
                      <div
                        className="divide-y"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        {group.items.map((note) => {
                          const meta = getNoteEffectiveMeta(note, noteBodiesMap);
                          const isSelected = activeNote?.id === note.id;
                          const noteNb = note.notebookId
                            ? notebookMap.get(note.notebookId)
                            : null;
                          const subCount = subPageCountMap.get(note.id) || 0;
                          const showNb =
                            showNotebookLabelOnRow &&
                            noteNb &&
                            noteNb.id !== activeNotebookId;

                          return (
                            <div
                              key={note.id}
                              ref={(el) => {
                                rowRefs.current[note.id] = el;
                              }}
                              data-no-preview-promote="true"
                              onClick={() => {
                                onSelectNote(note.id);
                                if (!isDesktop) setMobilePane("editor");
                              }}
                              onDoubleClick={() =>
                                onOpenNote(note.id, { preview: false })
                              }
                              onContextMenu={(e) => onNoteContextMenu(note, e)}
                              className={`group relative flex items-center justify-between gap-2 px-3 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] select-none ${
                                isCompact ? "py-1.5" : "py-2.5"
                              }`}
                              style={{
                                backgroundColor: isSelected
                                  ? "var(--accent-soft)"
                                  : "transparent",
                              }}
                            >
                              {/* Crisp left accent bar for selected note */}
                              {isSelected && (
                                <span
                                  aria-hidden="true"
                                  className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                                  style={{ backgroundColor: "var(--accent)" }}
                                />
                              )}

                              <div className="flex items-start gap-2 min-w-0 flex-1">
                                {showIcon && (
                                  <NotePageIcon
                                    icon={note.icon}
                                    className="w-3.5 h-3.5 mt-0.5 shrink-0"
                                    style={{
                                      color: isSelected
                                        ? "var(--accent)"
                                        : "var(--text-muted)",
                                    }}
                                  />
                                )}
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {wrapTitle ? (
                                      <span
                                        className={`font-medium leading-snug break-words min-w-0 ${
                                          isCompact ? "text-[11.5px]" : "text-xs"
                                        }`}
                                        style={{
                                          color: isSelected
                                            ? "var(--accent)"
                                            : "var(--text-primary)",
                                        }}
                                      >
                                        {note.title || "Untitled Note"}
                                      </span>
                                    ) : (
                                      <TruncatedNoteTitle
                                        as="span"
                                        title={note.title || "Untitled Note"}
                                        className={`font-medium ${
                                          isCompact ? "text-[11.5px]" : "text-xs"
                                        }`}
                                        style={{
                                          color: isSelected
                                            ? "var(--accent)"
                                            : "var(--text-primary)",
                                        }}
                                      />
                                    )}
                                    {note.pinned && (
                                      <Pin
                                        className="w-2.5 h-2.5 shrink-0"
                                        style={{ color: "var(--accent)" }}
                                      />
                                    )}
                                  </div>
                                  <div
                                    className="text-[10.5px] font-mono tabular-nums truncate"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {meta.updatedDay} · {meta.wordCount}w
                                    {subCount > 0 ? ` · ${subCount} sub` : ""}
                                    {showNb && noteNb ? ` · ${noteNb.name}` : ""}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!isDesktop) {
                                      onOpenMobileNoteSheet(note);
                                      return;
                                    }
                                    onNoteContextMenu(note, e);
                                  }}
                                  aria-label="Note actions"
                                  title="More actions"
                                  className="h-6 w-6 flex items-center justify-center rounded-md opacity-70 md:opacity-0 md:group-hover:opacity-100 hover:bg-[var(--bg-surface)] cursor-pointer"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  <MoreHorizontal className="w-3.5 h-3.5" />
                                </button>
                                <ChevronRight
                                  className="w-3.5 h-3.5 opacity-40 md:hidden"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop horizontal resize handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize split pane"
          title="Drag to resize · Double-click to reset"
          onPointerDown={startResize}
          onDoubleClick={() => {
            setPaneWidth(DEFAULT_SPLIT_WIDTH);
            try {
              localStorage.setItem(
                SPLIT_WIDTH_STORAGE_KEY,
                String(DEFAULT_SPLIT_WIDTH),
              );
            } catch {
              // ignore storage errors
            }
          }}
          className="hidden md:flex absolute top-0 bottom-0 -right-1.5 w-3 z-30 cursor-col-resize items-center justify-center group/resize touch-none"
        >
          <span
            className={`w-[3px] h-10 rounded-full transition-colors ${
              isResizing
                ? "bg-[var(--accent)]"
                : "bg-transparent group-hover/resize:bg-[var(--accent)]/65"
            }`}
          />
        </div>
      </div>

      {/* Right Pane (Live Markdown-Editable Note Pane; Mobile Detail View) */}
      <div
        className={`${
          mobilePane === "editor" ? "flex" : "hidden"
        } md:flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden`}
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        {/* Mobile Back to list bar */}
        <div
          className="md:hidden shrink-0 px-3 py-2 border-b flex items-center justify-between gap-2"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setMobilePane("list")}
            className="h-8 px-2 -ml-1 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-primary)" }}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {scopeLabel}</span>
          </button>
          {activeNote && (
            <button
              type="button"
              onClick={() => onOpenNote(activeNote.id, { preview: false })}
              className="h-8 px-2.5 rounded-lg text-xs font-medium cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              Full Page
            </button>
          )}
        </div>

        {activeNote ? (
          <SplitNoteEditorPane
            key={activeNote.id}
            note={activeNote}
            allActiveNotes={allActiveNotes}
            noteBodiesMap={noteBodiesMap}
            subPages={activeSubPages}
            notebookChain={activeNotebookChain}
            onContextMenu={(e) => onNoteContextMenu(activeNote, e)}
            onTogglePin={onTogglePin}
            onRequestMoveNote={onRequestMoveNote}
            connectionsOpen={connectionsOpen}
            onToggleConnections={onToggleConnections}
            onOpenNote={onOpenNote}
            compactHeader={isDesktop && paneWidth > 420}
          />
        ) : (
          <div
            className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2.5"
            style={{ color: "var(--text-muted)" }}
          >
            <FileText className="w-7 h-7 opacity-40" />
            <div className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
              No note selected
            </div>
            <p className="text-xs max-w-xs">
              Pick a note on the left, or create a new one in this notebook.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
