import React, { useMemo, useState } from "react";
import {
  ArrowUp,
  CornerDownRight,
  CornerLeftUp,
  FileText,
  FolderInput,
  ListTree,
  Network,
  Plus,
  Search,
  X,
} from "lucide-react";
import type { CrossViewBacklink } from "../../lib/crossViewBacklinks";
import { extractAllNoteEdges } from "../../lib/noteGraphUtils";
import type {
  ContactBodyRecord,
  Entry,
  ListItemBodyRecord,
  NoteBodyRecord,
  NoteNotebook,
} from "../../types";
import type { AiChatRecord } from "../../types/aiVault";
import type { TocHeadingItem } from "./NoteFloatingToc";
import { NotePageIcon } from "../IconLibrary";
import {
  NotesConnectionMap,
  type ConnectionMapMode,
} from "./NotesConnectionMap";

export type NotesInspectorTab = "outline" | "subpages" | "connections";

interface NotesReaderInspectorProps {
  isOpenDesktop: boolean;
  isOpenMobile: boolean;
  activeTab: NotesInspectorTab;
  onTabChange: (tab: NotesInspectorTab) => void;
  onCloseDesktop: () => void;
  onCloseMobile: () => void;
  // Outline
  headings: TocHeadingItem[];
  activeHeadingId: string | null;
  isScrolledDown: boolean;
  hasSubPagesSection: boolean;
  subPagesCount: number;
  onJumpToHeading: (item: TocHeadingItem) => void;
  onJumpToTop: () => void;
  onJumpToSubPages: () => void;
  // Sub-pages tab
  childSubPages: Entry[];
  onCreateSubPage?: (title: string) => void;
  onNestExistingSubPage?: (noteId: string) => void;
  onUnnestSubPage?: (noteId: string) => void;
  // Quick Note Action
  activeNote: Entry;
  onRequestMoveNote?: (note: Entry) => void;
  // Connections
  allNotes: Entry[];
  notebooks: NoteNotebook[];
  focusedNoteId: string | null;
  connMode: ConnectionMapMode;
  onConnModeChange: (mode: ConnectionMapMode) => void;
  onFocusNote: (noteId: string) => void;
  onOpenNote: (
    noteId: string,
    options?: { newTab?: boolean; preview?: boolean },
  ) => void;
  onUpdateNoteContent: (
    noteId: string,
    nextHtml: string,
    targetTitle: string,
  ) => void;
  aiChats?: AiChatRecord[];
  onToggleAiChatLink?: (chatId: string, noteId: string) => void;
  onJumpToAiChat?: (chatId: string) => void;
  entryBodyMap?: Map<string, NoteBodyRecord>;
  listItemBodyMap?: Map<string, ListItemBodyRecord>;
  contactBodyMap?: Map<string, ContactBodyRecord>;
  onJumpToCrossViewBacklink?: (backlink: CrossViewBacklink) => void;
}

export const NotesReaderInspector: React.FC<NotesReaderInspectorProps> = ({
  isOpenDesktop,
  isOpenMobile,
  activeTab,
  onTabChange,
  onCloseDesktop,
  onCloseMobile,
  headings,
  activeHeadingId,
  isScrolledDown,
  hasSubPagesSection,
  subPagesCount,
  onJumpToHeading,
  onJumpToTop,
  onJumpToSubPages,
  childSubPages,
  onCreateSubPage,
  onNestExistingSubPage,
  onUnnestSubPage,
  activeNote,
  allNotes,
  notebooks,
  focusedNoteId,
  connMode,
  onConnModeChange,
  onFocusNote,
  onOpenNote,
  onUpdateNoteContent,
  aiChats = [],
  onToggleAiChatLink,
  onJumpToAiChat,
  entryBodyMap,
  listItemBodyMap,
  contactBodyMap,
  onJumpToCrossViewBacklink,
}) => {
  const [creatingSubPage, setCreatingSubPage] = useState(false);
  const [newSubPageTitle, setNewSubPageTitle] = useState("");
  const [nestingOpen, setNestingOpen] = useState(false);
  const [nestQuery, setNestQuery] = useState("");

  const notebookNameMap = useMemo(() => {
    const map = new Map<string, string>();
    notebooks.forEach((nb) => map.set(nb.id, nb.name));
    return map;
  }, [notebooks]);

  const directChildCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of allNotes) {
      if (!n.archived && n.parentId) {
        map.set(n.parentId, (map.get(n.parentId) ?? 0) + 1);
      }
    }
    return map;
  }, [allNotes]);

  const ancestorIds = useMemo(() => {
    const set = new Set<string>([activeNote.id]);
    const byId = new Map(allNotes.map((n) => [n.id, n]));
    let curr: Entry | undefined = activeNote;
    let guard = 0;
    while (curr?.parentId && guard < 40) {
      if (set.has(curr.parentId)) break;
      set.add(curr.parentId);
      curr = byId.get(curr.parentId);
      guard += 1;
    }
    return set;
  }, [activeNote, allNotes]);

  const nestCandidates = useMemo(() => {
    const childIdSet = new Set(childSubPages.map((c) => c.id));
    const q = nestQuery.trim().toLowerCase();
    return allNotes
      .filter(
        (n) =>
          !n.archived &&
          !ancestorIds.has(n.id) &&
          !childIdSet.has(n.id),
      )
      .filter((n) => {
        if (!q) return true;
        const title = (n.title || "Untitled Note").toLowerCase();
        const nbName = n.notebookId
          ? (notebookNameMap.get(n.notebookId) || "").toLowerCase()
          : "";
        return title.includes(q) || nbName.includes(q);
      })
      .sort((a, b) => {
        const aSameNb = a.notebookId === activeNote.notebookId ? 0 : 1;
        const bSameNb = b.notebookId === activeNote.notebookId ? 0 : 1;
        if (aSameNb !== bSameNb) return aSameNb - bSameNb;
        return (a.title || "Untitled Note").localeCompare(
          b.title || "Untitled Note",
        );
      })
      .slice(0, 40);
  }, [allNotes, ancestorIds, childSubPages, nestQuery, notebookNameMap, activeNote.notebookId]);

  const connectionCount = useMemo(() => {
    const id = activeNote.id;
    const edges = extractAllNoteEdges(allNotes, {
      wikilink: true,
      hierarchy: true,
      tag: false,
    });
    let count = 0;
    for (const e of edges) {
      if (e.source === id || e.target === id) count += 1;
    }
    count += aiChats.filter((c) => (c.linkedNoteIds || []).includes(id)).length;
    return count;
  }, [activeNote.id, allNotes, aiChats]);

  const handleSubmitNewSubPage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateSubPage) return;
    const clean = newSubPageTitle.trim() || "Untitled Note";
    onCreateSubPage(clean);
    setNewSubPageTitle("");
    setCreatingSubPage(false);
  };

  const renderPanelContent = (isMobile: boolean) => (
    <div
      className="h-full flex flex-col"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Unified Inspector Header & 3 Tabs (matches NoteTabEditor header height & surface) */}
      <div
        className="h-11 py-1.5 px-2.5 flex items-center justify-between gap-1.5 border-b shrink-0"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          role="tablist"
          aria-label="Inspector sections"
          className="inline-flex items-center p-0.5 rounded-lg border min-w-0"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {(
            [
              {
                id: "outline",
                label: "Outline",
                icon: ListTree,
                count: headings.length || undefined,
              },
              {
                id: "subpages",
                label: "Sub-pages",
                icon: CornerDownRight,
                count: childSubPages.length || undefined,
              },
              {
                id: "connections",
                label: "Links",
                icon: Network,
                count: connectionCount || undefined,
              },
            ] as Array<{
              id: NotesInspectorTab;
              label: string;
              icon: React.ComponentType<{ className?: string }>;
              count?: number;
            }>
          ).map(({ id, label, icon: Icon, count }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(id)}
                className="px-2 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                style={{
                  backgroundColor: active ? "var(--bg-surface)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span>{label}</span>
                {typeof count === "number" && (
                  <span className="font-mono tabular-nums text-[10px] opacity-75">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={isMobile ? onCloseMobile : onCloseDesktop}
          aria-label="Close inspector"
          className="h-7 w-7 flex items-center justify-center rounded-lg border transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* OUTLINE TAB */}
      {activeTab === "outline" && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-0.5">
            {headings.length === 0 ? (
              <div
                className="py-10 px-4 text-center space-y-1.5"
                style={{ color: "var(--text-muted)" }}
              >
                <ListTree className="w-6 h-6 mx-auto opacity-40" />
                <p
                  className="text-xs font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  No headings yet
                </p>
                <p className="text-[11px] leading-relaxed">
                  Add H1–H3 headings inside your note to jump cleanly between sections.
                </p>
              </div>
            ) : (
              headings.map((h) => {
                const isActive = h.id === activeHeadingId;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      onJumpToHeading(h);
                      if (isMobile) onCloseMobile();
                    }}
                    className="w-full flex items-center gap-2 text-left rounded-lg py-1.5 pr-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                    style={{
                      paddingLeft: `${h.depth * 10 + 10}px`,
                      backgroundColor: isActive
                        ? "color-mix(in srgb, var(--accent) 10%, transparent)"
                        : undefined,
                    }}
                  >
                    <span
                      className="font-mono tabular-nums text-[10px] shrink-0"
                      style={{
                        color: isActive ? "var(--accent)" : "var(--text-muted)",
                        fontWeight: h.depth === 0 ? 600 : 500,
                      }}
                    >
                      H{h.level}
                    </span>
                    <span
                      className={`truncate ${
                        h.depth === 0
                          ? "text-xs font-medium"
                          : "text-[11.5px] font-normal"
                      }`}
                      style={{
                        color: isActive
                          ? "var(--accent)"
                          : h.depth === 0
                            ? "var(--text-primary)"
                            : "var(--text-secondary)",
                      }}
                    >
                      {h.text}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div
            className="shrink-0 px-3 py-2 border-t flex items-center justify-between gap-2"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => {
                onJumpToTop();
                if (isMobile) onCloseMobile();
              }}
              disabled={!isScrolledDown}
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors ${
                isScrolledDown
                  ? "hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  : "opacity-40 cursor-default"
              }`}
              style={{
                color: isScrolledDown
                  ? "var(--text-secondary)"
                  : "var(--text-muted)",
              }}
            >
              <ArrowUp className="w-3 h-3 shrink-0" />
              <span>Top</span>
            </button>

            {hasSubPagesSection ? (
              <button
                type="button"
                onClick={() => {
                  onJumpToSubPages();
                  if (isMobile) onCloseMobile();
                }}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <CornerDownRight className="w-3 h-3 shrink-0 opacity-80" />
                <span>Bottom Sub-pages</span>
                {subPagesCount > 0 && (
                  <span
                    className="font-mono tabular-nums text-[10px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {subPagesCount}
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onTabChange("subpages")}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <CornerDownRight className="w-3 h-3 shrink-0 opacity-80" />
                <span>Sub-pages</span>
                {subPagesCount > 0 && (
                  <span
                    className="font-mono tabular-nums text-[10px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {subPagesCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* SUB-PAGES TAB */}
      {activeTab === "subpages" && (
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Action bar: Create new & Nest existing */}
          {!activeNote.archived && (
            <div
              className="px-2.5 py-2 border-b space-y-2 shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-1.5">
                {onCreateSubPage && (
                  <button
                    type="button"
                    onClick={() => {
                      setNestingOpen(false);
                      setCreatingSubPage((v) => !v);
                    }}
                    className="flex-1 h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New sub-page</span>
                  </button>
                )}
                {onNestExistingSubPage && (
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingSubPage(false);
                      setNestingOpen((v) => !v);
                    }}
                    className="flex-1 h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center justify-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                    style={{
                      backgroundColor: nestingOpen
                        ? "var(--accent-soft)"
                        : "var(--bg-surface-subtle)",
                      borderColor: nestingOpen
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: nestingOpen
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    <FolderInput className="w-3 h-3" />
                    <span>Nest existing</span>
                  </button>
                )}
              </div>

              {creatingSubPage && onCreateSubPage && (
                <form
                  onSubmit={handleSubmitNewSubPage}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    autoFocus
                    value={newSubPageTitle}
                    onChange={(e) => setNewSubPageTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.stopPropagation();
                        setCreatingSubPage(false);
                      }
                    }}
                    placeholder="Sub-page title..."
                    className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] placeholder:opacity-50"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <button
                    type="submit"
                    className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    Add
                  </button>
                </form>
              )}

              {nestingOpen && onNestExistingSubPage && (
                <div className="space-y-1.5">
                  <div
                    className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border transition-colors hover:border-[var(--border-strong)] focus-within:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <Search
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <input
                      type="text"
                      autoFocus
                      value={nestQuery}
                      onChange={(e) => setNestQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.stopPropagation();
                          setNestingOpen(false);
                        }
                      }}
                      placeholder="Find page to nest here..."
                      className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-50"
                      style={{ color: "var(--text-primary)" }}
                    />
                  </div>
                  <div
                    className="max-h-44 overflow-y-auto rounded-lg border p-1 space-y-0.5"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-strong)",
                    }}
                  >
                    {nestCandidates.length === 0 ? (
                      <div
                        className="px-2 py-3 text-center text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        No eligible pages found
                      </div>
                    ) : (
                      nestCandidates.map((cand) => {
                        const nbName = cand.notebookId
                          ? notebookNameMap.get(cand.notebookId)
                          : undefined;
                        return (
                          <button
                            key={cand.id}
                            type="button"
                            onClick={() => {
                              onNestExistingSubPage(cand.id);
                              setNestQuery("");
                              setNestingOpen(false);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              {cand.icon ? (
                                <NotePageIcon
                                  icon={cand.icon}
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: "var(--accent)" }}
                                />
                              ) : (
                                <FileText
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              )}
                              <span
                                className="text-xs font-medium truncate"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {cand.title || "Untitled Note"}
                              </span>
                            </div>
                            {nbName && (
                              <span
                                className="text-[10px] truncate max-w-[80px] shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {nbName}
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Direct Sub-pages List */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1">
            {childSubPages.length === 0 ? (
              <div
                className="py-10 px-4 text-center space-y-1.5"
                style={{ color: "var(--text-muted)" }}
              >
                <CornerDownRight className="w-6 h-6 mx-auto opacity-40" />
                <p
                  className="text-xs font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  No sub-pages yet
                </p>
                <p className="text-[11px] leading-relaxed">
                  Create a new sub-page, nest an existing page, or type{" "}
                  <span className="font-mono">/page</span> in the editor.
                </p>
              </div>
            ) : (
              childSubPages.map((child) => {
                const nestedCount = directChildCounts.get(child.id) ?? 0;
                return (
                  <div
                    key={child.id}
                    className="group/subitem flex items-center gap-1 rounded-lg border px-2 py-1.5 transition-colors hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        onOpenNote(child.id, {
                          newTab: e.ctrlKey || e.metaKey,
                        });
                        if (isMobile) onCloseMobile();
                      }}
                      title={`${child.title || "Untitled Note"} · Ctrl+Click for new tab`}
                      className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                    >
                      {child.icon ? (
                        <NotePageIcon
                          icon={child.icon}
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      ) : (
                        <FileText
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        />
                      )}
                      <span
                        className="text-xs font-medium truncate flex-1 min-w-0"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {child.title || "Untitled Note"}
                      </span>
                      {nestedCount > 0 && (
                        <span
                          className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded shrink-0"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            color: "var(--text-muted)",
                          }}
                        >
                          {nestedCount}
                        </span>
                      )}
                    </button>

                    {!activeNote.archived && onUnnestSubPage && (
                      <button
                        type="button"
                        onClick={() => onUnnestSubPage(child.id)}
                        title="Un-nest sub-page (move to notebook root)"
                        aria-label={`Un-nest ${child.title || "Untitled Note"}`}
                        className="h-6 w-6 rounded-md flex items-center justify-center opacity-60 sm:opacity-0 sm:group-hover/subitem:opacity-100 focus:opacity-100 hover:bg-[var(--bg-surface-subtle)] transition-opacity cursor-pointer shrink-0"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <CornerLeftUp className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* CONNECTIONS TAB */}
      {activeTab === "connections" && (
        <div className="flex-1 min-h-0 flex flex-col">
          <NotesConnectionMap
            allNotes={allNotes}
            notebooks={notebooks}
            focusedNoteId={focusedNoteId}
            isOpenDesktop
            isOpenMobile={false}
            embedded
            mode={connMode}
            onModeChange={onConnModeChange}
            onFocusNote={onFocusNote}
            onOpenNote={(noteId, options) => {
              onOpenNote(noteId, options);
              if (isMobile) onCloseMobile();
            }}
            onUpdateNoteContent={onUpdateNoteContent}
            aiChats={aiChats}
            onToggleAiChatLink={onToggleAiChatLink}
            onJumpToAiChat={onJumpToAiChat}
            entryBodyMap={entryBodyMap}
            listItemBodyMap={listItemBodyMap}
            contactBodyMap={contactBodyMap}
            onJumpToCrossViewBacklink={onJumpToCrossViewBacklink}
            onCloseDesktop={onCloseDesktop}
            onCloseMobile={onCloseMobile}
          />
        </div>
      )}
    </div>
  );

  return (
    <>
      {isOpenDesktop && (
        <aside
          aria-label="Note reader inspector"
          className="hidden lg:flex lg:flex-col w-[320px] xl:w-[348px] h-full shrink-0 border-l overflow-hidden"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {renderPanelContent(false)}
        </aside>
      )}

      {isOpenMobile && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex justify-end bg-black/50 backdrop-blur-[1px] overscroll-none"
          onClick={onCloseMobile}
        >
          <div
            className="w-[min(92vw,370px)] h-full pt-safe pb-safe border-l flex flex-col overflow-hidden"
            style={{ borderColor: "var(--border-strong)" }}
            onClick={(e) => e.stopPropagation()}
          >
            {renderPanelContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
