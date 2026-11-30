import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerLeftUp,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  LayoutTemplate,
  Library,
  ListChecks,
  PanelLeftClose,
  Pencil,
  Pin,
  Plus,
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
  onSelectScope: (scope: NotesScope) => void;
  onOpenNote: (noteId: string, options?: { newTab?: boolean }) => void;
  onPinScopeTab?: (tabKey: string) => void;
  onCreateNote: (options: {
    notebookId?: string | null;
    parentId?: string | null;
  }) => void;
  onOpenTemplateModal?: () => void;
  onRenameNote?: (noteId: string, newTitle: string) => void;
  onDuplicateNote?: (note: Entry) => void;
  onTogglePinNote?: (note: Entry) => void;
  onDeleteNote?: (note: Entry) => void;
  onCreateNotebook: (parentId?: string | null) => void;
  onEditNotebook: (notebook: NoteNotebook) => void;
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

const NotesWorkspaceTreeBody: React.FC<
  NotesWorkspaceTreeProps & { variant: "sidebar" | "tab" }
> = ({
  variant,
  allNotes,
  archivedNotesCount,
  bookNotesCount,
  listNotesCount,
  notebooks,
  scope,
  isScopeActiveOnCanvas,
  activeCanvasNoteId,
  onSelectScope,
  onOpenNote,
  onPinScopeTab,
  onCreateNote,
  onOpenTemplateModal,
  onRenameNote,
  onDuplicateNote,
  onTogglePinNote,
  onDeleteNote,
  onCreateNotebook,
  onEditNotebook,
  onDeleteNotebook,
  onNestNotebookUnderParent,
  onNestNoteUnderParent,
  onMoveNoteToNotebook,
  onReorderNotebook,
}) => {
  const isTab = variant === "tab";
  const [sectionsCollapsed, setSectionsCollapsed] = useState<{
    smart: boolean;
    notebooks: boolean;
    unfiled: boolean;
  }>({ smart: false, notebooks: false, unfiled: false });

  const [expandedNodes, setExpandedNodes] =
    useState<Record<string, boolean>>(loadExpandedIds);
  const [dropHighlightKey, setDropHighlightKey] = useState<string | null>(null);
  const [draggingNoteHasParent, setDraggingNoteHasParent] = useState(false);
  const [draggingNotebookHasParent, setDraggingNotebookHasParent] =
    useState(false);
  const [nbDropTarget, setNbDropTarget] = useState<{
    id: string;
    mode: "before" | "after" | "nest";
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
  const [renamingNoteId, setRenamingNoteId] = useState<string | null>(null);
  const [renamingNoteTitle, setRenamingNoteTitle] = useState("");

  const dragNoteIdRef = useRef<string | null>(null);
  const dragNotebookIdRef = useRef<string | null>(null);
  const activeNoteRowRef = useRef<HTMLDivElement | null>(null);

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
  const childrenMap = useMemo(() => buildNoteChildrenMap(allNotes), [allNotes]);

  const commitNoteRename = (note: Entry) => {
    const trimmed = renamingNoteTitle.trim();
    if (trimmed !== (note.title || "") && onRenameNote) {
      onRenameNote(note.id, trimmed);
    }
    setRenamingNoteId(null);
    setRenamingNoteTitle("");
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

  // Auto-expand ancestor notes, sub-notebooks, and parent notebooks when activeCanvasNoteId changes
  useEffect(() => {
    if (!activeCanvasNoteId) return;
    const activeNote = noteMap.get(activeCanvasNoteId);
    if (!activeNote) return;

    const keysToExpand: string[] = [];
    const noteAncestors = getNoteAncestorChain(activeNote.id, noteMap);
    noteAncestors.forEach((anc) => keysToExpand.push(`note:${anc.id}`));

    if (activeNote.notebookId && notebookMap.has(activeNote.notebookId)) {
      const nbAncestors = getNotebookAncestorChain(
        activeNote.notebookId,
        notebookMap,
      );
      nbAncestors.forEach((nb) => keysToExpand.push(`nb:${nb.id}`));
      keysToExpand.push(`nb:${activeNote.notebookId}`);
    }

    if (keysToExpand.length > 0) {
      setExpandedKeysTrue(keysToExpand);
    }

    // Ensure section is visible
    if (activeNote.notebookId && notebookMap.has(activeNote.notebookId)) {
      setSectionsCollapsed((s) => (s.notebooks ? { ...s, notebooks: false } : s));
    } else if (!activeNote.bookLink) {
      setSectionsCollapsed((s) => (s.unfiled ? { ...s, unfiled: false } : s));
    }

    const timer = window.setTimeout(() => {
      activeNoteRowRef.current?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [activeCanvasNoteId, noteMap, notebookMap]);

  const unfiledNotes = useMemo(
    () =>
      allNotes.filter(
        (n) => (!n.notebookId || !notebookMap.has(n.notebookId)) && !n.bookLink,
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
    return map;
  }, [allNotes, notebooks, notebookMap, noteMap]);

  const unfiledRootPages = useMemo(() => {
    const byId = new Map(unfiledNotes.map((n) => [n.id, n]));
    return unfiledNotes.filter(
      (n) => !n.parentId || !byId.has(n.parentId) || n.parentId === n.id,
    );
  }, [unfiledNotes]);

  // Direct count per notebook (notes in that notebook + descendant sub-notebooks)
  const totalCountByNotebook = useMemo(() => {
    const direct = new Map<string, number>();
    for (const n of allNotes) {
      if (n.notebookId && notebookMap.has(n.notebookId)) {
        direct.set(n.notebookId, (direct.get(n.notebookId) || 0) + 1);
      }
    }
    const memoTotals = new Map<string, number>();
    const sumRecursive = (nbId: string, seen = new Set<string>()): number => {
      if (memoTotals.has(nbId)) return memoTotals.get(nbId)!;
      if (seen.has(nbId)) return 0;
      const nextSeen = new Set(seen);
      nextSeen.add(nbId);
      let total = direct.get(nbId) || 0;
      for (const child of notebookChildrenMap.get(nbId) || []) {
        total += sumRecursive(child.id, nextSeen);
      }
      memoTotals.set(nbId, total);
      return total;
    };
    notebooks.forEach((nb) => {
      sumRecursive(nb.id);
    });
    return memoTotals;
  }, [allNotes, notebooks, notebookMap, notebookChildrenMap]);

  const clearDragLocal = () => {
    dragNoteIdRef.current = null;
    dragNotebookIdRef.current = null;
    setDraggingNoteHasParent(false);
    setDraggingNotebookHasParent(false);
    setDropHighlightKey(null);
    setNbDropTarget(null);
  };

  const renderPageNode = (
    note: Entry,
    depth: number,
    visited = new Set<string>(),
  ): React.ReactNode => {
    if (visited.has(note.id)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(note.id);

    const children = childrenMap.get(note.id) || [];
    const hasChildren = children.length > 0;
    const isExpanded = Boolean(expandedNodes[`note:${note.id}`]);
    const isActiveOnCanvas = activeCanvasNoteId === note.id;
    const dropKey = `note:${note.id}`;
    const isDropHover = dropHighlightKey === dropKey;

    return (
      <div key={note.id} className="select-none">
        <div
          ref={isActiveOnCanvas ? activeNoteRowRef : undefined}
          draggable={!isTab}
          onDragStart={(e) => {
            e.stopPropagation();
            e.dataTransfer.setData("application/x-kanso-note-id", note.id);
            e.dataTransfer.effectAllowed = "move";
            dragNoteIdRef.current = note.id;
            setDraggingNoteHasParent(Boolean(note.parentId));
          }}
          onDragEnd={clearDragLocal}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes("application/x-kanso-note-id"))
              return;
            const draggedId = dragNoteIdRef.current;
            if (
              draggedId &&
              (draggedId === note.id ||
                wouldCreateParentCycle(draggedId, note.id, allNotes))
            ) {
              return;
            }
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = "move";
            setDropHighlightKey(dropKey);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setDropHighlightKey((prev) => (prev === dropKey ? null : prev));
            }
          }}
          onDrop={(e) => {
            if (!e.dataTransfer.types.includes("application/x-kanso-note-id"))
              return;
            const draggedId =
              e.dataTransfer.getData("application/x-kanso-note-id") ||
              dragNoteIdRef.current;
            clearDragLocal();
            if (!draggedId || draggedId === note.id) return;
            if (wouldCreateParentCycle(draggedId, note.id, allNotes)) return;
            e.preventDefault();
            e.stopPropagation();
            setExpandedKeysTrue([`note:${note.id}`]);
            onNestNoteUnderParent(draggedId, note.id);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setRowContextMenu({ kind: "page", note, x: e.clientX, y: e.clientY });
          }}
          style={{
            paddingLeft: `${(isTab ? 10 : 8) + depth * (isTab ? 16 : 14)}px`,
            backgroundColor: isDropHover
              ? "var(--accent-soft)"
              : isActiveOnCanvas
                ? "var(--accent-soft)"
                : "transparent",
            color: isActiveOnCanvas ? "var(--accent)" : "var(--text-secondary)",
          }}
          className={`group flex items-center gap-1.5 pr-1.5 ${
            isTab ? "py-1.5 rounded-lg text-[13px]" : "py-1 rounded-md text-xs"
          } transition-colors hover:bg-[var(--bg-surface-hover)] ${
            isDropHover ? "ring-1 ring-[var(--accent)]" : ""
          }`}
        >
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

          {renamingNoteId === note.id ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitNoteRename(note);
              }}
              onClick={(e) => e.stopPropagation()}
              className="flex-1 min-w-0 flex items-center gap-1.5 py-0.5"
            >
              <NotePageIcon
                icon={note.icon}
                className={`${isTab ? "w-4 h-4" : "w-3.5 h-3.5"} shrink-0 opacity-85`}
                style={{ color: "var(--accent)" }}
              />
              <input
                type="text"
                autoFocus
                value={renamingNoteTitle}
                onChange={(e) => setRenamingNoteTitle(e.target.value)}
                onBlur={() => commitNoteRename(note)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setRenamingNoteId(null);
                    setRenamingNoteTitle("");
                  }
                }}
                placeholder="Untitled Note"
                className="flex-1 min-w-0 px-1.5 py-0.5 rounded border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-input)",
                  borderColor: "var(--accent)",
                  color: "var(--text-primary)",
                }}
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                onOpenNote(note.id, { newTab: e.ctrlKey || e.metaKey });
              }}
              className="flex-1 min-w-0 flex items-center gap-2 text-left py-0.5 cursor-pointer"
              title={`${note.title || "Untitled Note"} · Ctrl+Click for background tab`}
            >
              <NotePageIcon
                icon={note.icon}
                className={`${isTab ? "w-4 h-4" : "w-3.5 h-3.5"} shrink-0 opacity-85`}
                style={{
                  color: isActiveOnCanvas
                    ? "var(--accent)"
                    : note.icon
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              />
              <span
                className={`truncate ${isActiveOnCanvas ? "font-semibold" : ""}`}
                style={{
                  color: isActiveOnCanvas
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
                }}
              >
                {note.title || "Untitled Note"}
              </span>
            </button>
          )}

          {isTab && renamingNoteId !== note.id && (
            <div className="flex items-center gap-0.5 shrink-0 opacity-75">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandedKeysTrue([`note:${note.id}`]);
                  onCreateNote({
                    notebookId: note.notebookId ?? null,
                    parentId: note.id,
                  });
                }}
                title={`Add sub-page inside ${note.title || "Untitled Note"}`}
                aria-label={`Add sub-page inside ${note.title || "Untitled Note"}`}
                className="w-7 h-7 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              {onRenameNote && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setRenamingNoteId(note.id);
                    setRenamingNoteTitle(note.title || "");
                  }}
                  title="Rename note"
                  aria-label={`Rename ${note.title || "Untitled Note"}`}
                  className="w-7 h-7 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
              {onDeleteNote && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteNote(note);
                  }}
                  title="Delete note"
                  aria-label={`Delete ${note.title || "Untitled Note"}`}
                  className="w-7 h-7 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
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

    const active =
      isScopeActiveOnCanvas &&
      scope.kind === "notebook" &&
      scope.notebookId === nb.id;
    const childNotebooks = notebookChildrenMap.get(nb.id) ?? [];
    const roots = rootPagesByNotebook.get(nb.id) ?? [];
    const hasBranch = childNotebooks.length > 0 || roots.length > 0;
    const totalCount = totalCountByNotebook.get(nb.id) || 0;
    const isNbExpanded = Boolean(expandedNodes[`nb:${nb.id}`]);
    const dropKey = `nb:${nb.id}`;
    const isDropHover = dropHighlightKey === dropKey;
    const targetInfo = nbDropTarget?.id === nb.id ? nbDropTarget : null;

    return (
      <div key={nb.id} className="space-y-0.5">
        <div
          draggable={!isTab}
          onDragStart={(e) => {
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
              return;
            }
            if (
              types.includes("application/x-kanso-notebook-id") &&
              dragNotebookIdRef.current &&
              dragNotebookIdRef.current !== nb.id &&
              !wouldCreateNotebookCycle(dragNotebookIdRef.current, nb.id, notebooks)
            ) {
              e.preventDefault();
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
              const mode: "before" | "after" | "nest" =
                ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "nest";
              setNbDropTarget({ id: nb.id, mode });
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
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
            e.preventDefault();
            e.stopPropagation();
            setRowContextMenu({
              kind: "notebook",
              notebook: nb,
              x: e.clientX,
              y: e.clientY,
            });
          }}
          className={`group relative flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] ${
            isTab
              ? "pr-2 py-1.5 rounded-lg text-[13px]"
              : "pr-1.5 py-1 rounded-md text-xs"
          } ${
            isDropHover || targetInfo?.mode === "nest"
              ? "ring-1 ring-[var(--accent)]"
              : ""
          }`}
          style={{
            paddingLeft: `${(isTab ? 8 : 6) + depth * (isTab ? 14 : 12)}px`,
            backgroundColor:
              active || isDropHover || targetInfo?.mode === "nest"
                ? "var(--accent-soft)"
                : "transparent",
            color:
              active || isDropHover || targetInfo?.mode === "nest"
                ? "var(--accent)"
                : "var(--text-secondary)",
            boxShadow:
              targetInfo && targetInfo.mode !== "nest"
                ? targetInfo.mode === "before"
                  ? "inset 0 2px 0 var(--accent)"
                  : "inset 0 -2px 0 var(--accent)"
                : undefined,
          }}
        >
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

          <button
            type="button"
            onClick={(e) => {
              if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                onPinScopeTab?.(makeNotebookTabKey(nb.id));
              } else {
                onSelectScope({ kind: "notebook", notebookId: nb.id });
              }
            }}
            className="flex-1 min-w-0 flex items-center gap-2 text-left py-0.5 cursor-pointer"
            title={`${nb.name} · Ctrl+Click to pin tab`}
          >
            <DynamicIcon
              name={nb.icon || "BookOpen"}
              className={isTab ? "w-4 h-4 shrink-0" : "w-3.5 h-3.5 shrink-0"}
            />
            <span
              className={`truncate ${active ? "font-semibold" : "font-medium"}`}
              style={{
                color: active ? "var(--text-primary)" : "var(--text-secondary)",
              }}
            >
              {nb.name}
            </span>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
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
                  className="opacity-70 hover:opacity-100 w-7 h-7 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCreateNotebook(nb.id);
                  }}
                  title={`New sub-notebook inside ${nb.name}`}
                  aria-label={`New sub-notebook inside ${nb.name}`}
                  className="opacity-70 hover:opacity-100 w-7 h-7 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditNotebook(nb);
                  }}
                  title="Edit notebook"
                  aria-label={`Edit ${nb.name}`}
                  className="opacity-70 hover:opacity-100 w-7 h-7 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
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
                  className="opacity-70 hover:opacity-100 w-7 h-7 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <span
              className="font-mono tabular-nums text-[11px] w-5 text-right"
              style={{ color: "var(--text-muted)" }}
            >
              {totalCount}
            </span>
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

  return (
    <div
      className={`flex-1 min-h-0 overflow-y-auto ${
        isTab ? "px-3.5 py-4 space-y-5" : "px-2 py-3 space-y-4"
      }`}
    >
      {/* Smart Views */}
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

        {!sectionsCollapsed.smart && (
          <div className={isTab ? "space-y-1" : "space-y-0.5"}>
            {(
              [
                {
                  kind: "all" as const,
                  label: "All Notes",
                  count: allNotes.length,
                  icon: BookOpen,
                },
                {
                  kind: "book_notes" as const,
                  label: "Book Notes",
                  count: bookNotesCount,
                  icon: Library,
                },
                {
                  kind: "list_notes" as const,
                  label: "From Lists",
                  count: listNotesCount,
                  icon: ListChecks,
                },
                {
                  kind: "unfiled" as const,
                  label: "Unfiled",
                  count: unfiledNotes.length,
                  icon: FolderOpen,
                  isDropUnfiled: true,
                },
                {
                  kind: "archive" as const,
                  label: "Archive",
                  count: archivedNotesCount,
                  icon: Archive,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = isScopeActiveOnCanvas && scope.kind === item.kind;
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
                      onSelectScope({ kind: item.kind });
                    }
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
                    if (!e.dataTransfer.types.includes("application/x-kanso-note-id"))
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
                    if (!e.dataTransfer.types.includes("application/x-kanso-note-id"))
                      return;
                    const noteId =
                      e.dataTransfer.getData("application/x-kanso-note-id") ||
                      dragNoteIdRef.current;
                    clearDragLocal();
                    if (!noteId) return;
                    e.preventDefault();
                    onMoveNoteToNotebook(noteId, null, { clearParent: true });
                  }}
                  title={`${item.label} · Ctrl+Click to pin tab`}
                  className={`w-full flex items-center justify-between gap-2 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] ${
                    isTab
                      ? "px-3 py-2 rounded-lg text-[13px]"
                      : "px-2 py-1.5 rounded-md text-xs"
                  } ${isUnfiledHover ? "ring-1 ring-[var(--accent)]" : ""}`}
                  style={{
                    backgroundColor:
                      active || isUnfiledHover
                        ? "var(--accent-soft)"
                        : "transparent",
                    color:
                      active || isUnfiledHover
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={
                        isTab ? "w-4 h-4 shrink-0" : "w-3.5 h-3.5 shrink-0"
                      }
                    />
                    <span
                      className={`truncate ${active ? "font-semibold" : "font-medium"}`}
                    >
                      {item.label}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80 shrink-0">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Notebooks + Nested Sub-notebooks + Nested Pages */}
      <div className="space-y-1.5">
        <div
          onDragOver={(e) => {
            if (
              !e.dataTransfer.types.includes("application/x-kanso-notebook-id")
            ) {
              return;
            }
            if (!draggingNotebookHasParent) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            setDropHighlightKey("nb:root");
          }}
          onDragLeave={() => {
            setDropHighlightKey((prev) => (prev === "nb:root" ? null : prev));
          }}
          onDrop={(e) => {
            if (
              !e.dataTransfer.types.includes("application/x-kanso-notebook-id")
            ) {
              return;
            }
            const draggedNbId =
              e.dataTransfer.getData("application/x-kanso-notebook-id") ||
              dragNotebookIdRef.current;
            clearDragLocal();
            if (!draggedNbId) return;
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
              setSectionsCollapsed((s) => ({ ...s, notebooks: !s.notebooks }))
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

        {!sectionsCollapsed.notebooks && (
          <div className={isTab ? "space-y-1" : "space-y-0.5"}>
            {rootNotebooks.map((nb) => renderNotebookNode(nb, 0))}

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

      {/* Drag Sub-page Out to Top-Level Drop Rail */}
      {draggingNoteHasParent && (
        <div
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes("application/x-kanso-note-id"))
              return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            setDropHighlightKey("note:detach");
          }}
          onDragLeave={() => {
            setDropHighlightKey((prev) =>
              prev === "note:detach" ? null : prev,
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
            onNestNoteUnderParent(noteId, null);
          }}
          className={`px-2.5 py-2 rounded-lg border border-dashed text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
            dropHighlightKey === "note:detach"
              ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]"
              : "border-[var(--border-strong)] text-[var(--text-muted)]"
          }`}
        >
          <CornerLeftUp className="w-3.5 h-3.5 shrink-0" />
          <span>Move out of parent page</span>
        </div>
      )}

      {/* Unfiled Pages Tree */}
      {(unfiledRootPages.length > 0 || draggingNoteHasParent) && (
        <div className="space-y-1.5">
          <div
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes("application/x-kanso-note-id"))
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
              if (!e.dataTransfer.types.includes("application/x-kanso-note-id"))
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
                setSectionsCollapsed((s) => ({ ...s, unfiled: !s.unfiled }))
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
              <span>Unfiled Pages</span>
              {sectionsCollapsed.unfiled ? (
                <ChevronRight className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {!sectionsCollapsed.unfiled && unfiledRootPages.length > 0 && (
            <div className="space-y-0.5">
              {unfiledRootPages.map((n) => renderPageNode(n, 0))}
            </div>
          )}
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
              onClick={onOpenTemplateModal}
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
                onClick={treeProps.onOpenTemplateModal}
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
