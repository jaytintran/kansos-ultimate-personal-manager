import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BookOpen,
  CornerDownLeft,
  FolderOpen,
  Library,
  ListChecks,
  Search,
  X,
} from "lucide-react";
import { getNotebookAncestorChain } from "../../lib/noteGraphUtils";
import type { Entry, NoteNotebook } from "../../types";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import type { NotesScope } from "./NotesLeftSidebar";

interface QuickSwitcherItem {
  id: string;
  kind: "smart" | "notebook" | "note";
  title: string;
  subtitle?: string;
  scope?: NotesScope;
  noteId?: string;
  notebookIcon?: string;
  noteIcon?: string;
  smartIcon?: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}

interface NotesQuickSwitcherModalProps {
  open: boolean;
  onClose: () => void;
  allNotes: Entry[];
  archivedCount: number;
  bookNotesCount: number;
  listNotesCount: number;
  unfiledCount: number;
  notebooks: NoteNotebook[];
  onSelectScope: (scope: NotesScope) => void;
  onOpenNote: (noteId: string, options?: { newTab?: boolean }) => void;
}

export const NotesQuickSwitcherModal: React.FC<NotesQuickSwitcherModalProps> = ({
  open,
  onClose,
  allNotes,
  archivedCount,
  bookNotesCount,
  listNotesCount,
  unfiledCount,
  notebooks,
  onSelectScope,
  onOpenNote,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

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
    const id = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(id);
  }, [open]);

  const allItems = useMemo<QuickSwitcherItem[]>(() => {
    const smartItems: QuickSwitcherItem[] = [
      {
        id: "smart:all",
        kind: "smart",
        title: "All Notes",
        subtitle: `${allNotes.length} notes`,
        scope: { kind: "all" },
        smartIcon: BookOpen,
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
      return {
        id: `note:${note.id}`,
        kind: "note",
        title: note.title || "Untitled Note",
        subtitle: parts.length > 0 ? parts.join(" / ") : "Unfiled",
        noteId: note.id,
        noteIcon: note.icon,
      };
    });

    return [...notebookItems, ...smartItems, ...noteItems];
  }, [
    allNotes,
    archivedCount,
    bookNotesCount,
    listNotesCount,
    unfiledCount,
    notebooks,
    notebookMap,
    noteMap,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allItems.slice(0, 30);
    }
    return allItems
      .filter((item) => {
        const hay = `${item.title} ${item.subtitle || ""}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 40);
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-qs-idx="${selectedIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex, open]);

  if (!open) return null;

  const activateItem = (item: QuickSwitcherItem, newTab = false) => {
    onClose();
    if (item.kind === "note" && item.noteId) {
      onOpenNote(item.noteId, { newTab });
    } else if (item.scope) {
      onSelectScope(item.scope);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Switcher"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className="relative z-10 w-full max-w-lg rounded-2xl border overflow-hidden"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Search Input */}
        <div
          className="px-3.5 h-12 flex items-center gap-2.5 border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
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
            placeholder="Jump to note, notebook, sub-notebook, or view..."
            className="flex-1 min-w-0 bg-transparent text-sm outline-none"
            style={{ color: "var(--text-primary)" }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick switcher"
            className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[55vh] overflow-y-auto p-1.5 space-y-0.5">
          {filteredItems.length === 0 ? (
            <div
              className="py-10 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No matching notes or notebooks
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const SmartIcon = item.smartIcon;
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
                      style={{
                        color: isSelected
                          ? "var(--text-primary)"
                          : "var(--text-primary)",
                      }}
                    >
                      {item.title}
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

        {/* Footer Hint */}
        <div
          className="px-3.5 py-2 border-t flex items-center justify-between text-[11px]"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <span>Up/Down to navigate · Enter to open</span>
          <span>Ctrl+Enter opens note in new tab</span>
        </div>
      </div>
    </div>
  );
};
