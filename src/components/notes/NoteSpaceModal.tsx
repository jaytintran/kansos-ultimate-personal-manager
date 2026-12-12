import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Columns2,
  FolderTree,
  GitBranch,
  Kanban,
  LayoutGrid,
  List,
  Pin,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import { buildNotebookChildrenMap } from "../../lib/noteGraphUtils";
import {
  resolveNoteSpace,
  resolveSpaceOrNotebookIcon,
} from "../../lib/noteSpaceUtils";
import type {
  Entry,
  NoteNotebook,
  NoteSpace,
  NoteSpaceLayout,
  NoteStatus,
} from "../../types";

const SPACE_LAYOUT_OPTIONS: Array<{
  id: NoteSpaceLayout;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "bento",
    label: "Portal Bento",
    hint: "Notebook cards with sub-notebooks & pages",
    icon: LayoutGrid,
  },
  {
    id: "map",
    label: "Unified Map",
    hint: "Spine tree from notebooks down to pages",
    icon: GitBranch,
  },
  {
    id: "kanban",
    label: "Kanban",
    hint: "Notebooks as draggable page columns",
    icon: Kanban,
  },
  {
    id: "split",
    label: "2-Pane Split",
    hint: "Scope picker, page list, and live note editor",
    icon: Columns2,
  },
  {
    id: "feed",
    label: "Pages Feed",
    hint: "Grouped list of all matched pages",
    icon: List,
  },
];

const STATUS_OPTIONS: Array<{ id: NoteStatus; label: string }> = [
  { id: "inbox", label: "Inbox" },
  { id: "draft", label: "Draft" },
  { id: "active", label: "Active" },
  { id: "evergreen", label: "Evergreen" },
];

export interface NoteSpaceDraftSubmit {
  name: string;
  description?: string;
  icon: string;
  notebookIds: string[];
  pinnedNoteIds: string[];
  filterTags: string[];
  filterStatuses: NoteStatus[];
  defaultLayout: NoteSpaceLayout;
  pagesPerCard: number;
  showPinnedStrip: boolean;
}

interface NoteSpaceModalProps {
  open: boolean;
  mode: "create" | "edit";
  initialSpace?: NoteSpace | null;
  notebooks: NoteNotebook[];
  allNotes: Entry[];
  allWorkspaceTags: string[];
  onClose: () => void;
  onSave: (draft: NoteSpaceDraftSubmit) => void;
}

export const NoteSpaceModal: React.FC<NoteSpaceModalProps> = ({
  open,
  mode,
  initialSpace,
  notebooks,
  allNotes,
  allWorkspaceTags,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("LayoutGrid");
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [selectedNotebookIds, setSelectedNotebookIds] = useState<string[]>([]);
  const [selectedPinnedNoteIds, setSelectedPinnedNoteIds] = useState<string[]>(
    [],
  );
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<NoteStatus[]>([]);
  const [defaultLayout, setDefaultLayout] = useState<NoteSpaceLayout>("bento");
  const [pagesPerCard, setPagesPerCard] = useState<number>(5);
  const [showPinnedStrip, setShowPinnedStrip] = useState<boolean>(true);
  const [notebookQuery, setNotebookQuery] = useState("");
  const [noteQuery, setNoteQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(initialSpace?.name ?? "");
    setDescription(initialSpace?.description ?? "");
    setIcon(resolveSpaceOrNotebookIcon(initialSpace?.icon, "LayoutGrid"));
    setIconPickerOpen(false);
    setSelectedNotebookIds(initialSpace?.notebookIds ?? []);
    setSelectedPinnedNoteIds(initialSpace?.pinnedNoteIds ?? []);
    setSelectedTags(initialSpace?.filterTags ?? []);
    setSelectedStatuses(initialSpace?.filterStatuses ?? []);
    setDefaultLayout(initialSpace?.defaultLayout ?? "bento");
    setPagesPerCard(initialSpace?.pagesPerCard ?? 5);
    setShowPinnedStrip(initialSpace?.showPinnedStrip ?? true);
    setNotebookQuery("");
    setNoteQuery("");
  }, [open, initialSpace]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (iconPickerOpen) {
          setIconPickerOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, iconPickerOpen, onClose]);

  const notebookMap = useMemo(
    () => new Map(notebooks.map((nb) => [nb.id, nb])),
    [notebooks],
  );
  const notebookChildrenMap = useMemo(
    () => buildNotebookChildrenMap(notebooks),
    [notebooks],
  );

  const orderedNotebooks = useMemo(() => {
    const list: Array<{ nb: NoteNotebook; depth: number }> = [];
    const seen = new Set<string>();
    const walk = (items: NoteNotebook[], depth: number) => {
      for (const nb of items) {
        if (seen.has(nb.id)) continue;
        seen.add(nb.id);
        list.push({ nb, depth });
        walk(notebookChildrenMap.get(nb.id) || [], depth + 1);
      }
    };
    walk(notebookChildrenMap.get("__root__") || [], 0);
    return list;
  }, [notebookChildrenMap]);

  const filteredOrderedNotebooks = useMemo(() => {
    const q = notebookQuery.trim().toLowerCase();
    if (!q) return orderedNotebooks;
    return orderedNotebooks.filter(({ nb }) =>
      nb.name.toLowerCase().includes(q),
    );
  }, [orderedNotebooks, notebookQuery]);

  const previewResolution = useMemo(() => {
    const draftSpace: NoteSpace = {
      id: initialSpace?.id ?? "__draft__",
      name: name.trim() || "Draft Space",
      description: description.trim() || undefined,
      icon,
      notebookIds: selectedNotebookIds,
      pinnedNoteIds: selectedPinnedNoteIds,
      filterTags: selectedTags,
      filterStatuses: selectedStatuses,
      defaultLayout,
      pagesPerCard,
      showPinnedStrip,
      createdAt: initialSpace?.createdAt ?? new Date().toISOString(),
    };
    return resolveNoteSpace({
      space: draftSpace,
      notebooks,
      notebookMap,
      allNotes,
    });
  }, [
    initialSpace,
    name,
    description,
    icon,
    selectedNotebookIds,
    selectedPinnedNoteIds,
    selectedTags,
    selectedStatuses,
    defaultLayout,
    pagesPerCard,
    showPinnedStrip,
    notebooks,
    notebookMap,
    allNotes,
  ]);

  const filteredNotesForPinning = useMemo(() => {
    const q = noteQuery.trim().toLowerCase();
    const pinnedSet = new Set(selectedPinnedNoteIds);
    const sorted = [...allNotes].sort((a, b) => {
      const aPin = pinnedSet.has(a.id) ? 1 : 0;
      const bPin = pinnedSet.has(b.id) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      return (
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
      );
    });
    if (!q) return sorted.slice(0, 40);
    return sorted
      .filter((n) => (n.title || "Untitled Note").toLowerCase().includes(q))
      .slice(0, 40);
  }, [allNotes, noteQuery, selectedPinnedNoteIds]);

  if (!open) return null;

  const isNotebookInheritedFromParent = (nb: NoteNotebook): boolean => {
    let cursorParentId = nb.parentId;
    const seen = new Set<string>([nb.id]);
    const picked = new Set(selectedNotebookIds);
    while (cursorParentId && !seen.has(cursorParentId)) {
      seen.add(cursorParentId);
      if (picked.has(cursorParentId)) return true;
      cursorParentId = notebookMap.get(cursorParentId)?.parentId ?? null;
    }
    return false;
  };

  const toggleNotebook = (nbId: string) => {
    setSelectedNotebookIds((prev) =>
      prev.includes(nbId) ? prev.filter((id) => id !== nbId) : [...prev, nbId],
    );
  };

  const togglePinnedNote = (noteId: string) => {
    setSelectedPinnedNoteIds((prev) =>
      prev.includes(noteId)
        ? prev.filter((id) => id !== noteId)
        : [...prev, noteId],
    );
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const toggleStatus = (status: NoteStatus) => {
    setSelectedStatuses((prev) =>
      prev.includes(status)
        ? prev.filter((s) => s !== status)
        : [...prev, status],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({
      name: name.trim(),
      description: description.trim() || undefined,
      icon,
      notebookIds: selectedNotebookIds,
      pinnedNoteIds: selectedPinnedNoteIds,
      filterTags: selectedTags,
      filterStatuses: selectedStatuses,
      defaultLayout,
      pagesPerCard,
      showPinnedStrip,
    });
  };

  const entryNbCount = previewResolution.entryNotebooks.length;
  const totalNbCount = previewResolution.includedNotebooks.length;
  const subNbCount = Math.max(0, totalNbCount - entryNbCount);
  const totalMatchedPages = previewResolution.allMatchedNotes.length;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === "create" ? "Create Space" : "Edit Space"}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92dvh] sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0 animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
          <div
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>
        {/* Header */}
        <div
          className="px-5 py-3.5 sm:py-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div>
            <h2
              className="font-display text-base font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              {mode === "create" ? "New Space" : `Edit "${initialSpace?.name}"`}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Group notebooks, nested sub-notebooks, pinned pages, and dynamic rules into a focused hub.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Space modal"
            className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
            {/* Identity: Icon + Name + Description */}
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setIconPickerOpen((v) => !v)}
                    title="Choose Space icon"
                    aria-label="Choose Space icon"
                    className="w-11 h-11 rounded-xl border flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent)",
                    }}
                  >
                    <DynamicIcon name={icon} className="w-5 h-5" />
                  </button>
                  <IconPickerPopover
                    open={iconPickerOpen}
                    onClose={() => setIconPickerOpen(false)}
                    value={icon}
                    onChange={(nextIcon) => {
                      setIcon(nextIcon);
                      setIconPickerOpen(false);
                    }}
                    title="Space Icon"
                    align="left"
                  />
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  <input
                    type="text"
                    autoFocus
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Space name (e.g., Engineering, Study Hub, Product)"
                    className="w-full h-10 px-3 rounded-xl border text-sm font-medium outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional short description shown in the Space header"
                    className="w-full h-8 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Default Layout & Card Preferences */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs font-semibold"
                  style={{ color: "var(--text-primary)" }}
                >
                  Default Layout
                </span>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showPinnedStrip}
                      onChange={(e) => setShowPinnedStrip(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <span style={{ color: "var(--text-secondary)" }}>
                      Pinned strip
                    </span>
                  </label>
                  <div className="inline-flex items-center gap-1 text-xs">
                    <span style={{ color: "var(--text-muted)" }}>
                      Pages/card:
                    </span>
                    <select
                      value={pagesPerCard}
                      onChange={(e) => setPagesPerCard(Number(e.target.value))}
                      className="h-7 px-1.5 rounded-md border text-xs font-mono tabular-nums outline-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <option value={3}>3</option>
                      <option value={5}>5</option>
                      <option value={8}>8</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {SPACE_LAYOUT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = defaultLayout === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDefaultLayout(opt.id)}
                      title={opt.hint}
                      className="px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer flex flex-col gap-1"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: active ? "var(--accent)" : "var(--text-secondary)",
                      }}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="text-[11.5px] font-medium truncate">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Two-Column Picker: Notebooks/Sub-notebooks + Pinned Pages */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Notebooks & Sub-notebooks */}
              <div
                className="rounded-xl border flex flex-col overflow-hidden"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="px-3 py-2 border-b flex items-center justify-between gap-2"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <FolderTree
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--accent)" }}
                    />
                    <span style={{ color: "var(--text-primary)" }}>
                      Notebooks & Sub-notebooks
                    </span>
                  </span>
                  <span
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {totalNbCount} included
                  </span>
                </div>

                <div
                  className="px-2.5 py-1.5 border-b flex items-center gap-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Search
                    className="w-3 h-3 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    value={notebookQuery}
                    onChange={(e) => setNotebookQuery(e.target.value)}
                    placeholder="Filter notebooks..."
                    className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                    style={{ color: "var(--text-primary)" }}
                  />
                </div>

                <div className="max-h-48 overflow-y-auto p-1.5 space-y-0.5">
                  {filteredOrderedNotebooks.length === 0 ? (
                    <p
                      className="px-2 py-4 text-center text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No notebooks found
                    </p>
                  ) : (
                    filteredOrderedNotebooks.map(({ nb, depth }) => {
                      const directlySelected = selectedNotebookIds.includes(
                        nb.id,
                      );
                      const inherited = isNotebookInheritedFromParent(nb);
                      const checked = directlySelected || inherited;
                      return (
                        <button
                          key={nb.id}
                          type="button"
                          onClick={() => toggleNotebook(nb.id)}
                          className="w-full py-1.5 pr-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            paddingLeft: `${depth * 14 + 8}px`,
                            backgroundColor: directlySelected
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: checked
                                  ? "var(--accent)"
                                  : "transparent",
                                borderColor: checked
                                  ? "var(--accent)"
                                  : "var(--border-strong)",
                                color: "var(--accent-fg)",
                                opacity: inherited && !directlySelected ? 0.6 : 1,
                              }}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <DynamicIcon
                              name={resolveSpaceOrNotebookIcon(
                                nb.icon,
                                "BookOpen",
                              )}
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: "var(--accent)" }}
                            />
                            <span
                              className="text-xs truncate"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {nb.name}
                            </span>
                          </span>
                          {inherited && !directlySelected && (
                            <span
                              className="text-[10px] shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              via parent
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Individual Pinned Pages */}
              <div
                className="rounded-xl border flex flex-col overflow-hidden"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="px-3 py-2 border-b flex items-center justify-between gap-2"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <Pin
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--accent)" }}
                    />
                    <span style={{ color: "var(--text-primary)" }}>
                      Individual Pinned Pages
                    </span>
                  </span>
                  <span
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {selectedPinnedNoteIds.length} pinned
                  </span>
                </div>

                <div
                  className="px-2.5 py-1.5 border-b flex items-center gap-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Search
                    className="w-3 h-3 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    value={noteQuery}
                    onChange={(e) => setNoteQuery(e.target.value)}
                    placeholder="Search pages to pin..."
                    className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                    style={{ color: "var(--text-primary)" }}
                  />
                </div>

                <div className="max-h-48 overflow-y-auto p-1.5 space-y-0.5">
                  {filteredNotesForPinning.length === 0 ? (
                    <p
                      className="px-2 py-4 text-center text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No pages found
                    </p>
                  ) : (
                    filteredNotesForPinning.map((n) => {
                      const checked = selectedPinnedNoteIds.includes(n.id);
                      const nb = n.notebookId
                        ? notebookMap.get(n.notebookId)
                        : null;
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => togglePinnedNote(n.id)}
                          className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            backgroundColor: checked
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: checked
                                  ? "var(--accent)"
                                  : "transparent",
                                borderColor: checked
                                  ? "var(--accent)"
                                  : "var(--border-strong)",
                                color: "var(--accent-fg)",
                              }}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <NotePageIcon
                              icon={n.icon}
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            />
                            <span
                              className="text-xs truncate"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {n.title || "Untitled Note"}
                            </span>
                          </span>
                          {nb && (
                            <span
                              className="text-[10.5px] truncate max-w-[90px] shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {nb.name}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Dynamic Tag & Status Rules */}
            <div
              className="rounded-xl border p-3.5 space-y-3"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <Sparkles
                    className="w-3.5 h-3.5"
                    style={{ color: "var(--accent)" }}
                  />
                  <span style={{ color: "var(--text-primary)" }}>
                    Dynamic Inclusion Rules (Optional)
                  </span>
                </span>
                {(selectedTags.length > 0 || selectedStatuses.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTags([]);
                      setSelectedStatuses([]);
                    }}
                    className="text-[11px] hover:underline cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Clear rules
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className="text-[11px] font-medium mr-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Status:
                  </span>
                  {STATUS_OPTIONS.map((st) => {
                    const active = selectedStatuses.includes(st.id);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => toggleStatus(st.id)}
                        className="h-6 px-2.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer"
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
                        {st.label}
                      </button>
                    );
                  })}
                </div>

                {allWorkspaceTags.length > 0 && (
                  <div className="flex items-start gap-1.5 flex-wrap">
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-medium mr-1 pt-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Tag className="w-3 h-3" />
                      <span>Tags:</span>
                    </span>
                    {allWorkspaceTags.slice(0, 28).map((tag) => {
                      const active = selectedTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className="h-6 px-2 rounded-md border text-[11px] font-medium transition-colors cursor-pointer"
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
                          #{tag}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Live Match Summary + Footer Actions */}
          <div
            className="px-5 py-3 border-t flex flex-wrap items-center justify-between gap-3 shrink-0"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="text-xs font-mono tabular-nums"
              style={{ color: "var(--text-secondary)" }}
            >
              <span>
                {entryNbCount} {entryNbCount === 1 ? "notebook" : "notebooks"}
              </span>
              {subNbCount > 0 && (
                <>
                  <span className="mx-1.5 opacity-60">·</span>
                  <span>
                    {subNbCount}{" "}
                    {subNbCount === 1 ? "sub-notebook" : "sub-notebooks"}
                  </span>
                </>
              )}
              <span className="mx-1.5 opacity-60">·</span>
              <span style={{ color: "var(--accent)" }}>
                {totalMatchedPages}{" "}
                {totalMatchedPages === 1 ? "page" : "pages"} matched
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!name.trim()}
                className="h-8 px-4 rounded-lg text-xs font-semibold disabled:opacity-45 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {mode === "create" ? "Create Space" : "Save Changes"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
