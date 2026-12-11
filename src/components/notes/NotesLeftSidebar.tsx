import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerLeftUp,
  ExternalLink,
  FolderInput,
  FolderOpen,
  FolderPlus,
  FolderTree,
  LayoutTemplate,
  Library,
  ListChecks,
  MoreVertical,
  PanelLeftClose,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
} from "lucide-react";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import {
  buildNoteChildrenMap,
  buildNotebookChildrenMap,
  getNoteAncestorChain,
  getNotebookAncestorChain,
  wouldCreateNotebookCycle,
  wouldCreateParentCycle,
} from "../../lib/noteGraphUtils";
import {
  resolveNoteSpace,
  resolveSpaceOrNotebookIcon,
} from "../../lib/noteSpaceUtils";
import { isVisibleOnTimeline } from "../../utils/date";
import type { Entry, NoteNotebook, NoteSpace } from "../../types";
import { makeNotebookTabKey, makeSpaceTabKey } from "./NotesTabStrip";
import { SidebarNotebookRow, SidebarPageRow } from "./NotesSidebarRows";

export const DEFAULT_NOTES_SIDEBAR_WIDTH = 252;
export const MIN_NOTES_SIDEBAR_WIDTH = 200;
export const MAX_NOTES_SIDEBAR_WIDTH = 380;

export type NotesScope =
  | { kind: "all" }
  | { kind: "notebooks" }
  | { kind: "timeline" }
  | { kind: "book_notes" }
  | { kind: "list_notes" }
  | { kind: "unfiled" }
  | { kind: "archive" }
  | { kind: "notebook"; notebookId: string }
  | { kind: "space"; spaceId: string };

export interface NotesWorkspaceTreeProps {
  allNotes: Entry[];
  archivedNotesCount: number;
  bookNotesCount: number;
  listNotesCount: number;
  notebooks: NoteNotebook[];
  spaces?: NoteSpace[];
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
  onUnpinScopeTab?: (tabKey: string) => void;
  onCreateNote: (options: {
    notebookId?: string | null;
    parentId?: string | null;
  }) => void;
  onOpenTemplateModal?: (notebookId?: string | null) => void;
  onOpenGlobalDisplay?: () => void;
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
  externalDraggedNoteId?: string | null;
  onRequestMoveNote?: (noteId: string) => void;
  onNestNotebookUnderParent: (
    draggedNotebookId: string,
    newParentId: string | null,
  ) => void;
  onNestNoteUnderParent: (
    draggedNoteId: string | string[],
    newParentId: string | null,
  ) => void;
  onMoveNoteToNotebook: (
    noteId: string | string[],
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
  onCreateSpace?: () => void;
  onEditSpace?: (space: NoteSpace) => void;
  onDeleteSpace?: (space: NoteSpace) => void;
  onReorderSpace?: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  onAddItemToSpace?: (
    spaceId: string,
    payload: { notebookId?: string; noteIds?: string[] },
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

function hasDraggedNoteType(types: readonly string[]): boolean {
  return (
    types.includes("application/x-kanso-note-id") ||
    types.includes("application/x-kanso-note-ids")
  );
}

function extractDraggedNoteIds(
  e: React.DragEvent,
  fallbackNoteId?: string | null,
): string[] {
  const rawMulti = e.dataTransfer.getData("application/x-kanso-note-ids");
  if (rawMulti) {
    try {
      const parsed = JSON.parse(rawMulti);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter(
          (id): id is string => typeof id === "string" && id.length > 0,
        );
        if (cleaned.length > 0) return cleaned;
      }
    } catch {
      // Ignore malformed JSON
    }
  }
  const single =
    e.dataTransfer.getData("application/x-kanso-note-id") || fallbackNoteId;
  return single ? [single] : [];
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
  spaces = [],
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
  onUnpinScopeTab,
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
  externalDraggedNoteId = null,
  onRequestMoveNote,
  onNestNotebookUnderParent,
  onNestNoteUnderParent,
  onMoveNoteToNotebook,
  onReorderNotebook,
  onReorderNoteSibling,
  onCreateSpace,
  onEditSpace,
  onDeleteSpace,
  onReorderSpace,
  onAddItemToSpace,
}) => {
  const isTab = variant === "tab";
  const [sectionsCollapsed, setSectionsCollapsed] = useState<{
    spaces: boolean;
    smart: boolean;
    notebooks: boolean;
    unfiled: boolean;
  }>({ spaces: false, smart: false, notebooks: false, unfiled: false });

  const [expandedNodes, setExpandedNodes] =
    useState<Record<string, boolean>>(loadExpandedIds);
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
  const [spaceDropTarget, setSpaceDropTarget] = useState<{
    id: string;
    mode: "before" | "after";
  } | null>(null);
  const [hoverPeek, setHoverPeek] = useState<{
    note: Entry;
    x: number;
    y: number;
  } | null>(null);
  const [rowContextMenu, setRowContextMenu] = useState<
    | { kind: "page"; note: Entry; x: number; y: number }
    | { kind: "notebook"; notebook: NoteNotebook; x: number; y: number }
    | { kind: "space"; space: NoteSpace; x: number; y: number }
    | null
  >(null);
  const [mobileActionMenu, setMobileActionMenu] = useState<
    | { kind: "notebook"; notebook: NoteNotebook; x: number; y: number }
    | { kind: "page"; note: Entry; x: number; y: number }
    | { kind: "space"; space: NoteSpace; x: number; y: number }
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
  const dragSpaceIdRef = useRef<string | null>(null);
  const externalDraggedNoteIdRef = useRef<string | null>(externalDraggedNoteId);
  externalDraggedNoteIdRef.current = externalDraggedNoteId;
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

  const spaceMatchedCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const sp of spaces) {
      map.set(
        sp.id,
        resolveNoteSpace({ space: sp, notebooks, notebookMap, allNotes })
          .allMatchedNotes.length,
      );
    }
    return map;
  }, [spaces, notebooks, notebookMap, allNotes]);

  const normalizedSidebarSearch = "";

  const allNotesRef = useRef(allNotes);
  allNotesRef.current = allNotes;
  const notebooksRef = useRef(notebooks);
  notebooksRef.current = notebooks;
  const notebookMapRef = useRef(notebookMap);
  notebookMapRef.current = notebookMap;
  const renamingNoteTitleRef = useRef(renamingNoteTitle);
  renamingNoteTitleRef.current = renamingNoteTitle;
  const renamingNotebookTitleRef = useRef(renamingNotebookTitle);
  renamingNotebookTitleRef.current = renamingNotebookTitle;
  const callbacksRef = useRef({
    onRenameNote,
    onRenameNotebook,
    onNestNoteUnderParent,
    onReorderNoteSibling,
    onMoveNoteToNotebook,
    onNestNotebookUnderParent,
    onReorderNotebook,
    onOpenNote,
    onSelectScope,
    onPinScopeTab,
    onCreateNote,
  });
  callbacksRef.current = {
    onRenameNote,
    onRenameNotebook,
    onNestNoteUnderParent,
    onReorderNoteSibling,
    onMoveNoteToNotebook,
    onNestNotebookUnderParent,
    onReorderNotebook,
    onOpenNote,
    onSelectScope,
    onPinScopeTab,
    onCreateNote,
  };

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

  const commitNoteRename = useCallback((note: Entry) => {
    const trimmed = renamingNoteTitleRef.current.trim() || "Untitled Note";
    if (trimmed !== (note.title || "") && callbacksRef.current.onRenameNote) {
      callbacksRef.current.onRenameNote(note.id, trimmed);
    }
    setRenamingNoteId(null);
    setRenamingNoteTitle("");
  }, []);

  const commitNotebookRename = useCallback((nb: NoteNotebook) => {
    const trimmed = renamingNotebookTitleRef.current.trim() || "Untitled";
    if (trimmed !== nb.name && callbacksRef.current.onRenameNotebook) {
      callbacksRef.current.onRenameNotebook(nb.id, trimmed);
    }
    setRenamingNotebookId(null);
    setRenamingNotebookTitle("");
  }, []);

  const toggleExpanded = useCallback((key: string) => {
    setExpandedNodes((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const setExpandedKeysTrue = useCallback((keys: string[]) => {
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
  }, []);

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

  const cancelSpringExpand = useCallback((onlyKey?: string) => {
    if (!springExpandRef.current) return;
    if (onlyKey && springExpandRef.current.key !== onlyKey) return;
    window.clearTimeout(springExpandRef.current.timer);
    springExpandRef.current = null;
  }, []);

  const scheduleSpringExpand = useCallback(
    (expandKey: string, isCurrentlyExpanded: boolean, hasBranch: boolean) => {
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
    },
    [cancelSpringExpand, setExpandedKeysTrue],
  );

  const clearHoverPeek = useCallback(() => {
    if (peekTimerRef.current) {
      window.clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
    setHoverPeek(null);
  }, []);

  const scheduleHoverPeek = useCallback(
    (note: Entry, rect: DOMRect) => {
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
    },
    [isTab],
  );

  const clearDragLocal = useCallback(() => {
    cancelSpringExpand();
    dragNoteIdRef.current = null;
    dragNotebookIdRef.current = null;
    dragSpaceIdRef.current = null;
    setDraggingNotebookHasParent(false);
    setDropHighlightKey(null);
    setNbDropTarget(null);
    setPageDropTarget(null);
    setSpaceDropTarget(null);
  }, [cancelSpringExpand]);

  const handlePageDragStart = useCallback(
    (noteId: string, e: React.DragEvent<HTMLDivElement>) => {
      clearHoverPeek();
      e.stopPropagation();
      e.dataTransfer.setData("application/x-kanso-note-id", noteId);
      e.dataTransfer.effectAllowed = "move";
      dragNoteIdRef.current = noteId;
    },
    [clearHoverPeek],
  );

  const handlePageDragOver = useCallback(
    (
      note: Entry,
      isExpanded: boolean,
      hasChildren: boolean,
      e: React.DragEvent<HTMLDivElement>,
    ) => {
      if (!hasDraggedNoteType(e.dataTransfer.types)) return;
      const draggedId = dragNoteIdRef.current || externalDraggedNoteIdRef.current;
      if (draggedId && draggedId === note.id) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
      let mode: "before" | "after" | "nest" =
        ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "nest";
      const notes = allNotesRef.current;
      const isCycle =
        draggedId && wouldCreateParentCycle(draggedId, note.id, notes);
      if (isCycle && mode === "nest") {
        mode = ratio < 0.5 ? "before" : "after";
      }
      if (
        mode !== "nest" &&
        draggedId &&
        note.parentId &&
        wouldCreateParentCycle(draggedId, note.parentId, notes)
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";
      setPageDropTarget((prev) =>
        prev?.id === note.id && prev.mode === mode
          ? prev
          : { id: note.id, mode },
      );
      if (mode === "nest") {
        scheduleSpringExpand(`note:${note.id}`, isExpanded, hasChildren);
      } else {
        cancelSpringExpand(`note:${note.id}`);
      }
    },
    [scheduleSpringExpand, cancelSpringExpand],
  );

  const handlePageDragLeave = useCallback(
    (noteId: string, e: React.DragEvent<HTMLDivElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
        cancelSpringExpand(`note:${noteId}`);
        setPageDropTarget((prev) => (prev?.id === noteId ? null : prev));
      }
    },
    [cancelSpringExpand],
  );

  const handlePageDrop = useCallback(
    (note: Entry, e: React.DragEvent<HTMLDivElement>) => {
      if (!hasDraggedNoteType(e.dataTransfer.types)) return;
      const draggedIds = extractDraggedNoteIds(
        e,
        dragNoteIdRef.current || externalDraggedNoteIdRef.current,
      );
      const primaryDraggedId = draggedIds[0] || null;
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
      let mode: "before" | "after" | "nest" =
        ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "nest";
      const notes = allNotesRef.current;
      if (
        primaryDraggedId &&
        mode === "nest" &&
        wouldCreateParentCycle(primaryDraggedId, note.id, notes)
      ) {
        mode = ratio < 0.5 ? "before" : "after";
      }
      clearDragLocal();
      if (draggedIds.length === 0) return;
      if (draggedIds.length === 1 && primaryDraggedId === note.id) return;
      e.preventDefault();
      e.stopPropagation();
      if (mode === "nest" || draggedIds.length > 1) {
        const validIds = draggedIds.filter(
          (id) => id !== note.id && !wouldCreateParentCycle(id, note.id, notes),
        );
        if (validIds.length === 0) return;
        setExpandedKeysTrue([`note:${note.id}`]);
        callbacksRef.current.onNestNoteUnderParent(
          validIds.length === 1 ? validIds[0] : validIds,
          note.id,
        );
      } else if (callbacksRef.current.onReorderNoteSibling && primaryDraggedId) {
        callbacksRef.current.onReorderNoteSibling(primaryDraggedId, note.id, mode);
      }
    },
    [clearDragLocal, setExpandedKeysTrue],
  );

  const handlePageContextMenu = useCallback(
    (note: Entry, e: React.MouseEvent<HTMLDivElement>) => {
      clearHoverPeek();
      e.preventDefault();
      e.stopPropagation();
      setRowContextMenu({ kind: "page", note, x: e.clientX, y: e.clientY });
    },
    [clearHoverPeek],
  );

  const handleToggleNoteIconPicker = useCallback((noteId: string) => {
    setSidebarIconTarget((prev) =>
      prev?.kind === "note" && prev.id === noteId
        ? null
        : { kind: "note", id: noteId },
    );
  }, []);

  const handleCloseIconPicker = useCallback(() => {
    setSidebarIconTarget(null);
  }, []);

  const handleCancelNoteRename = useCallback(() => {
    setRenamingNoteId(null);
    setRenamingNoteTitle("");
  }, []);

  const handleStartNoteRename = useCallback((note: Entry) => {
    setRenamingNoteId(note.id);
    setRenamingNoteTitle(note.title || "");
  }, []);

  const handleOpenNoteClick = useCallback(
    (noteId: string, newTab: boolean) => {
      callbacksRef.current.onOpenNote(noteId, {
        newTab,
        preview: !isTab && !newTab,
      });
    },
    [isTab],
  );

  const handleOpenNoteDoubleClick = useCallback((noteId: string) => {
    callbacksRef.current.onOpenNote(noteId, { preview: false });
  }, []);

  const handleOpenMobilePageMenu = useCallback(
    (note: Entry, rect: DOMRect) => {
      setMobileActionMenu({
        kind: "page",
        note,
        x: rect.right,
        y: rect.bottom + 4,
      });
    },
    [],
  );

  const handleNotebookDragStart = useCallback(
    (nb: NoteNotebook, e: React.DragEvent<HTMLDivElement>) => {
      clearHoverPeek();
      e.stopPropagation();
      e.dataTransfer.setData("application/x-kanso-notebook-id", nb.id);
      e.dataTransfer.effectAllowed = "move";
      dragNotebookIdRef.current = nb.id;
      setDraggingNotebookHasParent(Boolean(nb.parentId));
    },
    [clearHoverPeek],
  );

  const handleNotebookDragOver = useCallback(
    (
      nb: NoteNotebook,
      isNbExpanded: boolean,
      hasBranch: boolean,
      e: React.DragEvent<HTMLDivElement>,
    ) => {
      const types = e.dataTransfer.types;
      const dropKey = `nb:${nb.id}`;
      if (hasDraggedNoteType(types)) {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "move";
        setDropHighlightKey((prev) => (prev === dropKey ? prev : dropKey));
        scheduleSpringExpand(`nb:${nb.id}`, isNbExpanded, hasBranch);
        return;
      }
      if (types.includes("application/x-kanso-notebook-id")) {
        const draggedId = dragNotebookIdRef.current;
        if (draggedId) {
          if (
            draggedId === nb.id ||
            wouldCreateNotebookCycle(draggedId, nb.id, notebooksRef.current)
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
        setNbDropTarget((prev) =>
          prev?.id === nb.id && prev.mode === mode
            ? prev
            : { id: nb.id, mode },
        );
        if (mode === "nest") {
          scheduleSpringExpand(`nb:${nb.id}`, isNbExpanded, hasBranch);
        } else {
          cancelSpringExpand(`nb:${nb.id}`);
        }
      }
    },
    [scheduleSpringExpand, cancelSpringExpand],
  );

  const handleNotebookDragLeave = useCallback(
    (nbId: string, e: React.DragEvent<HTMLDivElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
        cancelSpringExpand(`nb:${nbId}`);
        const dropKey = `nb:${nbId}`;
        setDropHighlightKey((prev) => (prev === dropKey ? null : prev));
        setNbDropTarget((prev) => (prev?.id === nbId ? null : prev));
      }
    },
    [cancelSpringExpand],
  );

  const handleNotebookDrop = useCallback(
    (nb: NoteNotebook, e: React.DragEvent<HTMLDivElement>) => {
      const types = e.dataTransfer.types;
      if (hasDraggedNoteType(types)) {
        const noteIds = extractDraggedNoteIds(
          e,
          dragNoteIdRef.current || externalDraggedNoteIdRef.current,
        );
        clearDragLocal();
        if (noteIds.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        setExpandedKeysTrue([`nb:${nb.id}`]);
        callbacksRef.current.onMoveNoteToNotebook(
          noteIds.length === 1 ? noteIds[0] : noteIds,
          nb.id,
          { clearParent: true },
        );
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
        if (wouldCreateNotebookCycle(draggedNbId, nb.id, notebooksRef.current))
          return;
        e.preventDefault();
        e.stopPropagation();
        if (mode === "nest") {
          setExpandedKeysTrue([`nb:${nb.id}`]);
          callbacksRef.current.onNestNotebookUnderParent(draggedNbId, nb.id);
        } else {
          const targetParent = nb.parentId ?? null;
          const draggedNb = notebookMapRef.current.get(draggedNbId);
          if ((draggedNb?.parentId ?? null) !== targetParent) {
            callbacksRef.current.onNestNotebookUnderParent(
              draggedNbId,
              targetParent,
            );
          }
          callbacksRef.current.onReorderNotebook(draggedNbId, nb.id, mode);
        }
      }
    },
    [clearDragLocal, setExpandedKeysTrue],
  );

  const handleNotebookContextMenu = useCallback(
    (nb: NoteNotebook, e: React.MouseEvent<HTMLDivElement>) => {
      clearHoverPeek();
      e.preventDefault();
      e.stopPropagation();
      setRowContextMenu({
        kind: "notebook",
        notebook: nb,
        x: e.clientX,
        y: e.clientY,
      });
    },
    [clearHoverPeek],
  );

  const handleToggleNotebookIconPicker = useCallback((nbId: string) => {
    setSidebarIconTarget((prev) =>
      prev?.kind === "notebook" && prev.id === nbId
        ? null
        : { kind: "notebook", id: nbId },
    );
  }, []);

  const handleCancelNotebookRename = useCallback(() => {
    setRenamingNotebookId(null);
    setRenamingNotebookTitle("");
  }, []);

  const handleStartNotebookRename = useCallback((nb: NoteNotebook) => {
    setRenamingNotebookId(nb.id);
    setRenamingNotebookTitle(nb.name);
  }, []);

  const handleSelectNotebookClick = useCallback(
    (nbId: string, _modKey: boolean) => {
      callbacksRef.current.onSelectScope({ kind: "notebook", notebookId: nbId });
    },
    [],
  );

  const handleSelectNotebookDoubleClick = useCallback((_nbId: string) => {
    // Double-clicking a notebook does not pin or create a tab
  }, []);

  const handleCreateNoteInNotebook = useCallback(
    (nbId: string) => {
      setExpandedKeysTrue([`nb:${nbId}`]);
      callbacksRef.current.onCreateNote({ notebookId: nbId, parentId: null });
    },
    [setExpandedKeysTrue],
  );

  const handleOpenMobileNotebookMenu = useCallback(
    (nb: NoteNotebook, rect: DOMRect) => {
      setMobileActionMenu({
        kind: "notebook",
        notebook: nb,
        x: rect.right,
        y: rect.bottom + 4,
      });
    },
    [],
  );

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
    const isOpenTab = openTabIdSet.has(note.id);
    const isRenaming = renamingNoteId === note.id;

    return (
      <div key={note.id} className="select-none">
        <SidebarPageRow
          note={note}
          depth={depth}
          isTab={isTab}
          isSearchActive={Boolean(normalizedSidebarSearch)}
          hasChildren={hasChildren}
          isExpanded={isExpanded}
          isActiveOnCanvas={isActiveOnCanvas}
          isOpenTab={isOpenTab}
          isPreview={previewTabKey === note.id && !isOpenTab}
          dropMode={pageDropTarget?.id === note.id ? pageDropTarget.mode : null}
          isRenaming={isRenaming}
          renamingTitle={isRenaming ? renamingNoteTitle : ""}
          isIconPickerOpen={
            sidebarIconTarget?.kind === "note" &&
            sidebarIconTarget.id === note.id
          }
          canRename={Boolean(onRenameNote)}
          canUpdateIcon={Boolean(onUpdateNoteIcon)}
          onToggleExpand={toggleExpanded}
          onMouseEnterRow={scheduleHoverPeek}
          onClearHoverPeek={clearHoverPeek}
          onDragStartRow={handlePageDragStart}
          onDragEndRow={clearDragLocal}
          onDragOverRow={handlePageDragOver}
          onDragLeaveRow={handlePageDragLeave}
          onDropRow={handlePageDrop}
          onContextMenuRow={handlePageContextMenu}
          onToggleIconPicker={handleToggleNoteIconPicker}
          onCloseIconPicker={handleCloseIconPicker}
          onUpdateIcon={onUpdateNoteIcon}
          onRenamingTitleChange={setRenamingNoteTitle}
          onCommitRename={commitNoteRename}
          onCancelRename={handleCancelNoteRename}
          onStartRename={handleStartNoteRename}
          onOpenNoteClick={handleOpenNoteClick}
          onOpenNoteDoubleClick={handleOpenNoteDoubleClick}
          onOpenMobileActionMenu={handleOpenMobilePageMenu}
        />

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
    const isRenaming = renamingNotebookId === nb.id;

    return (
      <div key={nb.id} className="space-y-0.5">
        <SidebarNotebookRow
          nb={nb}
          depth={depth}
          isTab={isTab}
          isSearchActive={Boolean(normalizedSidebarSearch)}
          hasBranch={hasBranch}
          isNbExpanded={isNbExpanded}
          isActiveOnCanvas={isActiveOnCanvas}
          isPinnedTab={isPinnedTab}
          isPreview={false}
          isDropHover={dropHighlightKey === `nb:${nb.id}`}
          dropMode={nbDropTarget?.id === nb.id ? nbDropTarget.mode : null}
          isRenaming={isRenaming}
          renamingTitle={isRenaming ? renamingNotebookTitle : ""}
          isIconPickerOpen={
            sidebarIconTarget?.kind === "notebook" &&
            sidebarIconTarget.id === nb.id
          }
          canRename={Boolean(onRenameNotebook)}
          canUpdateIcon={Boolean(onUpdateNotebookIcon)}
          onToggleExpand={toggleExpanded}
          onDragStartRow={handleNotebookDragStart}
          onDragEndRow={clearDragLocal}
          onDragOverRow={handleNotebookDragOver}
          onDragLeaveRow={handleNotebookDragLeave}
          onDropRow={handleNotebookDrop}
          onContextMenuRow={handleNotebookContextMenu}
          onToggleIconPicker={handleToggleNotebookIconPicker}
          onCloseIconPicker={handleCloseIconPicker}
          onUpdateIcon={onUpdateNotebookIcon}
          onRenamingTitleChange={setRenamingNotebookTitle}
          onCommitRename={commitNotebookRename}
          onCancelRename={handleCancelNotebookRename}
          onStartRename={handleStartNotebookRename}
          onSelectNotebookClick={handleSelectNotebookClick}
          onSelectNotebookDoubleClick={handleSelectNotebookDoubleClick}
          onCreateNoteInNotebook={handleCreateNoteInNotebook}
          onOpenMobileActionMenu={handleOpenMobileNotebookMenu}
        />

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

  const smartViewItems = useMemo(() => {
    const base = [
      {
        kind: "all" as const,
        label: "All Notes",
        icon: BookOpen,
      },
      {
        kind: "notebooks" as const,
        label: "Notebooks",
        icon: FolderTree,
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
                      const active =
                        isScopeActiveOnCanvas && scope.kind === item.kind;
                      const dropKey = `smart:${item.kind}`;
                      const isUnfiledHover =
                        "isDropUnfiled" in item && dropHighlightKey === dropKey;

                    return (
                      <button
                        key={item.kind}
                        type="button"
                        onClick={() => onSelectScope({ kind: item.kind })}
                        onDragOver={(e) => {
                          if (!("isDropUnfiled" in item)) return;
                          if (!hasDraggedNoteType(e.dataTransfer.types)) return;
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
                          if (!hasDraggedNoteType(e.dataTransfer.types)) return;
                          const noteIds = extractDraggedNoteIds(
                            e,
                            dragNoteIdRef.current || externalDraggedNoteId,
                          );
                          clearDragLocal();
                          if (noteIds.length === 0) return;
                          e.preventDefault();
                          onMoveNoteToNotebook(
                            noteIds.length === 1 ? noteIds[0] : noteIds,
                            null,
                            { clearParent: true },
                          );
                        }}
                        title={item.label}
                        className={`flex items-center justify-between gap-1.5 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] ${
                          isTab
                            ? "min-h-[36px] px-2.5 py-2 rounded-lg text-xs"
                            : "min-h-[28px] px-2 py-1 rounded-lg text-[12px]"
                        } ${
                          isUnfiledHover ? "ring-1 ring-[var(--accent)]" : ""
                        }`}
                        style={{
                          backgroundColor: isUnfiledHover
                            ? "var(--accent-soft)"
                            : undefined,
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
                              active ? "font-normal" : "font-medium"
                            }`}
                          >
                            {item.label}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              </div>
            )}

            {/* Spaces Section (Non-expandable custom lens views directly above Notebooks) */}
            {(spaces.length > 0 || onCreateSpace) && (
              <div className="space-y-1">
                <div className="px-1.5 py-0.5 rounded-md flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setSectionsCollapsed((s) => ({
                        ...s,
                        spaces: !s.spaces,
                      }))
                    }
                    className={`flex items-center gap-1 font-semibold uppercase tracking-wider cursor-pointer ${
                      isTab ? "text-[11px]" : "text-[10.5px]"
                    }`}
                    style={{ color: "var(--text-muted)" }}
                  >
                    {sectionsCollapsed.spaces ? (
                      <ChevronRight className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                    <span>Spaces</span>
                  </button>
                  {onCreateSpace && (
                    <button
                      type="button"
                      onClick={onCreateSpace}
                      title="New space"
                      aria-label="New space"
                      className={`${
                        isTab ? "h-7 w-7" : "h-5 w-5"
                      } flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Plus className={isTab ? "w-3.5 h-3.5" : "w-3 h-3"} />
                    </button>
                  )}
                </div>

                {(!sectionsCollapsed.spaces || Boolean(normalizedSidebarSearch)) && (
                  <div className={isTab ? "space-y-1" : "space-y-0.5"}>
                    {spaces.map((sp) => {
                      const active =
                        isScopeActiveOnCanvas &&
                        scope.kind === "space" &&
                        scope.spaceId === sp.id;
                      const tabKey = makeSpaceTabKey(sp.id);
                      const isPinnedTab = pinnedScopeKeySet.has(tabKey);
                      const count = spaceMatchedCountMap.get(sp.id) ?? 0;
                      const dropKey = `space:${sp.id}`;
                      const isItemDropHover = dropHighlightKey === dropKey;
                      const reorderMode =
                        spaceDropTarget?.id === sp.id
                          ? spaceDropTarget.mode
                          : null;
                      const iconName = resolveSpaceOrNotebookIcon(
                        sp.icon,
                        "LayoutGrid",
                      );

                      return (
                        <div
                          key={sp.id}
                          role="button"
                          tabIndex={0}
                          draggable
                          onDragStart={(e) => {
                            clearHoverPeek();
                            e.stopPropagation();
                            e.dataTransfer.setData(
                              "application/x-kanso-space-id",
                              sp.id,
                            );
                            e.dataTransfer.effectAllowed = "move";
                            dragSpaceIdRef.current = sp.id;
                          }}
                          onDragEnd={clearDragLocal}
                          onDragOver={(e) => {
                            const types = e.dataTransfer.types;
                            if (
                              types.includes("application/x-kanso-notebook-id") ||
                              hasDraggedNoteType(types)
                            ) {
                              e.preventDefault();
                              e.stopPropagation();
                              e.dataTransfer.dropEffect = "link";
                              setDropHighlightKey((prev) =>
                                prev === dropKey ? prev : dropKey,
                              );
                              return;
                            }
                            if (types.includes("application/x-kanso-space-id")) {
                              if (dragSpaceIdRef.current === sp.id) return;
                              e.preventDefault();
                              e.stopPropagation();
                              const rect =
                                e.currentTarget.getBoundingClientRect();
                              const mode: "before" | "after" =
                                e.clientY < rect.top + rect.height / 2
                                  ? "before"
                                  : "after";
                              setSpaceDropTarget((prev) =>
                                prev?.id === sp.id && prev.mode === mode
                                  ? prev
                                  : { id: sp.id, mode },
                              );
                            }
                          }}
                          onDragLeave={(e) => {
                            if (
                              !e.currentTarget.contains(
                                e.relatedTarget as Node,
                              )
                            ) {
                              setDropHighlightKey((prev) =>
                                prev === dropKey ? null : prev,
                              );
                              setSpaceDropTarget((prev) =>
                                prev?.id === sp.id ? null : prev,
                              );
                            }
                          }}
                          onDrop={(e) => {
                            const types = e.dataTransfer.types;
                            if (types.includes("application/x-kanso-notebook-id")) {
                              const nbId =
                                e.dataTransfer.getData(
                                  "application/x-kanso-notebook-id",
                                ) || dragNotebookIdRef.current;
                              clearDragLocal();
                              if (!nbId) return;
                              e.preventDefault();
                              e.stopPropagation();
                              onAddItemToSpace?.(sp.id, { notebookId: nbId });
                              return;
                            }
                            if (hasDraggedNoteType(types)) {
                              const noteIds = extractDraggedNoteIds(
                                e,
                                dragNoteIdRef.current || externalDraggedNoteId,
                              );
                              clearDragLocal();
                              if (noteIds.length === 0) return;
                              e.preventDefault();
                              e.stopPropagation();
                              onAddItemToSpace?.(sp.id, { noteIds });
                              return;
                            }
                            if (types.includes("application/x-kanso-space-id")) {
                              const draggedSpaceId =
                                e.dataTransfer.getData(
                                  "application/x-kanso-space-id",
                                ) || dragSpaceIdRef.current;
                              const rect =
                                e.currentTarget.getBoundingClientRect();
                              const mode: "before" | "after" =
                                e.clientY < rect.top + rect.height / 2
                                  ? "before"
                                  : "after";
                              clearDragLocal();
                              if (!draggedSpaceId || draggedSpaceId === sp.id) {
                                return;
                              }
                              e.preventDefault();
                              e.stopPropagation();
                              onReorderSpace?.(draggedSpaceId, sp.id, mode);
                            }
                          }}
                          onContextMenu={(e) => {
                            clearHoverPeek();
                            e.preventDefault();
                            e.stopPropagation();
                            setRowContextMenu({
                              kind: "space",
                              space: sp,
                              x: e.clientX,
                              y: e.clientY,
                            });
                          }}
                          onClick={() =>
                            onSelectScope({ kind: "space", spaceId: sp.id })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onSelectScope({ kind: "space", spaceId: sp.id });
                            }
                          }}
                          title={sp.description || sp.name}
                          className={`group relative w-full flex items-center justify-between gap-2 rounded-lg transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] ${
                            isTab
                              ? "min-h-[36px] px-2.5 py-2 text-[13px]"
                              : "min-h-[30px] px-2 py-1 text-[12.5px]"
                          } ${
                            isItemDropHover ? "ring-1 ring-[var(--accent)]" : ""
                          }`}
                          style={{
                            backgroundColor:
                              isItemDropHover || active
                                ? "var(--accent-soft)"
                                : undefined,
                            color:
                              isItemDropHover || active
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                          }}
                        >
                          {reorderMode && (
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute left-1.5 right-1.5 h-[2px] rounded-full bg-[var(--accent)] z-20 ${
                                reorderMode === "before"
                                  ? "top-0"
                                  : "bottom-0"
                              }`}
                            />
                          )}

                          <span className="flex items-center gap-2 min-w-0 flex-1">
                            <DynamicIcon
                              name={iconName}
                              className="w-3.5 h-3.5 shrink-0"
                              style={{
                                color:
                                  isItemDropHover || active
                                    ? "var(--accent)"
                                    : "var(--text-muted)",
                              }}
                            />
                            <span
                              className={`truncate ${
                                active ? "font-medium" : "font-normal"
                              }`}
                              style={{
                                color:
                                  isItemDropHover || active
                                    ? "var(--accent)"
                                    : "var(--text-primary)",
                              }}
                            >
                              {sp.name}
                            </span>
                          </span>

                          <span className="flex items-center gap-1 shrink-0">
                            {!isTab && (
                              <span className="hidden lg:inline-flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                                {onPinScopeTab && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (isPinnedTab) {
                                        onUnpinScopeTab?.(tabKey);
                                      } else {
                                        onPinScopeTab(tabKey);
                                      }
                                    }}
                                    title={isPinnedTab ? "Unpin tab" : "Pin tab"}
                                    aria-label={
                                      isPinnedTab
                                        ? `Unpin ${sp.name}`
                                        : `Pin ${sp.name}`
                                    }
                                    className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                    style={{
                                      color: isPinnedTab
                                        ? "var(--accent)"
                                        : "var(--text-muted)",
                                    }}
                                  >
                                    <Pin className="w-3 h-3" />
                                  </button>
                                )}
                                {onEditSpace && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onEditSpace(sp);
                                    }}
                                    title="Edit space"
                                    aria-label={`Edit ${sp.name}`}
                                    className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                )}
                              </span>
                            )}
                            {isTab && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const rect =
                                    e.currentTarget.getBoundingClientRect();
                                  setMobileActionMenu({
                                    kind: "space",
                                    space: sp,
                                    x: rect.right,
                                    y: rect.bottom + 4,
                                  });
                                }}
                                aria-label={`Actions for ${sp.name}`}
                                className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                style={{ color: "var(--text-muted)" }}
                              >
                                <MoreVertical className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <span
                              className="text-[11px] font-mono tabular-nums"
                              style={{
                                color:
                                  isItemDropHover || active
                                    ? "var(--accent)"
                                    : "var(--text-muted)",
                              }}
                            >
                              {count}
                            </span>
                          </span>
                        </div>
                      );
                    })}

                    {spaces.length === 0 && onCreateSpace && (
                      <button
                        type="button"
                        onClick={onCreateSpace}
                        className="w-full px-2 py-1.5 rounded-lg text-xs text-left flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>Create custom space</span>
                      </button>
                    )}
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
                    if (!hasDraggedNoteType(e.dataTransfer.types)) return;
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
                    if (!hasDraggedNoteType(e.dataTransfer.types)) return;
                    const noteIds = extractDraggedNoteIds(
                      e,
                      dragNoteIdRef.current || externalDraggedNoteId,
                    );
                    clearDragLocal();
                    if (noteIds.length === 0) return;
                    e.preventDefault();
                    onMoveNoteToNotebook(
                      noteIds.length === 1 ? noteIds[0] : noteIds,
                      null,
                      { clearParent: true },
                    );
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
      </div>

      {/* Pinned Bottom Utility Footer (Archive) */}
      <div
        className={`shrink-0 border-t ${isTab ? "px-3.5 py-2.5" : "px-2 py-2"}`}
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={() => onSelectScope({ kind: "archive" })}
          title="Archive"
          className={`w-full flex items-center justify-between gap-2 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] rounded-lg ${
            isTab
              ? "min-h-[36px] px-2.5 py-2 text-[13px]"
              : "min-h-[28px] px-2 py-1 text-[12.5px]"
          }`}
          style={{
            color: isArchiveActive ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Archive className="w-3.5 h-3.5 shrink-0" />
            <span
              className={isArchiveActive ? "font-normal" : "font-medium"}
              style={{
                color: isArchiveActive
                  ? "var(--accent)"
                  : "var(--text-secondary)",
              }}
            >
              Archive
            </span>
          </span>
        </button>
      </div>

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
                        (rowContextMenu.kind === "page" ? 275 : 240),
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
                : rowContextMenu.kind === "space"
                  ? rowContextMenu.space.name
                  : rowContextMenu.notebook.name}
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
                {onRequestMoveNote && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = rowContextMenu.note;
                      setRowContextMenu(null);
                      onRequestMoveNote(target.id);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <FolderInput className="w-3.5 h-3.5 opacity-75" />
                    <span>Move to Notebook...</span>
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
            ) : rowContextMenu.kind === "space" ? (
              <>
                {onPinScopeTab && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = rowContextMenu.space;
                      const tabKey = makeSpaceTabKey(target.id);
                      const isPinned = pinnedScopeKeySet.has(tabKey);
                      setRowContextMenu(null);
                      if (isPinned) {
                        onUnpinScopeTab?.(tabKey);
                      } else {
                        onPinScopeTab(tabKey);
                      }
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pin className="w-3.5 h-3.5 opacity-75" />
                    <span>
                      {pinnedScopeKeySet.has(
                        makeSpaceTabKey(rowContextMenu.space.id),
                      )
                        ? "Unpin Tab"
                        : "Pin Tab"}
                    </span>
                  </button>
                )}
                {onEditSpace && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = rowContextMenu.space;
                      setRowContextMenu(null);
                      onEditSpace(target);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pencil className="w-3.5 h-3.5 opacity-75" />
                    <span>Edit Space</span>
                  </button>
                )}
                {onDeleteSpace && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = rowContextMenu.space;
                      setRowContextMenu(null);
                      onDeleteSpace(target);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Space</span>
                  </button>
                )}
              </>
            ) : (
              <>
                {onPinScopeTab && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = rowContextMenu.notebook;
                      const tabKey = makeNotebookTabKey(target.id);
                      const isPinned = pinnedScopeKeySet.has(tabKey);
                      setRowContextMenu(null);
                      if (isPinned) {
                        onUnpinScopeTab?.(tabKey);
                      } else {
                        onPinScopeTab(tabKey);
                      }
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pin className="w-3.5 h-3.5 opacity-75" />
                    <span>
                      {pinnedScopeKeySet.has(
                        makeNotebookTabKey(rowContextMenu.notebook.id),
                      )
                        ? "Unpin Tab"
                        : "Pin Tab"}
                    </span>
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
                          (mobileActionMenu.kind === "notebook" ? 225 : 150),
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
                  : mobileActionMenu.kind === "space"
                    ? mobileActionMenu.space.name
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
              ) : mobileActionMenu.kind === "space" ? (
                <>
                  {onPinScopeTab && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const target = mobileActionMenu.space;
                        const tabKey = makeSpaceTabKey(target.id);
                        const isPinned = pinnedScopeKeySet.has(tabKey);
                        setMobileActionMenu(null);
                        if (isPinned) {
                          onUnpinScopeTab?.(tabKey);
                        } else {
                          onPinScopeTab(tabKey);
                        }
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <Pin className="w-3.5 h-3.5 opacity-75" />
                      <span>
                        {pinnedScopeKeySet.has(
                          makeSpaceTabKey(mobileActionMenu.space.id),
                        )
                          ? "Unpin Tab"
                          : "Pin Tab"}
                      </span>
                    </button>
                  )}
                  {onEditSpace && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const target = mobileActionMenu.space;
                        setMobileActionMenu(null);
                        onEditSpace(target);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <Pencil className="w-3.5 h-3.5 opacity-75" />
                      <span>Edit Space</span>
                    </button>
                  )}
                  {onDeleteSpace && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const target = mobileActionMenu.space;
                        setMobileActionMenu(null);
                        onDeleteSpace(target);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--danger)" }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Space</span>
                    </button>
                  )}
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
                  {onRequestMoveNote && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const target = mobileActionMenu.note;
                        setMobileActionMenu(null);
                        onRequestMoveNote(target.id);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <FolderInput className="w-3.5 h-3.5 opacity-75" />
                      <span>Move to Notebook...</span>
                    </button>
                  )}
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
  const {
    scope,
    onCreateNote,
    onOpenTemplateModal,
    onOpenGlobalDisplay,
    onCreateNotebook,
  } = props;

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
          {onOpenGlobalDisplay && (
            <button
              type="button"
              onClick={onOpenGlobalDisplay}
              title="Global page display"
              aria-label="Global page display"
              className="h-8 w-8 rounded-lg border flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          )}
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
            {treeProps.onOpenGlobalDisplay && (
              <button
                type="button"
                onClick={treeProps.onOpenGlobalDisplay}
                title="Global page display"
                aria-label="Global page display"
                className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            )}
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
