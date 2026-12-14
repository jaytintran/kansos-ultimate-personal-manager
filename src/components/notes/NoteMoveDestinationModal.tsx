import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CornerLeftUp,
  FileText,
  FolderInput,
  FolderPlus,
  Inbox,
  Plus,
  Search,
  X,
} from "lucide-react";
import type { Entry, NoteNotebook } from "../../types";
import {
  buildNotebookChildrenMap,
  getNoteAncestorChain,
  getNotebookAncestorChain,
  getNoteDescendantIds,
} from "../../lib/noteGraphUtils";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";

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

type MoveDestinationTab = "notebooks" | "pages";

export interface NoteMoveDestinationModalProps {
  open: boolean;
  noteIds: string[];
  notes: Entry[];
  notebooks: NoteNotebook[];
  onClose: () => void;
  onMoveToNotebook: (noteIds: string[], targetNotebookId: string | null) => void;
  onMoveToParentPage: (noteIds: string[], targetParentId: string | null) => void;
  onCreateNotebook: (
    name: string,
    icon?: string,
    parentId?: string | null,
  ) => NoteNotebook;
}

export const NoteMoveDestinationModal: React.FC<NoteMoveDestinationModalProps> = ({
  open,
  noteIds,
  notes,
  notebooks,
  onClose,
  onMoveToNotebook,
  onMoveToParentPage,
  onCreateNotebook,
}) => {
  const [activeTab, setActiveTab] = useState<MoveDestinationTab>("notebooks");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("BookOpen");
  const [newParentId, setNewParentId] = useState<string | null>(null);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const newNameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setActiveTab("notebooks");
      setQuery("");
      setCreating(false);
      setNewName("");
      setNewIcon("BookOpen");
      setNewParentId(null);
      setIconPickerOpen(false);
      return;
    }
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!creating) return;
    const timer = window.setTimeout(() => {
      newNameInputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(timer);
  }, [creating]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (iconPickerOpen) {
          setIconPickerOpen(false);
        } else if (creating) {
          setCreating(false);
          setNewName("");
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [open, iconPickerOpen, creating, onClose]);

  const noteMap = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const notebookMap = useMemo(
    () => new Map(notebooks.map((nb) => [nb.id, nb])),
    [notebooks],
  );
  const notebookChildrenMap = useMemo(
    () => buildNotebookChildrenMap(notebooks),
    [notebooks],
  );

  const targetNotes = useMemo(
    () => noteIds.map((id) => noteMap.get(id)).filter((n): n is Entry => Boolean(n)),
    [noteIds, noteMap],
  );

  const excludedParentTargetIds = useMemo(() => {
    const blocked = new Set<string>(noteIds);
    for (const id of noteIds) {
      for (const descId of getNoteDescendantIds(id, notes)) {
        blocked.add(descId);
      }
    }
    return blocked;
  }, [noteIds, notes]);

  const subPageMoveCount = useMemo(() => {
    if (targetNotes.length === 0) return 0;
    const sourceSet = new Set(targetNotes.map((n) => n.id));
    const extraDescendants = new Set<string>();
    for (const note of targetNotes) {
      const desc = getNoteDescendantIds(note.id, notes);
      for (const did of desc) {
        if (!sourceSet.has(did)) {
          extraDescendants.add(did);
        }
      }
    }
    return extraDescendants.size;
  }, [targetNotes, notes]);

  const currentSharedNotebookId = useMemo((): string | null | undefined => {
    if (targetNotes.length === 0) return undefined;
    const first = targetNotes[0].notebookId ?? null;
    for (let i = 1; i < targetNotes.length; i += 1) {
      if ((targetNotes[i].notebookId ?? null) !== first) {
        return undefined;
      }
    }
    return first;
  }, [targetNotes]);

  const currentSharedParentId = useMemo((): string | null | undefined => {
    if (targetNotes.length === 0) return undefined;
    const first = targetNotes[0].parentId ?? null;
    for (let i = 1; i < targetNotes.length; i += 1) {
      if ((targetNotes[i].parentId ?? null) !== first) {
        return undefined;
      }
    }
    return first;
  }, [targetNotes]);

  const hasAnyParent = useMemo(
    () => targetNotes.some((n) => Boolean(n.parentId)),
    [targetNotes],
  );

  const { unfiledCount, notebookNoteCounts } = useMemo(() => {
    let unfiled = 0;
    const counts = new Map<string, number>();
    for (const note of notes) {
      if (note.notebookId && notebookMap.has(note.notebookId)) {
        counts.set(note.notebookId, (counts.get(note.notebookId) ?? 0) + 1);
      } else {
        unfiled += 1;
      }
    }
    return { unfiledCount: unfiled, notebookNoteCounts: counts };
  }, [notes, notebookMap]);

  const orderedNotebooks = useMemo(() => {
    const out: Array<{
      nb: NoteNotebook;
      depth: number;
      pathLabel: string;
    }> = [];
    const visit = (nb: NoteNotebook, depth: number, seen: Set<string>) => {
      if (seen.has(nb.id)) return;
      const nextSeen = new Set(seen);
      nextSeen.add(nb.id);
      const ancestors = getNotebookAncestorChain(nb.id, notebookMap);
      out.push({
        nb,
        depth,
        pathLabel: ancestors.map((a) => a.name).join(" / "),
      });
      const children = notebookChildrenMap.get(nb.id) ?? [];
      for (const child of children) {
        visit(child, depth + 1, nextSeen);
      }
    };
    const roots = notebookChildrenMap.get("__root__") ?? [];
    for (const root of roots) {
      visit(root, 0, new Set());
    }
    return out;
  }, [notebookChildrenMap, notebookMap]);

  const trimmedQuery = query.trim().toLowerCase();

  const filteredNotebooks = useMemo(() => {
    if (!trimmedQuery) return orderedNotebooks;
    return orderedNotebooks.filter(
      ({ nb, pathLabel }) =>
        nb.name.toLowerCase().includes(trimmedQuery) ||
        pathLabel.toLowerCase().includes(trimmedQuery),
    );
  }, [orderedNotebooks, trimmedQuery]);

  const candidateParentPages = useMemo(() => {
    return notes
      .filter((n) => !n.archived && !excludedParentTargetIds.has(n.id))
      .map((n) => {
        const nb = n.notebookId ? notebookMap.get(n.notebookId) : null;
        const nbPath = nb
          ? getNotebookAncestorChain(nb.id, notebookMap)
              .map((a) => a.name)
              .join(" / ")
          : "Unfiled";
        const parentChain = n.parentId
          ? getNoteAncestorChain(n.parentId, noteMap)
              .map((p) => p.title?.trim() || "Untitled Note")
              .join(" / ")
          : "";
        return {
          note: n,
          title: n.title?.trim() || "Untitled Note",
          notebookPath: nbPath,
          parentChain,
          depth: parentChain ? parentChain.split(" / ").length : 0,
        };
      })
      .filter((item) => {
        if (!trimmedQuery) return true;
        return (
          item.title.toLowerCase().includes(trimmedQuery) ||
          item.notebookPath.toLowerCase().includes(trimmedQuery) ||
          item.parentChain.toLowerCase().includes(trimmedQuery)
        );
      })
      .sort((a, b) => {
        const sameNbA =
          currentSharedNotebookId !== undefined &&
          (a.note.notebookId ?? null) === currentSharedNotebookId
            ? 0
            : 1;
        const sameNbB =
          currentSharedNotebookId !== undefined &&
          (b.note.notebookId ?? null) === currentSharedNotebookId
            ? 0
            : 1;
        if (sameNbA !== sameNbB) return sameNbA - sameNbB;
        const timeA = new Date(a.note.updatedAt || a.note.createdAt).getTime();
        const timeB = new Date(b.note.updatedAt || b.note.createdAt).getTime();
        return timeB - timeA;
      });
  }, [notes, excludedParentTargetIds, notebookMap, noteMap, trimmedQuery, currentSharedNotebookId]);

  const showUnfiled =
    !trimmedQuery ||
    "unfiled".includes(trimmedQuery) ||
    "no notebook".includes(trimmedQuery);

  const showTopLevelUnnest =
    hasAnyParent &&
    (!trimmedQuery ||
      "top-level".includes(trimmedQuery) ||
      "top level".includes(trimmedQuery) ||
      "un-nest".includes(trimmedQuery) ||
      "unnest".includes(trimmedQuery));

  if (!open || noteIds.length === 0) return null;

  const isSingle = targetNotes.length === 1;
  const headingTitle = isSingle
    ? "Move to…"
    : `Move ${targetNotes.length} Notes to…`;
  const subjectLabel = isSingle
    ? targetNotes[0].title || "Untitled Note"
    : `${targetNotes.length} selected notes`;
  const currentNotebookLabel =
    currentSharedNotebookId === undefined
      ? "Multiple notebooks"
      : currentSharedNotebookId === null
        ? "Unfiled"
        : notebookMap.get(currentSharedNotebookId)?.name ?? "Unfiled";
  const currentParentLabel =
    currentSharedParentId && noteMap.get(currentSharedParentId)
      ? noteMap.get(currentSharedParentId)?.title?.trim() || "Untitled Note"
      : null;

  const handleSelectNotebookDestination = (targetNbId: string | null) => {
    onMoveToNotebook(noteIds, targetNbId);
    onClose();
  };

  const handleSelectParentDestination = (targetParentId: string | null) => {
    onMoveToParentPage(noteIds, targetParentId);
    onClose();
  };

  const handleStartCreate = (parentId: string | null = null) => {
    setNewParentId(parentId);
    setNewName(query.trim());
    setNewIcon("BookOpen");
    setIconPickerOpen(false);
    setCreating(true);
  };

  const handleSubmitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const created = onCreateNotebook(trimmed, newIcon, newParentId);
    onMoveToNotebook(noteIds, created.id);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={headingTitle}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[86dvh] rounded-t-2xl sm:rounded-2xl border flex flex-col overflow-hidden pb-safe sm:pb-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Mobile grab indicator */}
        <div className="pt-2.5 pb-1 flex justify-center sm:hidden shrink-0">
          <div className="w-10 h-1 rounded-full bg-[var(--border-strong)]" />
        </div>

        {/* Modal Header */}
        <div
          className="px-4 py-3 border-b flex items-start justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0 flex items-start gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <FolderInput className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                className="font-display text-sm font-semibold leading-tight"
                style={{ color: "var(--text-primary)" }}
              >
                {headingTitle}
              </h2>
              <p
                className="text-xs truncate mt-0.5"
                style={{ color: "var(--text-secondary)" }}
              >
                {subjectLabel}
                <span aria-hidden="true"> · </span>
                <span style={{ color: "var(--text-muted)" }}>
                  {currentNotebookLabel}
                  {currentParentLabel ? ` / ${currentParentLabel}` : ""}
                </span>
              </p>
              {subPageMoveCount > 0 && (
                <p
                  className="text-[11px] mt-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  {subPageMoveCount}{" "}
                  {subPageMoveCount === 1 ? "sub-page" : "sub-pages"} will move
                  together
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close move modal"
            className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Destination Kind Tabs + Search Input */}
        <div
          className="px-3.5 py-2.5 border-b space-y-2.5 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="p-0.5 rounded-lg border grid grid-cols-2 gap-1"
            role="tablist"
            aria-label="Move destination type"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "notebooks"}
              onClick={() => {
                setActiveTab("notebooks");
                searchInputRef.current?.focus();
              }}
              className="h-7 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer"
              style={
                activeTab === "notebooks"
                  ? {
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }
                  : { color: "var(--text-secondary)" }
              }
            >
              Notebooks
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "pages"}
              onClick={() => {
                setActiveTab("pages");
                setCreating(false);
                searchInputRef.current?.focus();
              }}
              className="h-7 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer"
              style={
                activeTab === "pages"
                  ? {
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }
                  : { color: "var(--text-secondary)" }
              }
            >
              Parent Page
            </button>
          </div>

          <div
            className="h-9 px-3 rounded-lg border flex items-center gap-2"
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
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                activeTab === "notebooks"
                  ? "Search notebooks..."
                  : "Search parent pages..."
              }
              aria-label={
                activeTab === "notebooks"
                  ? "Search destination notebooks"
                  : "Search destination parent pages"
              }
              className="flex-1 min-w-0 bg-transparent text-xs outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Destination List */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 space-y-0.5">
          {activeTab === "notebooks" ? (
            <>
              {showUnfiled && (
                <button
                  type="button"
                  onClick={() => handleSelectNotebookDestination(null)}
                  className="w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    color:
                      currentSharedNotebookId === null
                        ? "var(--accent)"
                        : "var(--text-primary)",
                  }}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Inbox
                      className="w-4 h-4 shrink-0"
                      style={{
                        color:
                          currentSharedNotebookId === null
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                      }}
                    />
                    <span className="text-xs font-medium truncate">
                      Unfiled (No notebook)
                    </span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {currentSharedNotebookId === null && (
                      <Check
                        className="w-3.5 h-3.5"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                    <span
                      className="text-[11px] font-mono tabular-nums min-w-[18px] text-right"
                      style={{
                        color:
                          currentSharedNotebookId === null
                            ? "var(--accent)"
                            : "var(--text-muted)",
                      }}
                    >
                      {unfiledCount}
                    </span>
                  </span>
                </button>
              )}

              {showUnfiled && filteredNotebooks.length > 0 && (
                <div
                  className="my-1.5 border-t mx-1"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              )}

              {filteredNotebooks.length === 0 ? (
                <div className="py-6 px-4 text-center space-y-2">
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {notebooks.length === 0
                      ? "No notebooks yet."
                      : `No notebooks matching "${query.trim()}".`}
                  </p>
                  {!creating && (
                    <button
                      type="button"
                      onClick={() => handleStartCreate(null)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {query.trim()
                          ? `Create "${query.trim()}" and move`
                          : "Create new notebook"}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                filteredNotebooks.map(({ nb, depth, pathLabel }) => {
                  const isCurrent = currentSharedNotebookId === nb.id;
                  const indentPx = trimmedQuery ? 0 : Math.min(depth, 5) * 16;
                  const count = notebookNoteCounts.get(nb.id) ?? 0;

                  return (
                    <div
                      key={nb.id}
                      className="group flex items-center gap-1 rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)]"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectNotebookDestination(nb.id)}
                        style={{
                          paddingLeft: `${10 + indentPx}px`,
                          color: isCurrent
                            ? "var(--accent)"
                            : "var(--text-primary)",
                        }}
                        className="flex-1 min-w-0 min-h-[40px] sm:min-h-[34px] pr-2 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0 flex-1">
                          <DynamicIcon
                            name={resolveNotebookIconName(nb.icon)}
                            className="w-4 h-4 shrink-0"
                            style={{
                              color: isCurrent
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-medium">
                              {nb.name}
                            </span>
                            {trimmedQuery && pathLabel && (
                              <span
                                className="block truncate text-[10.5px]"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {pathLabel}
                              </span>
                            )}
                          </span>
                        </span>

                        <span className="flex items-center gap-2 shrink-0">
                          {isCurrent && (
                            <Check
                              className="w-3.5 h-3.5"
                              style={{ color: "var(--accent)" }}
                            />
                          )}
                          <span
                            className="text-[11px] font-mono tabular-nums min-w-[18px] text-right"
                            style={{
                              color: isCurrent
                                ? "var(--accent)"
                                : "var(--text-muted)",
                            }}
                          >
                            {count}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartCreate(nb.id);
                        }}
                        title={`Create sub-notebook inside ${nb.name} & move`}
                        aria-label={`Create sub-notebook inside ${nb.name}`}
                        className="mr-1.5 h-7 w-7 rounded-md flex items-center justify-center opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity hover:bg-[var(--bg-surface)] cursor-pointer shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </>
          ) : (
            <>
              {showTopLevelUnnest && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSelectParentDestination(null)}
                    className="w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <CornerLeftUp
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <span className="text-xs font-medium truncate">
                        Top-level (Un-nest from parent)
                      </span>
                    </span>
                  </button>
                  {candidateParentPages.length > 0 && (
                    <div
                      className="my-1.5 border-t mx-1"
                      style={{ borderColor: "var(--border-subtle)" }}
                    />
                  )}
                </>
              )}

              {candidateParentPages.length === 0 ? (
                <div className="py-6 px-4 text-center">
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {trimmedQuery
                      ? `No pages matching "${query.trim()}".`
                      : "No eligible parent pages available."}
                  </p>
                </div>
              ) : (
                candidateParentPages.map((item) => {
                  const isCurrent = currentSharedParentId === item.note.id;
                  return (
                    <button
                      key={item.note.id}
                      type="button"
                      onClick={() => handleSelectParentDestination(item.note.id)}
                      className="w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        color: isCurrent
                          ? "var(--accent)"
                          : "var(--text-primary)",
                      }}
                    >
                      <span className="flex items-center gap-2.5 min-w-0 flex-1">
                        {item.note.icon ? (
                          <NotePageIcon
                            icon={item.note.icon}
                            className="w-4 h-4 shrink-0"
                          />
                        ) : (
                          <FileText
                            className="w-4 h-4 shrink-0"
                            style={{
                              color: isCurrent
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium">
                            {item.title}
                          </span>
                          <span
                            className="block truncate text-[10.5px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {item.notebookPath}
                            {item.parentChain ? ` · in ${item.parentChain}` : ""}
                          </span>
                        </span>
                      </span>

                      {isCurrent && (
                        <Check
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      )}
                    </button>
                  );
                })
              )}
            </>
          )}
        </div>

        {/* Footer: Inline Create Notebook (Notebooks tab) or Nest Hint (Parent Page tab) */}
        <div
          className="p-3 border-t shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          {activeTab === "pages" ? (
            <p
              className="text-[11px] leading-snug text-center"
              style={{ color: "var(--text-muted)" }}
            >
              Nesting inside a page in another notebook moves the note and its
              sub-pages to that notebook.
            </p>
          ) : creating ? (
            <form onSubmit={handleSubmitCreate} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {newParentId
                    ? `New sub-notebook in ${notebookMap.get(newParentId)?.name ?? "Notebook"}`
                    : "New Notebook"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    setNewName("");
                  }}
                  className="text-[11px] hover:underline cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  Cancel
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setIconPickerOpen((v) => !v)}
                    title="Choose notebook icon"
                    aria-label="Choose notebook icon"
                    className="h-9 w-9 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-input)",
                      borderColor: "var(--border-strong)",
                      color: "var(--accent)",
                    }}
                  >
                    <DynamicIcon name={newIcon} className="w-4 h-4" />
                  </button>
                  <IconPickerPopover
                    open={iconPickerOpen}
                    onClose={() => setIconPickerOpen(false)}
                    value={newIcon}
                    onChange={setNewIcon}
                    title="Notebook Icon"
                    align="left"
                  />
                </div>

                <input
                  ref={newNameInputRef}
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Notebook name..."
                  className="flex-1 min-w-0 h-9 px-3 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-input)",
                    borderColor: "var(--border-strong)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={newParentId ?? ""}
                  onChange={(e) => setNewParentId(e.target.value || null)}
                  aria-label="Parent notebook"
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-input)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <option value="">Top-level notebook</option>
                  {orderedNotebooks.map(({ nb, pathLabel }) => (
                    <option key={nb.id} value={nb.id}>
                      In {pathLabel ? `${pathLabel} / ${nb.name}` : nb.name}
                    </option>
                  ))}
                </select>

                <button
                  type="submit"
                  disabled={!newName.trim()}
                  className="h-8 px-3.5 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0 whitespace-nowrap"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Create &amp; Move
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => handleStartCreate(null)}
              className="w-full min-h-[38px] sm:min-h-[34px] px-3 rounded-lg border flex items-center justify-center gap-2 text-xs font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <FolderPlus
                className="w-3.5 h-3.5"
                style={{ color: "var(--accent)" }}
              />
              <span>New Notebook or Sub-notebook</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
