import React, { useMemo, useState } from "react";
import {
  FileText,
  Highlighter,
  ListTree,
  Network,
  Trash2,
  X,
} from "lucide-react";
import type {
  AiChatRecord,
  AiConversationTurn,
  AiMarginAnnotation,
  AiMarginAnnotationColor,
} from "../../types/aiVault";
import type { BookNoteLink, BookRecord, Entry } from "../../types";
import { HIGHLIGHT_COLORS } from "./aiVaultUiUtils";
import type { AiOutlineItem } from "./AiVaultOutline";
import {
  AiVaultConnectionsPanel,
  type AiConnectionMode,
} from "./AiVaultConnectionsPanel";

export type AiInspectorTab = "outline" | "highlights" | "connections";

interface AiVaultInspectorProps {
  isOpenDesktop: boolean;
  isOpenMobile: boolean;
  activeTab: AiInspectorTab;
  onTabChange: (tab: AiInspectorTab) => void;
  onCloseDesktop: () => void;
  onCloseMobile: () => void;
  // Outline
  outlineItems: AiOutlineItem[];
  activeOutlineId: string | null;
  onJumpToOutlineItem: (item: AiOutlineItem) => void;
  // Highlights
  turns: AiConversationTurn[];
  annotations: AiMarginAnnotation[];
  activeAnnotationId: string | null;
  onFocusAnnotation: (ann: AiMarginAnnotation) => void;
  onUpdateAnnotation: (annId: string, patch: Partial<AiMarginAnnotation>) => void;
  onDeleteAnnotation: (annId: string) => void;
  onSendHighlightsToNote: () => void;
  // Connections
  chat: AiChatRecord;
  allNotes: Entry[];
  allBooks: BookRecord[];
  connMode: AiConnectionMode;
  onConnModeChange: (mode: AiConnectionMode) => void;
  onToggleNoteLink: (noteId: string) => void;
  onToggleBookLink: (bookId: string) => void;
  onJumpToNote?: (noteId: string) => void;
  onJumpToBookLocation?: (bookLink: BookNoteLink) => void;
}

export const AiVaultInspector: React.FC<AiVaultInspectorProps> = ({
  isOpenDesktop,
  isOpenMobile,
  activeTab,
  onTabChange,
  onCloseDesktop,
  onCloseMobile,
  outlineItems,
  activeOutlineId,
  onJumpToOutlineItem,
  turns,
  annotations,
  activeAnnotationId,
  onFocusAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onSendHighlightsToNote,
  chat,
  allNotes,
  allBooks,
  connMode,
  onConnModeChange,
  onToggleNoteLink,
  onToggleBookLink,
  onJumpToNote,
  onJumpToBookLocation,
}) => {
  const [colorFilter, setColorFilter] = useState<AiMarginAnnotationColor | "all">("all");

  const turnIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    turns.forEach((t, idx) => map.set(t.id, idx + 1));
    return map;
  }, [turns]);

  const filteredAnnotations = useMemo(() => {
    const list =
      colorFilter === "all"
        ? annotations
        : annotations.filter((a) => a.color === colorFilter);
    return [...list].sort(
      (a, b) =>
        (turnIndexMap.get(a.turnId) ?? 999) - (turnIndexMap.get(b.turnId) ?? 999),
    );
  }, [annotations, colorFilter, turnIndexMap]);

  const linkedCount =
    (chat.linkedNoteIds?.length || 0) + (chat.linkedBookIds?.length || 0);

  const renderPanelContent = (isMobile: boolean) => (
    <div
      className="h-full flex flex-col"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Unified Inspector Header & Tabs */}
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
                count: undefined,
              },
              {
                id: "highlights",
                label: "Highlights",
                icon: Highlighter,
                count: annotations.length || undefined,
              },
              {
                id: "connections",
                label: "Links",
                icon: Network,
                count: linkedCount || undefined,
              },
            ] as Array<{
              id: AiInspectorTab;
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
        <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-0.5">
          {outlineItems.length === 0 ? (
            <div
              className="py-10 px-4 text-center space-y-1.5"
              style={{ color: "var(--text-muted)" }}
            >
              <ListTree className="w-6 h-6 mx-auto opacity-40" />
              <p className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
                Empty conversation
              </p>
              <p className="text-[11px]">
                Turns and headings will appear here as you write or import.
              </p>
            </div>
          ) : (
            outlineItems.map((item) => {
              const isActive = item.id === activeOutlineId;
              const isTurn = item.kind === "turn";
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onJumpToOutlineItem(item);
                    if (isMobile) onCloseMobile();
                  }}
                  className="w-full flex items-center gap-2 text-left rounded-lg py-1.5 pr-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                  style={{
                    paddingLeft: `${item.depth * 10 + 10}px`,
                    backgroundColor: isActive
                      ? "color-mix(in srgb, var(--accent) 10%, transparent)"
                      : undefined,
                  }}
                >
                  <span
                    className="font-mono tabular-nums text-[10px] shrink-0"
                    style={{
                      color: isActive
                        ? "var(--accent)"
                        : isTurn
                          ? "var(--text-secondary)"
                          : "var(--text-muted)",
                      fontWeight: isTurn ? 600 : 500,
                    }}
                  >
                    {item.badge}
                  </span>
                  <span
                    className={`truncate ${
                      isTurn ? "text-xs font-medium" : "text-[11.5px]"
                    }`}
                    style={{
                      color: isActive
                        ? "var(--accent)"
                        : isTurn
                          ? "var(--text-primary)"
                          : "var(--text-secondary)",
                    }}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* HIGHLIGHTS TAB */}
      {activeTab === "highlights" && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div
            className="px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setColorFilter("all")}
                className="h-6 px-2 rounded-md text-[11px] font-medium cursor-pointer"
                style={{
                  backgroundColor:
                    colorFilter === "all" ? "var(--accent-soft)" : "transparent",
                  color:
                    colorFilter === "all"
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              >
                All
              </button>
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    setColorFilter((prev) => (prev === c.id ? "all" : c.id))
                  }
                  title={`Filter ${c.label}`}
                  aria-label={`Filter ${c.label}`}
                  className="w-4 h-4 rounded-full cursor-pointer transition-transform hover:scale-110"
                  style={{
                    backgroundColor: c.swatch,
                    outline:
                      colorFilter === c.id
                        ? "2px solid var(--text-primary)"
                        : "none",
                    outlineOffset: "1px",
                  }}
                />
              ))}
            </div>

            {annotations.length > 0 && (
              <button
                type="button"
                onClick={onSendHighlightsToNote}
                className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                style={{ color: "var(--accent)" }}
                title="Create a Kanso Note from all highlights"
              >
                <FileText className="w-3 h-3" />
                <span>Send to Note</span>
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
            {filteredAnnotations.length === 0 ? (
              <div
                className="py-10 px-4 text-center space-y-1.5"
                style={{ color: "var(--text-muted)" }}
              >
                <Highlighter className="w-6 h-6 mx-auto opacity-40" />
                <p
                  className="text-xs font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  {annotations.length === 0
                    ? "No highlights yet"
                    : "No highlights in this color"}
                </p>
                <p className="text-[11px] leading-relaxed">
                  Select any text in an AI reply or prompt to highlight and jot down takeaways.
                </p>
              </div>
            ) : (
              filteredAnnotations.map((ann) => {
                const colorMeta =
                  HIGHLIGHT_COLORS.find((c) => c.id === ann.color) ||
                  HIGHLIGHT_COLORS[0];
                const turnNum = turnIndexMap.get(ann.turnId);
                const isActive = activeAnnotationId === ann.id;
                return (
                  <div
                    key={ann.id}
                    onClick={() => {
                      onFocusAnnotation(ann);
                      if (isMobile) onCloseMobile();
                    }}
                    className="rounded-lg border p-2.5 space-y-2 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: isActive
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span
                        className="inline-flex items-center gap-1.5 font-mono"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: colorMeta.swatch }}
                        />
                        <span>{turnNum ? `Turn #${turnNum}` : "Highlight"}</span>
                      </span>

                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {HIGHLIGHT_COLORS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              onUpdateAnnotation(ann.id, { color: c.id })
                            }
                            aria-label={`Set color ${c.label}`}
                            className="w-2.5 h-2.5 rounded-full cursor-pointer"
                            style={{
                              backgroundColor: c.swatch,
                              opacity: ann.color === c.id ? 1 : 0.45,
                            }}
                          />
                        ))}
                        <button
                          type="button"
                          onClick={() => onDeleteAnnotation(ann.id)}
                          aria-label="Delete highlight"
                          className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer ml-1"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <p
                      className="text-[11.5px] italic line-clamp-3 leading-relaxed"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      &ldquo;{ann.quoteText}&rdquo;
                    </p>

                    <textarea
                      value={ann.comment}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        onUpdateAnnotation(ann.id, { comment: e.target.value })
                      }
                      placeholder="Add takeaway..."
                      rows={2}
                      className="w-full p-2 rounded-lg border text-xs outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] resize-y placeholder:opacity-50"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    />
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
          <AiVaultConnectionsPanel
            chat={chat}
            allNotes={allNotes}
            allBooks={allBooks}
            isOpenDesktop
            isOpenMobile={false}
            embedded
            mode={connMode}
            onModeChange={onConnModeChange}
            onToggleNoteLink={onToggleNoteLink}
            onToggleBookLink={onToggleBookLink}
            onJumpToNote={onJumpToNote}
            onJumpToBookLocation={onJumpToBookLocation}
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
          aria-label="AI Vault inspector"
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
