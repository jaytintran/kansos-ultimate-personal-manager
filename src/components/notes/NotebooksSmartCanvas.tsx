import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FileText,
  FolderPlus,
  FolderTree,
  Home,
  LayoutGrid,
  PanelLeft,
  PanelLeftClose,
  PanelRight,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { TruncatedNoteTitle } from "./TruncatedNoteTitle";
import { NoteTabEditor } from "./NoteTabEditor";
import { getNotebookAncestorChain } from "../../lib/noteGraphUtils";
import { formatShortDate } from "../../utils/date";
import type { Entry, NoteBodyRecord, NoteNotebook } from "../../types";

export type NotebooksSmartDisplayMode = "hierarchy" | "grid" | "table" | "split";
export type NotebooksSmartSortBy =
  | "order"
  | "name"
  | "notes"
  | "subnotebooks"
  | "updated";

const DISPLAY_MODE_STORAGE_KEY = "kanso_notebooks_smart_view_mode_v1";
const SORT_BY_STORAGE_KEY = "kanso_notebooks_smart_sort_by_v1";
const SORT_DIR_STORAGE_KEY = "kanso_notebooks_smart_sort_dir_v1";
const SHOW_EMPTY_STORAGE_KEY = "kanso_notebooks_smart_show_empty_v1";
const GRID_GROUPED_STORAGE_KEY = "kanso_notebooks_smart_grid_grouped_v1";
const INSPECTOR_WIDTHS_STORAGE_KEY = "kanso_notebooks_inspector_widths_v1";

const LEGACY_EMOJI_ICON_MAP: Record<string, string> = {
  "📚": "BookOpen",
  "🌿": "Leaf",
  "✍️": "PenLine",
  "📓": "NotebookPen",
  "📝": "FileText",
};

function resolveNotebookIconName(rawIcon?: string): string {
  if (!rawIcon) return "BookOpen";
  return LEGACY_EMOJI_ICON_MAP[rawIcon] || rawIcon;
}

const SORT_OPTIONS: Array<{ value: NotebooksSmartSortBy; label: string }> = [
  { value: "order", label: "Custom Order" },
  { value: "name", label: "Name" },
  { value: "notes", label: "Notes Count" },
  { value: "subnotebooks", label: "Sub-notebooks" },
  { value: "updated", label: "Last Updated" },
];

const DISPLAY_MODES: Array<{
  id: NotebooksSmartDisplayMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "hierarchy", label: "Hierarchy", icon: FolderTree },
  { id: "grid", label: "Grid", icon: LayoutGrid },
  { id: "table", label: "Table", icon: Table2 },
  { id: "split", label: "Inspector", icon: PanelRight },
];

export interface NotebookComputedStats {
  totalNotes: number;
  totalSubNotebooks: number;
  latestUpdatedMs: number;
}

interface NotebooksSmartCanvasProps {
  notebooks: NoteNotebook[];
  notebookMap: Map<string, NoteNotebook>;
  notebookChildrenMap: Map<string, NoteNotebook[]>;
  directNoteCounts: Map<string, number>;
  notebookStatsMap: Map<string, NotebookComputedStats>;
  allNotes?: Entry[];
  noteBodiesMap?: Map<string, NoteBodyRecord>;
  onOpenNote?: (
    noteId: string,
    options?: { newTab?: boolean; preview?: boolean },
  ) => void;
  onCreateNoteInNotebook?: (notebookId: string | null) => void;
  onRequestMoveNote?: (note: Entry) => void;
  onOpenNotebook: (notebookId: string) => void;
  onCreateNotebook: (parentId: string | null) => void;
  onEditNotebook: (notebook: NoteNotebook) => void;
  onDeleteNotebook: (notebook: NoteNotebook) => void;
  onNestNotebook?: (draggedNotebookId: string, newParentId: string | null) => void;
}

function readBoolStorage(key: string, fallback: boolean): boolean {
  try {
    const saved = localStorage.getItem(key);
    if (saved === "true") return true;
    if (saved === "false") return false;
  } catch {
    // Ignore storage errors
  }
  return fallback;
}

function readInspectorWidths(): { left: number; mid: number } {
  try {
    const raw = localStorage.getItem(INSPECTOR_WIDTHS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { left?: number; mid?: number };
      return {
        left: Math.min(420, Math.max(190, Number(parsed.left) || 248)),
        mid: Math.min(460, Math.max(210, Number(parsed.mid) || 276)),
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { left: 248, mid: 276 };
}

export const NotebooksSmartCanvas: React.FC<NotebooksSmartCanvasProps> = ({
  notebooks,
  notebookMap,
  notebookChildrenMap,
  directNoteCounts,
  notebookStatsMap,
  allNotes = [],
  noteBodiesMap,
  onOpenNote,
  onCreateNoteInNotebook,
  onRequestMoveNote,
  onOpenNotebook,
  onCreateNotebook,
  onEditNotebook,
  onDeleteNotebook,
  onNestNotebook,
}) => {
  const [displayMode, setDisplayMode] = useState<NotebooksSmartDisplayMode>(
    () => {
      try {
        const saved = localStorage.getItem(DISPLAY_MODE_STORAGE_KEY);
        if (
          saved === "hierarchy" ||
          saved === "grid" ||
          saved === "table" ||
          saved === "split"
        ) {
          return saved;
        }
      } catch {
        // Ignore storage errors
      }
      return "hierarchy";
    },
  );

  const [sortBy, setSortBy] = useState<NotebooksSmartSortBy>(() => {
    try {
      const saved = localStorage.getItem(SORT_BY_STORAGE_KEY);
      if (
        saved === "order" ||
        saved === "name" ||
        saved === "notes" ||
        saved === "subnotebooks" ||
        saved === "updated"
      ) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return "order";
  });

  const [sortDir, setSortDir] = useState<"asc" | "desc">(() => {
    try {
      const saved = localStorage.getItem(SORT_DIR_STORAGE_KEY);
      if (saved === "asc" || saved === "desc") return saved;
    } catch {
      // Ignore storage errors
    }
    return "asc";
  });

  const [showEmpty, setShowEmpty] = useState<boolean>(() =>
    readBoolStorage(SHOW_EMPTY_STORAGE_KEY, true),
  );
  const [gridGrouped, setGridGrouped] = useState<boolean>(() =>
    readBoolStorage(GRID_GROUPED_STORAGE_KEY, false),
  );

  const [search, setSearch] = useState("");
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [splitNotebookId, setSplitNotebookId] = useState<string | null>(null);
  const [splitNoteId, setSplitNoteId] = useState<string | null>(null);
  const [inspectorSubCollapsed, setInspectorSubCollapsed] = useState(false);

  // Inspector pane collapse & resize state
  const [leftPaneCollapsed, setLeftPaneCollapsed] = useState(false);
  const [midPaneCollapsed, setMidPaneCollapsed] = useState(false);
  const [paneWidths, setPaneWidths] = useState(readInspectorWidths);
  const resizeStateRef = useRef<{
    pane: "left" | "mid";
    startX: number;
    startWidth: number;
  } | null>(null);

  // Popover state
  const [displayMenuOpen, setDisplayMenuOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const displayMenuRef = useRef<HTMLDivElement | null>(null);
  const sortMenuRef = useRef<HTMLDivElement | null>(null);

  // Drag-and-drop state for Hierarchy mode
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | "__root__" | null>(
    null,
  );

  useEffect(() => {
    try {
      localStorage.setItem(DISPLAY_MODE_STORAGE_KEY, displayMode);
    } catch {
      // Ignore storage errors
    }
  }, [displayMode]);

  useEffect(() => {
    try {
      localStorage.setItem(SORT_BY_STORAGE_KEY, sortBy);
    } catch {
      // Ignore storage errors
    }
  }, [sortBy]);

  useEffect(() => {
    try {
      localStorage.setItem(SORT_DIR_STORAGE_KEY, sortDir);
    } catch {
      // Ignore storage errors
    }
  }, [sortDir]);

  useEffect(() => {
    try {
      localStorage.setItem(SHOW_EMPTY_STORAGE_KEY, String(showEmpty));
    } catch {
      // Ignore storage errors
    }
  }, [showEmpty]);

  useEffect(() => {
    try {
      localStorage.setItem(GRID_GROUPED_STORAGE_KEY, String(gridGrouped));
    } catch {
      // Ignore storage errors
    }
  }, [gridGrouped]);

  useEffect(() => {
    try {
      localStorage.setItem(
        INSPECTOR_WIDTHS_STORAGE_KEY,
        JSON.stringify(paneWidths),
      );
    } catch {
      // Ignore storage errors
    }
  }, [paneWidths]);

  // Dismiss popovers on outside click / Escape
  useEffect(() => {
    if (!displayMenuOpen && !sortMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        displayMenuOpen &&
        displayMenuRef.current &&
        !displayMenuRef.current.contains(target)
      ) {
        setDisplayMenuOpen(false);
      }
      if (
        sortMenuOpen &&
        sortMenuRef.current &&
        !sortMenuRef.current.contains(target)
      ) {
        setSortMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDisplayMenuOpen(false);
        setSortMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [displayMenuOpen, sortMenuOpen]);

  // Inspector pane resize handlers
  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      const state = resizeStateRef.current;
      if (!state) return;
      const delta = e.clientX - state.startX;
      setPaneWidths((prev) => {
        if (state.pane === "left") {
          return {
            ...prev,
            left: Math.min(420, Math.max(190, state.startWidth + delta)),
          };
        }
        return {
          ...prev,
          mid: Math.min(460, Math.max(210, state.startWidth + delta)),
        };
      });
    };
    const handleUp = () => {
      if (!resizeStateRef.current) return;
      resizeStateRef.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };
  }, []);

  const beginPaneResize = (pane: "left" | "mid", e: React.MouseEvent) => {
    e.preventDefault();
    resizeStateRef.current = {
      pane,
      startX: e.clientX,
      startWidth: pane === "left" ? paneWidths.left : paneWidths.mid,
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  // Index active notes by notebookId once (sorted newest first)
  const notesByNotebookMap = useMemo(() => {
    const map = new Map<string, Entry[]>();
    allNotes.forEach((n) => {
      if (n.archived || n.type !== "note" || !n.notebookId) return;
      const existing = map.get(n.notebookId);
      if (existing) {
        existing.push(n);
      } else {
        map.set(n.notebookId, [n]);
      }
    });
    map.forEach((list) => {
      list.sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime(),
      );
    });
    return map;
  }, [allNotes]);

  const sortNotebookList = useMemo(() => {
    return (list: NoteNotebook[]) => {
      if (sortBy === "order") {
        return [...list];
      }
      return [...list].sort((a, b) => {
        let cmp = 0;
        if (sortBy === "name") {
          cmp = a.name.localeCompare(b.name);
        } else if (sortBy === "notes") {
          const aCount = notebookStatsMap.get(a.id)?.totalNotes ?? 0;
          const bCount = notebookStatsMap.get(b.id)?.totalNotes ?? 0;
          cmp = aCount - bCount;
        } else if (sortBy === "subnotebooks") {
          const aSub = notebookStatsMap.get(a.id)?.totalSubNotebooks ?? 0;
          const bSub = notebookStatsMap.get(b.id)?.totalSubNotebooks ?? 0;
          cmp = aSub - bSub;
        } else if (sortBy === "updated") {
          const aTime =
            notebookStatsMap.get(a.id)?.latestUpdatedMs ??
            new Date(a.updatedAt || a.createdAt).getTime();
          const bTime =
            notebookStatsMap.get(b.id)?.latestUpdatedMs ??
            new Date(b.updatedAt || b.createdAt).getTime();
          cmp = aTime - bTime;
        }
        if (cmp === 0) cmp = a.name.localeCompare(b.name);
        return sortDir === "asc" ? cmp : -cmp;
      });
    };
  }, [sortBy, sortDir, notebookStatsMap]);

  const handleApplySort = useCallback(
    (next: NotebooksSmartSortBy, toggleIfSame = false) => {
      if (toggleIfSame && next === sortBy && next !== "order") {
        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
        return;
      }
      setSortBy(next);
      if (next !== "order") {
        setSortDir(
          next === "notes" || next === "subnotebooks" || next === "updated"
            ? "desc"
            : "asc",
        );
      }
    },
    [sortBy],
  );

  const normalizedSearch = search.trim().toLowerCase();

  // Compute ancestor chain & path strings once
  const ancestorChainMap = useMemo(() => {
    const map = new Map<string, NoteNotebook[]>();
    notebooks.forEach((nb) => {
      map.set(nb.id, getNotebookAncestorChain(nb.id, notebookMap));
    });
    return map;
  }, [notebooks, notebookMap]);

  const ancestorPathMap = useMemo(() => {
    const map = new Map<string, string>();
    ancestorChainMap.forEach((chain, id) => {
      map.set(id, chain.map((a) => a.name).join(" › "));
    });
    return map;
  }, [ancestorChainMap]);

  const getNotebookStats = useCallback(
    (nb: NoteNotebook): NotebookComputedStats => {
      return (
        notebookStatsMap.get(nb.id) ?? {
          totalNotes: directNoteCounts.get(nb.id) || 0,
          totalSubNotebooks: (notebookChildrenMap.get(nb.id) || []).length,
          latestUpdatedMs: new Date(nb.updatedAt || nb.createdAt).getTime(),
        }
      );
    },
    [notebookStatsMap, directNoteCounts, notebookChildrenMap],
  );

  const matchesEmptyFilter = useCallback(
    (nb: NoteNotebook) => {
      if (showEmpty) return true;
      const stats = getNotebookStats(nb);
      return stats.totalNotes > 0 || stats.totalSubNotebooks > 0;
    },
    [showEmpty, getNotebookStats],
  );

  // Visible notebooks in Hierarchy mode (keep ancestors if a descendant matches)
  const visibleTreeIds = useMemo(() => {
    if (!normalizedSearch && showEmpty) return null;
    const vis = new Set<string>();
    const visited = new Set<string>();
    const visit = (nb: NoteNotebook): boolean => {
      if (visited.has(nb.id)) return vis.has(nb.id);
      visited.add(nb.id);
      const pathHay = (ancestorPathMap.get(nb.id) || "").toLowerCase();
      const matchesSearch =
        !normalizedSearch ||
        nb.name.toLowerCase().includes(normalizedSearch) ||
        pathHay.includes(normalizedSearch);
      const matchesNonEmpty = matchesEmptyFilter(nb);
      let childMatches = false;
      for (const child of notebookChildrenMap.get(nb.id) || []) {
        if (visit(child)) childMatches = true;
      }
      if ((matchesSearch && matchesNonEmpty) || childMatches) {
        vis.add(nb.id);
        return true;
      }
      return false;
    };
    (notebookChildrenMap.get("__root__") || []).forEach((root) => visit(root));
    return vis;
  }, [
    normalizedSearch,
    showEmpty,
    ancestorPathMap,
    matchesEmptyFilter,
    notebookChildrenMap,
  ]);

  // Flat list for Grid & Table modes
  const flatFilteredNotebooks = useMemo(() => {
    const base = notebooks.filter((nb) => {
      if (!matchesEmptyFilter(nb)) return false;
      if (!normalizedSearch) return true;
      const path = (ancestorPathMap.get(nb.id) || "").toLowerCase();
      return (
        nb.name.toLowerCase().includes(normalizedSearch) ||
        path.includes(normalizedSearch)
      );
    });
    return sortNotebookList(base);
  }, [
    notebooks,
    normalizedSearch,
    ancestorPathMap,
    matchesEmptyFilter,
    sortNotebookList,
  ]);

  const rootNotebooks = useMemo(() => {
    const roots = notebookChildrenMap.get("__root__") || [];
    const filtered = visibleTreeIds
      ? roots.filter((nb) => visibleTreeIds.has(nb.id))
      : roots;
    return sortNotebookList(filtered);
  }, [notebookChildrenMap, visibleTreeIds, sortNotebookList]);

  // Grouped notebooks for Grid mode ("Group by Root Notebook")
  const groupedGridSections = useMemo(() => {
    if (!gridGrouped) return null;
    const buckets = new Map<string, NoteNotebook[]>();
    flatFilteredNotebooks.forEach((nb) => {
      const chain = ancestorChainMap.get(nb.id) || [];
      const rootId = chain.length > 0 ? chain[0].id : nb.id;
      const list = buckets.get(rootId);
      if (list) list.push(nb);
      else buckets.set(rootId, [nb]);
    });
    const orderedRootIds = Array.from(buckets.keys());
    const rootList = sortNotebookList(
      orderedRootIds
        .map((id) => notebookMap.get(id))
        .filter((nb): nb is NoteNotebook => Boolean(nb)),
    );
    return rootList.map((root) => ({
      root,
      items: buckets.get(root.id) || [],
    }));
  }, [
    gridGrouped,
    flatFilteredNotebooks,
    ancestorChainMap,
    notebookMap,
    sortNotebookList,
  ]);

  const parentNotebookIds = useMemo(
    () =>
      notebooks
        .filter((nb) => (notebookChildrenMap.get(nb.id)?.length || 0) > 0)
        .map((nb) => nb.id),
    [notebooks, notebookChildrenMap],
  );

  const hasNestedNotebooks = parentNotebookIds.length > 0;
  const areAllCollapsed =
    hasNestedNotebooks &&
    parentNotebookIds.every((id) => Boolean(collapsedIds[id]));

  const handleToggleCollapseAll = () => {
    if (areAllCollapsed) {
      setCollapsedIds({});
      return;
    }
    const next: Record<string, boolean> = {};
    parentNotebookIds.forEach((id) => {
      next[id] = true;
    });
    setCollapsedIds(next);
  };

  const toggleExpanded = (notebookId: string) => {
    setCollapsedIds((prev) => ({
      ...prev,
      [notebookId]: !prev[notebookId],
    }));
  };

  const rootCount = (notebookChildrenMap.get("__root__") || []).length;
  const nestedCount = Math.max(0, notebooks.length - rootCount);

  // Ordered visible tree rows for Inspector left pane (respects collapsedIds!)
  const inspectorTreeRows = useMemo(() => {
    const ordered: Array<{
      nb: NoteNotebook;
      depth: number;
      hasChildren: boolean;
      isExpanded: boolean;
    }> = [];
    const seen = new Set<string>();
    const walk = (items: NoteNotebook[], depth: number) => {
      for (const nb of items) {
        if (seen.has(nb.id)) continue;
        seen.add(nb.id);
        const rawChildren = notebookChildrenMap.get(nb.id) || [];
        const visibleChildren = sortNotebookList(
          visibleTreeIds
            ? rawChildren.filter((c) => visibleTreeIds.has(c.id))
            : rawChildren,
        );
        const hasChildren = visibleChildren.length > 0;
        const isExpanded = normalizedSearch
          ? hasChildren
          : !collapsedIds[nb.id];
        ordered.push({ nb, depth, hasChildren, isExpanded });
        if (hasChildren && isExpanded) {
          walk(visibleChildren, depth + 1);
        }
      }
    };
    walk(rootNotebooks, 0);
    return ordered;
  }, [
    rootNotebooks,
    notebookChildrenMap,
    visibleTreeIds,
    sortNotebookList,
    normalizedSearch,
    collapsedIds,
  ]);

  const effectiveSplitNotebook = useMemo(() => {
    if (splitNotebookId && notebookMap.has(splitNotebookId)) {
      const found = notebookMap.get(splitNotebookId)!;
      if (flatFilteredNotebooks.some((n) => n.id === found.id)) {
        return found;
      }
    }
    return inspectorTreeRows[0]?.nb ?? flatFilteredNotebooks[0] ?? null;
  }, [
    splitNotebookId,
    notebookMap,
    flatFilteredNotebooks,
    inspectorTreeRows,
  ]);

  const effectiveSplitNotebookNotes = useMemo(() => {
    if (!effectiveSplitNotebook) return [];
    return notesByNotebookMap.get(effectiveSplitNotebook.id) || [];
  }, [notesByNotebookMap, effectiveSplitNotebook]);

  const effectiveSplitChildren = useMemo(() => {
    if (!effectiveSplitNotebook) return [];
    return sortNotebookList(
      notebookChildrenMap.get(effectiveSplitNotebook.id) || [],
    );
  }, [notebookChildrenMap, effectiveSplitNotebook, sortNotebookList]);

  const effectiveSplitNote = useMemo(() => {
    if (effectiveSplitNotebookNotes.length === 0) return null;
    if (splitNoteId) {
      const match = effectiveSplitNotebookNotes.find((n) => n.id === splitNoteId);
      if (match) return match;
    }
    return effectiveSplitNotebookNotes[0];
  }, [effectiveSplitNotebookNotes, splitNoteId]);

  const activeModeMeta =
    DISPLAY_MODES.find((m) => m.id === displayMode) ?? DISPLAY_MODES[0];
  const ActiveModeIcon = activeModeMeta.icon;
  const activeSortLabel =
    SORT_OPTIONS.find((o) => o.value === sortBy)?.label ?? "Custom Order";

  // Helper: quiet breadcrumb trail using Home icon for root (no underlines)
  const renderParentBreadcrumb = (nbId: string, compact = false) => {
    const chain = ancestorChainMap.get(nbId) || [];
    if (chain.length === 0) return null;
    const parentLabel =
      chain.length === 1
        ? chain[0].name
        : chain.map((c) => c.name).join(" › ");
    return (
      <span
        className={`inline-flex items-center gap-1 min-w-0 text-[11px] ${
          compact ? "max-w-[160px]" : "max-w-[260px]"
        }`}
        style={{ color: "var(--text-muted)" }}
        title={parentLabel}
      >
        <Home className="w-3 h-3 shrink-0 opacity-70" />
        <ChevronRight className="w-2.5 h-2.5 shrink-0 opacity-50" />
        <span className="truncate">{parentLabel}</span>
      </span>
    );
  };

  // Drag-and-drop helpers for Hierarchy mode
  const draggingNotebook = draggingId ? notebookMap.get(draggingId) ?? null : null;
  const canDropToRoot = Boolean(
    onNestNotebook && draggingNotebook && draggingNotebook.parentId,
  );

  const handleRowDragStart = (e: React.DragEvent, nbId: string) => {
    if (!onNestNotebook) return;
    e.dataTransfer.setData("text/plain", nbId);
    e.dataTransfer.effectAllowed = "move";
    setDraggingId(nbId);
  };

  const handleRowDragOver = (e: React.DragEvent, targetId: string | "__root__") => {
    if (!onNestNotebook || !draggingId || draggingId === targetId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dropTargetId !== targetId) setDropTargetId(targetId);
  };

  const handleRowDrop = (e: React.DragEvent, targetId: string | "__root__") => {
    if (!onNestNotebook) return;
    e.preventDefault();
    const draggedId = draggingId || e.dataTransfer.getData("text/plain");
    setDraggingId(null);
    setDropTargetId(null);
    if (!draggedId || draggedId === targetId) return;
    onNestNotebook(draggedId, targetId === "__root__" ? null : targetId);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDropTargetId(null);
  };

  const renderHierarchyBranch = (
    nb: NoteNotebook,
    depth: number,
    visited: Set<string>,
  ): React.ReactNode => {
    if (visited.has(nb.id)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(nb.id);

    const rawChildren = notebookChildrenMap.get(nb.id) || [];
    const visibleChildren = sortNotebookList(
      visibleTreeIds
        ? rawChildren.filter((c) => visibleTreeIds.has(c.id))
        : rawChildren,
    );
    const hasChildren = visibleChildren.length > 0;
    const isExpanded = normalizedSearch ? hasChildren : !collapsedIds[nb.id];

    const stats = getNotebookStats(nb);
    const directNotes = directNoteCounts.get(nb.id) || 0;
    const iconName = resolveNotebookIconName(nb.icon);
    const updatedLabel = formatShortDate(
      new Date(stats.latestUpdatedMs || Date.now()).toISOString(),
    );
    const isDropTarget = dropTargetId === nb.id;
    const isDragging = draggingId === nb.id;
    const isRoot = depth === 0;

    return (
      <div key={nb.id} className="inline-flex items-center">
        {/* Refined Mindmap Node Card */}
        <div
          role="button"
          tabIndex={0}
          draggable={Boolean(onNestNotebook)}
          onDragStart={(e) => handleRowDragStart(e, nb.id)}
          onDragOver={(e) => handleRowDragOver(e, nb.id)}
          onDragLeave={() => {
            if (dropTargetId === nb.id) setDropTargetId(null);
          }}
          onDrop={(e) => handleRowDrop(e, nb.id)}
          onDragEnd={handleDragEnd}
          onClick={() => onOpenNotebook(nb.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpenNotebook(nb.id);
            }
          }}
          className={`group relative w-[244px] shrink-0 rounded-xl border px-3 py-2.5 transition-all cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${
            isDropTarget
              ? "bg-[var(--accent-soft)] border-[var(--accent)] ring-2 ring-[var(--accent)]/35"
              : "bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)] hover:shadow-[0_3px_10px_rgba(0,0,0,0.05)]"
          } ${isDragging ? "opacity-45 scale-[0.98]" : ""}`}
          style={{
            borderColor: isDropTarget
              ? "var(--accent)"
              : isRoot
                ? "var(--border-strong)"
                : "var(--border-subtle)",
          }}
        >
          {/* Card Top Row: Full-width Icon + Title (up to 2 lines) */}
          <div className="flex items-start gap-2.5 min-w-0">
            <span
              className={`${
                isRoot ? "w-7 h-7" : "w-6 h-6"
              } mt-0.5 rounded-lg border flex items-center justify-center shrink-0`}
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: nb.color || "var(--accent)",
              }}
            >
              <DynamicIcon
                name={iconName}
                className={isRoot ? "w-3.5 h-3.5" : "w-3 h-3"}
              />
            </span>
            <span
              className={`font-display flex-1 min-w-0 line-clamp-2 break-words leading-snug ${
                isRoot
                  ? "text-[13.5px] font-semibold"
                  : "text-[12.5px] font-medium"
              }`}
              style={{ color: "var(--text-primary)" }}
              title={nb.name}
            >
              {nb.name}
            </span>
          </div>

          {/* Card Footer Metadata (swaps date for quiet quick actions on desktop hover without height shift) */}
          <div
            className="mt-2 pt-1.5 border-t text-[10.5px] font-mono tabular-nums"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <div className="h-6 flex items-center justify-between gap-2">
            <span
              className="truncate"
              title={
                directNotes !== stats.totalNotes
                  ? `${directNotes} direct · ${stats.totalNotes} total`
                  : undefined
              }
            >
              {directNotes !== stats.totalNotes
                ? `${directNotes} · ${stats.totalNotes} notes`
                : `${stats.totalNotes} ${stats.totalNotes === 1 ? "note" : "notes"}`}
            </span>

            <span className="hidden lg:inline-block shrink-0 group-hover:hidden group-focus-within:hidden">
              {updatedLabel}
            </span>

            <div className="flex lg:hidden lg:group-hover:flex lg:group-focus-within:flex items-center gap-0.5 shrink-0 -mr-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateNotebook(nb.id);
                }}
                title="New sub-notebook"
                aria-label={`Add sub-notebook to ${nb.name}`}
                className="w-6 h-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
                style={{ color: "var(--text-secondary)" }}
              >
                <FolderPlus className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEditNotebook(nb);
                }}
                title="Edit or move notebook"
                aria-label={`Edit ${nb.name}`}
                className="w-6 h-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
                style={{ color: "var(--text-muted)" }}
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteNotebook(nb);
                }}
                title="Delete notebook"
                aria-label={`Delete ${nb.name}`}
                className="w-6 h-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
                style={{ color: "var(--danger)" }}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
            </div>
          </div>

          {/* Compact Mindmap Expand / Collapse Pill on Right Edge */}
          {hasChildren && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleExpanded(nb.id);
              }}
              title={
                isExpanded
                  ? `Collapse ${visibleChildren.length} sub-notebooks`
                  : `Expand ${visibleChildren.length} sub-notebooks`
              }
              aria-label={
                isExpanded ? `Collapse ${nb.name}` : `Expand ${nb.name}`
              }
              className={`absolute -right-2.5 top-1/2 -translate-y-1/2 z-10 h-5 min-w-5 px-1 rounded-full border text-[10px] font-mono tabular-nums font-semibold inline-flex items-center justify-center cursor-pointer transition-colors ${
                isExpanded
                  ? "bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--accent)] hover:border-[var(--accent)]"
                  : "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/60 hover:border-[var(--accent)]"
              }`}
              style={{
                borderColor: isExpanded ? "var(--spine-line)" : undefined,
              }}
            >
              {isExpanded ? "−" : visibleChildren.length}
            </button>
          )}
        </div>

        {/* Horizontal Compact Connector + Child Mindmap Branches */}
        {hasChildren && isExpanded && (
          <div className="inline-flex items-center shrink-0">
            {/* Short Horizontal Stem from Parent Edge (10px) */}
            <span
              aria-hidden="true"
              className="w-3.5 h-px shrink-0"
              style={{ backgroundColor: "var(--spine-line)" }}
            />

            {/* Vertical Column of Children with Compact Rounded Elbows (10px) */}
            <div className="flex flex-col justify-center">
              {visibleChildren.map((child, idx) => {
                const isOnly = visibleChildren.length === 1;
                const isFirst = idx === 0;
                const isLast = idx === visibleChildren.length - 1;
                return (
                  <div
                    key={child.id}
                    className="relative flex items-center py-1.5"
                  >
                    {isOnly ? (
                      <span
                        aria-hidden="true"
                        className="w-2.5 h-px shrink-0"
                        style={{ backgroundColor: "var(--spine-line)" }}
                      />
                    ) : (
                      <div
                        className="relative self-stretch w-2.5 shrink-0"
                        aria-hidden="true"
                      >
                        {isFirst && (
                          <span
                            className="absolute left-0 right-0 top-1/2 bottom-0 border-t border-l rounded-tl-md"
                            style={{ borderColor: "var(--spine-line)" }}
                          />
                        )}
                        {isLast && (
                          <span
                            className="absolute left-0 right-0 top-0 bottom-1/2 border-b border-l rounded-bl-md"
                            style={{ borderColor: "var(--spine-line)" }}
                          />
                        )}
                        {!isFirst && !isLast && (
                          <>
                            <span
                              className="absolute left-0 top-0 bottom-0 w-px"
                              style={{ backgroundColor: "var(--spine-line)" }}
                            />
                            <span
                              className="absolute left-0 right-0 top-1/2 h-px"
                              style={{ backgroundColor: "var(--spine-line)" }}
                            />
                          </>
                        )}
                      </div>
                    )}
                    {renderHierarchyBranch(child, depth + 1, nextVisited)}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderGridCard = (nb: NoteNotebook) => {
    const directSubCount = (notebookChildrenMap.get(nb.id) || []).length;
    const directNotes = directNoteCounts.get(nb.id) || 0;
    const stats = getNotebookStats(nb);
    const iconName = resolveNotebookIconName(nb.icon);
    const updatedLabel = formatShortDate(
      new Date(stats.latestUpdatedMs || Date.now()).toISOString(),
    );
    const recentNotes = (notesByNotebookMap.get(nb.id) || []).slice(0, 3);
    const hasParent = (ancestorChainMap.get(nb.id) || []).length > 0;

    return (
      <div
        key={nb.id}
        role="button"
        tabIndex={0}
        onClick={() => onOpenNotebook(nb.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenNotebook(nb.id);
          }
        }}
        className="group rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer min-h-[168px]"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="space-y-2.5 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: nb.color || "var(--accent)",
                }}
              >
                <DynamicIcon name={iconName} className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div
                  className="font-display text-[14px] font-semibold truncate leading-snug"
                  style={{ color: "var(--text-primary)" }}
                >
                  {nb.name}
                </div>
                {hasParent && renderParentBreadcrumb(nb.id, true)}
              </div>
            </div>

            <div className="flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateNotebook(nb.id);
                }}
                title="New sub-notebook"
                aria-label={`Add sub-notebook to ${nb.name}`}
                className="w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEditNotebook(nb);
                }}
                title="Edit or move notebook"
                aria-label={`Edit ${nb.name}`}
                className="w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteNotebook(nb);
                }}
                title="Delete notebook"
                aria-label={`Delete ${nb.name}`}
                className="w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{ color: "var(--danger)" }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Recent Notes Preview */}
          <div className="space-y-1 pt-0.5">
            {recentNotes.length > 0 ? (
              recentNotes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenNote?.(n.id, {
                      newTab: e.ctrlKey || e.metaKey,
                      preview: false,
                    });
                  }}
                  className="w-full px-2 py-1 -mx-2 rounded-md flex items-center gap-1.5 text-left text-[12px] transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer min-w-0"
                >
                  <NotePageIcon
                    icon={n.icon}
                    className="w-3 h-3 shrink-0 opacity-70"
                  />
                  <span className="truncate flex-1">
                    {n.title || "Untitled Note"}
                  </span>
                </button>
              ))
            ) : (
              <div className="flex items-center justify-between gap-2 py-1">
                <span
                  className="text-[11.5px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  No direct notes yet
                </span>
                {onCreateNoteInNotebook && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCreateNoteInNotebook(nb.id);
                    }}
                    className="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 text-[11px] font-medium inline-flex items-center gap-0.5 cursor-pointer transition-opacity"
                    style={{ color: "var(--accent)" }}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Note</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div
          className="pt-2 border-t flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <span
            className="truncate"
            title={
              directNotes !== stats.totalNotes
                ? `${directNotes} direct · ${stats.totalNotes} total`
                : undefined
            }
          >
            {stats.totalNotes} {stats.totalNotes === 1 ? "note" : "notes"}
            {directSubCount > 0
              ? ` · ${directSubCount} ${directSubCount === 1 ? "sub" : "subs"}`
              : ""}
          </span>
          <span className="shrink-0">{updatedLabel}</span>
        </div>
      </div>
    );
  };

  const renderSortableHeader = (
    label: string,
    key: NotebooksSmartSortBy,
    align: "left" | "right" = "left",
    className = "",
  ) => {
    const active = sortBy === key;
    return (
      <th
        className={`py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap ${
          align === "right" ? "text-right" : "text-left"
        } ${className}`}
      >
        <button
          type="button"
          onClick={() => handleApplySort(key, true)}
          className={`inline-flex items-center gap-1 cursor-pointer transition-colors hover:text-[var(--text-primary)] ${
            align === "right" ? "flex-row-reverse" : ""
          } ${
            active
              ? "text-[var(--text-primary)]"
              : "text-[var(--text-muted)]"
          }`}
        >
          <span>{label}</span>
          {active ? (
            sortDir === "asc" ? (
              <ArrowUp className="w-3 h-3 shrink-0" />
            ) : (
              <ArrowDown className="w-3 h-3 shrink-0" />
            )
          ) : (
            <ArrowUpDown className="w-3 h-3 shrink-0 opacity-35" />
          )}
        </button>
      </th>
    );
  };

  return (
    <div
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Full-Bleed Hairline Controls Toolbar */}
      <div
        className="shrink-0 px-3.5 sm:px-5 h-11 border-b flex items-center justify-between gap-2.5"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Left: Compact Search + Subtle Count */}
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <div
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border flex-1 max-w-xs sm:max-w-sm"
            style={{
              backgroundColor: "var(--bg-canvas)",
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
              placeholder="Filter notebooks..."
              aria-label="Filter notebooks"
              className="flex-1 min-w-0 bg-transparent text-xs outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear notebook filter"
                className="opacity-70 hover:opacity-100 cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <span
            className="hidden md:inline-block text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            {notebooks.length}{" "}
            {notebooks.length === 1 ? "notebook" : "notebooks"}
            {nestedCount > 0 ? ` · ${nestedCount} nested` : ""}
          </span>
        </div>

        {/* Right: Fused Sort Control + Unified Display Button */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Fused Sort Dropdown + Asc/Desc Control */}
          <div ref={sortMenuRef} className="relative">
            <div
              className="h-8 rounded-lg border inline-flex items-center overflow-hidden"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setDisplayMenuOpen(false);
                  setSortMenuOpen((o) => !o);
                }}
                aria-haspopup="menu"
                aria-expanded={sortMenuOpen}
                className="h-full pl-2.5 pr-2 inline-flex items-center gap-1.5 text-xs font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                style={{ color: "var(--text-secondary)" }}
              >
                <span className="hidden sm:inline" style={{ color: "var(--text-muted)" }}>
                  Sort:
                </span>
                <span style={{ color: "var(--text-primary)" }}>
                  {activeSortLabel}
                </span>
                <ChevronDown
                  className="w-3 h-3 opacity-70"
                  style={{ color: "var(--text-muted)" }}
                />
              </button>
              <button
                type="button"
                disabled={sortBy === "order"}
                onClick={() =>
                  setSortDir((d) => (d === "asc" ? "desc" : "asc"))
                }
                title={
                  sortBy === "order"
                    ? "Custom order"
                    : sortDir === "asc"
                      ? "Ascending — click to reverse"
                      : "Descending — click to reverse"
                }
                aria-label="Toggle sort direction"
                className="h-full w-8 border-l inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-default cursor-pointer shrink-0"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {sortBy === "order" ? (
                  <ArrowUpDown className="w-3.5 h-3.5" />
                ) : sortDir === "asc" ? (
                  <ArrowUp className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {sortMenuOpen && (
              <div
                role="menu"
                aria-label="Sort notebooks by"
                className="absolute right-0 top-full mt-1.5 w-48 rounded-xl border p-1 shadow-lg z-40"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {SORT_OPTIONS.map((opt) => {
                  const active = sortBy === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => {
                        handleApplySort(opt.value, false);
                        setSortMenuOpen(false);
                      }}
                      className="w-full h-8 px-2.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : undefined,
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <span>{opt.label}</span>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Unified Display Button (tucks all 4 modes + view options) */}
          <div ref={displayMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setSortMenuOpen(false);
                setDisplayMenuOpen((o) => !o);
              }}
              aria-haspopup="menu"
              aria-expanded={displayMenuOpen}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <SlidersHorizontal
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--text-secondary)" }}
              />
              <span className="hidden sm:inline">Display</span>
              <span className="sm:hidden inline-flex items-center gap-1">
                <ActiveModeIcon className="w-3.5 h-3.5" />
              </span>
              <ChevronDown
                className="w-3 h-3 opacity-70"
                style={{ color: "var(--text-muted)" }}
              />
            </button>

            {displayMenuOpen && (
              <div
                role="menu"
                aria-label="Display settings"
                className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border p-2.5 shadow-lg z-40 space-y-3"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="space-y-1.5">
                  <div
                    className="px-1 text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Layout
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {DISPLAY_MODES.map((mode) => {
                      const Icon = mode.icon;
                      const active = displayMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            setDisplayMode(mode.id);
                            setDisplayMenuOpen(false);
                          }}
                          className="h-9 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-canvas)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  className="pt-2 border-t space-y-1"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div
                    className="px-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Options
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowEmpty((v) => !v)}
                    className="w-full h-8 px-2 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <span>Show empty notebooks</span>
                    <span
                      className="w-7 h-4 rounded-full p-0.5 flex items-center transition-colors"
                      style={{
                        backgroundColor: showEmpty
                          ? "var(--accent)"
                          : "var(--border-strong)",
                        justifyContent: showEmpty ? "flex-end" : "flex-start",
                      }}
                    >
                      <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
                    </span>
                  </button>

                  {displayMode === "grid" && (
                    <button
                      type="button"
                      onClick={() => setGridGrouped((v) => !v)}
                      className="w-full h-8 px-2 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <span>Group by root notebook</span>
                      <span
                        className="w-7 h-4 rounded-full p-0.5 flex items-center transition-colors"
                        style={{
                          backgroundColor: gridGrouped
                            ? "var(--accent)"
                            : "var(--border-strong)",
                          justifyContent: gridGrouped
                            ? "flex-end"
                            : "flex-start",
                        }}
                      >
                        <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
                      </span>
                    </button>
                  )}

                  {(displayMode === "hierarchy" || displayMode === "split") &&
                    hasNestedNotebooks &&
                    !normalizedSearch && (
                      <button
                        type="button"
                        onClick={handleToggleCollapseAll}
                        className="w-full h-8 px-2 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <span>
                          {areAllCollapsed
                            ? "Expand all branches"
                            : "Collapse all branches"}
                        </span>
                        {areAllCollapsed ? (
                          <ChevronsUpDown className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ChevronsDownUp className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </button>
                    )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Area (100% full-bleed edge-to-edge) */}
      {notebooks.length === 0 ? (
        <div className="flex-1 min-h-0 flex items-center justify-center p-6">
          <div
            className="max-w-md w-full rounded-xl border border-dashed py-14 px-6 text-center space-y-3"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <p
              className="text-sm font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              No notebooks yet
            </p>
            <p className="text-xs">
              Create top-level notebooks and nested sub-notebooks to organize
              your notes into clear chapters and topics.
            </p>
            <button
              type="button"
              onClick={() => onCreateNotebook(null)}
              className="h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Notebook</span>
            </button>
          </div>
        </div>
      ) : flatFilteredNotebooks.length === 0 ? (
        <div className="flex-1 min-h-0 flex items-center justify-center p-6">
          <div
            className="max-w-sm w-full rounded-xl border border-dashed py-12 px-5 text-center space-y-2.5"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <p className="text-sm">
              {search.trim()
                ? `No notebooks match "${search.trim()}"`
                : "All notebooks are currently empty."}
            </p>
            <div className="flex items-center justify-center gap-2">
              {search.trim() && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="h-7 px-3 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  Clear filter
                </button>
              )}
              {!showEmpty && (
                <button
                  type="button"
                  onClick={() => setShowEmpty(true)}
                  className="h-7 px-3 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  Show empty
                </button>
              )}
            </div>
          </div>
        </div>
      ) : displayMode === "hierarchy" ? (
        /* Mode 1: Full-Bleed Horizontal Mindmap Chart */
        <div
          className="flex-1 min-h-0 overflow-auto pb-20"
          style={{
            backgroundImage:
              "radial-gradient(color-mix(in srgb, var(--text-muted) 18%, transparent) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        >
          {canDropToRoot && (
            <div
              onDragOver={(e) => handleRowDragOver(e, "__root__")}
              onDragLeave={() => {
                if (dropTargetId === "__root__") setDropTargetId(null);
              }}
              onDrop={(e) => handleRowDrop(e, "__root__")}
              className={`sticky top-0 left-0 z-20 px-5 py-2 border-b text-xs font-medium text-center transition-colors backdrop-blur-sm ${
                dropTargetId === "__root__"
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "bg-[var(--bg-canvas)]/85 text-[var(--text-muted)]"
              }`}
              style={{ borderColor: "var(--border-subtle)" }}
            >
              Drop here to move to top level
            </div>
          )}
          <div className="p-5 sm:p-7 flex flex-col items-start gap-6 min-w-max">
            {rootNotebooks.map((root) =>
              renderHierarchyBranch(root, 0, new Set<string>()),
            )}
          </div>
        </div>
      ) : displayMode === "grid" ? (
        /* Mode 2: Full-Bleed Responsive Dashboard Grid */
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 lg:p-6 pb-20 space-y-6">
          {groupedGridSections ? (
            groupedGridSections.map(({ root, items }) => (
              <section key={root.id} className="space-y-3">
                <div
                  className="flex items-center gap-2 pb-1.5 border-b"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <DynamicIcon
                    name={resolveNotebookIconName(root.icon)}
                    className="w-4 h-4 shrink-0"
                    style={{ color: root.color || "var(--accent)" }}
                  />
                  <h3
                    className="font-display text-xs font-semibold uppercase tracking-wider truncate"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {root.name}
                  </h3>
                  <span
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {items.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5">
                  {items.map((nb) => renderGridCard(nb))}
                </div>
              </section>
            ))
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5">
              {flatFilteredNotebooks.map((nb) => renderGridCard(nb))}
            </div>
          )}
        </div>
      ) : displayMode === "table" ? (
        /* Mode 3: Full-Bleed Sticky-Header Sortable Table */
        <div className="flex-1 min-h-0 overflow-auto pb-20">
          <table className="w-full border-collapse text-left">
            <thead
              className="sticky top-0 z-10 border-b"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <tr>
                {renderSortableHeader("Name", "name", "left", "pl-4 sm:pl-5")}
                <th
                  className="py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap"
                  style={{ color: "var(--text-muted)" }}
                >
                  Path
                </th>
                {renderSortableHeader("Notes", "notes", "right")}
                {renderSortableHeader("Subs", "subnotebooks", "right")}
                {renderSortableHeader(
                  "Updated",
                  "updated",
                  "right",
                  "hidden sm:table-cell",
                )}
                <th
                  className="py-2.5 pr-4 sm:pr-5 pl-3 text-right text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap"
                  style={{ color: "var(--text-muted)" }}
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {flatFilteredNotebooks.map((nb) => {
                const directSubCount = (notebookChildrenMap.get(nb.id) || [])
                  .length;
                const directNotes = directNoteCounts.get(nb.id) || 0;
                const stats = getNotebookStats(nb);
                const iconName = resolveNotebookIconName(nb.icon);
                const updatedLabel = formatShortDate(
                  new Date(stats.latestUpdatedMs || Date.now()).toISOString(),
                );
                const hasParent = (ancestorChainMap.get(nb.id) || []).length > 0;

                return (
                  <tr
                    key={nb.id}
                    onClick={() => onOpenNotebook(nb.id)}
                    className="group border-b transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <td className="py-2.5 pl-4 sm:pl-5 pr-3 max-w-[300px]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <DynamicIcon
                          name={iconName}
                          className="w-4 h-4 shrink-0"
                          style={{ color: nb.color || "var(--accent)" }}
                        />
                        <span
                          className="text-[13px] font-medium truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {nb.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 max-w-[260px]">
                      {hasParent ? (
                        renderParentBreadcrumb(nb.id)
                      ) : (
                        <span
                          className="text-xs"
                          style={{ color: "var(--text-muted)" }}
                        >
                          —
                        </span>
                      )}
                    </td>
                    <td
                      className="py-2.5 px-3 text-right text-xs font-mono tabular-nums whitespace-nowrap"
                      style={{ color: "var(--text-secondary)" }}
                      title={
                        directNotes !== stats.totalNotes
                          ? `${directNotes} direct · ${stats.totalNotes} total`
                          : undefined
                      }
                    >
                      <span>{stats.totalNotes}</span>
                      {directNotes !== stats.totalNotes && (
                        <span
                          className="ml-1 text-[10px]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          ({directNotes})
                        </span>
                      )}
                    </td>
                    <td
                      className="py-2.5 px-3 text-right text-xs font-mono tabular-nums whitespace-nowrap"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {directSubCount || "—"}
                    </td>
                    <td
                      className="hidden sm:table-cell py-2.5 px-3 text-right text-xs font-mono tabular-nums whitespace-nowrap"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {updatedLabel}
                    </td>
                    <td className="py-2 pr-4 sm:pr-5 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCreateNotebook(nb.id);
                          }}
                          title="New sub-notebook"
                          aria-label={`Add sub-notebook to ${nb.name}`}
                          className="w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <FolderPlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditNotebook(nb);
                          }}
                          title="Edit or move notebook"
                          aria-label={`Edit ${nb.name}`}
                          className="w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteNotebook(nb);
                          }}
                          title="Delete notebook"
                          aria-label={`Delete ${nb.name}`}
                          className="w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{ color: "var(--danger)" }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* Mode 4: True Full-Bleed 3-Pane Inspector Split View */
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left Pane: Collapsible Notebook Tree */}
          {!leftPaneCollapsed && (
            <>
              <div
                className="w-full md:w-[var(--left-pane-w)] shrink-0 border-b md:border-b-0 md:border-r flex flex-col overflow-hidden max-h-[200px] md:max-h-none"
                style={
                  {
                    "--left-pane-w": `${paneWidths.left}px`,
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  } as React.CSSProperties
                }
              >
                <div
                  className="hidden md:flex h-9 px-3 border-b items-center justify-between gap-2 shrink-0"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span
                    className="text-[10.5px] font-semibold uppercase tracking-wider truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Notebooks
                  </span>
                  <button
                    type="button"
                    onClick={() => setLeftPaneCollapsed(true)}
                    title="Collapse notebooks pane"
                    aria-label="Collapse notebooks pane"
                    className="w-6 h-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-0.5">
                  {inspectorTreeRows.map(
                    ({ nb, depth, hasChildren, isExpanded }) => {
                      const isSelected = effectiveSplitNotebook?.id === nb.id;
                      const stats = getNotebookStats(nb);
                      return (
                        <div
                          key={nb.id}
                          style={{ paddingLeft: `${depth * 12 + 4}px` }}
                          className={`group h-7.5 pr-1.5 rounded-lg flex items-center gap-1 transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-[var(--accent-soft)]"
                              : "hover:bg-[var(--bg-surface-hover)]"
                          }`}
                          onClick={() => {
                            setSplitNotebookId(nb.id);
                            setSplitNoteId(null);
                          }}
                          onDoubleClick={() => onOpenNotebook(nb.id)}
                        >
                          {hasChildren ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpanded(nb.id);
                              }}
                              aria-label={
                                isExpanded
                                  ? `Collapse ${nb.name}`
                                  : `Expand ${nb.name}`
                              }
                              className="w-4 h-4 rounded flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] shrink-0 cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3 h-3" />
                              ) : (
                                <ChevronRight className="w-3 h-3" />
                              )}
                            </button>
                          ) : (
                            <span className="w-4 shrink-0" aria-hidden="true" />
                          )}
                          <DynamicIcon
                            name={resolveNotebookIconName(nb.icon)}
                            className="w-3.5 h-3.5 shrink-0"
                            style={{
                              color: isSelected
                                ? "var(--accent)"
                                : nb.color || "var(--text-muted)",
                            }}
                          />
                          <span
                            className={`text-[12.5px] truncate flex-1 ${
                              isSelected ? "font-semibold" : "font-normal"
                            }`}
                            style={{
                              color: isSelected
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            {nb.name}
                          </span>
                          <span
                            className="text-[11px] font-mono tabular-nums shrink-0 pr-0.5"
                            style={{
                              color: isSelected
                                ? "var(--accent)"
                                : "var(--text-muted)",
                            }}
                          >
                            {stats.totalNotes}
                          </span>
                        </div>
                      );
                    },
                  )}
                </div>
              </div>

              {/* Left Pane Resize Handle */}
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize notebooks pane"
                onMouseDown={(e) => beginPaneResize("left", e)}
                className="hidden md:block w-1 -ml-0.5 shrink-0 cursor-col-resize hover:bg-[var(--accent)]/40 transition-colors z-10"
              />
            </>
          )}

          {/* Middle + Right Area */}
          {effectiveSplitNotebook ? (
            <div className="flex-1 min-w-0 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              {/* Middle Pane: Notebook Summary + Inline Sub-notebooks + Notes List */}
              {!midPaneCollapsed && (
                <>
                  <div
                    className="w-full lg:w-[var(--mid-pane-w)] shrink-0 border-b lg:border-b-0 lg:border-r flex flex-col overflow-hidden max-h-[260px] lg:max-h-none"
                    style={
                      {
                        "--mid-pane-w": `${paneWidths.mid}px`,
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      } as React.CSSProperties
                    }
                  >
                    {/* Slim Notebook Header */}
                    <div
                      className="px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {leftPaneCollapsed && (
                          <button
                            type="button"
                            onClick={() => setLeftPaneCollapsed(false)}
                            title="Show notebooks pane"
                            aria-label="Show notebooks pane"
                            className="hidden md:inline-flex w-6 h-6 rounded-md items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <PanelLeft className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <DynamicIcon
                          name={resolveNotebookIconName(
                            effectiveSplitNotebook.icon,
                          )}
                          className="w-4 h-4 shrink-0"
                          style={{
                            color:
                              effectiveSplitNotebook.color || "var(--accent)",
                          }}
                        />
                        <div className="min-w-0">
                          <h2 className="font-display text-[13px] font-semibold truncate leading-tight">
                            {effectiveSplitNotebook.name}
                          </h2>
                          {(ancestorChainMap.get(effectiveSplitNotebook.id) || [])
                            .length > 0 &&
                            renderParentBreadcrumb(
                              effectiveSplitNotebook.id,
                              true,
                            )}
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        {onCreateNoteInNotebook && (
                          <button
                            type="button"
                            onClick={() =>
                              onCreateNoteInNotebook(effectiveSplitNotebook.id)
                            }
                            title="New note in notebook"
                            aria-label="New note"
                            className="w-6 h-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onCreateNotebook(effectiveSplitNotebook.id)
                          }
                          title="New sub-notebook"
                          aria-label="New sub-notebook"
                          className="w-6 h-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <FolderPlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditNotebook(effectiveSplitNotebook)}
                          title="Edit notebook"
                          aria-label="Edit notebook"
                          className="w-6 h-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenNotebook(effectiveSplitNotebook.id)
                          }
                          title="Open notebook view"
                          aria-label="Open notebook"
                          className="w-6 h-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--accent)" }}
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setMidPaneCollapsed(true)}
                          title="Collapse notes list"
                          aria-label="Collapse notes list pane"
                          className="hidden lg:inline-flex w-6 h-6 rounded-md items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <PanelLeftClose className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Scrollable Sub-notebooks (collapsible) + Notes List */}
                    <div className="flex-1 min-h-0 overflow-y-auto">
                      {effectiveSplitChildren.length > 0 && (
                        <div
                          className="border-b"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setInspectorSubCollapsed((v) => !v)
                            }
                            className="w-full h-7.5 px-3 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <span>
                              Sub-notebooks ({effectiveSplitChildren.length})
                            </span>
                            {inspectorSubCollapsed ? (
                              <ChevronRight className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                          {!inspectorSubCollapsed && (
                            <div className="px-1.5 pb-1.5 space-y-0.5">
                              {effectiveSplitChildren.map((child) => (
                                <button
                                  key={child.id}
                                  type="button"
                                  onClick={() => {
                                    setSplitNotebookId(child.id);
                                    setSplitNoteId(null);
                                  }}
                                  className="w-full h-7 px-2 rounded-md flex items-center justify-between gap-2 text-left text-xs hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                  style={{ color: "var(--text-secondary)" }}
                                >
                                  <span className="flex items-center gap-1.5 min-w-0">
                                    <DynamicIcon
                                      name={resolveNotebookIconName(child.icon)}
                                      className="w-3 h-3 shrink-0"
                                      style={{
                                        color: child.color || "var(--accent)",
                                      }}
                                    />
                                    <span className="truncate">
                                      {child.name}
                                    </span>
                                  </span>
                                  <span
                                    className="text-[10.5px] font-mono tabular-nums shrink-0"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {getNotebookStats(child).totalNotes}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {effectiveSplitNotebookNotes.length === 0 ? (
                        <div
                          className="p-6 text-center space-y-2.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <FileText className="w-5 h-5 mx-auto opacity-45" />
                          <p className="text-xs">
                            No direct notes in this notebook.
                          </p>
                          {onCreateNoteInNotebook && (
                            <button
                              type="button"
                              onClick={() =>
                                onCreateNoteInNotebook(
                                  effectiveSplitNotebook.id,
                                )
                              }
                              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              style={{
                                backgroundColor: "var(--accent)",
                                color: "var(--accent-fg)",
                              }}
                            >
                              <Plus className="w-3 h-3" />
                              <span>Note</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="divide-y divide-[var(--border-subtle)]">
                          {effectiveSplitNotebookNotes.map((n) => {
                            const active = effectiveSplitNote?.id === n.id;
                            return (
                              <button
                                key={n.id}
                                type="button"
                                onClick={() => setSplitNoteId(n.id)}
                                onDoubleClick={() =>
                                  onOpenNote?.(n.id, { preview: false })
                                }
                                className={`w-full px-3 py-2.5 text-left transition-colors cursor-pointer ${
                                  active
                                    ? "bg-[var(--accent-soft)]"
                                    : "hover:bg-[var(--bg-surface-hover)]"
                                }`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <NotePageIcon
                                    icon={n.icon}
                                    className="w-3.5 h-3.5 shrink-0 opacity-80"
                                    style={{
                                      color: active
                                        ? "var(--accent)"
                                        : "var(--text-muted)",
                                    }}
                                  />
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
                                </div>
                                <div
                                  className="text-[10.5px] font-mono tabular-nums truncate mt-0.5 pl-5"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {formatShortDate(n.updatedAt || n.createdAt)}
                                  {n.tags && n.tags.length > 0
                                    ? ` · ${n.tags
                                        .slice(0, 2)
                                        .map((t) => `#${t}`)
                                        .join(" ")}`
                                    : ""}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Middle Pane Resize Handle */}
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Resize notes list pane"
                    onMouseDown={(e) => beginPaneResize("mid", e)}
                    className="hidden lg:block w-1 -ml-0.5 shrink-0 cursor-col-resize hover:bg-[var(--accent)]/40 transition-colors z-10"
                  />
                </>
              )}

              {/* Right Pane: Live Markdown-Editable Note */}
              <div
                className="hidden lg:flex flex-1 min-w-0 flex-col overflow-hidden"
                style={{ backgroundColor: "var(--bg-canvas)" }}
              >
                {(leftPaneCollapsed || midPaneCollapsed) && (
                  <div
                    className="h-9 px-3 border-b flex items-center gap-1.5 shrink-0"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {leftPaneCollapsed && (
                      <button
                        type="button"
                        onClick={() => setLeftPaneCollapsed(false)}
                        className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <PanelLeft className="w-3 h-3" />
                        <span>Notebooks</span>
                      </button>
                    )}
                    {midPaneCollapsed && (
                      <button
                        type="button"
                        onClick={() => setMidPaneCollapsed(false)}
                        className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <FileText className="w-3 h-3" />
                        <span>Notes</span>
                      </button>
                    )}
                  </div>
                )}

                {effectiveSplitNote ? (
                  <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                    <NoteTabEditor
                      key={effectiveSplitNote.id}
                      embedded
                      note={effectiveSplitNote}
                      allActiveNotes={allNotes}
                      entryBodyMap={noteBodiesMap}
                      onOpenInFullTab={onOpenNote}
                      onOpenNoteTab={(noteId, opts) => onOpenNote?.(noteId, opts)}
                      onJumpToBrowserScope={(scope) => {
                        if (scope.kind === "notebook") {
                          onOpenNotebook(scope.notebookId);
                        }
                      }}
                      onRequestMoveNote={onRequestMoveNote}
                    />
                  </div>
                ) : (
                  <div
                    className="flex-1 flex flex-col items-center justify-center p-6 text-xs gap-2"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span>Select a note to edit it here.</span>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
