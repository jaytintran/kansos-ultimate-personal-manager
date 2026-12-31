import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns2,
  FileText,
  FolderOpen,
  GitBranch,
  Kanban,
  LayoutGrid,
  List,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { NoteTabEditor } from "./NoteTabEditor";
import { TruncatedNoteTitle } from "./TruncatedNoteTitle";
import {
  buildNotebookChildrenMap,
  getNotebookAncestorChain,
  getNotebookDescendantIds,
} from "../../lib/noteGraphUtils";
import {
  resolveNoteSpace,
  resolveSpaceOrNotebookIcon,
} from "../../lib/noteSpaceUtils";
import { getCachedNoteWordCount } from "../../lib/notePreviewCache";
import { formatShortDate } from "../../utils/date";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import type {
  Entry,
  NoteBodyRecord,
  NoteNotebook,
  NoteSpace,
  NoteSpaceLayout,
  NoteStatus,
} from "../../types";

type SpaceSortMode = "order" | "updated" | "pinned" | "title";

const LAYOUT_TABS: Array<{
  id: NoteSpaceLayout;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "bento", label: "Portal Bento", icon: LayoutGrid },
  { id: "map", label: "Unified Map", icon: GitBranch },
  { id: "kanban", label: "Kanban", icon: Kanban },
  { id: "split", label: "Split", icon: Columns2 },
  { id: "feed", label: "Pages Feed", icon: List },
];

const STATUS_LABELS: Record<NoteStatus, string> = {
  inbox: "Inbox",
  draft: "Draft",
  active: "Active",
  evergreen: "Evergreen",
  archived: "Archived",
};

interface NoteSpaceCanvasProps {
  space: NoteSpace;
  notebooks: NoteNotebook[];
  notebookMap: Map<string, NoteNotebook>;
  allNotes: Entry[];
  noteBodiesMap: Map<string, NoteBodyRecord>;
  onEditSpace: (space: NoteSpace) => void;
  onUpdateSpace: (
    id: string,
    updates: Partial<Omit<NoteSpace, "id" | "createdAt">>,
  ) => void;
  onUnpinNoteFromSpace: (spaceId: string, noteId: string) => void;
  onOpenNote: (
    noteId: string,
    options?: { newTab?: boolean; preview?: boolean },
  ) => void;
  onOpenNotebook: (notebookId: string) => void;
  onCreateNote: (options: {
    notebookId?: string | null;
    parentId?: string | null;
  }) => void;
  onMoveNoteToNotebook: (
    noteId: string | string[],
    notebookId: string | null,
    options?: { clearParent?: boolean },
  ) => void;
  onRequestMoveNote?: (note: Entry) => void;
}

export const NoteSpaceCanvas: React.FC<NoteSpaceCanvasProps> = ({
  space,
  notebooks,
  notebookMap,
  allNotes,
  noteBodiesMap,
  onEditSpace,
  onUpdateSpace,
  onUnpinNoteFromSpace,
  onOpenNote,
  onOpenNotebook,
  onCreateNote,
  onMoveNoteToNotebook,
  onRequestMoveNote,
}) => {
  const [drilledNotebookId, setDrilledNotebookId] = useState<string | null>(
    null,
  );
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SpaceSortMode>("updated");
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>(
    {},
  );
  const [collapsedMapNodes, setCollapsedMapNodes] = useState<
    Record<string, boolean>
  >({});
  const [splitSelectedNotebookId, setSplitSelectedNotebookId] = useState<
    string | null
  >(null);
  const [splitSelectedNoteId, setSplitSelectedNoteId] = useState<string | null>(
    null,
  );
  const [splitScopePickerOpen, setSplitScopePickerOpen] = useState(false);
  const [splitScopeQuery, setSplitScopeQuery] = useState("");
  const [mobileSplitPane, setMobileSplitPane] = useState<"list" | "editor">(
    "list",
  );
  const [kanbanDragNoteId, setKanbanDragNoteId] = useState<string | null>(null);
  const [kanbanDropColKey, setKanbanDropColKey] = useState<string | null>(null);

  // Reset drill-down when switching Spaces
  useEffect(() => {
    setDrilledNotebookId(null);
    setSearch("");
    setExpandedCards({});
    setCollapsedMapNodes({});
    setSplitSelectedNotebookId(null);
    setSplitSelectedNoteId(null);
    setSplitScopePickerOpen(false);
    setSplitScopeQuery("");
    setMobileSplitPane("list");
  }, [space.id]);

  // Close scope picker dialog on Escape
  useEffect(() => {
    if (!splitScopePickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSplitScopePickerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [splitScopePickerOpen]);

  useBackHandler(splitScopePickerOpen, BACK_PRIORITY.MODAL, () => {
    setSplitScopePickerOpen(false);
  });

  useBackHandler(
    (space.defaultLayout || "bento") === "split" && mobileSplitPane === "editor",
    BACK_PRIORITY.SUBSCREEN,
    () => {
      if (typeof window !== "undefined" && window.innerWidth >= 768) {
        return false;
      }
      setMobileSplitPane("list");
      return true;
    },
  );

  const resolved = useMemo(
    () => resolveNoteSpace({ space, notebooks, notebookMap, allNotes }),
    [space, notebooks, notebookMap, allNotes],
  );

  const notebookChildrenMap = useMemo(
    () => buildNotebookChildrenMap(notebooks),
    [notebooks],
  );

  // Ensure drilledNotebookId remains valid inside this Space
  const activeDrilledNotebook = useMemo(() => {
    if (!drilledNotebookId) return null;
    if (!resolved.includedNotebookIds.has(drilledNotebookId)) return null;
    return notebookMap.get(drilledNotebookId) ?? null;
  }, [drilledNotebookId, resolved.includedNotebookIds, notebookMap]);

  // Breadcrumb trail inside Space from entry notebook down to activeDrilledNotebook
  const drilledBreadcrumbs = useMemo(() => {
    if (!activeDrilledNotebook) return [];
    const chain = getNotebookAncestorChain(
      activeDrilledNotebook.id,
      notebookMap,
    ).filter((anc) => resolved.includedNotebookIds.has(anc.id));
    return [...chain, activeDrilledNotebook];
  }, [activeDrilledNotebook, notebookMap, resolved.includedNotebookIds]);

  const activeLayout: NoteSpaceLayout = space.defaultLayout || "bento";
  const pagesPerCard = space.pagesPerCard || 5;
  const showPinnedStrip = space.showPinnedStrip !== false;
  const normalizedSearch = search.trim().toLowerCase();

  const sortNotesList = useMemo(() => {
    return (list: Entry[]): Entry[] => {
      const copy = [...list];
      copy.sort((a, b) => {
        if (sortBy === "order") {
          const ao =
            typeof a.sortOrder === "number" ? a.sortOrder : Number.MAX_SAFE_INTEGER;
          const bo =
            typeof b.sortOrder === "number" ? b.sortOrder : Number.MAX_SAFE_INTEGER;
          if (ao !== bo) return ao - bo;
        }
        if (sortBy === "pinned" || sortBy === "order") {
          const ap =
            resolved.pinnedNoteIdSet.has(a.id) || Boolean(a.pinned) ? 1 : 0;
          const bp =
            resolved.pinnedNoteIdSet.has(b.id) || Boolean(b.pinned) ? 1 : 0;
          if (ap !== bp) return bp - ap;
        }
        if (sortBy === "title") {
          return (a.title || "Untitled Note").localeCompare(
            b.title || "Untitled Note",
          );
        }
        const aTime = new Date(a.updatedAt || a.createdAt).getTime();
        const bTime = new Date(b.updatedAt || b.createdAt).getTime();
        return bTime - aTime || a.id.localeCompare(b.id);
      });
      return copy;
    };
  }, [sortBy, resolved.pinnedNoteIdSet]);

  const noteMatchesSearch = useMemo(() => {
    return (note: Entry): boolean => {
      if (!normalizedSearch) return true;
      if ((note.title || "Untitled Note").toLowerCase().includes(normalizedSearch)) {
        return true;
      }
      if ((note.tags || []).some((t) => t.toLowerCase().includes(normalizedSearch))) {
        return true;
      }
      if (note.notebookId) {
        const nbName = notebookMap.get(note.notebookId)?.name.toLowerCase() || "";
        if (nbName.includes(normalizedSearch)) return true;
      }
      return (note.contentPreview || "").toLowerCase().includes(normalizedSearch);
    };
  }, [normalizedSearch, notebookMap]);

  // Scoped notes when drilled into a specific notebook vs Space overview
  const scopedNotebookIds = useMemo(() => {
    if (!activeDrilledNotebook) return resolved.includedNotebookIds;
    const next = new Set<string>([activeDrilledNotebook.id]);
    const desc = getNotebookDescendantIds(activeDrilledNotebook.id, notebooks);
    for (const d of desc) {
      if (resolved.includedNotebookIds.has(d)) {
        next.add(d);
      }
    }
    return next;
  }, [activeDrilledNotebook, resolved.includedNotebookIds, notebooks]);

  const scopedMatchedNotes = useMemo(() => {
    const base = activeDrilledNotebook
      ? resolved.allMatchedNotes.filter(
          (n) => n.notebookId && scopedNotebookIds.has(n.notebookId),
        )
      : resolved.allMatchedNotes;
    return sortNotesList(base.filter(noteMatchesSearch));
  }, [
    activeDrilledNotebook,
    resolved.allMatchedNotes,
    scopedNotebookIds,
    sortNotesList,
    noteMatchesSearch,
  ]);

  // Direct notes mapped by notebookId (all matched notes in Space)
  const directNotesByNotebook = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const nbId of resolved.includedNotebookIds) {
      map.set(nbId, []);
    }
    for (const note of resolved.allMatchedNotes) {
      if (note.notebookId && map.has(note.notebookId)) {
        map.get(note.notebookId)!.push(note);
      }
    }
    for (const [k, list] of map.entries()) {
      map.set(k, sortNotesList(list));
    }
    return map;
  }, [resolved.includedNotebookIds, resolved.allMatchedNotes, sortNotesList]);

  // Helper: all matched notes under a notebook + its Space-included descendants
  const getSubtreeNotes = useMemo(() => {
    return (nbId: string): Entry[] => {
      const desc = getNotebookDescendantIds(nbId, notebooks);
      const ids = new Set<string>([nbId]);
      for (const d of desc) {
        if (resolved.includedNotebookIds.has(d)) ids.add(d);
      }
      const collected: Entry[] = [];
      for (const id of ids) {
        const list = directNotesByNotebook.get(id);
        if (list) collected.push(...list);
      }
      return sortNotesList(collected.filter(noteMatchesSearch));
    };
  }, [
    notebooks,
    resolved.includedNotebookIds,
    directNotesByNotebook,
    sortNotesList,
    noteMatchesSearch,
  ]);

  // Notebooks to display as primary cards / columns / roots for current drill level
  const displayNotebooks = useMemo(() => {
    const base = activeDrilledNotebook
      ? (notebookChildrenMap.get(activeDrilledNotebook.id) || []).filter((c) =>
          resolved.includedNotebookIds.has(c.id),
        )
      : resolved.entryNotebooks;
    if (!normalizedSearch) return base;
    return base.filter((nb) => {
      if (nb.name.toLowerCase().includes(normalizedSearch)) return true;
      const children = (notebookChildrenMap.get(nb.id) || []).filter((c) =>
        resolved.includedNotebookIds.has(c.id),
      );
      if (children.some((c) => c.name.toLowerCase().includes(normalizedSearch))) {
        return true;
      }
      return getSubtreeNotes(nb.id).length > 0;
    });
  }, [
    activeDrilledNotebook,
    notebookChildrenMap,
    resolved.includedNotebookIds,
    resolved.entryNotebooks,
    normalizedSearch,
    getSubtreeNotes,
  ]);

  const visibleStandaloneNotes = useMemo(() => {
    if (activeDrilledNotebook) return [];
    return sortNotesList(resolved.standaloneExtraNotes.filter(noteMatchesSearch));
  }, [
    activeDrilledNotebook,
    resolved.standaloneExtraNotes,
    sortNotesList,
    noteMatchesSearch,
  ]);

  // Ordered included notebooks for "+ New Note" picker & 3-Pane Split tree
  const orderedIncludedNotebooks = useMemo(() => {
    const ordered: Array<{ nb: NoteNotebook; depth: number }> = [];
    const seen = new Set<string>();
    const walk = (list: NoteNotebook[], depth: number) => {
      for (const nb of list) {
        if (seen.has(nb.id) || !resolved.includedNotebookIds.has(nb.id)) {
          continue;
        }
        seen.add(nb.id);
        ordered.push({ nb, depth });
        const children = (notebookChildrenMap.get(nb.id) || []).filter((c) =>
          resolved.includedNotebookIds.has(c.id),
        );
        walk(children, depth + 1);
      }
    };
    const roots = activeDrilledNotebook
      ? [activeDrilledNotebook]
      : resolved.entryNotebooks;
    walk(roots, 0);
    return ordered;
  }, [
    activeDrilledNotebook,
    resolved.entryNotebooks,
    resolved.includedNotebookIds,
    notebookChildrenMap,
  ]);

  // 2-Pane Split state
  const effectiveSplitScopeKey = useMemo(() => {
    if (
      splitSelectedNotebookId &&
      (splitSelectedNotebookId === "__all__" ||
        splitSelectedNotebookId === "__standalone__" ||
        scopedNotebookIds.has(splitSelectedNotebookId))
    ) {
      return splitSelectedNotebookId;
    }
    if (activeDrilledNotebook) return activeDrilledNotebook.id;
    return orderedIncludedNotebooks[0]?.nb.id ?? "__all__";
  }, [
    splitSelectedNotebookId,
    scopedNotebookIds,
    activeDrilledNotebook,
    orderedIncludedNotebooks,
  ]);

  const splitNotesList = useMemo(() => {
    if (effectiveSplitScopeKey === "__all__") {
      return scopedMatchedNotes;
    }
    if (effectiveSplitScopeKey === "__standalone__") {
      return visibleStandaloneNotes;
    }
    const direct = (directNotesByNotebook.get(effectiveSplitScopeKey) || []).filter(
      noteMatchesSearch,
    );
    return direct.length > 0
      ? direct
      : getSubtreeNotes(effectiveSplitScopeKey);
  }, [
    effectiveSplitScopeKey,
    scopedMatchedNotes,
    visibleStandaloneNotes,
    directNotesByNotebook,
    noteMatchesSearch,
    getSubtreeNotes,
  ]);

  const effectiveSplitNote = useMemo(() => {
    if (splitNotesList.length === 0) return null;
    if (splitSelectedNoteId) {
      const match = splitNotesList.find((n) => n.id === splitSelectedNoteId);
      if (match) return match;
    }
    return splitNotesList[0];
  }, [splitNotesList, splitSelectedNoteId]);

  const effectiveSplitNoteIndex = useMemo(() => {
    if (!effectiveSplitNote) return -1;
    return splitNotesList.findIndex((n) => n.id === effectiveSplitNote.id);
  }, [splitNotesList, effectiveSplitNote]);

  const effectiveSplitScopeMeta = useMemo(() => {
    if (effectiveSplitScopeKey === "__all__") {
      return {
        kind: "all" as const,
        label: `All in ${activeDrilledNotebook ? activeDrilledNotebook.name : space.name}`,
        icon: "FolderOpen",
        count: scopedMatchedNotes.length,
        notebookId: activeDrilledNotebook?.id ?? null,
      };
    }
    if (effectiveSplitScopeKey === "__standalone__") {
      return {
        kind: "standalone" as const,
        label: "Pinned & Rules",
        icon: "Sparkles",
        count: visibleStandaloneNotes.length,
        notebookId: null,
      };
    }
    const nb = notebookMap.get(effectiveSplitScopeKey);
    return {
      kind: "notebook" as const,
      label: nb?.name || "Notebook",
      icon: resolveSpaceOrNotebookIcon(nb?.icon, "BookOpen"),
      count: splitNotesList.length,
      notebookId: nb?.id ?? null,
    };
  }, [
    effectiveSplitScopeKey,
    activeDrilledNotebook,
    space.name,
    scopedMatchedNotes.length,
    visibleStandaloneNotes.length,
    notebookMap,
    splitNotesList.length,
  ]);

  const normalizedScopeQuery = splitScopeQuery.trim().toLowerCase();

  // Feed groups (grouped by notebook + standalone)
  const feedGroups = useMemo(() => {
    const groups: Array<{
      key: string;
      notebook: NoteNotebook | null;
      title: string;
      path: string;
      notes: Entry[];
    }> = [];

    const byNb = new Map<string, Entry[]>();
    const standalone: Entry[] = [];

    for (const note of scopedMatchedNotes) {
      if (note.notebookId && scopedNotebookIds.has(note.notebookId)) {
        const arr = byNb.get(note.notebookId) || [];
        arr.push(note);
        byNb.set(note.notebookId, arr);
      } else {
        standalone.push(note);
      }
    }

    for (const { nb } of orderedIncludedNotebooks) {
      const list = byNb.get(nb.id);
      if (!list || list.length === 0) continue;
      const chain = getNotebookAncestorChain(nb.id, notebookMap);
      groups.push({
        key: nb.id,
        notebook: nb,
        title: nb.name,
        path: chain.map((c) => c.name).join(" / "),
        notes: list,
      });
    }

    if (standalone.length > 0) {
      groups.push({
        key: "__standalone__",
        notebook: null,
        title: "Pinned & Rule-Matched Pages",
        path: "",
        notes: standalone,
      });
    }
    return groups;
  }, [
    scopedMatchedNotes,
    scopedNotebookIds,
    orderedIncludedNotebooks,
    notebookMap,
  ]);

  const spaceIconName = resolveSpaceOrNotebookIcon(space.icon, "LayoutGrid");
  const isEmptySpace =
    resolved.includedNotebooks.length === 0 &&
    resolved.explicitPinnedNotes.length === 0 &&
    !resolved.hasDynamicRules;

  // Map mode expand/collapse helpers
  const mapExpandableIds = useMemo(
    () =>
      orderedIncludedNotebooks
        .filter(({ nb }) => {
          const childNbs = (notebookChildrenMap.get(nb.id) || []).filter((c) =>
            resolved.includedNotebookIds.has(c.id),
          );
          const direct = directNotesByNotebook.get(nb.id) || [];
          return childNbs.length > 0 || direct.length > 0;
        })
        .map(({ nb }) => nb.id),
    [
      orderedIncludedNotebooks,
      notebookChildrenMap,
      resolved.includedNotebookIds,
      directNotesByNotebook,
    ],
  );
  const areAllMapCollapsed =
    mapExpandableIds.length > 0 &&
    mapExpandableIds.every((id) => Boolean(collapsedMapNodes[id]));

  const toggleAllMapNodes = () => {
    if (areAllMapCollapsed) {
      setCollapsedMapNodes({});
    } else {
      const next: Record<string, boolean> = {};
      mapExpandableIds.forEach((id) => {
        next[id] = true;
      });
      setCollapsedMapNodes(next);
    }
  };

  // Recursive Unified Map node renderer
  const renderMapBranch = (
    nb: NoteNotebook,
    depth: number,
    ancestorContinuations: boolean[],
    isLastSibling: boolean,
    visited: Set<string>,
  ): React.ReactNode => {
    if (visited.has(nb.id)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(nb.id);

    const childNotebooks = (notebookChildrenMap.get(nb.id) || []).filter(
      (c) =>
        resolved.includedNotebookIds.has(c.id) &&
        (!normalizedSearch ||
          c.name.toLowerCase().includes(normalizedSearch) ||
          getSubtreeNotes(c.id).length > 0),
    );
    const directNotes = (directNotesByNotebook.get(nb.id) || []).filter(
      noteMatchesSearch,
    );
    const hasBranch = childNotebooks.length > 0 || directNotes.length > 0;
    const isExpanded = normalizedSearch
      ? hasBranch
      : !collapsedMapNodes[nb.id];
    const subtreeCount = getSubtreeNotes(nb.id).length;

    return (
      <div key={nb.id} className="relative">
        <div className="flex items-stretch">
          {depth > 0 && (
            <div className="flex items-stretch shrink-0" aria-hidden="true">
              {ancestorContinuations.map((hasLine, idx) => (
                <div key={idx} className="relative w-6 shrink-0">
                  {hasLine && (
                    <span
                      className="absolute top-0 bottom-0 left-3 w-px"
                      style={{ backgroundColor: "var(--spine-line)" }}
                    />
                  )}
                </div>
              ))}
              <div className="relative w-6 shrink-0">
                <span
                  className="absolute top-0 left-3 w-3 h-1/2 border-l border-b rounded-bl-md"
                  style={{ borderColor: "var(--spine-line)" }}
                />
                {!isLastSibling && (
                  <span
                    className="absolute top-1/2 bottom-0 left-3 w-px"
                    style={{ backgroundColor: "var(--spine-line)" }}
                  />
                )}
              </div>
            </div>
          )}

          <div className="flex-1 min-w-0 py-1">
            <div
              className="group relative flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors hover:border-[var(--border-strong)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {hasBranch && isExpanded && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 -bottom-[5px] w-px h-[5px]"
                  style={{ backgroundColor: "var(--spine-line)" }}
                />
              )}
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {hasBranch ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedMapNodes((prev) => ({
                        ...prev,
                        [nb.id]: !prev[nb.id],
                      }))
                    }
                    className="w-6 h-6 -ml-1 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                    style={{ color: "var(--text-muted)" }}
                    aria-label={isExpanded ? `Collapse ${nb.name}` : `Expand ${nb.name}`}
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                ) : (
                  <span className="w-6 h-6 -ml-1 flex items-center justify-center shrink-0">
                    <span
                      className="w-1.5 h-1.5 rounded-full opacity-35"
                      style={{ backgroundColor: "var(--text-muted)" }}
                    />
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setDrilledNotebookId(nb.id)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <DynamicIcon
                    name={resolveSpaceOrNotebookIcon(nb.icon, "BookOpen")}
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span
                    className="font-display text-[13.5px] font-semibold truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {nb.name}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {subtreeCount} {subtreeCount === 1 ? "page" : "pages"}
                </span>
                <button
                  type="button"
                  onClick={() => onCreateNote({ notebookId: nb.id, parentId: null })}
                  title={`New note in ${nb.name}`}
                  aria-label={`New note in ${nb.name}`}
                  className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <Plus className="w-3 h-3" />
                  <span>Note</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {hasBranch && isExpanded && (
          <div>
            {childNotebooks.map((child, idx) =>
              renderMapBranch(
                child,
                depth + 1,
                depth > 0
                  ? [...ancestorContinuations, !isLastSibling]
                  : ancestorContinuations,
                idx === childNotebooks.length - 1 && directNotes.length === 0,
                nextVisited,
              ),
            )}

            {directNotes.length > 0 && (
              <div className="max-h-[260px] overflow-y-auto overscroll-auto pr-1">
                {directNotes.map((note, idx) => {
                  const isLastNote = idx === directNotes.length - 1;
                  const isSpacePinned = resolved.pinnedNoteIdSet.has(note.id);
                  return (
                    <div key={note.id} className="flex items-stretch">
                      <div className="flex items-stretch shrink-0" aria-hidden="true">
                        {(depth > 0
                          ? [...ancestorContinuations, !isLastSibling]
                          : ancestorContinuations
                        ).map((hasLine, cIdx) => (
                          <div key={cIdx} className="relative w-6 shrink-0">
                            {hasLine && (
                              <span
                                className="absolute top-0 bottom-0 left-3 w-px"
                                style={{ backgroundColor: "var(--spine-line)" }}
                              />
                            )}
                          </div>
                        ))}
                        <div className="relative w-6 shrink-0">
                          <span
                            className="absolute top-0 left-3 w-3 h-1/2 border-l border-b rounded-bl-md"
                            style={{ borderColor: "var(--spine-line)" }}
                          />
                          {!isLastNote && (
                            <span
                              className="absolute top-1/2 bottom-0 left-3 w-px"
                              style={{ backgroundColor: "var(--spine-line)" }}
                            />
                          )}
                        </div>
                      </div>

                      <div className="flex-1 min-w-0 py-0.5">
                        <button
                          type="button"
                          onClick={(e) =>
                            onOpenNote(note.id, { newTab: e.ctrlKey || e.metaKey })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <NotePageIcon
                              icon={note.icon}
                              className="w-3.5 h-3.5 shrink-0 opacity-80"
                              style={{
                                color: isSpacePinned
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                              }}
                            />
                            <span
                              className="text-xs font-medium truncate"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {note.title || "Untitled Note"}
                            </span>
                            {(isSpacePinned || note.pinned) && (
                              <Pin
                                className="w-2.5 h-2.5 shrink-0"
                                style={{ color: "var(--accent)" }}
                              />
                            )}
                          </span>
                          <span
                            className="text-[11px] font-mono tabular-nums shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {formatShortDate(note.updatedAt || note.createdAt)}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Optional Pinned Pages Strip */}
      {showPinnedStrip &&
        !activeDrilledNotebook &&
        resolved.pinnedStripNotes.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
                style={{ color: "var(--text-muted)" }}
              >
                <Pin className="w-3 h-3" style={{ color: "var(--accent)" }} />
                <span>Pinned Pages</span>
              </span>
              <span
                className="text-[11px] font-mono tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {resolved.pinnedStripNotes.length}
              </span>
            </div>

            <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {resolved.pinnedStripNotes.map((note) => {
                const nb = note.notebookId
                  ? notebookMap.get(note.notebookId)
                  : null;
                const isExplicitPin = resolved.pinnedNoteIdSet.has(note.id);
                return (
                  <div
                    key={note.id}
                    className="group relative min-w-[185px] max-w-[235px] shrink-0 rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        if (activeLayout === "split") {
                          setSplitSelectedNoteId(note.id);
                          setSplitSelectedNotebookId(note.notebookId || "__all__");
                          setMobileSplitPane("editor");
                        } else {
                          onOpenNote(note.id, {
                            newTab: e.ctrlKey || e.metaKey,
                          });
                        }
                      }}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <NotePageIcon
                        icon={note.icon}
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-xs font-medium truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {note.title || "Untitled Note"}
                        </div>
                        <div
                          className="text-[10.5px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {nb ? nb.name : "Pinned page"}
                        </div>
                      </div>
                    </button>
                    {isExplicitPin && (
                      <button
                        type="button"
                        onClick={() => onUnpinNoteFromSpace(space.id, note.id)}
                        title="Remove from Space pinned pages"
                        aria-label={`Unpin ${note.title || "note"} from Space`}
                        className="w-5 h-5 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-opacity"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <PinOff className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

      {/* Interactive Drill-Down Breadcrumb Bar inside Space */}
      {activeDrilledNotebook && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-1 flex-wrap min-w-0">
            <button
              type="button"
              onClick={() => setDrilledNotebookId(null)}
              className="hover:underline font-medium cursor-pointer inline-flex items-center gap-1"
              style={{ color: "var(--text-secondary)" }}
            >
              <DynamicIcon name={spaceIconName} className="w-3.5 h-3.5" />
              <span>{space.name}</span>
            </button>
            {drilledBreadcrumbs.map((nb, idx) => {
              const isLast = idx === drilledBreadcrumbs.length - 1;
              return (
                <React.Fragment key={nb.id}>
                  <ChevronRight
                    className="w-3.5 h-3.5 shrink-0 opacity-60"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <button
                    type="button"
                    onClick={() => setDrilledNotebookId(nb.id)}
                    className={`truncate max-w-[190px] hover:underline cursor-pointer ${
                      isLast ? "font-semibold" : "font-medium"
                    }`}
                    style={{
                      color: isLast
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                    }}
                  >
                    {nb.name}
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onCreateNote({ notebookId: activeDrilledNotebook.id, parentId: null })
              }
              className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
              style={{ color: "var(--accent)" }}
            >
              <Plus className="w-3 h-3" />
              <span>Note here</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenNotebook(activeDrilledNotebook.id)}
              className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
              style={{ color: "var(--text-secondary)" }}
            >
              <span>Open Notebook</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Space Controls Toolbar: Search + Sort + Per-Space 5-Layout Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <div
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border flex-1 max-w-sm"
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
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter notebooks, pages, or tags in Space..."
              aria-label="Filter inside Space"
              className="flex-1 min-w-0 bg-transparent text-xs outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear Space filter"
                className="opacity-70 hover:opacity-100 cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SpaceSortMode)}
            aria-label="Sort pages in Space"
            className="h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <option value="updated">Recent</option>
            <option value="pinned">Pinned first</option>
            <option value="order">Custom order</option>
            <option value="title">Title A–Z</option>
          </select>

          {activeLayout === "map" &&
            mapExpandableIds.length > 0 &&
            !normalizedSearch && (
              <button
                type="button"
                onClick={toggleAllMapNodes}
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {areAllMapCollapsed ? (
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronsDownUp className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {areAllMapCollapsed ? "Expand all" : "Collapse all"}
                </span>
              </button>
            )}
        </div>

        {/* Per-Space Layout Switcher */}
        <div
          role="tablist"
          aria-label="Space layout"
          className="inline-flex items-center h-8 p-0.5 rounded-lg border overflow-x-auto no-scrollbar max-w-full shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {LAYOUT_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeLayout === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() =>
                  onUpdateSpace(space.id, { defaultLayout: tab.id })
                }
                className="h-6.5 px-2.5 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : undefined,
                  color: active ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty Space Setup Callout */}
      {isEmptySpace ? (
        <div
          className="rounded-xl border border-dashed py-14 px-4 text-center space-y-3"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <p
            className="text-sm font-medium"
            style={{ color: "var(--text-primary)" }}
          >
            This Space has no notebooks, pinned pages, or rules yet
          </p>
          <p className="text-xs max-w-md mx-auto">
            Pick notebooks (including all nested sub-notebooks), pin key pages,
            or add tag and status filters—or drag notebooks and pages onto this
            Space in the sidebar.
          </p>
          <button
            type="button"
            onClick={() => onEditSpace(space)}
            className="h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Configure Space</span>
          </button>
        </div>
      ) : activeLayout === "bento" ? (
        /* LAYOUT 1: Portal Bento Cards */
        <div className="space-y-4">
          {/* Drilled Notebook Direct Notes Section when drilled down */}
          {activeDrilledNotebook && (
            <div
              className="rounded-xl border p-4 space-y-3"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <DynamicIcon
                    name={resolveSpaceOrNotebookIcon(
                      activeDrilledNotebook.icon,
                      "BookOpen",
                    )}
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <h3
                    className="font-display text-sm font-semibold truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Direct pages in {activeDrilledNotebook.name}
                  </h3>
                  <span
                    className="text-xs font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {(
                      directNotesByNotebook.get(activeDrilledNotebook.id) || []
                    ).filter(noteMatchesSearch).length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onCreateNote({
                      notebookId: activeDrilledNotebook.id,
                      parentId: null,
                    })
                  }
                  className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Note</span>
                </button>
              </div>

              {(directNotesByNotebook.get(activeDrilledNotebook.id) || []).filter(
                noteMatchesSearch,
              ).length === 0 ? (
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  No direct pages in this notebook.
                </p>
              ) : (
                <div
                  className="divide-y"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  {(directNotesByNotebook.get(activeDrilledNotebook.id) || [])
                    .filter(noteMatchesSearch)
                    .map((note) => (
                      <button
                        key={note.id}
                        type="button"
                        onClick={(e) =>
                          onOpenNote(note.id, { newTab: e.ctrlKey || e.metaKey })
                        }
                        className="w-full py-2 px-1 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] rounded-md transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <NotePageIcon
                            icon={note.icon}
                            className="w-3.5 h-3.5 shrink-0 opacity-80"
                            style={{ color: "var(--text-muted)" }}
                          />
                          <span
                            className="text-xs font-medium truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {note.title || "Untitled Note"}
                          </span>
                        </span>
                        <span
                          className="text-[11px] font-mono tabular-nums shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {formatShortDate(note.updatedAt || note.createdAt)}
                        </span>
                      </button>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* Portal Bento Grid of Notebooks */}
          {displayNotebooks.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {displayNotebooks.map((nb) => {
                const subNotebooks = (notebookChildrenMap.get(nb.id) || []).filter(
                  (c) => resolved.includedNotebookIds.has(c.id),
                );
                const subtreeNotes = getSubtreeNotes(nb.id);
                const isCardExpanded = Boolean(expandedCards[nb.id]);
                const visiblePages = isCardExpanded
                  ? subtreeNotes
                  : subtreeNotes.slice(0, pagesPerCard);
                const remainingCount = Math.max(
                  0,
                  subtreeNotes.length - visiblePages.length,
                );
                const latestUpdatedMs = subtreeNotes.reduce(
                  (acc, n) =>
                    Math.max(
                      acc,
                      new Date(n.updatedAt || n.createdAt).getTime() || 0,
                    ),
                  new Date(nb.updatedAt || nb.createdAt).getTime() || 0,
                );

                return (
                  <div
                    key={nb.id}
                    className="rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors hover:border-[var(--border-strong)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="space-y-3 min-w-0">
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setDrilledNotebookId(nb.id)}
                          className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer group/nb"
                        >
                          <span
                            className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--accent)",
                            }}
                          >
                            <DynamicIcon
                              name={resolveSpaceOrNotebookIcon(
                                nb.icon,
                                "BookOpen",
                              )}
                              className="w-4 h-4"
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div
                              className="font-display text-[14.5px] font-semibold truncate group-hover/nb:underline"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {nb.name}
                            </div>
                            <div
                              className="text-[11px] font-mono tabular-nums truncate mt-0.5"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {subtreeNotes.length}{" "}
                              {subtreeNotes.length === 1 ? "page" : "pages"}
                              {latestUpdatedMs > 0
                                ? ` · ${formatShortDate(
                                    new Date(latestUpdatedMs).toISOString(),
                                  )}`
                                : ""}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onCreateNote({ notebookId: nb.id, parentId: null })
                          }
                          title={`New note in ${nb.name}`}
                          aria-label={`New note in ${nb.name}`}
                          className="w-7 h-7 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 transition-colors"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Clickable Sub-notebook Chips (interactive controls) */}
                      {subNotebooks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {subNotebooks.map((sub) => {
                            const subCount = getSubtreeNotes(sub.id).length;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => setDrilledNotebookId(sub.id)}
                                className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 hover:border-[var(--accent)] hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                                style={{
                                  backgroundColor: "var(--bg-canvas)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-secondary)",
                                }}
                              >
                                <DynamicIcon
                                  name={resolveSpaceOrNotebookIcon(
                                    sub.icon,
                                    "FolderOpen",
                                  )}
                                  className="w-3 h-3 shrink-0"
                                  style={{ color: "var(--accent)" }}
                                />
                                <span className="truncate max-w-[120px]">
                                  {sub.name}
                                </span>
                                <span
                                  className="font-mono tabular-nums text-[10px]"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {subCount}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Pinned & Recent Pages List (flat hairline rows, zero nested card boxes) */}
                      <div
                        className="border-t pt-2 space-y-0.5"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        {visiblePages.length === 0 ? (
                          <div
                            className="py-3 text-center text-xs"
                            style={{ color: "var(--text-muted)" }}
                          >
                            No pages yet
                          </div>
                        ) : (
                          visiblePages.map((note) => {
                            const isPinned =
                              resolved.pinnedNoteIdSet.has(note.id) ||
                              Boolean(note.pinned);
                            return (
                              <button
                                key={note.id}
                                type="button"
                                onClick={(e) =>
                                  onOpenNote(note.id, {
                                    newTab: e.ctrlKey || e.metaKey,
                                  })
                                }
                                className="w-full px-1.5 py-1.5 rounded-md flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <NotePageIcon
                                    icon={note.icon}
                                    className="w-3.5 h-3.5 shrink-0 opacity-80"
                                    style={{
                                      color: isPinned
                                        ? "var(--accent)"
                                        : "var(--text-muted)",
                                    }}
                                  />
                                  <span
                                    className="text-xs truncate"
                                    style={{ color: "var(--text-primary)" }}
                                  >
                                    {note.title || "Untitled Note"}
                                  </span>
                                  {isPinned && (
                                    <Pin
                                      className="w-2.5 h-2.5 shrink-0"
                                      style={{ color: "var(--accent)" }}
                                    />
                                  )}
                                </span>
                                <span
                                  className="text-[10.5px] font-mono tabular-nums shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {formatShortDate(
                                    note.updatedAt || note.createdAt,
                                  )}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* View All / Collapse Card Footer */}
                    {subtreeNotes.length > pagesPerCard && (
                      <div
                        className="pt-2 border-t flex items-center justify-between text-xs"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCards((prev) => ({
                              ...prev,
                              [nb.id]: !prev[nb.id],
                            }))
                          }
                          className="font-medium hover:underline cursor-pointer"
                          style={{ color: "var(--accent)" }}
                        >
                          {isCardExpanded
                            ? "Show fewer"
                            : `View all ${subtreeNotes.length} pages (+${remainingCount})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrilledNotebookId(nb.id)}
                          className="text-[11px] hover:underline cursor-pointer inline-flex items-center gap-0.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <span>Drill in</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Extra Pinned & Rule-Matched Pages Bento Card */}
          {visibleStandaloneNotes.length > 0 && (
            <div
              className="rounded-xl border p-4 space-y-2.5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <h3
                    className="font-display text-sm font-semibold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Pinned & Rule-Matched Pages
                  </h3>
                  <span
                    className="text-xs font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {visibleStandaloneNotes.length}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-1">
                {visibleStandaloneNotes.map((note) => {
                  const nb = note.notebookId
                    ? notebookMap.get(note.notebookId)
                    : null;
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={(e) =>
                        onOpenNote(note.id, { newTab: e.ctrlKey || e.metaKey })
                      }
                      className="px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <NotePageIcon
                          icon={note.icon}
                          className="w-3.5 h-3.5 shrink-0 opacity-80"
                          style={{ color: "var(--accent)" }}
                        />
                        <span
                          className="text-xs font-medium truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {note.title || "Untitled Note"}
                        </span>
                        {nb && (
                          <span
                            className="text-[11px] truncate hidden sm:inline"
                            style={{ color: "var(--text-muted)" }}
                          >
                            · {nb.name}
                          </span>
                        )}
                      </span>
                      <span
                        className="text-[10.5px] font-mono tabular-nums shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {formatShortDate(note.updatedAt || note.createdAt)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : activeLayout === "map" ? (
        /* LAYOUT 2: Unified Map Spine Tree */
        <div className="space-y-3">
          {displayNotebooks.length === 0 && visibleStandaloneNotes.length === 0 ? (
            <div
              className="rounded-xl border border-dashed py-10 text-center text-xs"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              No matching notebooks or pages in this view.
            </div>
          ) : (
            <div className="space-y-1">
              {displayNotebooks.map((nb, idx) =>
                renderMapBranch(
                  nb,
                  0,
                  [],
                  idx === displayNotebooks.length - 1,
                  new Set<string>(),
                ),
              )}

              {visibleStandaloneNotes.length > 0 && (
                <div
                  className="mt-3 rounded-xl border p-3 space-y-1.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div
                    className="px-1 text-xs font-semibold flex items-center justify-between gap-2"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <span className="flex items-center gap-1.5">
                      <Sparkles
                        className="w-3.5 h-3.5"
                        style={{ color: "var(--accent)" }}
                      />
                      <span>Pinned & Rule-Matched Pages</span>
                    </span>
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {visibleStandaloneNotes.length}
                    </span>
                  </div>
                  <div className="space-y-0.5 max-h-[260px] overflow-y-auto overscroll-auto pr-1">
                    {visibleStandaloneNotes.map((note) => (
                      <button
                        key={note.id}
                        type="button"
                        onClick={(e) =>
                          onOpenNote(note.id, { newTab: e.ctrlKey || e.metaKey })
                        }
                        className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <NotePageIcon
                            icon={note.icon}
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                          <span
                            className="text-xs truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {note.title || "Untitled Note"}
                          </span>
                        </span>
                        <span
                          className="text-[11px] font-mono tabular-nums shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {formatShortDate(note.updatedAt || note.createdAt)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : activeLayout === "kanban" ? (
        /* LAYOUT 3: Kanban Columns (Notebooks as Draggable Swimlanes) */
        <div className="flex items-start gap-3 overflow-x-auto pb-2">
          {(activeDrilledNotebook
            ? [activeDrilledNotebook, ...displayNotebooks]
            : displayNotebooks
          ).map((nb) => {
            const colNotes = activeDrilledNotebook
              ? nb.id === activeDrilledNotebook.id
                ? (directNotesByNotebook.get(nb.id) || []).filter(
                    noteMatchesSearch,
                  )
                : getSubtreeNotes(nb.id)
              : getSubtreeNotes(nb.id);
            const isDropActive = kanbanDropColKey === nb.id;

            return (
              <div
                key={nb.id}
                onDragOver={(e) => {
                  if (
                    e.dataTransfer.types.includes(
                      "application/x-kanso-space-kanban-note-id",
                    )
                  ) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setKanbanDropColKey(nb.id);
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setKanbanDropColKey((prev) =>
                      prev === nb.id ? null : prev,
                    );
                  }
                }}
                onDrop={(e) => {
                  const noteId =
                    e.dataTransfer.getData(
                      "application/x-kanso-space-kanban-note-id",
                    ) || kanbanDragNoteId;
                  setKanbanDropColKey(null);
                  setKanbanDragNoteId(null);
                  if (!noteId) return;
                  e.preventDefault();
                  onMoveNoteToNotebook(noteId, nb.id, { clearParent: true });
                }}
                className={`w-[280px] shrink-0 rounded-xl border flex flex-col max-h-[68vh] transition-colors ${
                  isDropActive ? "ring-1 ring-[var(--accent)]" : ""
                }`}
                style={{
                  backgroundColor: isDropActive
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: isDropActive
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                }}
              >
                <div
                  className="px-3 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <button
                    type="button"
                    onClick={() => setDrilledNotebookId(nb.id)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer hover:underline"
                  >
                    <DynamicIcon
                      name={resolveSpaceOrNotebookIcon(nb.icon, "BookOpen")}
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <span
                      className="font-display text-xs font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {nb.name}
                    </span>
                  </button>
                  <span
                    className="text-[11px] font-mono tabular-nums shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {colNotes.length}
                  </span>
                </div>

                <div className="p-2 space-y-1.5 overflow-y-auto flex-1 min-h-[80px]">
                  {colNotes.length === 0 ? (
                    <div
                      className="py-6 text-center text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Drop a page here
                    </div>
                  ) : (
                    colNotes.map((note) => {
                      const subNb =
                        note.notebookId && note.notebookId !== nb.id
                          ? notebookMap.get(note.notebookId)
                          : null;
                      return (
                        <div
                          key={note.id}
                          role="button"
                          tabIndex={0}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(
                              "application/x-kanso-space-kanban-note-id",
                              note.id,
                            );
                            e.dataTransfer.effectAllowed = "move";
                            setKanbanDragNoteId(note.id);
                          }}
                          onDragEnd={() => {
                            setKanbanDragNoteId(null);
                            setKanbanDropColKey(null);
                          }}
                          onClick={(e) =>
                            onOpenNote(note.id, {
                              newTab: e.ctrlKey || e.metaKey,
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onOpenNote(note.id);
                            }
                          }}
                          className="rounded-lg border p-2.5 space-y-1.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div className="flex items-start gap-2">
                            <NotePageIcon
                              icon={note.icon}
                              className="w-3.5 h-3.5 mt-0.5 shrink-0"
                              style={{ color: "var(--accent)" }}
                            />
                            <span
                              className="text-xs font-medium leading-snug line-clamp-2"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {note.title || "Untitled Note"}
                            </span>
                          </div>
                          <div
                            className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <span className="truncate font-sans">
                              {subNb ? subNb.name : ""}
                            </span>
                            <span className="shrink-0">
                              {formatShortDate(
                                note.updatedAt || note.createdAt,
                              )}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div
                  className="p-1.5 border-t shrink-0"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onCreateNote({ notebookId: nb.id, parentId: null })
                    }
                    className="w-full h-7 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add note</span>
                  </button>
                </div>
              </div>
            );
          })}

          {visibleStandaloneNotes.length > 0 && (
            <div
              className="w-[280px] shrink-0 rounded-xl border flex flex-col max-h-[68vh]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div
                className="px-3 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Sparkles
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span
                    className="font-display text-xs font-semibold truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Pinned & Rules
                  </span>
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {visibleStandaloneNotes.length}
                </span>
              </div>
              <div className="p-2 space-y-1.5 overflow-y-auto flex-1">
                {visibleStandaloneNotes.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={(e) =>
                      onOpenNote(note.id, { newTab: e.ctrlKey || e.metaKey })
                    }
                    className="w-full text-left rounded-lg border p-2.5 space-y-1 hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-start gap-2">
                      <NotePageIcon
                        icon={note.icon}
                        className="w-3.5 h-3.5 mt-0.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <span
                        className="text-xs font-medium line-clamp-2"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {note.title || "Untitled Note"}
                      </span>
                    </div>
                    <div
                      className="text-[10.5px] font-mono tabular-nums text-right"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {formatShortDate(note.updatedAt || note.createdAt)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : activeLayout === "split" ? (
        /* LAYOUT 4: 2-Pane Split Workspace (30% Sticky-Picker Pages List + 70% Live Editor) */
        <>
          <div
            className="rounded-xl border overflow-hidden flex flex-col md:flex-row min-h-[520px] h-[calc(100dvh-13rem)] md:h-[calc(100vh-14.5rem)]"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {/* Left Pane (30% on Desktop, Full Master List on Mobile): Sticky Notebook Picker + Pages List */}
            <div
              className={`${
                mobileSplitPane === "list" ? "flex" : "hidden"
              } md:flex w-full md:w-[30%] md:min-w-[240px] shrink-0 flex-1 md:flex-none min-h-0 flex-col md:border-r`}
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {/* Sticky Header Scope Picker */}
              <div
                className="sticky top-0 z-10 shrink-0 px-2.5 py-2 border-b flex items-center gap-1.5"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSplitScopeQuery("");
                    setSplitScopePickerOpen(true);
                  }}
                  aria-haspopup="dialog"
                  aria-expanded={splitScopePickerOpen}
                  title="Choose notebook or scope"
                  className="flex-1 min-w-0 min-h-[40px] md:min-h-[34px] px-2.5 rounded-lg border flex items-center justify-between gap-2 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <span className="flex items-center gap-2 min-w-0 flex-1">
                    {effectiveSplitScopeMeta.kind === "all" ? (
                      <FolderOpen
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    ) : effectiveSplitScopeMeta.kind === "standalone" ? (
                      <Sparkles
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    ) : (
                      <DynamicIcon
                        name={effectiveSplitScopeMeta.icon}
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                    <span className="text-xs font-semibold truncate">
                      {effectiveSplitScopeMeta.label}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {effectiveSplitScopeMeta.count}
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
                      notebookId:
                        effectiveSplitScopeMeta.notebookId ??
                        orderedIncludedNotebooks[0]?.nb.id ??
                        null,
                      parentId: null,
                    })
                  }
                  title="New note in current scope"
                  aria-label="New note in current scope"
                  className="w-10 h-10 md:w-[34px] md:h-[34px] rounded-lg border inline-flex items-center justify-center transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Pages List */}
              <div
                className="flex-1 min-h-0 overflow-y-auto divide-y overscroll-contain"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {splitNotesList.length === 0 ? (
                  <div
                    className="p-6 text-center space-y-2.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <FileText className="w-5 h-5 mx-auto opacity-45" />
                    <p className="text-xs">No pages in this selection.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSplitScopeQuery("");
                        setSplitScopePickerOpen(true);
                      }}
                      className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Switch Notebook</span>
                    </button>
                  </div>
                ) : (
                  splitNotesList.map((n) => {
                    const active = effectiveSplitNote?.id === n.id;
                    const nb = n.notebookId ? notebookMap.get(n.notebookId) : null;
                    const isPinned =
                      resolved.pinnedNoteIdSet.has(n.id) || Boolean(n.pinned);
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setSplitSelectedNoteId(n.id);
                          setMobileSplitPane("editor");
                        }}
                        onDoubleClick={() => onOpenNote(n.id, { preview: false })}
                        className="w-full min-h-[48px] md:min-h-0 px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer flex items-center justify-between gap-2"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "transparent",
                        }}
                      >
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <NotePageIcon
                            icon={n.icon}
                            className="w-3.5 h-3.5 mt-0.5 shrink-0"
                            style={{
                              color: active
                                ? "var(--accent)"
                                : "var(--text-muted)",
                            }}
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <TruncatedNoteTitle
                                as="span"
                                title={n.title || "Untitled Note"}
                                className="text-xs font-medium"
                                style={{
                                  color: active
                                    ? "var(--accent)"
                                    : "var(--text-primary)",
                                }}
                              />
                              {isPinned && (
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
                              {formatShortDate(n.updatedAt || n.createdAt)}
                              {nb && effectiveSplitScopeMeta.kind !== "notebook"
                                ? ` · ${nb.name}`
                                : ""}
                            </div>
                          </div>
                        </div>
                        <ChevronRight
                          className="w-3.5 h-3.5 shrink-0 opacity-45 md:hidden"
                          style={{ color: "var(--text-muted)" }}
                        />
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Pane (70% Canvas on Desktop, Full Detail Editor on Mobile) */}
            <div
              className={`${
                mobileSplitPane === "editor" ? "flex" : "hidden"
              } md:flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden`}
              style={{ backgroundColor: "var(--bg-canvas)" }}
            >
              {/* Mobile-only Master-Detail Navigation Bar */}
              <div
                className="flex md:hidden items-center justify-between gap-2 px-3 py-1.5 border-b shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => setMobileSplitPane("list")}
                  className="min-h-[36px] px-2 -ml-1 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer min-w-0"
                  style={{ color: "var(--text-primary)" }}
                >
                  <ArrowLeft
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span className="truncate">{effectiveSplitScopeMeta.label}</span>
                </button>

                {splitNotesList.length > 0 && effectiveSplitNoteIndex >= 0 && (
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className="text-[11px] font-mono tabular-nums mr-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {effectiveSplitNoteIndex + 1}/{splitNotesList.length}
                    </span>
                    <button
                      type="button"
                      disabled={effectiveSplitNoteIndex <= 0}
                      onClick={() => {
                        const prev = splitNotesList[effectiveSplitNoteIndex - 1];
                        if (prev) setSplitSelectedNoteId(prev.id);
                      }}
                      aria-label="Previous page"
                      className="w-8 h-8 rounded-lg border flex items-center justify-center disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={
                        effectiveSplitNoteIndex >= splitNotesList.length - 1
                      }
                      onClick={() => {
                        const next = splitNotesList[effectiveSplitNoteIndex + 1];
                        if (next) setSplitSelectedNoteId(next.id);
                      }}
                      aria-label="Next page"
                      className="w-8 h-8 rounded-lg border flex items-center justify-center disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {effectiveSplitNote ? (
                <NoteTabEditor
                  key={effectiveSplitNote.id}
                  embedded
                  note={effectiveSplitNote}
                  allActiveNotes={allNotes}
                  entryBodyMap={noteBodiesMap}
                  onOpenInFullTab={onOpenNote}
                  onOpenNoteTab={onOpenNote}
                  onJumpToBrowserScope={(scope) => {
                    if (scope.kind === "notebook") {
                      onOpenNotebook(scope.notebookId);
                    }
                  }}
                  onRequestMoveNote={onRequestMoveNote}
                />
              ) : (
                <div
                  className="flex-1 flex items-center justify-center p-6 text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  Select a page to read or edit inline.
                </div>
              )}
            </div>
          </div>

          {/* Responsive Scope Picker: Centered Modal on Desktop (md+), Bottom Sheet on Mobile (< md) */}
          {splitScopePickerOpen && (
            <div
              className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-4 bg-black/50 backdrop-blur-[2px] overscroll-none"
              onClick={() => setSplitScopePickerOpen(false)}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Choose notebook scope"
                onClick={(e) => e.stopPropagation()}
                className="w-full md:max-w-md max-h-[82dvh] md:max-h-[75vh] rounded-t-2xl md:rounded-2xl border-t border-x md:border flex flex-col overflow-hidden pb-safe md:pb-0 animate-folio-sheet-up md:animate-none"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                {/* Mobile Bottom-Sheet Drag Handle */}
                <div className="pt-2.5 pb-1 flex justify-center shrink-0 md:hidden">
                  <div
                    className="w-10 h-1 rounded-full"
                    style={{ backgroundColor: "var(--border-strong)" }}
                  />
                </div>

                {/* Picker Header */}
                <div
                  className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="min-w-0">
                    <h2
                      className="font-display text-sm sm:text-base font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Choose Scope
                    </h2>
                    <p
                      className="text-[11px] truncate mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {space.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSplitScopePickerOpen(false)}
                    aria-label="Close scope picker"
                    className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Quick Filter Input when many notebooks exist */}
                {orderedIncludedNotebooks.length > 5 && (
                  <div
                    className="px-3 py-2 border-b shrink-0"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div
                      className="flex items-center gap-2 h-9 md:h-8 px-2.5 rounded-lg border"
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
                        value={splitScopeQuery}
                        onChange={(e) => setSplitScopeQuery(e.target.value)}
                        placeholder="Filter notebooks..."
                        aria-label="Filter notebooks in scope picker"
                        className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                        style={{ color: "var(--text-primary)" }}
                      />
                      {splitScopeQuery && (
                        <button
                          type="button"
                          onClick={() => setSplitScopeQuery("")}
                          aria-label="Clear filter"
                          className="opacity-70 hover:opacity-100 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Scope List */}
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 space-y-0.5">
                  {(!normalizedScopeQuery ||
                    `all in ${activeDrilledNotebook ? activeDrilledNotebook.name : "space"}`
                      .toLowerCase()
                      .includes(normalizedScopeQuery)) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSplitSelectedNotebookId("__all__");
                        setSplitSelectedNoteId(null);
                        setMobileSplitPane("list");
                        setSplitScopePickerOpen(false);
                      }}
                      className="w-full min-h-[44px] md:min-h-[36px] px-3 rounded-xl flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                      style={{
                        backgroundColor:
                          effectiveSplitScopeKey === "__all__"
                            ? "var(--accent-soft)"
                            : undefined,
                        color:
                          effectiveSplitScopeKey === "__all__"
                            ? "var(--accent)"
                            : "var(--text-primary)",
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <FolderOpen className="w-4 h-4 shrink-0" />
                        <span className="text-xs font-medium truncate">
                          All in{" "}
                          {activeDrilledNotebook
                            ? activeDrilledNotebook.name
                            : "Space"}
                        </span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono tabular-nums">
                          {scopedMatchedNotes.length}
                        </span>
                        {effectiveSplitScopeKey === "__all__" && (
                          <Check className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </span>
                    </button>
                  )}

                  {orderedIncludedNotebooks
                    .filter(
                      ({ nb }) =>
                        !normalizedScopeQuery ||
                        nb.name.toLowerCase().includes(normalizedScopeQuery),
                    )
                    .map(({ nb, depth }) => {
                      const isSelected = effectiveSplitScopeKey === nb.id;
                      const count = getSubtreeNotes(nb.id).length;
                      return (
                        <button
                          key={nb.id}
                          type="button"
                          onClick={() => {
                            setSplitSelectedNotebookId(nb.id);
                            setSplitSelectedNoteId(null);
                            setMobileSplitPane("list");
                            setSplitScopePickerOpen(false);
                          }}
                          className="w-full min-h-[44px] md:min-h-[36px] pr-3 rounded-xl flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                          style={{
                            paddingLeft: `${
                              (normalizedScopeQuery ? 0 : depth) * 14 + 12
                            }px`,
                            backgroundColor: isSelected
                              ? "var(--accent-soft)"
                              : undefined,
                            color: isSelected
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <DynamicIcon
                              name={resolveSpaceOrNotebookIcon(
                                nb.icon,
                                "BookOpen",
                              )}
                              className="w-4 h-4 shrink-0"
                              style={{
                                color: isSelected
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                              }}
                            />
                            <span className="text-xs font-medium truncate">
                              {nb.name}
                            </span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span
                              className="text-[11px] font-mono tabular-nums"
                              style={{
                                color: isSelected
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                              }}
                            >
                              {count}
                            </span>
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 shrink-0" />
                            )}
                          </span>
                        </button>
                      );
                    })}

                  {visibleStandaloneNotes.length > 0 &&
                    (!normalizedScopeQuery ||
                      "pinned & rules".includes(normalizedScopeQuery)) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSplitSelectedNotebookId("__standalone__");
                          setSplitSelectedNoteId(null);
                          setMobileSplitPane("list");
                          setSplitScopePickerOpen(false);
                        }}
                        className="w-full min-h-[44px] md:min-h-[36px] px-3 rounded-xl flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                        style={{
                          backgroundColor:
                            effectiveSplitScopeKey === "__standalone__"
                              ? "var(--accent-soft)"
                              : undefined,
                          color:
                            effectiveSplitScopeKey === "__standalone__"
                              ? "var(--accent)"
                              : "var(--text-primary)",
                        }}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Sparkles className="w-4 h-4 shrink-0" />
                          <span className="text-xs font-medium truncate">
                            Pinned & Rules
                          </span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-mono tabular-nums">
                            {visibleStandaloneNotes.length}
                          </span>
                          {effectiveSplitScopeKey === "__standalone__" && (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          )}
                        </span>
                      </button>
                    )}
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        /* LAYOUT 5: Pages Feed / Table Grouped by Notebook */
        <div className="space-y-3">
          {feedGroups.length === 0 ? (
            <div
              className="rounded-xl border border-dashed py-12 text-center text-xs"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              No pages match the current filter.
            </div>
          ) : (
            feedGroups.map((group) => (
              <div
                key={group.key}
                className="rounded-xl border overflow-hidden"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="px-3.5 py-2 border-b flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {group.notebook ? (
                      <button
                        type="button"
                        onClick={() => setDrilledNotebookId(group.notebook!.id)}
                        className="flex items-center gap-2 min-w-0 hover:underline cursor-pointer"
                      >
                        <DynamicIcon
                          name={resolveSpaceOrNotebookIcon(
                            group.notebook.icon,
                            "BookOpen",
                          )}
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                        <span
                          className="text-xs font-semibold truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {group.title}
                        </span>
                      </button>
                    ) : (
                      <span className="flex items-center gap-2 min-w-0">
                        <Sparkles
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                        <span
                          className="text-xs font-semibold truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {group.title}
                        </span>
                      </span>
                    )}
                    {group.path && (
                      <span
                        className="text-[11px] truncate hidden sm:inline"
                        style={{ color: "var(--text-muted)" }}
                      >
                        · {group.path}
                      </span>
                    )}
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      · {group.notes.length}
                    </span>
                  </div>

                  {group.notebook && (
                    <button
                      type="button"
                      onClick={() =>
                        onCreateNote({
                          notebookId: group.notebook!.id,
                          parentId: null,
                        })
                      }
                      className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <Plus className="w-3 h-3" />
                      <span>Note</span>
                    </button>
                  )}
                </div>

                <div
                  className="divide-y"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  {group.notes.map((note) => {
                    const words = getCachedNoteWordCount(note, noteBodiesMap);
                    const isPinned =
                      resolved.pinnedNoteIdSet.has(note.id) ||
                      Boolean(note.pinned);
                    const status = note.noteStatus;
                    return (
                      <button
                        key={note.id}
                        type="button"
                        onClick={(e) =>
                          onOpenNote(note.id, { newTab: e.ctrlKey || e.metaKey })
                        }
                        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <NotePageIcon
                            icon={note.icon}
                            className="w-3.5 h-3.5 shrink-0 opacity-80"
                            style={{
                              color: isPinned
                                ? "var(--accent)"
                                : "var(--text-muted)",
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="text-xs font-medium truncate"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {note.title || "Untitled Note"}
                              </span>
                              {isPinned && (
                                <Pin
                                  className="w-3 h-3 shrink-0"
                                  style={{ color: "var(--accent)" }}
                                />
                              )}
                            </div>
                            {note.contentPreview && (
                              <p
                                className="text-[11px] truncate mt-0.5"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {note.contentPreview}
                              </p>
                            )}
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-3 shrink-0 text-[11px] font-mono tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {status && status !== "active" && (
                            <span className="hidden sm:inline font-sans">
                              {STATUS_LABELS[status]}
                            </span>
                          )}
                          {(note.tags || []).length > 0 && (
                            <span className="hidden md:inline truncate max-w-[160px] font-sans">
                              {note.tags!.slice(0, 2).map((t) => `#${t}`).join(" ")}
                            </span>
                          )}
                          {words > 0 && (
                            <span className="hidden sm:inline">{words}w</span>
                          )}
                          <span>
                            {formatShortDate(note.updatedAt || note.createdAt)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
