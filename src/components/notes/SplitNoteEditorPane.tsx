import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ExternalLink,
  FolderInput,
  MoreHorizontal,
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
import { AutoWrapTitleField } from "../ui/AutoWrapTitleField";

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
  onMobileBack?: () => void;
  compactHeader?: boolean;
}

export const SplitNoteEditorPane: React.FC<SplitNoteEditorPaneProps> = ({
  note,
  allActiveNotes,
  noteBodiesMap,
  subPages = [],
  onOpenNote,
  onRequestMoveNote,
  onTogglePin,
  onContextMenu,
  onMobileBack,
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
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setMoreMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreMenuOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreMenuOpen]);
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
      {/* Minimal Unified Split Canvas Header Bar */}
      <div
        onContextMenu={onContextMenu}
        className="shrink-0 h-10 px-3 sm:px-4 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {onMobileBack && (
            <button
              type="button"
              onClick={onMobileBack}
              aria-label="Back to list"
              className="md:hidden h-7 px-2 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {(onTogglePin || onRequestMoveNote || onOpenNote) && (
            <div ref={moreMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreMenuOpen((v) => !v)}
                aria-label="Note actions"
                title="More actions"
                className="h-7 w-7 flex items-center justify-center rounded-lg border hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                style={{
                  backgroundColor: moreMenuOpen
                    ? "var(--bg-surface-hover)"
                    : "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              {moreMenuOpen && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-48 rounded-xl border p-1 z-40 text-xs space-y-0.5"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  {onOpenNote && (
                    <button
                      type="button"
                      onClick={(e) => {
                        setMoreMenuOpen(false);
                        onOpenNote(note.id, {
                          newTab: e.ctrlKey || e.metaKey,
                          preview: false,
                        });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <ExternalLink
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <span>Open in Tab</span>
                    </button>
                  )}
                  {onTogglePin && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onTogglePin(note);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                      style={{
                        color: note.pinned
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <Pin className="w-3.5 h-3.5 shrink-0" />
                      <span>{note.pinned ? "Unpin Note" : "Pin Note"}</span>
                    </button>
                  )}
                  {onRequestMoveNote && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onRequestMoveNote(note);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <FolderInput className="w-3.5 h-3.5 shrink-0" />
                      <span>Move to Notebook…</span>
                    </button>
                  )}
                </div>
              )}
            </div>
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
          {/* Editable Note Title + Subtle Muted Metadata */}
          <div className="space-y-1.5">
            <AutoWrapTitleField
              entityKey={note.id}
              inputRef={titleTextareaRef}
              value={titleDraft}
              onChange={handleTitleChange}
              onBlur={() => flushTitleFor(note.id)}
              onEnter={() => flushTitleFor(note.id)}
              placeholder="Untitled Note"
              ariaLabel="Note title"
              className="font-display text-2xl sm:text-[26px] font-bold tracking-tight leading-snug placeholder:opacity-40"
              style={{
                color: "var(--text-primary)",
                fontFamily:
                  notesTypoPrefs.fontFamily === "mono"
                    ? resolveReaderFontFamilyCss("mono", "notes")
                    : undefined,
              }}
            />
            <div
              className="text-[11px] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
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
              {saveStatus === "saving" && (
                <>
                  <span>·</span>
                  <span>Saving…</span>
                </>
              )}
              {saveStatus === "saved" && (
                <>
                  <span>·</span>
                  <span
                    className="inline-flex items-center gap-0.5"
                    style={{ color: "var(--accent)" }}
                  >
                    <Check className="w-3 h-3" />
                    Saved
                  </span>
                </>
              )}
            </div>
          </div>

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
