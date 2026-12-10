import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  FileText,
  Folder,
  Plus,
  Search,
  X,
} from "lucide-react";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { flattenListTree } from "../../lib/listTree";
import {
  buildNotebookChildrenMap,
  getNotebookAncestorChain,
} from "../../lib/noteGraphUtils";
import type { Entry, ListCollection, NoteNotebook } from "../../types";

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

interface NotebookPropertyPickerProps {
  notebooks: NoteNotebook[];
  selectedNotebookId: string | null;
  emptyLabel?: string;
  onSelectNotebook: (notebookId: string | null) => void;
}

export const NotebookPropertyPicker: React.FC<NotebookPropertyPickerProps> = ({
  notebooks,
  selectedNotebookId,
  emptyLabel = "No notebook",
  onSelectNotebook,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pickerOpen) {
      setQuery("");
      return;
    }
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [pickerOpen]);

  const notebookMap = useMemo(
    () => new Map(notebooks.map((nb) => [nb.id, nb])),
    [notebooks],
  );
  const notebookChildrenMap = useMemo(
    () => buildNotebookChildrenMap(notebooks),
    [notebooks],
  );

  const selectedNotebook = selectedNotebookId
    ? notebookMap.get(selectedNotebookId) ?? null
    : null;

  const selectedPathLabel = useMemo(() => {
    if (!selectedNotebook) return null;
    const ancestors = getNotebookAncestorChain(
      selectedNotebook.id,
      notebookMap,
    );
    if (ancestors.length === 0) return selectedNotebook.name;
    return `${ancestors.map((a) => a.name).join(" / ")} / ${selectedNotebook.name}`;
  }, [selectedNotebook, notebookMap]);

  const orderedItems = useMemo(() => {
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

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orderedItems;
    return orderedItems.filter(
      ({ nb, pathLabel }) =>
        nb.name.toLowerCase().includes(q) ||
        pathLabel.toLowerCase().includes(q),
    );
  }, [orderedItems, query]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setPickerOpen((v) => !v)}
        aria-expanded={pickerOpen}
        aria-haspopup="listbox"
        className="w-full flex items-center justify-between gap-2 rounded-md px-2 py-1 -mx-1 text-xs font-medium text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
        style={{
          color: selectedNotebook ? "var(--text-primary)" : "var(--text-muted)",
        }}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selectedNotebook ? (
            <>
              <DynamicIcon
                name={resolveNotebookIconName(selectedNotebook.icon)}
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span className="truncate">{selectedPathLabel}</span>
            </>
          ) : (
            <span className="truncate">{emptyLabel}</span>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform ${
            pickerOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {pickerOpen && (
        <div
          role="listbox"
          aria-label="Select a notebook"
          className="mt-1 rounded-xl border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div
            className="px-2.5 py-2 border-b flex items-center gap-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Search
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search notebooks..."
              autoFocus
              className="flex-1 min-w-0 bg-transparent text-xs outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Clear notebook search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="max-h-60 overflow-y-auto overscroll-contain p-1.5 space-y-0.5">
            {selectedNotebook && !query.trim() && (
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => {
                  onSelectNotebook(null);
                  setPickerOpen(false);
                }}
                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <BookOpen className="w-3.5 h-3.5 shrink-0 opacity-60" />
                  <span>{emptyLabel}</span>
                </span>
              </button>
            )}

            {filteredItems.length === 0 ? (
              <div
                className="py-5 px-3 text-center text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                {notebooks.length === 0
                  ? "No notebooks created yet."
                  : "No matching notebooks."}
              </div>
            ) : (
              filteredItems.map(({ nb, depth, pathLabel }) => {
                const isSelected = nb.id === selectedNotebookId;
                const indentPx = query.trim() ? 0 : depth * 12;
                return (
                  <button
                    key={nb.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelectNotebook(nb.id);
                      setPickerOpen(false);
                    }}
                    style={{
                      paddingLeft: `${8 + indentPx}px`,
                      backgroundColor: isSelected
                        ? "var(--accent-soft)"
                        : "transparent",
                    }}
                    className="w-full flex items-center justify-between gap-2 pr-2 py-1.5 rounded-lg text-xs text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0 flex-1">
                      <DynamicIcon
                        name={resolveNotebookIconName(nb.icon)}
                        className="w-3.5 h-3.5 shrink-0"
                        style={{
                          color: isSelected
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className="block truncate font-medium"
                          style={{
                            color: isSelected
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          {nb.name}
                        </span>
                        {query.trim() && pathLabel && (
                          <span
                            className="block truncate text-[10.5px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {pathLabel}
                          </span>
                        )}
                      </span>
                    </span>
                    {isSelected && (
                      <Check
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface ParentPagePropertyPickerProps {
  candidateNotes: Entry[];
  notebooks: NoteNotebook[];
  currentNotebookId: string | null;
  selectedParentId: string | null;
  emptyLabel?: string;
  onSelectParent: (parentNote: Entry | null) => void;
}

export const ParentPagePropertyPicker: React.FC<
  ParentPagePropertyPickerProps
> = ({
  candidateNotes,
  notebooks,
  currentNotebookId,
  selectedParentId,
  emptyLabel = "Top-level page",
  onSelectParent,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pickerOpen) {
      setQuery("");
      return;
    }
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [pickerOpen]);

  const notebookMap = useMemo(
    () => new Map(notebooks.map((nb) => [nb.id, nb])),
    [notebooks],
  );
  const noteMap = useMemo(
    () => new Map(candidateNotes.map((n) => [n.id, n])),
    [candidateNotes],
  );

  const selectedParent = selectedParentId
    ? noteMap.get(selectedParentId) ?? null
    : null;

  const groupedNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sameNb: Entry[] = [];
    const otherNotes: Entry[] = [];

    for (const n of candidateNotes) {
      const nbName = n.notebookId ? notebookMap.get(n.notebookId)?.name || "" : "";
      if (q) {
        const titleMatch = (n.title || "Untitled Note")
          .toLowerCase()
          .includes(q);
        const nbMatch = nbName.toLowerCase().includes(q);
        if (!titleMatch && !nbMatch) continue;
      }
      if ((n.notebookId ?? null) === currentNotebookId) {
        sameNb.push(n);
      } else {
        otherNotes.push(n);
      }
    }

    const byRecent = (a: Entry, b: Entry) =>
      new Date(b.updatedAt || b.createdAt).getTime() -
      new Date(a.updatedAt || a.createdAt).getTime();

    sameNb.sort(byRecent);
    otherNotes.sort(byRecent);

    const groups: Array<{ id: string; label: string; items: Entry[] }> = [];
    if (sameNb.length > 0) {
      const currentNb = currentNotebookId
        ? notebookMap.get(currentNotebookId)
        : null;
      groups.push({
        id: "current-scope",
        label: currentNb ? `In ${currentNb.name}` : "Unfiled Pages",
        items: sameNb,
      });
    }
    if (otherNotes.length > 0) {
      groups.push({
        id: "other-scopes",
        label: sameNb.length > 0 ? "Other Locations" : "All Notes",
        items: otherNotes,
      });
    }
    return groups;
  }, [candidateNotes, notebookMap, currentNotebookId, query]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setPickerOpen((v) => !v)}
        aria-expanded={pickerOpen}
        aria-haspopup="listbox"
        className="w-full flex items-center justify-between gap-2 rounded-md px-2 py-1 -mx-1 text-xs font-medium text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
        style={{
          color: selectedParent ? "var(--text-primary)" : "var(--text-muted)",
        }}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selectedParent ? (
            <>
              <NotePageIcon
                icon={selectedParent.icon}
                className="w-3.5 h-3.5 shrink-0"
                style={{
                  color: selectedParent.icon
                    ? "var(--accent)"
                    : "var(--text-muted)",
                }}
              />
              <span className="truncate">
                {selectedParent.title || "Untitled Note"}
              </span>
            </>
          ) : (
            <span className="truncate">{emptyLabel}</span>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform ${
            pickerOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {pickerOpen && (
        <div
          role="listbox"
          aria-label="Select a parent page"
          className="mt-1 rounded-xl border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div
            className="px-2.5 py-2 border-b flex items-center gap-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Search
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search pages or notebooks..."
              autoFocus
              className="flex-1 min-w-0 bg-transparent text-xs outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Clear parent page search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="max-h-64 overflow-y-auto overscroll-contain p-1.5 space-y-2">
            {selectedParent && !query.trim() && (
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => {
                  onSelectParent(null);
                  setPickerOpen(false);
                }}
                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <FileText className="w-3.5 h-3.5 shrink-0 opacity-60" />
                  <span>{emptyLabel}</span>
                </span>
              </button>
            )}

            {groupedNotes.length === 0 ? (
              <div
                className="py-5 px-3 text-center text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                {candidateNotes.length === 0
                  ? "No eligible parent pages."
                  : "No matching parent pages."}
              </div>
            ) : (
              groupedNotes.map((group) => (
                <div key={group.id} className="space-y-0.5">
                  <div
                    className="px-2 py-0.5 text-[11px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {group.label}
                  </div>
                  {group.items.map((pn) => {
                    const isSelected = pn.id === selectedParentId;
                    const nb = pn.notebookId
                      ? notebookMap.get(pn.notebookId)
                      : null;
                    return (
                      <button
                        key={pn.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onSelectParent(pn);
                          setPickerOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{
                          backgroundColor: isSelected
                            ? "var(--accent-soft)"
                            : "transparent",
                        }}
                      >
                        <span className="flex items-center gap-2 min-w-0 flex-1">
                          <NotePageIcon
                            icon={pn.icon}
                            className="w-3.5 h-3.5 shrink-0"
                            style={{
                              color: isSelected
                                ? "var(--accent)"
                                : pn.icon
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                            }}
                          />
                          <span
                            className="truncate font-medium"
                            style={{
                              color: isSelected
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            {pn.title || "Untitled Note"}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {group.id === "other-scopes" && (
                            <span
                              className="text-[10.5px] truncate max-w-[96px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {nb ? nb.name : "Unfiled"}
                            </span>
                          )}
                          {isSelected && (
                            <Check
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: "var(--accent)" }}
                            />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface ListsPropertyPickerProps {
  lists: ListCollection[];
  selectedListIds: string[];
  emptyLabel?: string;
  onToggleList: (listId: string) => void;
  onClearAll?: () => void;
}

export const ListsPropertyPicker: React.FC<ListsPropertyPickerProps> = ({
  lists,
  selectedListIds,
  emptyLabel = "Add list",
  onToggleList,
  onClearAll,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pickerOpen) {
      setQuery("");
      return;
    }
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [pickerOpen]);

  const flattenedNodes = useMemo(() => flattenListTree(lists), [lists]);
  const selectedSet = useMemo(() => new Set(selectedListIds), [selectedListIds]);

  const selectedNodes = useMemo(
    () => flattenedNodes.filter((n) => selectedSet.has(n.list.id)),
    [flattenedNodes, selectedSet],
  );

  const normalizedQuery = query.trim().toLowerCase();

  const visibleSelectedNodes = useMemo(() => {
    if (!normalizedQuery) return selectedNodes;
    return selectedNodes.filter(
      (n) =>
        n.list.title.toLowerCase().includes(normalizedQuery) ||
        n.pathLabel.toLowerCase().includes(normalizedQuery),
    );
  }, [selectedNodes, normalizedQuery]);

  const filteredTreeNodes = useMemo(() => {
    if (!normalizedQuery) return flattenedNodes;
    return flattenedNodes.filter(
      (n) =>
        n.list.title.toLowerCase().includes(normalizedQuery) ||
        n.pathLabel.toLowerCase().includes(normalizedQuery),
    );
  }, [flattenedNodes, normalizedQuery]);

  const linkedCount = selectedNodes.length;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setPickerOpen((v) => !v)}
        aria-expanded={pickerOpen}
        aria-haspopup="listbox"
        className="w-full flex items-center justify-between gap-2 rounded-md px-2 py-1 -mx-1 text-xs font-medium text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
        style={{
          color: linkedCount > 0 ? "var(--text-primary)" : "var(--text-muted)",
        }}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {linkedCount === 0 ? (
            <span className="inline-flex items-center gap-1 truncate">
              <Plus className="w-3 h-3 shrink-0 opacity-75" />
              <span>{emptyLabel}</span>
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium tabular-nums whitespace-nowrap"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <span>
                {linkedCount} {linkedCount === 1 ? "list linked" : "lists linked"}
              </span>
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform ${
            pickerOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {pickerOpen && (
        <div
          role="listbox"
          aria-label="Select linked lists"
          aria-multiselectable="true"
          className="mt-1 rounded-xl border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div
            className="px-2.5 py-2 border-b flex items-center gap-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Search
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search lists or folders..."
              autoFocus
              className="flex-1 min-w-0 bg-transparent text-xs outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Clear list search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="max-h-64 overflow-y-auto overscroll-contain p-1.5 space-y-2">
            {/* Pinned Selected / Linked Section */}
            {visibleSelectedNodes.length > 0 && (
              <div
                className="pb-1.5 border-b space-y-0.5"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex items-center justify-between gap-2 px-2 py-0.5">
                  <span
                    className="text-[11px] font-semibold tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Linked ({selectedNodes.length})
                  </span>
                  {onClearAll && selectedNodes.length > 0 && !normalizedQuery && (
                    <button
                      type="button"
                      onClick={() => onClearAll()}
                      className="text-[11px] font-medium hover:underline cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {visibleSelectedNodes.map((node) => {
                  const l = node.list;
                  return (
                    <button
                      key={`linked-${l.id}`}
                      type="button"
                      role="option"
                      aria-selected="true"
                      onClick={() => onToggleList(l.id)}
                      className="group w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: l.color || "var(--accent)" }}
                        />
                        <span className="min-w-0 flex-1">
                          <span
                            className="block truncate font-medium"
                            style={{ color: "var(--accent)" }}
                          >
                            {l.title}
                          </span>
                          {node.depth > 0 && (
                            <span
                              className="block truncate text-[10.5px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {node.pathLabel}
                            </span>
                          )}
                        </span>
                      </span>
                      <X
                        className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:opacity-100"
                        style={{ color: "var(--accent)" }}
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Folder Hierarchy Tree */}
            <div className="space-y-0.5">
              {selectedNodes.length > 0 && filteredTreeNodes.length > 0 && (
                <div
                  className="px-2 py-0.5 text-[11px] font-semibold"
                  style={{ color: "var(--text-muted)" }}
                >
                  All Lists
                </div>
              )}

              {filteredTreeNodes.length === 0 ? (
                <div
                  className="py-5 px-3 text-center text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {lists.length === 0 ? "No lists created yet." : "No matching lists."}
                </div>
              ) : (
                filteredTreeNodes.map((node) => {
                  const l = node.list;
                  const isSelected = selectedSet.has(l.id);
                  const indentPx = normalizedQuery ? 0 : node.depth * 14;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => onToggleList(l.id)}
                      className="w-full flex items-center justify-between gap-2 pr-2 py-1.5 rounded-lg text-xs text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        paddingLeft: `${8 + indentPx}px`,
                        backgroundColor: isSelected
                          ? "color-mix(in srgb, var(--accent-soft) 65%, transparent)"
                          : "transparent",
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0 flex-1">
                        {node.hasChildren ? (
                          <Folder
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: l.color || "var(--text-muted)" }}
                          />
                        ) : (
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor: l.color || "var(--accent)",
                              opacity: isSelected ? 1 : 0.65,
                            }}
                          />
                        )}
                        <span className="min-w-0 flex-1">
                          <span
                            className="block truncate font-medium"
                            style={{
                              color: isSelected
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            {l.title}
                          </span>
                          {normalizedQuery && node.depth > 0 && (
                            <span
                              className="block truncate text-[10.5px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {node.pathLabel}
                            </span>
                          )}
                        </span>
                      </span>
                      {isSelected && (
                        <Check
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
