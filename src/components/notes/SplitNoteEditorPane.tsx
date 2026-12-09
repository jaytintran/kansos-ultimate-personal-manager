import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  FolderInput,
  PanelRight,
  Pin,
} from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useBodyDraftSync } from "../../hooks/useBodyDraftSync";
import { useEntryContent } from "../../lib/bodyStore";
import { countWordsFromHtml, formatShortDate } from "../../utils/date";
import {
  buildReaderTypographyStyle,
  loadNotesDisplayPrefs,
  loadNotesPageDisplayPrefs,
  NOTES_DISPLAY_PREFS_SYNC_EVENT,
  NOTES_PAGE_DISPLAY_PREFS_SYNC_EVENT,
  resolveReaderFontFamilyCss,
  type NotesPageDisplayPrefs,
  type ReaderDisplayPrefs,
} from "../../utils/readerDisplayPrefs";
import type { Entry, NoteBodyRecord, NoteNotebook } from "../../types";
import { NotePageIcon } from "../IconLibrary";
import {
  normalizeEditorContent,
  TiptapEditor,
} from "../TiptapEditor";

interface SplitNoteEditorPaneProps {
  note: Entry;
  allActiveNotes: Entry[];
  noteBodiesMap?: Map<string, NoteBodyRecord>;
  subPages?: Entry[];
  notebookChain?: NoteNotebook[];
  onOpenNote?: (
    noteId: string,
    options?: { newTab?: boolean; preview?: boolean },
  ) => void;
  onRequestMoveNote?: (note: Entry) => void;
  onTogglePin?: (note: Entry) => void;
  onToggleConnections?: (noteId: string) => void;
  connectionsOpen?: boolean;
  onContextMenu?: (e: React.MouseEvent) => void;
  compactHeader?: boolean;
}

export const SplitNoteEditorPane: React.FC<SplitNoteEditorPaneProps> = ({
  note,
  allActiveNotes,
  noteBodiesMap,
  subPages = [],
  notebookChain = [],
  onOpenNote,
  onRequestMoveNote,
  onTogglePin,
  onToggleConnections,
  connectionsOpen = false,
  onContextMenu,
  compactHeader = false,
}) => {
  const { updateEntry, addNotePage } = useWorkspace();
  const { content: entryContent, isLoading: isBodyLoading } =
    useEntryContent(note);
  const resolvedContent =
    entryContent || noteBodiesMap?.get(note.id)?.content || "";
  const isWaitingForBody = isBodyLoading && !resolvedContent;

  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">(
    "idle",
  );
  const savedBadgeTimerRef = useRef<number | null>(null);

  const [notesTypoPrefs, setNotesTypoPrefs] = useState<ReaderDisplayPrefs>(
    loadNotesDisplayPrefs,
  );
  const [pageDisplayPrefs, setPageDisplayPrefs] =
    useState<NotesPageDisplayPrefs>(loadNotesPageDisplayPrefs);

  useEffect(() => {
    const syncDisplay = () => {
      setNotesTypoPrefs(loadNotesDisplayPrefs());
      setPageDisplayPrefs(loadNotesPageDisplayPrefs());
    };
    window.addEventListener(NOTES_DISPLAY_PREFS_SYNC_EVENT, syncDisplay);
    window.addEventListener(NOTES_PAGE_DISPLAY_PREFS_SYNC_EVENT, syncDisplay);
    return () => {
      window.removeEventListener(NOTES_DISPLAY_PREFS_SYNC_EVENT, syncDisplay);
      window.removeEventListener(
        NOTES_PAGE_DISPLAY_PREFS_SYNC_EVENT,
        syncDisplay,
      );
    };
  }, []);

  useEffect(() => {
    return () => {
      if (savedBadgeTimerRef.current) {
        window.clearTimeout(savedBadgeTimerRef.current);
      }
    };
  }, []);

  const markSaving = useCallback(() => {
    if (savedBadgeTimerRef.current) {
      window.clearTimeout(savedBadgeTimerRef.current);
    }
    setSaveStatus("saving");
  }, []);

  const markSavedTransient = useCallback(() => {
    setSaveStatus("saved");
    if (savedBadgeTimerRef.current) {
      window.clearTimeout(savedBadgeTimerRef.current);
    }
    savedBadgeTimerRef.current = window.setTimeout(() => {
      setSaveStatus("idle");
    }, 1400);
  }, []);

  const commitNoteBody = useCallback(
    (id: string, nextContent: string) => {
      updateEntry(id, { content: nextContent });
      markSavedTransient();
    },
    [updateEntry, markSavedTransient],
  );

  const {
    draft: bodyDraft,
    setDraft: setBodyDraft,
    flushNow: flushBodySave,
  } = useBodyDraftSync({
    entityId: note.id,
    persistedContent: resolvedContent,
    isLoading: isWaitingForBody,
    debounceMs: 800,
    normalizeInitial: normalizeEditorContent,
    onCommit: commitNoteBody,
  });

  const bodyDraftRef = useRef(bodyDraft);
  bodyDraftRef.current = bodyDraft;

  const handleBodyChange = useCallback(
    (nextHtml: string) => {
      if (nextHtml === bodyDraftRef.current) return;
      markSaving();
      setBodyDraft(nextHtml);
    },
    [markSaving, setBodyDraft],
  );

  // Editable inline title state with safe flush
  const [titleDraft, setTitleDraft] = useState(note.title || "");
  const titleDraftRef = useRef(titleDraft);
  titleDraftRef.current = titleDraft;
  const lastSavedTitleRef = useRef(note.title || "");
  const activeNoteIdRef = useRef(note.id);
  const titleTimerRef = useRef<number | null>(null);
  const titleTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const flushTitleFor = useCallback(
    (targetId: string) => {
      if (titleTimerRef.current) {
        window.clearTimeout(titleTimerRef.current);
        titleTimerRef.current = null;
      }
      if (!targetId) return;
      const trimmedOrRaw = titleDraftRef.current;
      if (trimmedOrRaw !== lastSavedTitleRef.current) {
        lastSavedTitleRef.current = trimmedOrRaw;
        updateEntry(targetId, { title: trimmedOrRaw });
        markSavedTransient();
      }
    },
    [updateEntry, markSavedTransient],
  );

  useEffect(() => {
    if (activeNoteIdRef.current !== note.id) {
      flushTitleFor(activeNoteIdRef.current);
      activeNoteIdRef.current = note.id;
      const incoming = note.title || "";
      titleDraftRef.current = incoming;
      lastSavedTitleRef.current = incoming;
      setTitleDraft(incoming);
    }
  }, [note.id, note.title, flushTitleFor]);

  useEffect(() => {
    if (
      activeNoteIdRef.current === note.id &&
      titleDraftRef.current === lastSavedTitleRef.current &&
      (note.title || "") !== lastSavedTitleRef.current
    ) {
      const incoming = note.title || "";
      titleDraftRef.current = incoming;
      lastSavedTitleRef.current = incoming;
      setTitleDraft(incoming);
    }
  }, [note.id, note.title]);

  useEffect(() => {
    return () => {
      flushTitleFor(activeNoteIdRef.current);
    };
  }, [flushTitleFor]);

  useEffect(() => {
    const el = titleTextareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [titleDraft, note.id]);

  const handleTitleChange = (nextVal: string) => {
    setTitleDraft(nextVal);
    titleDraftRef.current = nextVal;
    markSaving();
    if (titleTimerRef.current) {
      window.clearTimeout(titleTimerRef.current);
    }
    const targetId = note.id;
    titleTimerRef.current = window.setTimeout(() => {
      titleTimerRef.current = null;
      if (activeNoteIdRef.current !== targetId) return;
      if (titleDraftRef.current !== lastSavedTitleRef.current) {
        lastSavedTitleRef.current = titleDraftRef.current;
        updateEntry(targetId, { title: titleDraftRef.current });
        markSavedTransient();
      }
    }, 450);
  };

  const splitTypographyStyle = useMemo(
    () => buildReaderTypographyStyle(notesTypoPrefs, "notes"),
    [notesTypoPrefs],
  );

  const liveWordCount = useMemo(
    () => countWordsFromHtml(bodyDraft || ""),
    [bodyDraft],
  );

  const updatedLabel = useMemo(
    () => formatShortDate(note.updatedAt || note.createdAt),
    [note.updatedAt, note.createdAt],
  );

  const containerWidthStyle = useMemo<React.CSSProperties | undefined>(() => {
    const base: React.CSSProperties = {};
    if (
      !pageDisplayPrefs.unifyWidthGlobally ||
      pageDisplayPrefs.widthMode !== "full"
    ) {
      base.maxWidth = `${notesTypoPrefs.pageWidth}px`;
    }
    if (pageDisplayPrefs.pageStyle === "paper") {
      base.backgroundColor = "var(--bg-surface)";
      base.borderColor = "var(--border-subtle)";
    }
    return base;
  }, [
    pageDisplayPrefs.unifyWidthGlobally,
    pageDisplayPrefs.widthMode,
    pageDisplayPrefs.pageStyle,
    notesTypoPrefs.pageWidth,
  ]);

  return (
    <div
      className="flex-1 min-w-0 flex flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Compact Sticky Split Pane Header */}
      <div
        onContextMenu={onContextMenu}
        className={`shrink-0 ${
          compactHeader ? "px-4 py-2.5" : "px-5 lg:px-6 py-3"
        } border-b flex items-center justify-between gap-3`}
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <NotePageIcon
              icon={note.icon}
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <span className="font-display text-sm font-semibold truncate">
              {titleDraft.trim() || "Untitled Note"}
            </span>
            {saveStatus === "saving" && (
              <span
                className="text-[11px] shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                Saving…
              </span>
            )}
            {saveStatus === "saved" && (
              <span
                className="inline-flex items-center gap-0.5 text-[11px] shrink-0"
                style={{ color: "var(--accent)" }}
              >
                <Check className="w-3 h-3" />
                Saved
              </span>
            )}
          </div>
          <div
            className="text-[11px] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            {notebookChain.length > 0 && (
              <>
                <span className="truncate max-w-[200px]">
                  {notebookChain.map((nb) => nb.name).join(" / ")}
                </span>
                <span>·</span>
              </>
            )}
            <span>{liveWordCount} words</span>
            <span>·</span>
            <span>Updated {updatedLabel}</span>
            {subPages.length > 0 && (
              <>
                <span>·</span>
                <span>
                  {subPages.length} sub-page
                  {subPages.length === 1 ? "" : "s"}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onTogglePin && (
            <button
              type="button"
              onClick={() => onTogglePin(note)}
              className={`${
                compactHeader ? "h-7 px-2 text-[11px]" : "h-8 px-2.5 text-xs"
              } rounded-lg border font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap`}
              style={{
                backgroundColor: note.pinned
                  ? "var(--accent-soft)"
                  : "var(--bg-canvas)",
                borderColor: note.pinned
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: note.pinned ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Pin className="w-3.5 h-3.5" />
              <span>{note.pinned ? "Pinned" : "Pin"}</span>
            </button>
          )}
          {onRequestMoveNote && (
            <button
              type="button"
              onClick={() => onRequestMoveNote(note)}
              className={`${
                compactHeader ? "h-7 px-2 text-[11px]" : "h-8 px-2.5 text-xs"
              } rounded-lg border font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap`}
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <FolderInput className="w-3.5 h-3.5" />
              <span>Move</span>
            </button>
          )}
          {onToggleConnections && (
            <button
              type="button"
              onClick={() => onToggleConnections(note.id)}
              aria-pressed={connectionsOpen}
              className={`hidden lg:inline-flex ${
                compactHeader ? "h-7 px-2 text-[11px]" : "h-8 px-2.5 text-xs"
              } rounded-lg border font-medium items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap`}
              style={{
                backgroundColor: connectionsOpen
                  ? "var(--accent-soft)"
                  : "var(--bg-canvas)",
                borderColor: connectionsOpen
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: connectionsOpen
                  ? "var(--accent)"
                  : "var(--text-secondary)",
              }}
            >
              <PanelRight className="w-3.5 h-3.5" />
              <span>Connections</span>
            </button>
          )}
          {onOpenNote && (
            <button
              type="button"
              onClick={(e) =>
                onOpenNote(note.id, {
                  newTab: e.ctrlKey || e.metaKey,
                  preview: false,
                })
              }
              className={`${
                compactHeader ? "h-7 px-2.5 text-[11px]" : "h-8 px-3 text-xs"
              } rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap`}
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <span>Open in Tab</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Full Styled & Markdown-Editable Note Canvas */}
      <div
        data-reader-font={notesTypoPrefs.fontFamily}
        data-unify-content={
          pageDisplayPrefs.unifyPastedStyles ? "true" : "false"
        }
        data-page-style={pageDisplayPrefs.pageStyle}
        style={splitTypographyStyle}
        className="kanso-note-canvas kanso-note-editor-surface flex-1 min-h-0 overflow-y-auto px-6 py-5 pb-16"
      >
        <div
          style={containerWidthStyle}
          className={`mx-auto space-y-4 ${
            pageDisplayPrefs.pageStyle === "paper"
              ? "rounded-2xl border px-5 sm:px-8 py-5 sm:py-7 shadow-sm"
              : ""
          }`}
        >
          {/* Editable Note Title */}
          <textarea
            ref={titleTextareaRef}
            rows={1}
            value={titleDraft}
            onChange={(e) => handleTitleChange(e.target.value)}
            onBlur={() => flushTitleFor(note.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                flushTitleFor(note.id);
              }
            }}
            placeholder="Untitled Note"
            aria-label="Note title"
            className="w-full resize-none overflow-hidden bg-transparent font-display text-2xl sm:text-[26px] font-bold tracking-tight leading-tight outline-none placeholder:opacity-40"
            style={{
              color: "var(--text-primary)",
              fontFamily:
                notesTypoPrefs.fontFamily === "mono"
                  ? resolveReaderFontFamilyCss("mono", "notes")
                  : undefined,
            }}
          />

          {/* Tags Strip */}
          {note.tags && note.tags.length > 0 && (
            <div
              className="text-xs font-mono flex flex-wrap items-center gap-x-2.5 gap-y-1"
              style={{ color: "var(--accent)" }}
            >
              {note.tags.map((tag) => (
                <span key={tag}>#{tag}</span>
              ))}
            </div>
          )}

          {/* Markdown + Rich Block Editor */}
          {isWaitingForBody && !bodyDraft ? (
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Loading note content…
            </p>
          ) : (
            <div className="pt-1">
              <TiptapEditor
                docId={note.id}
                content={bodyDraft}
                onChange={handleBodyChange}
                onBlur={(ed) => {
                  const html = ed.getHTML();
                  const normalized = html === "<p></p>" ? "" : html;
                  if (normalized !== bodyDraftRef.current) {
                    setBodyDraft(normalized);
                  }
                  flushBodySave();
                }}
                variant="borderless"
                placeholder="Write Markdown (# Heading, - list, **bold**), type / for blocks, or [[ to link notes..."
                minHeight={360}
                allNotes={allActiveNotes}
                onOpenNote={(targetId, _title, opts) =>
                  onOpenNote?.(targetId, {
                    newTab: opts?.newTab,
                    preview: false,
                  })
                }
                onCreateLinkedNote={(linkTitle) =>
                  addNotePage({
                    title: linkTitle,
                    notebookId: note.notebookId ?? null,
                  })
                }
              />
            </div>
          )}

          {/* Sub-pages */}
          {subPages.length > 0 && (
            <div
              className="pt-4 border-t space-y-2"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div
                className="text-xs font-semibold"
                style={{ color: "var(--text-muted)" }}
              >
                Sub-pages ({subPages.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {subPages.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => onOpenNote?.(sub.id, { preview: false })}
                    className="h-7 px-2.5 rounded-lg border text-xs inline-flex items-center gap-1.5 hover:border-[var(--accent)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <NotePageIcon
                      icon={sub.icon}
                      className="w-3 h-3 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <span className="truncate max-w-[180px]">
                      {sub.title || "Untitled Note"}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
