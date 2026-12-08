import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  ArrowLeft,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerLeftUp,
  Crosshair,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  LayoutTemplate,
  Library,
  ListChecks,
  MoreVertical,
  PanelLeftClose,
  Pencil,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import {
  buildNoteChildrenMap,
  buildNotebookChildrenMap,
  getNoteAncestorChain,
  getNotebookAncestorChain,
  wouldCreateNotebookCycle,
  wouldCreateParentCycle,
} from "../../lib/noteGraphUtils";
import { isVisibleOnTimeline } from "../../utils/date";
import type { Entry, NoteNotebook } from "../../types";
import {
  makeNotebookTabKey,
  makeSmartViewTabKey,
  type SmartViewKind,
} from "./NotesTabStrip";

export const DEFAULT_NOTES_SIDEBAR_WIDTH = 252;
export const MIN_NOTES_SIDEBAR_WIDTH = 200;
export const MAX_NOTES_SIDEBAR_WIDTH = 380;

export type NotesScope =
  | { kind: "all" }
  | { kind: "timeline" }
  | { kind: "book_notes" }
  | { kind: "list_notes" }
  | { kind: "unfiled" }
  | { kind: "archive" }
  | { kind: "notebook"; notebookId: string };

export interface NotesWorkspaceTreeProps {
  allNotes: Entry[];
  archivedNotesCount: number;
  bookNotesCount: number;
  listNotesCount: number;
  notebooks: NoteNotebook[];
  scope: NotesScope;
  /** True ONLY when a Smart View or Notebook browser canvas is active on main canvas */
  isScopeActiveOnCanvas: boolean;
  /** Non-null ONLY when that exact note is currently displayed on the main canvas */
  activeCanvasNoteId: string | null;
  /** Scope tab keys pinned to the horizontal tab strip */
  pinnedScopeKeys?: string[];
  /** Note IDs open/pinned in the horizontal tab strip */
  openTabIds?: string[];
  /** Currently previewed tab key (noteId, nb:<id>, or sv:<kind>) */
  previewTabKey?: string | null;
  onSelectScope: (
    scope: NotesScope,
    options?: { preview?: boolean; newTab?: boolean },
  ) => void;
  onOpenNote: (
    noteId: string,
    options?: { newTab?: boolean; preview?: boolean },
  ) => void;
  onOpenQuickSwitcher?: () => void;
  onPinScopeTab?: (tabKey: string) => void;
  onCreateNote: (options: {
    notebookId?: string | null;
    parentId?: string | null;
  }) => void;
  onOpenTemplateModal?: (notebookId?: string | null) => void;
  onRenameNote?: (noteId: string, newTitle: string) => void;
  onUpdateNoteIcon?: (noteId: string, icon: string) => void;
  onDuplicateNote?: (note: Entry) => void;
  onTogglePinNote?: (note: Entry) => void;
  onDeleteNote?: (note: Entry) => void;
  onCreateNotebook: (parentId?: string | null) => void;
  onEditNotebook: (notebook: NoteNotebook) => void;
  onRenameNotebook?: (notebookId: string, newName: string) => void;
  onUpdateNotebookIcon?: (notebookId: string, icon: string) => void;
  onDeleteNotebook: (notebook: NoteNotebook) => void;
  onNestNotebookUnderParent: (
    draggedNotebookId: string,
    newParentId: string | null,
  ) => void;
  onNestNoteUnderParent: (
    draggedNoteId: string,
    newParentId: string | null,
  ) => void;
  onMoveNoteToNotebook: (
    noteId: string,
    notebookId: string | null,
    options?: { clearParent?: boolean },
  ) => void;
  onReorderNotebook: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  onReorderNoteSibling?: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
}

interface NotesLeftSidebarProps extends NotesWorkspaceTreeProps {
  sidebarWidth: number;
  isCollapsedDesktop: boolean;
  onCollapseDesktop: () => void;
  onSidebarWidthChange: (width: number) => void;
}

const EXPANDED_STORAGE_KEY = "kanso_notes_sidebar_expanded_v1";

function loadExpandedIds(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(EXPANDED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    // Ignore
  }
  return {};
}

function compareSidebarNotes(a: Entry, b: Entry): number {
  const aOrder =
    typeof a.sortOrder === "number" && Number.isFinite(a.sortOrder)
      ? a.sortOrder
      : null;
  const bOrder =
    typeof b.sortOrder === "number" && Number.isFinite(b.sortOrder)
      ? b.sortOrder
      : null;
  if (aOrder !== null && bOrder !== null && aOrder !== bOrder) {
    return aOrder - bOrder;
  }
  if (aOrder === null && bOrder !== null) return -1;
  if (aOrder !== null && bOrder === null) return 1;
  if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
  const aTime = new Date(a.updatedAt || a.createdAt).getTime();
  const bTime = new Date(b.updatedAt || b.createdAt).getTime();
  return bTime - aTime || a.id.localeCompare(b.id);
}

function formatPeekTimestamp(iso?: string): string {
  if (!iso) return "";
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return "";
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return "Updated just now";
  if (diffMin < 60) return `Updated ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Updated ${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `Updated ${diffDays}d ago`;
  return `Updated ${new Date(ts).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  })}`;
}

const NotesWorkspaceTreeBody: React.FC<
  NotesWorkspaceTreeProps & { variant: "sidebar" | "tab" }
> = ({
  variant,
  allNotes,
  archivedNotesCount: _archivedNotesCount,
  bookNotesCount: _bookNotesCount,
  listNotesCount: _listNotesCount,
  notebooks,
  scope,
  isScopeActiveOnCanvas,
  activeCanvasNoteId,
  pinnedScopeKeys = [],
  openTabIds = [],
  previewTabKey = null,
  onSelectScope,
  onOpenNote,
  onOpenQuickSwitcher,
  onPinScopeTab,
  onCreateNote,
  onOpenTemplateModal,
  onRenameNote,
  onUpdateNoteIcon,
  onDuplicateNote,
  onTogglePinNote,
  onDeleteNote,
  onCreateNotebook,
  onEditNotebook,
  onRenameNotebook,
  onUpdateNotebookIcon,
  onDeleteNotebook,
  onNestNotebookUnderParent,
  onNestNoteUnderParent,
  onMoveNoteToNotebook,
  onReorderNotebook,
  onReorderNoteSibling,
}) => {
  const isTab = variant === "tab";
  const [sectionsCollapsed, setSectionsCollapsed] = useState<{
    smart: boolean;
    notebooks: boolean;
    unfiled: boolean;
  }>({ smart: false, notebooks: false, unfiled: false });

  const [expandedNodes, setExpandedNodes] =
    useState<Record<string, boolean>>(loadExpandedIds);
  const [focusedNotebookId, setFocusedNotebookId] = useState<string | null>(
    null,
  );
  const [dropHighlightKey, setDropHighlightKey] = useState<string | null>(null);
  const [draggingNotebookHasParent, setDraggingNotebookHasParent] =
    useState(false);
  const [nbDropTarget, setNbDropTarget] = useState<{
    id: string;
    mode: "before" | "after" | "nest";
  } | null>(null);
  const [pageDropTarget, setPageDropTarget] = useState<{
    id: string;
    mode: "before" | "after" | "nest";
  } | null>(null);
  const [hoverPeek, setHoverPeek] = useState<{
    note: Entry;
    x: number;
    y: number;
  } | null>(null);
  const [rowContextMenu, setRowContextMenu] = useState<
    | { kind: "page"; note: Entry; x: number; y: number }
    | { kind: "notebook"; notebook: NoteNotebook; x: number; y: number }
    | {
        kind: "smart";
        smartKind: SmartViewKind;
        label: string;
        x: number;
        y: number;
      }
    | null
  >(null);
  const [mobileActionMenu, setMobileActionMenu] = useState<
    | { kind: "notebook"; notebook: NoteNotebook; x: number; y: number }
    | { kind: "page"; note: Entry; x: number; y: number }
    | null
  >(null);
  const [sidebarIconTarget, setSidebarIconTarget] = useState<{
    kind: "notebook" | "note";
    id: string;
  } | null>(null);
  const [renamingNoteId, setRenamingNoteId] = useState<string | null>(null);
  const [renamingNoteTitle, setRenamingNoteTitle] = useState("");
  const [renamingNotebookId, setRenamingNotebookId] = useState<string | null>(
    null,
  );
  const [renamingNotebookTitle, setRenamingNotebookTitle] = useState("");

  const dragNoteIdRef = useRef<string | null>(null);
  const dragNotebookIdRef = useRef<string | null>(null);
  const activeNoteRowRef = useRef<HTMLDivElement | null>(null);
  const springExpandRef = useRef<{ key: string; timer: number } | null>(null);
  const peekTimerRef = useRef<number | null>(null);

  const notebookMap = useMemo(
    () => new Map(notebooks.map((nb) => [nb.id, nb])),
    [notebooks],
  );
  const noteMap = useMemo(
    () => new Map(allNotes.map((n) => [n.id, n])),
    [allNotes],
  );
  const notebookChildrenMap = useMemo(
    () => buildNotebookChildrenMap(notebooks),
    [notebooks],
  );
  const childrenMap = useMemo(() => {
    const raw = buildNoteChildrenMap(allNotes);
    for (const [k, list] of raw.entries()) {
      list.sort(compareSidebarNotes);
      raw.set(k, list);
    }
    return raw;
  }, [allNotes]);

  const pinnedScopeKeySet = useMemo(
    () => new Set(pinnedScopeKeys),
    [pinnedScopeKeys],
  );
  const openTabIdSet = useMemo(() => new Set(openTabIds), [openTabIds]);

  const normalizedSidebarSearch = "";

  const focusedNotebook = useMemo(
    () => (focusedNotebookId ? notebookMap.get(focusedNotebookId) ?? null : null),
    [focusedNotebookId, notebookMap],
  );

  useEffect(() => {
    if (focusedNotebookId && !notebookMap.has(focusedNotebookId)) {
      setFocusedNotebookId(null);
    }
  }, [focusedNotebookId, notebookMap]);

  useEffect(() => {
    return () => {
      if (springExpandRef.current) {
        window.clearTimeout(springExpandRef.current.timer);
      }
      if (peekTimerRef.current) {
        window.clearTimeout(peekTimerRef.current);
      }
    };
  }, []);

  const commitNoteRename = (note: Entry) => {
    const trimmed = renamingNoteTitle.trim() || "Untitled Note";
    if (trimmed !== (note.title || "") && onRenameNote) {
      onRenameNote(note.id, trimmed);
    }
    setRenamingNoteId(null);
    setRenamingNoteTitle("");
  };

  const commitNotebookRename = (nb: NoteNotebook) => {
    const trimmed = renamingNotebookTitle.trim() || "Untitled";
    if (trimmed !== nb.name && onRenameNotebook) {
      onRenameNotebook(nb.id, trimmed);
    }
    setRenamingNotebookId(null);
    setRenamingNotebookTitle("");
  };

  const toggleExpanded = (key: string) => {
    setExpandedNodes((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const setExpandedKeysTrue = (keys: string[]) => {
    if (keys.length === 0) return;
    setExpandedNodes((prev) => {
      const missing = keys.some((k) => !prev[k]);
      if (!missing) return prev;
      const next = { ...prev };
      keys.forEach((k) => {
        next[k] = true;
      });
      try {
        localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  // Respect user-managed expansion states on navigation; only exit Focus Branch if needed and scroll visible row into view
  useEffect(() => {
    if (!activeCanvasNoteId) return;
    const activeNote = noteMap.get(activeCanvasNoteId);
    if (!activeNote) return;

    // If a focus branch is active, exit it automatically if active canvas note lives outside that branch
    if (focusedNotebookId) {
      const inBranch =
        activeNote.notebookId === focusedNotebookId ||
        (activeNote.notebookId
          ? getNotebookAncestorChain(activeNote.notebookId, notebookMap).some(
              (anc) => anc.id === focusedNotebookId,
            )
          : false);
      if (!inBranch) {
        setFocusedNotebookId(null);
      }
    }

    const timer = window.setTimeout(() => {
      activeNoteRowRef.current?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [activeCanvasNoteId, noteMap, notebookMap, focusedNotebookId]);

  const unfiledNotes = useMemo(
    () =>
      allNotes.filter(
        (n) =>
          (!n.notebookId || !notebookMap.has(n.notebookId)) &&
          !n.bookLink &&
          !isVisibleOnTimeline(n),
      ),
    [allNotes, notebookMap],
  );

  // Root pages per notebook: parentId is null or parent doesn't exist in same notebook
  const rootPagesByNotebook = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const nb of notebooks) {
      map.set(nb.id, []);
    }
    for (const n of allNotes) {
      if (!n.notebookId || !notebookMap.has(n.notebookId)) continue;
      const parent = n.parentId ? noteMap.get(n.parentId) : undefined;
      if (!parent || parent.notebookId !== n.notebookId || parent.id === n.id) {
        const arr = map.get(n.notebookId) ?? [];
        arr.push(n);
        map.set(n.notebookId, arr);
      }
    }
    for (const [k, arr] of map.entries()) {
      arr.sort(compareSidebarNotes);
      map.set(k, arr);
    }
    return map;
  }, [allNotes, notebooks, notebookMap, noteMap]);

  const unfiledRootPages = useMemo(() => {
    const byId = new Map(unfiledNotes.map((n) => [n.id, n]));
    return unfiledNotes
      .filter(
        (n) => !n.parentId || !byId.has(n.parentId) || n.parentId === n.id,
      )
      .sort(compareSidebarNotes);
  }, [unfiledNotes]);

  const cancelSpringExpand = (onlyKey?: string) => {
    if (!springExpandRef.current) return;
    if (onlyKey && springExpandRef.current.key !== onlyKey) return;
    window.clearTimeout(springExpandRef.current.timer);
    springExpandRef.current = null;
  };

  const scheduleSpringExpand = (
    expandKey: string,
    isCurrentlyExpanded: boolean,
    hasBranch: boolean,
  ) => {
    if (!hasBranch || isCurrentlyExpanded) {
      cancelSpringExpand(expandKey);
      return;
    }
    if (springExpandRef.current?.key === expandKey) return;
    cancelSpringExpand();
    const timer = window.setTimeout(() => {
      setExpandedKeysTrue([expandKey]);
      springExpandRef.current = null;
    }, 500);
    springExpandRef.current = { key: expandKey, timer };
  };

  const clearHoverPeek = () => {
    if (peekTimerRef.current) {
      window.clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
    setHoverPeek(null);
  };

  const scheduleHoverPeek = (note: Entry, rect: DOMRect) => {
    if (isTab || dragNoteIdRef.current || dragNotebookIdRef.current) return;
    if (peekTimerRef.current) {
      window.clearTimeout(peekTimerRef.current);
    }
    peekTimerRef.current = window.setTimeout(() => {
      setHoverPeek({
        note,
        x: rect.right + 10,
        y: rect.top - 4,
      });
      peekTimerRef.current = null;
    }, 450);
  };

  const clearDragLocal = () => {
    cancelSpringExpand();
    dragNoteIdRef.current = null;
    dragNotebookIdRef.current = null;
    setDraggingNotebookHasParent(false);
    setDropHighlightKey(null);
    setNbDropTarget(null);
    setPageDropTarget(null);
  };

  const renderPageNode = (
    note: Entry,
    depth: number,
    visited = new Set<string>(),
  ): React.ReactNode => {
    if (visited.has(note.id)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(note.id);

    if (visibleSearchNoteIds && !visibleSearchNoteIds.has(note.id)) {
      return null;
    }

    const allChildren = childrenMap.get(note.id) || [];
    const children = visibleSearchNoteIds
      ? allChildren.filter((c) => visibleSearchNoteIds.has(c.id))
      : allChildren;
    const hasChildren = allChildren.length > 0;
    const isExpanded = normalizedSidebarSearch
      ? children.length > 0
      : Boolean(expandedNodes[`note:${note.id}`]);
    const isActiveOnCanvas = activeCanvasNoteId === note.id;
    const isPinnedTab = openTabIdSet.has(note.id);
    const isSelected = isActiveOnCanvas || isPinnedTab;
    const targetInfo = pageDropTarget?.id === note.id ? pageDropTarget : null;
    const isNestHover = targetInfo?.mode === "nest";

    const selectedPillBorder =
      "inset 0 0 0 1px color-mix(in srgb, var(--accent) 30%, transparent)";
    let rowBoxShadow: string | undefined;
    if (targetInfo?.mode === "before") {
      rowBoxShadow = isSelected
        ? `inset 0 2px 0 var(--accent), ${selectedPillBorder}`
        : "inset 0 2px 0 var(--accent)";
    } else if (targetInfo?.mode === "after") {
      rowBoxShadow = isSelected
        ? `inset 0 -2px 0 var(--accent), ${selectedPillBorder}`
        : "inset 0 -2px 0 var(--accent)";
    } else if (isSelected) {
      rowBoxShadow = selectedPillBorder;
    }

    return (
      <div key={note.id} className="select-none">
        <div
          ref={isActiveOnCanvas ? activeNoteRowRef : undefined}
          draggable={!isTab && !normalizedSidebarSearch && renamingNoteId !== note.id}
          onMouseEnter={(e) => {
            if (renamingNoteId === note.id) return;
            scheduleHoverPeek(note, e.currentTarget.getBoundingClientRect());
          }}
          onMouseLeave={clearHoverPeek}
          onMouseDown={clearHoverPeek}
          onDragStart={(e) => {
            clearHoverPeek();
            e.stopPropagation();
            e.dataTransfer.setData("application/x-kanso-note-id", note.id);
            e.dataTransfer.effectAllowed = "move";
            dragNoteIdRef.current = note.id;
          }}
          onDragEnd={clearDragLocal}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes("application/x-kanso-note-id"))
              return;
            const draggedId = dragNoteIdRef.current;
            if (draggedId && draggedId === note.id) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
            let mode: "before" | "after" | "nest" =
              ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "nest";
            const isCycle =
              draggedId && wouldCreateParentCycle(draggedId, note.id, allNotes);
            if (isCycle && mode === "nest") {
              mode = ratio < 0.5 ? "before" : "after";
            }
            if (
              mode !== "nest" &&
              draggedId &&
              note.parentId &&
              wouldCreateParentCycle(draggedId, note.parentId, allNotes)
            ) {
              return;
            }
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = "move";
            setPageDropTarget({ id: note.id, mode });
            if (mode === "nest") {
              scheduleSpringExpand(`note:${note.id}`, isExpanded, hasChildren);
            } else {
              cancelSpringExpand(`note:${note.id}`);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              cancelSpringExpand(`note:${note.id}`);
              setPageDropTarget((prev) => (prev?.id === note.id ? null : prev));
            }
          }}
          onDrop={(e) => {
            if (!e.dataTransfer.types.includes("application/x-kanso-note-id"))
              return;
            const draggedId =
              e.dataTransfer.getData("application/x-kanso-note-id") ||
              dragNoteIdRef.current;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
            let mode: "before" | "after" | "nest" =
              ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "nest";
            if (
              draggedId &&
              mode === "nest" &&
              wouldCreateParentCycle(draggedId, note.id, allNotes)
            ) {
              mode = ratio < 0.5 ? "before" : "after";
            }
            clearDragLocal();
            if (!draggedId || draggedId === note.id) return;
            e.preventDefault();
            e.stopPropagation();
            if (mode === "nest") {
              if (wouldCreateParentCycle(draggedId, note.id, allNotes)) return;
              setExpandedKeysTrue([`note:${note.id}`]);
              onNestNoteUnderParent(draggedId, note.id);
            } else if (onReorderNoteSibling) {
              onReorderNoteSibling(draggedId, note.id, mode);
            }
          }}
          onContextMenu={(e) => {
            clearHoverPeek();
            e.preventDefault();
            e.stopPropagation();
            setRowContextMenu({ kind: "page", note, x: e.clientX, y: e.clientY });
          }}
          style={{
            paddingLeft: `${(isTab ? 10 : 6) + depth * (isTab ? 16 : 13)}px`,
            backgroundColor: isNestHover
              ? "var(--accent-soft)"
              : isSelected
                ? "color-mix(in srgb, var(--accent) 12%, transparent)"
                : "transparent",
            color: isSelected ? "var(--accent)" : "var(--text-secondary)",
            boxShadow: rowBoxShadow,
          }}
          className={`group relative flex items-center gap-1 pr-1.5 rounded-lg ${
            isTab
              ? "py-1.5 text-[13px]"
              : "min-h-[28px] py-0.5 text-[12.5px]"
          } transition-colors hover:bg-[var(--bg-surface-hover)] ${
            isNestHover ? "ring-1 ring-[var(--accent)]" : ""
          }`}
        >
          {!isTab && depth > 0 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 w-px"
              style={{
                left: `${12 + (depth - 1) * 13}px`,
                backgroundColor: "var(--border-subtle)",
              }}
            />
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (hasChildren) toggleExpanded(`note:${note.id}`);
            }}
            className={`${
              isTab ? "w-5 h-5" : "w-4 h-4"
            } flex items-center justify-center rounded shrink-0 ${
              hasChildren
                ? "hover:bg-[var(--bg-surface)] cursor-pointer opacity-75 hover:opacity-100"
                : "opacity-0 pointer-events-none"
            }`}
            aria-label={isExpanded ? "Collapse sub-pages" : "Expand sub-pages"}
            tabIndex={hasChildren ? 0 : -1}
          >
            {hasChildren &&
              (isExpanded ? (
                <ChevronDown className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"} />
              ) : (
                <ChevronRight className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"} />
              ))}
          </button>

          <div className="flex-1 min-w-0 flex items-center gap-1.5 py-0.5">
            <span
              className="relative shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              {onUpdateNoteIcon ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    clearHoverPeek();
                    setSidebarIconTarget((prev) =>
                      prev?.kind === "note" && prev.id === note.id
                        ? null
                        : { kind: "note", id: note.id },
                    );
                  }}
                  title={note.icon ? "Change page icon" : "Add page icon"}
                  aria-label={note.icon ? "Change page icon" : "Add page icon"}
                  className={`${
                    isTab ? "w-6 h-6" : "w-5 h-5 -ml-0.5"
                  } rounded flex items-center justify-center hover:bg-[var(--bg-surface)] transition-colors cursor-pointer`}
                >
                  <NotePageIcon
                    icon={note.icon}
                    className={`${isTab ? "w-4 h-4" : "w-3.5 h-3.5"} shrink-0 opacity-90`}
                    style={{
                      color: isSelected
                        ? "var(--accent)"
                        : note.icon
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  />
                </button>
              ) : (
                <NotePageIcon
                  icon={note.icon}
                  className={`${isTab ? "w-4 h-4" : "w-3.5 h-3.5"} shrink-0 opacity-85`}
                  style={{
                    color: isSelected
                      ? "var(--accent)"
                      : note.icon
                        ? "var(--accent)"
                        : "var(--text-muted)",
                  }}
                />
              )}
              {onUpdateNoteIcon && (
                <IconPickerPopover
                  open={
                    sidebarIconTarget?.kind === "note" &&
                    sidebarIconTarget.id === note.id
                  }
                  onClose={() => setSidebarIconTarget(null)}
                  value={note.icon}
                  onChange={(nextIcon) => onUpdateNoteIcon(note.id, nextIcon)}
                  onClear={() => onUpdateNoteIcon(note.id, "")}
                  allowClear
                  clearLabel="Default"
                  title="Page Icon"
                  align="left"
                />
              )}
            </span>

            {renamingNoteId === note.id ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`relative flex-1 min-w-0 grid items-center ${
                  isTab ? "text-[13px]" : "text-[12.5px]"
                } ${isSelected ? "font-semibold" : "font-normal"}`}
              >
                <span
                  aria-hidden="true"
                  className="truncate invisible pointer-events-none select-none"
                >
                  {renamingNoteTitle || "Untitled Note"}
                </span>
                <input
                  type="text"
                  autoFocus
                  value={renamingNoteTitle}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setRenamingNoteTitle(e.target.value)}
                  onBlur={() => commitNoteRename(note)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitNoteRename(note);
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      e.stopPropagation();
                      setRenamingNoteId(null);
                      setRenamingNoteTitle("");
                    }
                  }}
                  placeholder="Untitled Note"
                  aria-label="Note title"
                  className={`absolute inset-0 w-full h-full appearance-none bg-transparent border-0 ring-0 focus:ring-0 focus:outline-none focus-visible:outline-none outline-none p-0 m-0 ${
                    isTab ? "text-[13px]" : "text-[12.5px]"
                  } ${isSelected ? "font-semibold" : "font-normal"}`}
                  style={{
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  clearHoverPeek();
                  const newTab = e.ctrlKey || e.metaKey;
                  onOpenNote(note.id, {
                    newTab,
                    preview: !isTab && !newTab,
                  });
                }}
                onDoubleClick={(e) => {
                  if (isTab) return;
                  e.stopPropagation();
                  clearHoverPeek();
                  onOpenNote(note.id, { preview: false });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    clearHoverPeek();
                    const newTab = e.ctrlKey || e.metaKey;
                    onOpenNote(note.id, {
                      newTab,
                      preview: !isTab && !newTab,
                    });
                  } else if (e.key === "F2" && onRenameNote) {
                    e.preventDefault();
                    e.stopPropagation();
                    clearHoverPeek();
                    setRenamingNoteId(note.id);
                    setRenamingNoteTitle(note.title || "");
                  }
                }}
                className="flex-1 min-w-0 flex items-center text-left cursor-pointer"
                title={
                  isTab
                    ? note.title || "Untitled Note"
                    : onRenameNote
                      ? `${note.title || "Untitled Note"} · Double-click to keep tab open · F2 or Right-click to rename`
                      : `${note.title || "Untitled Note"} · Double-click to keep tab open`
                }
              >
                <span
                  className={`truncate ${
                    previewTabKey === note.id && !isPinnedTab
                      ? "italic font-normal"
                      : isSelected
                        ? "font-semibold"
                        : "font-normal"
                  }`}
                  style={{
                    color: isSelected
                      ? "var(--text-primary)"
                      : "var(--text-secondary)",
                  }}
                >
                  {note.title || "Untitled Note"}
                </span>
              </div>
            )}
          </div>

          {!isTab && isPinnedTab && (
            <div className="flex items-center shrink-0">
              <Pin
                className="w-3 h-3 shrink-0"
                style={{ color: "var(--accent)" }}
                aria-label="Open in tab bar"
              />
            </div>
          )}

          {isTab && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const rect = e.currentTarget.getBoundingClientRect();
                setMobileActionMenu({
                  kind: "page",
                  note,
                  x: rect.right,
                  y: rect.bottom + 4,
                });
              }}
              title="Page actions"
              aria-label={`Actions for ${note.title || "Untitled Note"}`}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          )}
        </div>

        {hasChildren && isExpanded && (
          <div className="space-y-0.5">
            {children.map((child) => renderPageNode(child, depth + 1, nextVisited))}
          </div>
        )}
      </div>
    );
  };

  const renderNotebookNode = (
    nb: NoteNotebook,
    depth: number,
    visited = new Set<string>(),
  ): React.ReactNode => {
    if (visited.has(nb.id)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(nb.id);

    if (visibleSearchNotebookIds && !visibleSearchNotebookIds.has(nb.id)) {
      return null;
    }

    const isActiveOnCanvas =
      isScopeActiveOnCanvas &&
      scope.kind === "notebook" &&
      scope.notebookId === nb.id;
    const isPinnedTab = pinnedScopeKeySet.has(makeNotebookTabKey(nb.id));
    const active = isActiveOnCanvas || isPinnedTab;
    const allChildNotebooks = notebookChildrenMap.get(nb.id) ?? [];
    const childNotebooks = visibleSearchNotebookIds
      ? allChildNotebooks.filter((c) => visibleSearchNotebookIds.has(c.id))
      : allChildNotebooks;
    const allRoots = rootPagesByNotebook.get(nb.id) ?? [];
    const roots = visibleSearchNoteIds
      ? allRoots.filter((n) => visibleSearchNoteIds.has(n.id))
      : allRoots;
    const hasBranch = allChildNotebooks.length > 0 || allRoots.length > 0;
    const hasVisibleBranch = childNotebooks.length > 0 || roots.length > 0;
    const isNbExpanded = normalizedSidebarSearch
      ? hasVisibleBranch
      : Boolean(expandedNodes[`nb:${nb.id}`]);
    const dropKey = `nb:${nb.id}`;
    const isDropHover = dropHighlightKey === dropKey;
    const targetInfo = nbDropTarget?.id === nb.id ? nbDropTarget : null;

    const selectedPillBorder =
      "inset 0 0 0 1px color-mix(in srgb, var(--accent) 30%, transparent)";
    let nbBoxShadow: string | undefined;
    if (targetInfo && targetInfo.mode !== "nest") {
      nbBoxShadow =
        targetInfo.mode === "before"
          ? active
            ? `inset 0 2px 0 var(--accent), ${selectedPillBorder}`
            : "inset 0 2px 0 var(--accent)"
          : active
            ? `inset 0 -2px 0 var(--accent), ${selectedPillBorder}`
            : "inset 0 -2px 0 var(--accent)";
    } else if (active) {
      nbBoxShadow = selectedPillBorder;
    }

    return (
      <div key={nb.id} className="space-y-0.5">
        <div
          draggable={!isTab && !normalizedSidebarSearch && renamingNotebookId !== nb.id}
          onDragStart={(e) => {
            clearHoverPeek();
            e.stopPropagation();
            e.dataTransfer.setData("application/x-kanso-notebook-id", nb.id);
            e.dataTransfer.effectAllowed = "move";
            dragNotebookIdRef.current = nb.id;
            setDraggingNotebookHasParent(Boolean(nb.parentId));
          }}
          onDragEnd={clearDragLocal}
          onDragOver={(e) => {
            const types = e.dataTransfer.types;
            if (types.includes("application/x-kanso-note-id")) {
              e.preventDefault();
              e.stopPropagation();
              e.dataTransfer.dropEffect = "move";
              setDropHighlightKey(dropKey);
              scheduleSpringExpand(`nb:${nb.id}`, isNbExpanded, hasBranch);
              return;
            }
            if (types.includes("application/x-kanso-notebook-id")) {
              const draggedId = dragNotebookIdRef.current;
              if (draggedId) {
                if (
                  draggedId === nb.id ||
                  wouldCreateNotebookCycle(draggedId, nb.id, notebooks)
                ) {
                  return;
                }
              }
              e.preventDefault();
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
              const mode: "before" | "after" | "nest" =
                ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "nest";
              setNbDropTarget({ id: nb.id, mode });
              if (mode === "nest") {
                scheduleSpringExpand(`nb:${nb.id}`, isNbExpanded, hasBranch);
              } else {
                cancelSpringExpand(`nb:${nb.id}`);
              }
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              cancelSpringExpand(`nb:${nb.id}`);
              setDropHighlightKey((prev) => (prev === dropKey ? null : prev));
              setNbDropTarget((prev) => (prev?.id === nb.id ? null : prev));
            }
          }}
          onDrop={(e) => {
            const types = e.dataTransfer.types;
            if (types.includes("application/x-kanso-note-id")) {
              const noteId =
                e.dataTransfer.getData("application/x-kanso-note-id") ||
                dragNoteIdRef.current;
              clearDragLocal();
              if (!noteId) return;
              e.preventDefault();
              e.stopPropagation();
              setExpandedKeysTrue([`nb:${nb.id}`]);
              onMoveNoteToNotebook(noteId, nb.id, { clearParent: true });
              return;
            }
            if (types.includes("application/x-kanso-notebook-id")) {
              const draggedNbId =
                e.dataTransfer.getData("application/x-kanso-notebook-id") ||
                dragNotebookIdRef.current;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
              const mode: "before" | "after" | "nest" =
                ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "nest";
              clearDragLocal();
              if (!draggedNbId || draggedNbId === nb.id) return;
              if (wouldCreateNotebookCycle(draggedNbId, nb.id, notebooks)) return;
              e.preventDefault();
              e.stopPropagation();
              if (mode === "nest") {
                setExpandedKeysTrue([`nb:${nb.id}`]);
                onNestNotebookUnderParent(draggedNbId, nb.id);
              } else {
                const targetParent = nb.parentId ?? null;
                const draggedNb = notebookMap.get(draggedNbId);
                if ((draggedNb?.parentId ?? null) !== targetParent) {
                  onNestNotebookUnderParent(draggedNbId, targetParent);
                }
                onReorderNotebook(draggedNbId, nb.id, mode);
              }
            }
          }}
          onContextMenu={(e) => {
            clearHoverPeek();
            e.preventDefault();
            e.stopPropagation();
            setRowContextMenu({
              kind: "notebook",
              notebook: nb,
              x: e.clientX,
              y: e.clientY,
            });
          }}
          className={`group relative flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] rounded-lg ${
            isTab
              ? "pr-2 py-1.5 text-[13px]"
              : "min-h-[28px] pr-1.5 py-0.5 text-[12.5px]"
          } ${
            isDropHover || targetInfo?.mode === "nest"
              ? "ring-1 ring-[var(--accent)]"
              : ""
          }`}
          style={{
            paddingLeft: `${(isTab ? 8 : 6) + depth * (isTab ? 14 : 13)}px`,
            backgroundColor:
              isDropHover || targetInfo?.mode === "nest"
                ? "var(--accent-soft)"
                : active
                  ? "color-mix(in srgb, var(--accent) 12%, transparent)"
                  : "transparent",
            color:
              active || isDropHover || targetInfo?.mode === "nest"
                ? "var(--accent)"
                : "var(--text-secondary)",
            boxShadow: nbBoxShadow,
          }}
        >
          {!isTab && depth > 0 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 w-px"
              style={{
                left: `${12 + (depth - 1) * 13}px`,
                backgroundColor: "var(--border-subtle)",
              }}
            />
          )}

          <button
            type="button"
            onClick={() => {
              if (hasBranch) toggleExpanded(`nb:${nb.id}`);
            }}
            className={`${
              isTab ? "w-5 h-5" : "w-4 h-4"
            } flex items-center justify-center rounded shrink-0 ${
              hasBranch
                ? "hover:bg-[var(--bg-surface)] cursor-pointer opacity-75"
                : "opacity-0 pointer-events-none"
            }`}
            aria-label={isNbExpanded ? "Collapse notebook" : "Expand notebook"}
            tabIndex={hasBranch ? 0 : -1}
          >
            {hasBranch &&
              (isNbExpanded ? (
                <ChevronDown className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"} />
              ) : (
                <ChevronRight className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"} />
              ))}
          </button>

          <div className="flex-1 min-w-0 flex items-center gap-1.5 py-0.5">
            <span
              className="relative shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              {onUpdateNotebookIcon ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    clearHoverPeek();
                    setSidebarIconTarget((prev) =>
                      prev?.kind === "notebook" && prev.id === nb.id
                        ? null
                        : { kind: "notebook", id: nb.id },
                    );
                  }}
                  title="Change notebook icon"
                  aria-label={`Change icon for ${nb.name}`}
                  className={`${
                    isTab ? "w-6 h-6" : "w-5 h-5 -ml-0.5"
                  } rounded flex items-center justify-center hover:bg-[var(--bg-surface)] transition-colors cursor-pointer`}
                >
                  <DynamicIcon
                    name={nb.icon || "BookOpen"}
                    className={`${isTab ? "w-4 h-4" : "w-3.5 h-3.5"} shrink-0`}
                    style={{
                      color: active ? "var(--accent)" : undefined,
                    }}
                  />
                </button>
              ) : (
                <DynamicIcon
                  name={nb.icon || "BookOpen"}
                  className={isTab ? "w-4 h-4 shrink-0" : "w-3.5 h-3.5 shrink-0"}
                  style={{
                    color: active ? "var(--accent)" : undefined,
                  }}
                />
              )}
              {onUpdateNotebookIcon && (
                <IconPickerPopover
                  open={
                    sidebarIconTarget?.kind === "notebook" &&
                    sidebarIconTarget.id === nb.id
                  }
                  onClose={() => setSidebarIconTarget(null)}
                  value={nb.icon || "BookOpen"}
                  onChange={(nextIcon) => onUpdateNotebookIcon(nb.id, nextIcon)}
                  title="Notebook Icon"
                  align="left"
                />
              )}
            </span>

            {renamingNotebookId === nb.id ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`relative flex-1 min-w-0 grid items-center ${
                  isTab ? "text-[13px]" : "text-[12.5px]"
                } ${active ? "font-semibold" : "font-medium"}`}
              >
                <span
                  aria-hidden="true"
                  className="truncate invisible pointer-events-none select-none"
                >
                  {renamingNotebookTitle || "Untitled"}
                </span>
                <input
                  type="text"
                  autoFocus
                  value={renamingNotebookTitle}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setRenamingNotebookTitle(e.target.value)}
                  onBlur={() => commitNotebookRename(nb)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitNotebookRename(nb);
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      e.stopPropagation();
                      setRenamingNotebookId(null);
                      setRenamingNotebookTitle("");
                    }
                  }}
                  placeholder="Untitled"
                  aria-label="Notebook title"
                  className={`absolute inset-0 w-full h-full appearance-none bg-transparent border-0 ring-0 focus:ring-0 focus:outline-none focus-visible:outline-none outline-none p-0 m-0 ${
                    isTab ? "text-[13px]" : "text-[12.5px]"
                  } ${active ? "font-semibold" : "font-medium"}`}
                  style={{
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    onPinScopeTab?.(makeNotebookTabKey(nb.id));
                  } else {
                    onSelectScope(
                      { kind: "notebook", notebookId: nb.id },
                      { preview: !isTab },
                    );
                  }
                }}
                onDoubleClick={(e) => {
                  if (isTab) return;
                  e.stopPropagation();
                  onSelectScope(
                    { kind: "notebook", notebookId: nb.id },
                    { preview: false },
                  );
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    if (e.ctrlKey || e.metaKey) {
                      onPinScopeTab?.(makeNotebookTabKey(nb.id));
                    } else {
                      onSelectScope(
                        { kind: "notebook", notebookId: nb.id },
                        { preview: !isTab },
                      );
                    }
                  } else if (e.key === "F2" && onRenameNotebook) {
                    e.preventDefault();
                    e.stopPropagation();
                    setRenamingNotebookId(nb.id);
                    setRenamingNotebookTitle(nb.name);
                  }
                }}
                className="flex-1 min-w-0 flex items-center text-left cursor-pointer"
                title={
                  isTab
                    ? nb.name
                    : onRenameNotebook
                      ? `${nb.name} · Double-click to keep tab open · F2 or Right-click to rename`
                      : `${nb.name} · Double-click to keep tab open`
                }
              >
                <span
                  className={`truncate ${
                    previewTabKey === makeNotebookTabKey(nb.id) && !isPinnedTab
                      ? "italic font-normal"
                      : active
                        ? "font-semibold"
                        : "font-medium"
                  }`}
                  style={{
                    color: active ? "var(--text-primary)" : "var(--text-secondary)",
                  }}
                >
                  {nb.name}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
              {!isTab && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedKeysTrue([`nb:${nb.id}`]);
                    setFocusedNotebookId(nb.id);
                    onSelectScope(
                      { kind: "notebook", notebookId: nb.id },
                      { preview: true },
                    );
                  }}
                  title={`Focus ${nb.name} as sidebar root`}
                  aria-label={`Focus ${nb.name} in sidebar`}
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 w-5 h-5 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer transition-opacity"
                >
                  <Crosshair className="w-3 h-3" />
                </button>
              )}
              {!isTab && isPinnedTab && (
                <span
                  className="w-4 flex items-center justify-end shrink-0"
                  style={{ color: "var(--accent)" }}
                  title="Pinned tab"
                >
                  <Pin className="w-3 h-3 shrink-0" />
                </span>
              )}
              {isTab && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedKeysTrue([`nb:${nb.id}`]);
                      onCreateNote({ notebookId: nb.id, parentId: null });
                    }}
                    title={`New note in ${nb.name}`}
                    aria-label={`New note in ${nb.name}`}
                    className="h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:opacity-90 cursor-pointer shrink-0"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    <Plus className="w-3 h-3" />
                    <span>New Note</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      setMobileActionMenu({
                        kind: "notebook",
                        notebook: nb,
                        x: rect.right,
                        y: rect.bottom + 4,
                      });
                    }}
                    title={`More actions for ${nb.name}`}
                    aria-label={`More actions for ${nb.name}`}
                    className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                </>
              )}
          </div>
        </div>

        {isNbExpanded && hasBranch && (
          <div className="space-y-0.5">
            {childNotebooks.map((childNb) =>
              renderNotebookNode(childNb, depth + 1, nextVisited),
            )}
            {roots.map((n) => renderPageNode(n, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const rootNotebooks = notebookChildrenMap.get("__root__") ?? [];

  const { visibleSearchNoteIds, visibleSearchNotebookIds } = useMemo(() => {
    if (!normalizedSidebarSearch) {
      return {
        visibleSearchNoteIds: null as Set<string> | null,
        visibleSearchNotebookIds: null as Set<string> | null,
      };
    }

    const visNotes = new Set<string>();
    const visitedNotes = new Set<string>();
    const visitNote = (note: Entry): boolean => {
      if (visitedNotes.has(note.id)) return visNotes.has(note.id);
      visitedNotes.add(note.id);
      const titleHay = (note.title || "Untitled Note").toLowerCase();
      const selfMatches =
        titleHay.includes(normalizedSidebarSearch) ||
        (note.tags || []).some((t) =>
          t.toLowerCase().includes(normalizedSidebarSearch),
        );
      let childMatches = false;
      for (const child of childrenMap.get(note.id) || []) {
        if (visitNote(child)) childMatches = true;
      }
      if (selfMatches || childMatches) {
        visNotes.add(note.id);
        return true;
      }
      return false;
    };
    allNotes.forEach((n) => visitNote(n));

    const visNotebooks = new Set<string>();
    const visitedNbs = new Set<string>();
    const visitNotebook = (nb: NoteNotebook): boolean => {
      if (visitedNbs.has(nb.id)) return visNotebooks.has(nb.id);
      visitedNbs.add(nb.id);
      const selfMatches = nb.name.toLowerCase().includes(normalizedSidebarSearch);
      let branchMatches = false;
      for (const childNb of notebookChildrenMap.get(nb.id) || []) {
        if (visitNotebook(childNb)) branchMatches = true;
      }
      for (const rootNote of rootPagesByNotebook.get(nb.id) || []) {
        if (visNotes.has(rootNote.id)) branchMatches = true;
      }
      if (selfMatches || branchMatches) {
        visNotebooks.add(nb.id);
        return true;
      }
      return false;
    };
    rootNotebooks.forEach((nb) => visitNotebook(nb));

    return {
      visibleSearchNoteIds: visNotes,
      visibleSearchNotebookIds: visNotebooks,
    };
  }, [
    normalizedSidebarSearch,
    allNotes,
    childrenMap,
    notebookChildrenMap,
    rootPagesByNotebook,
    rootNotebooks,
  ]);

  const focusedChildNotebooks = useMemo(() => {
    if (!focusedNotebook) return [];
    const children = notebookChildrenMap.get(focusedNotebook.id) ?? [];
    return visibleSearchNotebookIds
      ? children.filter((nb) => visibleSearchNotebookIds.has(nb.id))
      : children;
  }, [focusedNotebook, notebookChildrenMap, visibleSearchNotebookIds]);

  const focusedRootPages = useMemo(() => {
    if (!focusedNotebook) return [];
    const pages = rootPagesByNotebook.get(focusedNotebook.id) ?? [];
    return visibleSearchNoteIds
      ? pages.filter((n) => visibleSearchNoteIds.has(n.id))
      : pages;
  }, [focusedNotebook, rootPagesByNotebook, visibleSearchNoteIds]);

  const smartViewItems = useMemo(() => {
    const base = [
      {
        kind: "all" as const,
        label: "All Notes",
        icon: BookOpen,
      },
      {
        kind: "timeline" as const,
        label: "Timeline",
        icon: CalendarDays,
      },
      {
        kind: "book_notes" as const,
        label: "Books",
        icon: Library,
      },
      {
        kind: "list_notes" as const,
        label: "Lists",
        icon: ListChecks,
      },
      {
        kind: "unfiled" as const,
        label: "Unfiled",
        icon: FolderOpen,
        isDropUnfiled: true as const,
      },
    ];
    return base;
  }, []);

  const visibleRootNotebooks = useMemo(
    () =>
      visibleSearchNotebookIds
        ? rootNotebooks.filter((nb) => visibleSearchNotebookIds.has(nb.id))
        : rootNotebooks,
    [rootNotebooks, visibleSearchNotebookIds],
  );

  const visibleUnfiledRootPages = useMemo(
    () =>
      visibleSearchNoteIds
        ? unfiledRootPages.filter((n) => visibleSearchNoteIds.has(n.id))
        : unfiledRootPages,
    [unfiledRootPages, visibleSearchNoteIds],
  );

  const isArchiveActive = isScopeActiveOnCanvas && scope.kind === "archive";

  const peekLocationLabel = useMemo(() => {
    if (!hoverPeek) return "";
    const n = hoverPeek.note;
    const parts: string[] = [];
    if (n.notebookId && notebookMap.has(n.notebookId)) {
      const nbAncestors = getNotebookAncestorChain(n.notebookId, notebookMap);
      nbAncestors.forEach((a) => parts.push(a.name));
      parts.push(notebookMap.get(n.notebookId)!.name);
    } else {
      parts.push("Unfiled");
    }
    const noteAncestors = getNoteAncestorChain(n.id, noteMap);
    noteAncestors.forEach((a) => parts.push(a.title || "Untitled Note"));
    return parts.join(" / ");
  }, [hoverPeek, notebookMap, noteMap]);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Master Search Quick Switcher Trigger */}
      <div className={isTab ? "px-4 pt-3 pb-1 shrink-0" : "px-2.5 pt-2.5 pb-1 shrink-0"}>
        <button
          type="button"
          onClick={() => onOpenQuickSwitcher?.()}
          title="Master Search (Ctrl+K)"
          aria-label="Master Search"
          className={`w-full ${
            isTab ? "h-9 px-3" : "h-8 px-2.5"
          } rounded-lg border flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer`}
          style={{
            backgroundColor: isTab ? "var(--bg-surface)" : "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Search
              className={isTab ? "w-4 h-4 shrink-0" : "w-3.5 h-3.5 shrink-0"}
              style={{ color: "var(--text-muted)" }}
            />
            <span
              className={`font-medium truncate ${
                isTab ? "text-[13px]" : "text-xs"
              }`}
              style={{ color: "var(--text-primary)" }}
            >
              Master Search
            </span>
          </span>
          {!isTab && (
            <kbd
              className="text-[10px] font-mono px-1 rounded border shrink-0"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              ⌘K
            </kbd>
          )}
        </button>
      </div>

      <div
        onScroll={clearHoverPeek}
        className={`flex-1 min-h-0 overflow-y-auto ${
          isTab ? "px-3.5 py-3.5 space-y-4" : "px-2 py-2.5 space-y-3"
        }`}
      >
        {focusedNotebook ? (
          /* Focus Branch Mode: Scoped Notebook Root */
          <div className="space-y-2.5">
            <div
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes("application/x-kanso-note-id"))
                  return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                setDropHighlightKey("focus:root");
              }}
              onDragLeave={() => {
                setDropHighlightKey((prev) =>
                  prev === "focus:root" ? null : prev,
                );
              }}
              onDrop={(e) => {
                if (!e.dataTransfer.types.includes("application/x-kanso-note-id"))
                  return;
                const noteId =
                  e.dataTransfer.getData("application/x-kanso-note-id") ||
                  dragNoteIdRef.current;
                clearDragLocal();
                if (!noteId) return;
                e.preventDefault();
                onMoveNoteToNotebook(noteId, focusedNotebook.id, {
                  clearParent: true,
                });
              }}
              className={`rounded-lg border p-2 space-y-1.5 transition-colors ${
                dropHighlightKey === "focus:root"
                  ? "ring-1 ring-[var(--accent)]"
                  : ""
              }`}
              style={{
                backgroundColor:
                  dropHighlightKey === "focus:root"
                    ? "var(--accent-soft)"
                    : "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <button
                type="button"
                onClick={() => setFocusedNotebookId(null)}
                className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                <ArrowLeft className="w-3 h-3" />
                <span>All Workspace</span>
              </button>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onSelectScope({
                      kind: "notebook",
                      notebookId: focusedNotebook.id,
                    })
                  }
                  className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
                >
                  <DynamicIcon
                    name={focusedNotebook.icon || "BookOpen"}
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span
                    className="text-xs font-semibold truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {focusedNotebook.name}
                  </span>
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onCreateNote({
                        notebookId: focusedNotebook.id,
                        parentId: null,
                      })
                    }
                    title={`New note in ${focusedNotebook.name}`}
                    className="w-6 h-6 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateNotebook(focusedNotebook.id)}
                    title={`New sub-notebook in ${focusedNotebook.name}`}
                    className="w-6 h-6 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {focusedChildNotebooks.length === 0 &&
            focusedRootPages.length === 0 ? (
              <p
                className="px-2 py-2 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                No pages inside this notebook yet.
              </p>
            ) : (
              <div className="space-y-0.5">
                {focusedChildNotebooks.map((childNb) =>
                  renderNotebookNode(childNb, 0),
                )}
                {focusedRootPages.map((n) => renderPageNode(n, 0))}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Compact 2x2 Smart Views Grid */}
            {smartViewItems.length > 0 && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSectionsCollapsed((s) => ({ ...s, smart: !s.smart }))
                  }
                  className={`w-full px-1.5 flex items-center justify-between font-semibold uppercase tracking-wider cursor-pointer ${
                    isTab ? "text-[11px]" : "text-[10.5px]"
                  }`}
                  style={{ color: "var(--text-muted)" }}
                >
                  <span>Smart Views</span>
                  {sectionsCollapsed.smart ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>

                {(!sectionsCollapsed.smart || Boolean(normalizedSidebarSearch)) && (
                  <div className="grid grid-cols-2 gap-1">
                    {smartViewItems.map((item) => {
                      const Icon = item.icon;
                      const isSmartActive =
                        isScopeActiveOnCanvas && scope.kind === item.kind;
                      const isSmartPinned = pinnedScopeKeySet.has(
                        makeSmartViewTabKey(item.kind),
                      );
                      const active = isSmartActive || isSmartPinned;
                      const dropKey = `smart:${item.kind}`;
                      const isUnfiledHover =
                        "isDropUnfiled" in item && dropHighlightKey === dropKey;

                    return (
                      <button
                        key={item.kind}
                        type="button"
                        onClick={(e) => {
                          if (e.ctrlKey || e.metaKey) {
                            e.preventDefault();
                            onPinScopeTab?.(makeSmartViewTabKey(item.kind));
                          } else {
                            onSelectScope(
                              { kind: item.kind },
                              { preview: !isTab },
                            );
                          }
                        }}
                        onDoubleClick={(e) => {
                          if (isTab) return;
                          e.stopPropagation();
                          onSelectScope(
                            { kind: item.kind },
                            { preview: false },
                          );
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setRowContextMenu({
                            kind: "smart",
                            smartKind: item.kind,
                            label: item.label,
                            x: e.clientX,
                            y: e.clientY,
                          });
                        }}
                        onDragOver={(e) => {
                          if (!("isDropUnfiled" in item)) return;
                          if (
                            !e.dataTransfer.types.includes(
                              "application/x-kanso-note-id",
                            )
                          )
                            return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          setDropHighlightKey(dropKey);
                        }}
                        onDragLeave={() => {
                          setDropHighlightKey((prev) =>
                            prev === dropKey ? null : prev,
                          );
                        }}
                        onDrop={(e) => {
                          if (!("isDropUnfiled" in item)) return;
                          if (
                            !e.dataTransfer.types.includes(
                              "application/x-kanso-note-id",
                            )
                          )
                            return;
                          const noteId =
                            e.dataTransfer.getData(
                              "application/x-kanso-note-id",
                            ) || dragNoteIdRef.current;
                          clearDragLocal();
                          if (!noteId) return;
                          e.preventDefault();
                          onMoveNoteToNotebook(noteId, null, {
                            clearParent: true,
                          });
                        }}
                        title={`${item.label} · Ctrl+Click to pin tab`}
                        className={`flex items-center justify-between gap-1.5 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] ${
                          isTab
                            ? "px-2.5 py-2 rounded-lg text-xs"
                            : "min-h-[28px] px-2 py-1 rounded-lg text-[12px]"
                        } ${
                          isUnfiledHover ? "ring-1 ring-[var(--accent)]" : ""
                        }`}
                        style={{
                          backgroundColor: isUnfiledHover
                            ? "var(--accent-soft)"
                            : "transparent",
                          color:
                            active || isUnfiledHover
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                        }}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span
                            className={`truncate ${
                              previewTabKey === makeSmartViewTabKey(item.kind) &&
                              !isSmartPinned
                                ? "italic font-normal"
                                : active
                                  ? "font-semibold"
                                  : "font-medium"
                            }`}
                          >
                            {item.label}
                          </span>
                        </span>
                        {!isTab && isSmartPinned && (
                          <Pin className="w-3 h-3 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
              </div>
            )}

            {/* Notebooks + Nested Sub-notebooks + Nested Pages */}
            <div className="space-y-1">
              <div
                onDragOver={(e) => {
                  if (
                    !e.dataTransfer.types.includes(
                      "application/x-kanso-notebook-id",
                    )
                  ) {
                    return;
                  }
                  if (dragNotebookIdRef.current && !draggingNotebookHasParent) {
                    return;
                  }
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  setDropHighlightKey("nb:root");
                }}
                onDragLeave={() => {
                  setDropHighlightKey((prev) =>
                    prev === "nb:root" ? null : prev,
                  );
                }}
                onDrop={(e) => {
                  if (
                    !e.dataTransfer.types.includes(
                      "application/x-kanso-notebook-id",
                    )
                  ) {
                    return;
                  }
                  const draggedNbId =
                    e.dataTransfer.getData("application/x-kanso-notebook-id") ||
                    dragNotebookIdRef.current;
                  clearDragLocal();
                  if (!draggedNbId) return;
                  const draggedNb = notebookMap.get(draggedNbId);
                  if (!draggedNb?.parentId) return;
                  e.preventDefault();
                  onNestNotebookUnderParent(draggedNbId, null);
                }}
                className={`px-1.5 py-0.5 rounded-md flex items-center justify-between transition-colors ${
                  dropHighlightKey === "nb:root"
                    ? "bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
                    : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setSectionsCollapsed((s) => ({
                      ...s,
                      notebooks: !s.notebooks,
                    }))
                  }
                  className={`flex items-center gap-1 font-semibold uppercase tracking-wider cursor-pointer ${
                    isTab ? "text-[11px]" : "text-[10.5px]"
                  }`}
                  style={{
                    color:
                      dropHighlightKey === "nb:root"
                        ? "var(--accent)"
                        : "var(--text-muted)",
                  }}
                >
                  {sectionsCollapsed.notebooks ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {dropHighlightKey === "nb:root"
                      ? "Drop for Top Level"
                      : "Notebooks"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onCreateNotebook(null)}
                  title="New notebook"
                  aria-label="New notebook"
                  className={`${
                    isTab ? "h-7 w-7" : "h-5 w-5"
                  } flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
                  style={{ color: "var(--text-muted)" }}
                >
                  <Plus className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"} />
                </button>
              </div>

              {(!sectionsCollapsed.notebooks || Boolean(normalizedSidebarSearch)) && (
                <div className={isTab ? "space-y-1" : "space-y-0.5"}>
                  {visibleRootNotebooks.map((nb) => renderNotebookNode(nb, 0))}

                  {notebooks.length === 0 && (
                    <p
                      className="px-2 py-1 text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No notebooks yet
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Unfiled Pages Tree (header glows non-destructively on drag-over to unfile/detach) */}
            {visibleUnfiledRootPages.length > 0 && (
              <div className="space-y-1">
                <div
                  onDragOver={(e) => {
                    if (
                      !e.dataTransfer.types.includes(
                        "application/x-kanso-note-id",
                      )
                    )
                      return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setDropHighlightKey("unfiled:header");
                  }}
                  onDragLeave={() => {
                    setDropHighlightKey((prev) =>
                      prev === "unfiled:header" ? null : prev,
                    );
                  }}
                  onDrop={(e) => {
                    if (
                      !e.dataTransfer.types.includes(
                        "application/x-kanso-note-id",
                      )
                    )
                      return;
                    const noteId =
                      e.dataTransfer.getData("application/x-kanso-note-id") ||
                      dragNoteIdRef.current;
                    clearDragLocal();
                    if (!noteId) return;
                    e.preventDefault();
                    onMoveNoteToNotebook(noteId, null, { clearParent: true });
                  }}
                  className={`px-1.5 py-0.5 rounded-md transition-colors ${
                    dropHighlightKey === "unfiled:header"
                      ? "bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
                      : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSectionsCollapsed((s) => ({
                        ...s,
                        unfiled: !s.unfiled,
                      }))
                    }
                    className={`w-full flex items-center justify-between font-semibold uppercase tracking-wider cursor-pointer ${
                      isTab ? "text-[11px]" : "text-[10.5px]"
                    }`}
                    style={{
                      color:
                        dropHighlightKey === "unfiled:header"
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    <span>
                      {dropHighlightKey === "unfiled:header"
                        ? "Drop to Unfile"
                        : "Unfiled Pages"}
                    </span>
                    {sectionsCollapsed.unfiled ? (
                      <ChevronRight className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {(!sectionsCollapsed.unfiled || Boolean(normalizedSidebarSearch)) && (
                  <div className="space-y-0.5">
                    {visibleUnfiledRootPages.map((n) => renderPageNode(n, 0))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Pinned Bottom Utility Footer (Archive) */}
      {(() => {
        const isArchivePinned = pinnedScopeKeySet.has(
          makeSmartViewTabKey("archive"),
        );
        const isArchiveSelected = isArchiveActive || isArchivePinned;
        return (
          <div
            className={`shrink-0 border-t ${isTab ? "px-3.5 py-2.5" : "px-2 py-2"}`}
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={(e) => {
                if (e.ctrlKey || e.metaKey) {
                  e.preventDefault();
                  onPinScopeTab?.(makeSmartViewTabKey("archive"));
                } else {
                  onSelectScope(
                    { kind: "archive" },
                    { preview: !isTab },
                  );
                }
              }}
              onDoubleClick={(e) => {
                if (isTab) return;
                e.stopPropagation();
                onSelectScope({ kind: "archive" }, { preview: false });
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setRowContextMenu({
                  kind: "smart",
                  smartKind: "archive",
                  label: "Archive",
                  x: e.clientX,
                  y: e.clientY,
                });
              }}
              title="Archive · Double-click to keep tab open · Ctrl+Click to pin tab"
              className={`w-full flex items-center justify-between gap-2 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] rounded-lg ${
                isTab
                  ? "px-2.5 py-2 text-[13px]"
                  : "min-h-[28px] px-2 py-1 text-[12.5px]"
              }`}
              style={{
                backgroundColor: isArchiveSelected
                  ? "color-mix(in srgb, var(--accent) 12%, transparent)"
                  : "transparent",
                color: isArchiveSelected
                  ? "var(--accent)"
                  : "var(--text-secondary)",
                boxShadow: isArchiveSelected
                  ? "inset 0 0 0 1px color-mix(in srgb, var(--accent) 30%, transparent)"
                  : undefined,
              }}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Archive className="w-3.5 h-3.5 shrink-0" />
                <span
                  className={
                    previewTabKey === makeSmartViewTabKey("archive") &&
                    !isArchivePinned
                      ? "italic font-normal"
                      : isArchiveSelected
                        ? "font-semibold"
                        : "font-medium"
                  }
                  style={{
                    color: isArchiveSelected
                      ? "var(--text-primary)"
                      : "var(--text-secondary)",
                  }}
                >
                  Archive
                </span>
              </span>
              {!isTab && isArchivePinned && (
                <Pin
                  className="w-3 h-3 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
              )}
            </button>
          </div>
        );
      })()}

      {/* Quiet Hover Peek Card for Narrow / Truncated Sidebar Titles */}
      {hoverPeek && !isTab && typeof window !== "undefined" && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-[75] w-64 rounded-xl border p-2.5 space-y-1"
          style={{
            left: `${Math.min(hoverPeek.x, window.innerWidth - 272)}px`,
            top: `${Math.min(
              Math.max(12, hoverPeek.y),
              window.innerHeight - 104,
            )}px`,
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div className="flex items-start gap-1.5">
            <NotePageIcon
              icon={hoverPeek.note.icon}
              className="w-3.5 h-3.5 mt-0.5 shrink-0"
              style={{
                color: hoverPeek.note.icon
                  ? "var(--accent)"
                  : "var(--text-muted)",
              }}
            />
            <span
              className="text-xs font-semibold leading-snug line-clamp-2"
              style={{ color: "var(--text-primary)" }}
            >
              {hoverPeek.note.title || "Untitled Note"}
            </span>
          </div>
          {peekLocationLabel && (
            <div
              className="text-[10.5px] truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {peekLocationLabel}
            </div>
          )}
          <div
            className="flex items-center gap-2 text-[10.5px] font-mono tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            <span>
              {formatPeekTimestamp(
                hoverPeek.note.updatedAt || hoverPeek.note.createdAt,
              )}
            </span>
            {hoverPeek.note.pinned && (
              <span style={{ color: "var(--accent)" }}>· Pinned</span>
            )}
          </div>
        </div>
      )}

      {/* Sidebar Row Right-Click Context Menu */}
      {rowContextMenu && (
        <div
          className="fixed inset-0 z-[80]"
          onClick={() => setRowContextMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setRowContextMenu(null);
          }}
        >
          <div
            className="fixed w-52 rounded-xl border p-1 space-y-0.5"
            onClick={(e) => e.stopPropagation()}
            style={{
              left:
                typeof window !== "undefined"
                  ? Math.min(Math.max(12, rowContextMenu.x), window.innerWidth - 220)
                  : rowContextMenu.x,
              top:
                typeof window !== "undefined"
                  ? Math.min(
                      Math.max(12, rowContextMenu.y),
                      window.innerHeight -
                        (rowContextMenu.kind === "page"
                          ? 275
                          : rowContextMenu.kind === "notebook"
                            ? 240
                            : 100),
                    )
                  : rowContextMenu.y,
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div
              className="px-2.5 py-1 text-[11px] font-semibold truncate border-b mb-0.5"
              style={{
                color: "var(--text-muted)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {rowContextMenu.kind === "page"
                ? rowContextMenu.note.title || "Untitled Note"
                : rowContextMenu.kind === "notebook"
                  ? rowContextMenu.notebook.name
                  : rowContextMenu.label}
            </div>

            {rowContextMenu.kind === "page" ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const target = rowContextMenu.note;
                    setRowContextMenu(null);
                    onOpenNote(target.id, { newTab: true });
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <ExternalLink className="w-3.5 h-3.5 opacity-75" />
                  <span>Open in Background Tab</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = rowContextMenu.note;
                    setRowContextMenu(null);
                    setExpandedKeysTrue([`note:${target.id}`]);
                    onCreateNote({
                      notebookId: target.notebookId ?? null,
                      parentId: target.id,
                    });
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Plus className="w-3.5 h-3.5 opacity-75" />
                  <span>New Sub-page</span>
                </button>
                {rowContextMenu.note.parentId && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = rowContextMenu.note;
                      setRowContextMenu(null);
                      onNestNoteUnderParent(target.id, null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <CornerLeftUp className="w-3.5 h-3.5 opacity-75" />
                    <span>Move Out to Top Level</span>
                  </button>
                )}
                {onTogglePinNote && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = rowContextMenu.note;
                      setRowContextMenu(null);
                      onTogglePinNote(target);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pin className="w-3.5 h-3.5 opacity-75" />
                    <span>
                      {rowContextMenu.note.pinned ? "Unpin Note" : "Pin Note"}
                    </span>
                  </button>
                )}
                {onRenameNote && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = rowContextMenu.note;
                      setRowContextMenu(null);
                      setRenamingNoteId(target.id);
                      setRenamingNoteTitle(target.title || "");
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pencil className="w-3.5 h-3.5 opacity-75" />
                    <span>Rename</span>
                  </button>
                )}
                {onDuplicateNote && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = rowContextMenu.note;
                      setRowContextMenu(null);
                      onDuplicateNote(target);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Copy className="w-3.5 h-3.5 opacity-75" />
                    <span>Duplicate</span>
                  </button>
                )}
                {onDeleteNote && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = rowContextMenu.note;
                      setRowContextMenu(null);
                      onDeleteNote(target);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Note</span>
                  </button>
                )}
              </>
            ) : rowContextMenu.kind === "notebook" ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const target = rowContextMenu.notebook;
                    setRowContextMenu(null);
                    setExpandedKeysTrue([`nb:${target.id}`]);
                    setFocusedNotebookId(target.id);
                    onSelectScope({ kind: "notebook", notebookId: target.id });
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Crosshair className="w-3.5 h-3.5 opacity-75" />
                  <span>Focus Branch in Sidebar</span>
                </button>
                {onPinScopeTab && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = rowContextMenu.notebook;
                      setRowContextMenu(null);
                      onPinScopeTab(makeNotebookTabKey(target.id));
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pin className="w-3.5 h-3.5 opacity-75" />
                    <span>Pin Tab</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const target = rowContextMenu.notebook;
                    setRowContextMenu(null);
                    setExpandedKeysTrue([`nb:${target.id}`]);
                    onCreateNote({ notebookId: target.id, parentId: null });
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Plus className="w-3.5 h-3.5 opacity-75" />
                  <span>New Note</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = rowContextMenu.notebook;
                    setRowContextMenu(null);
                    setExpandedKeysTrue([`nb:${target.id}`]);
                    onCreateNotebook(target.id);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <FolderPlus className="w-3.5 h-3.5 opacity-75" />
                  <span>New Sub-notebook</span>
                </button>
                {rowContextMenu.notebook.parentId && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = rowContextMenu.notebook;
                      setRowContextMenu(null);
                      onNestNotebookUnderParent(target.id, null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <CornerLeftUp className="w-3.5 h-3.5 opacity-75" />
                    <span>Move to Top Level</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const target = rowContextMenu.notebook;
                    setRowContextMenu(null);
                    onEditNotebook(target);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Pencil className="w-3.5 h-3.5 opacity-75" />
                  <span>Rename / Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = rowContextMenu.notebook;
                    setRowContextMenu(null);
                    onDeleteNotebook(target);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--danger)" }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Notebook</span>
                </button>
              </>
            ) : (
              <>
                {onPinScopeTab && (
                  <button
                    type="button"
                    onClick={() => {
                      const kind = rowContextMenu.smartKind;
                      setRowContextMenu(null);
                      onPinScopeTab(makeSmartViewTabKey(kind));
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pin className="w-3.5 h-3.5 opacity-75" />
                    <span>Pin Tab</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Mobile Three-Dots Action Menu (Notebook & Note Page rows) */}
      {mobileActionMenu &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[85]"
            onClick={() => setMobileActionMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setMobileActionMenu(null);
            }}
          >
            <div
              role="menu"
              onClick={(e) => e.stopPropagation()}
              className="fixed w-56 rounded-xl border p-1 space-y-0.5"
              style={{
                left:
                  typeof window !== "undefined"
                    ? Math.min(
                        Math.max(12, mobileActionMenu.x - 224),
                        window.innerWidth - 236,
                      )
                    : 12,
                top:
                  typeof window !== "undefined"
                    ? Math.min(
                        Math.max(12, mobileActionMenu.y),
                        window.innerHeight -
                          (mobileActionMenu.kind === "notebook" ? 260 : 150),
                      )
                    : mobileActionMenu.y,
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              <div
                className="px-2.5 py-1 text-[11px] font-semibold truncate border-b mb-0.5"
                style={{
                  color: "var(--text-muted)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {mobileActionMenu.kind === "notebook"
                  ? mobileActionMenu.notebook.name
                  : mobileActionMenu.note.title || "Untitled Note"}
              </div>

              {mobileActionMenu.kind === "notebook" ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const target = mobileActionMenu.notebook;
                      setMobileActionMenu(null);
                      setExpandedKeysTrue([`nb:${target.id}`]);
                      setFocusedNotebookId(target.id);
                      onSelectScope({ kind: "notebook", notebookId: target.id });
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Crosshair className="w-3.5 h-3.5 opacity-75" />
                    <span>Focus</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const target = mobileActionMenu.notebook;
                      setMobileActionMenu(null);
                      setExpandedKeysTrue([`nb:${target.id}`]);
                      onCreateNotebook(target.id);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <FolderPlus className="w-3.5 h-3.5 opacity-75" />
                    <span>New Sub-notebook</span>
                  </button>
                  {onOpenTemplateModal && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const target = mobileActionMenu.notebook;
                        setMobileActionMenu(null);
                        setExpandedKeysTrue([`nb:${target.id}`]);
                        onOpenTemplateModal(target.id);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <LayoutTemplate className="w-3.5 h-3.5 opacity-75" />
                      <span>New Note from Template</span>
                    </button>
                  )}
                  {onUpdateNotebookIcon && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const target = mobileActionMenu.notebook;
                        setMobileActionMenu(null);
                        setSidebarIconTarget({
                          kind: "notebook",
                          id: target.id,
                        });
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <Sparkles className="w-3.5 h-3.5 opacity-75" />
                      <span>Change Icon</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const target = mobileActionMenu.notebook;
                      setMobileActionMenu(null);
                      onEditNotebook(target);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pencil className="w-3.5 h-3.5 opacity-75" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const target = mobileActionMenu.notebook;
                      setMobileActionMenu(null);
                      onDeleteNotebook(target);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const target = mobileActionMenu.note;
                      setMobileActionMenu(null);
                      setExpandedKeysTrue([`note:${target.id}`]);
                      onCreateNote({
                        notebookId: target.notebookId ?? null,
                        parentId: target.id,
                      });
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Plus className="w-3.5 h-3.5 opacity-75" />
                    <span>Add Sub-page</span>
                  </button>
                  {onRenameNote && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const target = mobileActionMenu.note;
                        setMobileActionMenu(null);
                        setRenamingNoteId(target.id);
                        setRenamingNoteTitle(target.title || "");
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <Pencil className="w-3.5 h-3.5 opacity-75" />
                      <span>Rename</span>
                    </button>
                  )}
                  {onDeleteNote && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const target = mobileActionMenu.note;
                        setMobileActionMenu(null);
                        onDeleteNote(target);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--danger)" }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};

export const NotesWorkspaceTab: React.FC<NotesWorkspaceTreeProps> = (props) => {
  const { scope, onCreateNote, onOpenTemplateModal, onCreateNotebook } = props;

  return (
    <div
      className="lg:hidden flex-1 min-h-0 flex flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Pinned Workspace Tab Header */}
      <header
        className="shrink-0 relative z-20 px-4 sm:px-6 pt-4 pb-3 border-b bg-[var(--bg-canvas)] flex items-center justify-between gap-3"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <h1 className="font-display text-lg font-semibold tracking-tight leading-tight">
          Workspace
        </h1>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenTemplateModal && (
            <button
              type="button"
              onClick={() => onOpenTemplateModal()}
              title="New note from template"
              aria-label="New note from template"
              className="h-8 w-8 rounded-lg border flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onCreateNotebook(null)}
            className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Notebook</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onCreateNote({
                notebookId: scope.kind === "notebook" ? scope.notebookId : null,
                parentId: null,
              })
            }
            className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Note</span>
          </button>
        </div>
      </header>

      <NotesWorkspaceTreeBody {...props} variant="tab" />
    </div>
  );
};

export const NotesLeftSidebar: React.FC<NotesLeftSidebarProps> = ({
  sidebarWidth,
  isCollapsedDesktop,
  onCollapseDesktop,
  onSidebarWidthChange,
  ...treeProps
}) => {
  const [isResizing, setIsResizing] = useState(false);

  const handleStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarWidth;
    setIsResizing(true);

    const onMove = (ev: PointerEvent) => {
      const next = Math.min(
        MAX_NOTES_SIDEBAR_WIDTH,
        Math.max(MIN_NOTES_SIDEBAR_WIDTH, startWidth + (ev.clientX - startX)),
      );
      onSidebarWidthChange(next);
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  if (isCollapsedDesktop) return null;

  return (
    <div className="hidden lg:block h-full shrink-0">
      <aside
        className="relative h-full flex flex-col border-r shrink-0 select-none"
        style={{
          width: sidebarWidth,
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Sidebar Top Bar */}
        <div
          className="h-12 px-3 flex items-center justify-between gap-2 border-b shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span
            className="text-xs font-semibold tracking-wide uppercase"
            style={{ color: "var(--text-muted)" }}
          >
            Workspace
          </span>
          <div className="flex items-center gap-1">
            {treeProps.onOpenTemplateModal && (
              <button
                type="button"
                onClick={() => treeProps.onOpenTemplateModal?.()}
                title="New note from template"
                aria-label="New note from template"
                className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <LayoutTemplate className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                treeProps.onCreateNote({
                  notebookId:
                    treeProps.scope.kind === "notebook"
                      ? treeProps.scope.notebookId
                      : null,
                  parentId: null,
                })
              }
              title="New note"
              aria-label="New note"
              className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onCollapseDesktop}
              title="Collapse sidebar"
              aria-label="Collapse notes sidebar"
              className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>
        </div>

        <NotesWorkspaceTreeBody {...treeProps} variant="sidebar" />

        {/* Desktop Drag-Resize Divider */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize notes sidebar"
          title="Drag to resize · Double-click to reset"
          onPointerDown={handleStartResize}
          onDoubleClick={() => onSidebarWidthChange(DEFAULT_NOTES_SIDEBAR_WIDTH)}
          className={`absolute top-0 right-[-3px] bottom-0 w-1.5 cursor-col-resize z-20 transition-colors ${
            isResizing
              ? "bg-[var(--accent)]/60"
              : "bg-transparent hover:bg-[var(--accent)]/35"
          }`}
        />
      </aside>
    </div>
  );
};
