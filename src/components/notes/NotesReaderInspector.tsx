import React, { useMemo } from "react";
import {
  ArrowUp,
  CornerDownRight,
  FolderInput,
  ListTree,
  Network,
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
import {
  NotesConnectionMap,
  type ConnectionMapMode,
} from "./NotesConnectionMap";

export type NotesInspectorTab = "outline" | "connections";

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
  activeNote,
  onRequestMoveNote,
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

  const renderPanelContent = (isMobile: boolean) => (
    <div
      className="h-full flex flex-col"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Unified Inspector Header & Tabs (matching AiVaultInspector) */}
      <div
        className="h-12 px-3 flex items-center justify-between gap-2 border-b shrink-0"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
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
                id: "connections",
                label: "Connections",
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

        <div className="flex items-center gap-1 shrink-0">
          {onRequestMoveNote && (
            <button
              type="button"
              onClick={() => onRequestMoveNote(activeNote)}
              title="Move note to notebook…"
              aria-label="Move note"
              className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              <FolderInput className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={isMobile ? onCloseMobile : onCloseDesktop}
            aria-label="Close inspector"
            className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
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

            {hasSubPagesSection && (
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
