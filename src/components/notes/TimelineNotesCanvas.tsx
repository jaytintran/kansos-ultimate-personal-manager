import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Check,
  Clock,
  MoreVertical,
  Plus,
  Tag,
  X,
} from "lucide-react";
import type { Entry, NoteBodyRecord, NoteNotebook } from "../../types";
import {
  formatCompactDayHeading,
  formatTime,
  getEffectiveSortIso,
  getEffectiveSortMs,
  getEntryDayKey,
} from "../../utils/date";
import { getNoteEffectiveMeta } from "../../lib/notePreviewCache";
import { NotePageIcon } from "../IconLibrary";

const TIMELINE_BATCH_SIZE = 48;

interface TimelineNotesCanvasProps {
  notes: Entry[];
  allTimelineNotes: Entry[];
  allWorkspaceTags: string[];
  selectedTag: string;
  onSelectTag: (tag: string) => void;
  sortDir: "asc" | "desc";
  onToggleSortDir: () => void;
  notebookMap: Map<string, NoteNotebook>;
  noteBodiesMap?: Map<string, NoteBodyRecord>;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  timeFormat: "12h" | "24h";
  onOpenNote: (
    noteId: string,
    options?: { newTab?: boolean; preview?: boolean },
  ) => void;
  onUpdateNoteTags: (noteId: string, tags: string[]) => void;
  onOpenContextMenu: (note: Entry, e: React.MouseEvent) => void;
  onCreateTimelineNote: () => void;
}

interface TimelineNoteItemProps {
  note: Entry;
  timeLabel: string;
  notebookName: string | null;
  previewText: string;
  selectedTag: string;
  isTagPopoverOpen: boolean;
  newTagInput: string;
  allWorkspaceTags: string[];
  popoverRef: React.RefObject<HTMLDivElement | null>;
  tagInputRef: React.RefObject<HTMLInputElement | null>;
  onOpenNote: (
    noteId: string,
    options?: { newTab?: boolean; preview?: boolean },
  ) => void;
  onOpenContextMenu: (note: Entry, e: React.MouseEvent) => void;
  onToggleTagPopover: (noteId: string) => void;
  onCloseTagPopover: () => void;
  onNewTagInputChange: (val: string) => void;
  onAddTag: (note: Entry, rawTag: string) => void;
  onToggleTagOnNote: (note: Entry, tag: string) => void;
  onRemoveTagFromNote: (note: Entry, tag: string) => void;
  onSelectTag: (tag: string) => void;
  normalizeTag: (raw: string) => string;
}

const TimelineNoteItem = React.memo<TimelineNoteItemProps>(
  ({
    note,
    timeLabel,
    notebookName,
    previewText,
    selectedTag,
    isTagPopoverOpen,
    newTagInput,
    allWorkspaceTags,
    popoverRef,
    tagInputRef,
    onOpenNote,
    onOpenContextMenu,
    onToggleTagPopover,
    onCloseTagPopover,
    onNewTagInputChange,
    onAddTag,
    onToggleTagOnNote,
    onRemoveTagFromNote,
    onSelectTag,
    normalizeTag,
  }) => {
    return (
      <div
        className="relative flex items-start gap-2.5 sm:gap-3"
        style={{
          contentVisibility: isTagPopoverOpen ? "visible" : "auto",
          containIntrinsicSize: "auto 96px",
        }}
      >
        {/* Spine Node */}
        <div className="relative z-10 shrink-0 pt-3">
          <span
            className="w-5 h-5 rounded-full flex items-center justify-center border"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-strong)",
            }}
          >
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: "var(--accent)" }}
            />
          </span>
        </div>

        {/* Note Card */}
        <div
          role="button"
          tabIndex={0}
          data-no-preview-promote="true"
          onClick={(e) =>
            onOpenNote(note.id, {
              newTab: e.ctrlKey || e.metaKey,
            })
          }
          onDoubleClick={(e) => {
            e.stopPropagation();
            onOpenNote(note.id, { preview: false });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpenNote(note.id, {
                newTab: e.ctrlKey || e.metaKey,
              });
            }
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            onOpenContextMenu(note, e);
          }}
          className="group relative flex-1 min-w-0 rounded-xl border px-3.5 py-2.5 transition-colors hover:border-[var(--border-strong)] cursor-pointer text-left"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: isTagPopoverOpen
              ? "var(--accent)"
              : "var(--border-subtle)",
          }}
        >
          {/* Row Header */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <NotePageIcon
                icon={note.icon}
                className="w-4 h-4 shrink-0"
                style={{
                  color: note.icon ? "var(--accent)" : "var(--text-muted)",
                }}
              />
              <h3
                className="text-sm font-semibold truncate group-hover:text-[var(--accent)] transition-colors"
                style={{ color: "var(--text-primary)" }}
              >
                {note.title || "Untitled Note"}
              </h3>
              <span
                className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                <Clock className="w-3 h-3 opacity-75" />
                <span>{timeLabel}</span>
              </span>
            </div>

            {/* Row Header Quick Tag Popover Button + More */}
            <div className="relative flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleTagPopover(note.id);
                }}
                aria-expanded={isTagPopoverOpen}
                aria-label="Add or manage tags"
                title="Add or manage tags"
                className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{
                  backgroundColor: isTagPopoverOpen
                    ? "var(--accent-soft)"
                    : "var(--bg-canvas)",
                  borderColor: isTagPopoverOpen
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: isTagPopoverOpen
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <Tag className="w-3 h-3" />
                <span className="hidden sm:inline">Tag</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenContextMenu(note, e);
                }}
                aria-label="More actions"
                title="More actions"
                className="h-7 w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>

              {isTagPopoverOpen && (
                <div
                  ref={popoverRef}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border p-2.5 space-y-2.5 z-40"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-semibold uppercase tracking-[0.06em]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Add Tag
                    </span>
                    <button
                      type="button"
                      onClick={onCloseTagPopover}
                      className="h-5 w-5 flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onAddTag(note, newTagInput);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      ref={tagInputRef}
                      type="text"
                      value={newTagInput}
                      onChange={(e) => onNewTagInputChange(e.target.value)}
                      placeholder="Type tag name..."
                      className="flex-1 min-w-0 h-7 px-2 rounded-lg border text-xs outline-none"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <button
                      type="submit"
                      disabled={!normalizeTag(newTagInput)}
                      className="h-7 px-2 rounded-lg text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Add
                    </button>
                  </form>

                  {allWorkspaceTags.length > 0 && (
                    <div className="space-y-1">
                      <span
                        className="text-[10.5px] font-medium block"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Existing tags
                      </span>
                      <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                        {allWorkspaceTags.map((tag) => {
                          const active = (note.tags || []).some(
                            (t) => t.toLowerCase() === tag.toLowerCase(),
                          );
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => onToggleTagOnNote(note, tag)}
                              className="h-6 px-2 rounded-md border text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                              style={{
                                backgroundColor: active
                                  ? "var(--accent-soft)"
                                  : "var(--bg-surface)",
                                borderColor: active
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                              }}
                            >
                              {active && <Check className="w-2.5 h-2.5" />}
                              <span>#{tag}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Preview */}
          {previewText && (
            <p
              className="mt-1.5 text-xs leading-relaxed line-clamp-2"
              style={{ color: "var(--text-secondary)" }}
            >
              {previewText}
            </p>
          )}

          {/* Bottom Chips: Notebook + Tags */}
          {(notebookName || (note.tags || []).length > 0) && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {notebookName && (
                <span
                  className="px-2 py-0.5 rounded-md border text-[11px] font-medium"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {notebookName}
                </span>
              )}
              {(note.tags || []).map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTag(selectedTag === tag ? "all" : tag);
                    }}
                    className="cursor-pointer hover:opacity-80"
                    title={`Filter by #${tag}`}
                  >
                    #{tag}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveTagFromNote(note, tag);
                    }}
                    aria-label={`Remove tag ${tag}`}
                    title={`Remove #${tag}`}
                    className="hover:opacity-70 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  },
);

export const TimelineNotesCanvas: React.FC<TimelineNotesCanvasProps> = ({
  notes,
  allTimelineNotes,
  allWorkspaceTags,
  selectedTag,
  onSelectTag,
  sortDir,
  onToggleSortDir,
  notebookMap,
  noteBodiesMap,
  scrollContainerRef,
  timeFormat,
  onOpenNote,
  onUpdateNoteTags,
  onOpenContextMenu,
  onCreateTimelineNote,
}) => {
  const [tagPopoverNoteId, setTagPopoverNoteId] = useState<string | null>(null);
  const [newTagInput, setNewTagInput] = useState("");
  const [visibleLimit, setVisibleLimit] = useState<number>(TIMELINE_BATCH_SIZE);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const tagInputRef = useRef<HTMLInputElement | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleLimit(TIMELINE_BATCH_SIZE);
  }, [selectedTag, sortDir, notes.length]);

  useEffect(() => {
    if (!tagPopoverNoteId) return;
    const onDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setTagPopoverNoteId(null);
        setNewTagInput("");
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTagPopoverNoteId(null);
        setNewTagInput("");
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [tagPopoverNoteId]);

  useEffect(() => {
    if (!tagPopoverNoteId) return;
    const timer = window.setTimeout(() => tagInputRef.current?.focus(), 10);
    return () => window.clearTimeout(timer);
  }, [tagPopoverNoteId]);

  const timelineTagStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of allTimelineNotes) {
      for (const raw of note.tags || []) {
        const tag = raw.trim();
        if (!tag) continue;
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) =>
      b[1] - a[1] || a[0].localeCompare(b[0]),
    );
  }, [allTimelineNotes]);

  const dayGroups = useMemo(() => {
    const groups = new Map<string, Entry[]>();
    for (const note of notes) {
      const dayKey = getEntryDayKey(note, { logCreatedOnly: false });
      const list = groups.get(dayKey) ?? [];
      list.push(note);
      groups.set(dayKey, list);
    }

    const dirMul = sortDir === "asc" ? 1 : -1;
    return Array.from(groups.entries())
      .sort(([dayA], [dayB]) => dayA.localeCompare(dayB) * dirMul)
      .map(([dayKey, items]) => ({
        dayKey,
        heading: formatCompactDayHeading(dayKey),
        notes: [...items].sort(
          (a, b) =>
            (getEffectiveSortMs(a) - getEffectiveSortMs(b)) * dirMul ||
            a.id.localeCompare(b.id),
        ),
      }));
  }, [notes, sortDir]);

  const { visibleDayGroups, hasMore } = useMemo(() => {
    let remaining = visibleLimit;
    let totalCount = 0;
    let shownCount = 0;
    const out: Array<{
      dayKey: string;
      heading: string;
      totalInDay: number;
      notes: Entry[];
    }> = [];

    for (const group of dayGroups) {
      totalCount += group.notes.length;
      if (remaining <= 0) continue;
      const slice = group.notes.slice(0, remaining);
      remaining -= slice.length;
      shownCount += slice.length;
      out.push({
        dayKey: group.dayKey,
        heading: group.heading,
        totalInDay: group.notes.length,
        notes: slice,
      });
    }

    return {
      visibleDayGroups: out,
      hasMore: totalCount > shownCount,
    };
  }, [dayGroups, visibleLimit]);

  useEffect(() => {
    if (!hasMore) return;
    const sentinel = loadMoreSentinelRef.current;
    const rootEl = scrollContainerRef?.current ?? null;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleLimit((prev) =>
            prev >= notes.length ? prev : prev + TIMELINE_BATCH_SIZE,
          );
        }
      },
      { root: rootEl, rootMargin: "420px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, notes.length, visibleLimit, scrollContainerRef]);

  useEffect(() => {
    if (!hasMore) return;
    const rootEl = scrollContainerRef?.current;
    if (!rootEl) return;
    const onScroll = () => {
      if (rootEl.scrollHeight - rootEl.scrollTop - rootEl.clientHeight < 480) {
        setVisibleLimit((prev) =>
          prev >= notes.length ? prev : prev + TIMELINE_BATCH_SIZE,
        );
      }
    };
    rootEl.addEventListener("scroll", onScroll, { passive: true });
    return () => rootEl.removeEventListener("scroll", onScroll);
  }, [hasMore, notes.length, scrollContainerRef]);

  const normalizeTag = useCallback(
    (raw: string) => raw.trim().replace(/^#+/, ""),
    [],
  );

  const handleToggleTagPopover = useCallback((noteId: string) => {
    setNewTagInput("");
    setTagPopoverNoteId((prev) => (prev === noteId ? null : noteId));
  }, []);

  const handleCloseTagPopover = useCallback(() => {
    setTagPopoverNoteId(null);
    setNewTagInput("");
  }, []);

  const handleAddTagToNote = useCallback(
    (note: Entry, rawTag: string) => {
      const clean = normalizeTag(rawTag);
      if (!clean) return;
      const current = note.tags || [];
      if (current.some((t) => t.toLowerCase() === clean.toLowerCase())) {
        setNewTagInput("");
        return;
      }
      onUpdateNoteTags(note.id, [...current, clean]);
      setNewTagInput("");
    },
    [normalizeTag, onUpdateNoteTags],
  );

  const handleToggleTagOnNote = useCallback(
    (note: Entry, tag: string) => {
      const current = note.tags || [];
      const exists = current.some((t) => t.toLowerCase() === tag.toLowerCase());
      if (exists) {
        onUpdateNoteTags(
          note.id,
          current.filter((t) => t.toLowerCase() !== tag.toLowerCase()),
        );
      } else {
        onUpdateNoteTags(note.id, [...current, tag]);
      }
    },
    [onUpdateNoteTags],
  );

  const handleRemoveTagFromNote = useCallback(
    (note: Entry, tag: string) => {
      onUpdateNoteTags(
        note.id,
        (note.tags || []).filter((t) => t !== tag),
      );
    },
    [onUpdateNoteTags],
  );

  return (
    <div className="space-y-5">
      {/* Quick Tag Filter Bar & Chronological Direction */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          <button
            type="button"
            onClick={() => onSelectTag("all")}
            className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            style={{
              backgroundColor:
                selectedTag === "all"
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
              borderColor:
                selectedTag === "all"
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              color:
                selectedTag === "all"
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            <span>All</span>
            <span className="font-mono tabular-nums text-[10.5px] opacity-75">
              {allTimelineNotes.length}
            </span>
          </button>

          {timelineTagStats.map(([tag, count]) => {
            const active = selectedTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => onSelectTag(active ? "all" : tag)}
                className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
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
                <span>#{tag}</span>
                <span className="font-mono tabular-nums text-[10.5px] opacity-75">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onToggleSortDir}
          title={
            sortDir === "desc"
              ? "Showing newest first (click for oldest first)"
              : "Showing oldest first (click for newest first)"
          }
          className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          {sortDir === "desc" ? (
            <ArrowDown className="w-3.5 h-3.5" />
          ) : (
            <ArrowUp className="w-3.5 h-3.5" />
          )}
          <span>{sortDir === "desc" ? "Newest first" : "Oldest first"}</span>
        </button>
      </div>

      {/* Empty State */}
      {dayGroups.length === 0 ? (
        <div
          className="rounded-xl border border-dashed py-14 px-4 text-center space-y-2"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <CalendarDays className="w-6 h-6 mx-auto opacity-55" />
          <p
            className="text-sm font-medium"
            style={{ color: "var(--text-primary)" }}
          >
            {allTimelineNotes.length === 0
              ? "No Timeline notes yet"
              : "No matching Timeline notes"}
          </p>
          <p className="text-xs max-w-md mx-auto">
            {allTimelineNotes.length === 0
              ? "Notes created in Timeline View or synced to the Timeline spine are organized here chronologically."
              : "Try clearing your search query or switching the active tag filter."}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
            {selectedTag !== "all" && (
              <button
                type="button"
                onClick={() => onSelectTag("all")}
                className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                Show all tags
              </button>
            )}
            <button
              type="button"
              onClick={onCreateTimelineNote}
              className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Timeline Note</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {visibleDayGroups.map((group) => (
            <section
              key={group.dayKey}
              className="space-y-2.5"
              style={{
                contentVisibility: "auto",
                containIntrinsicSize: "auto 220px",
              }}
            >
              {/* Day Header */}
              <div className="flex items-center gap-2.5">
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold tracking-tight"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <CalendarDays
                    className="w-3.5 h-3.5"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>{group.heading}</span>
                </span>
                <div
                  className="flex-1 h-px"
                  style={{ backgroundColor: "var(--border-subtle)" }}
                />
                <span
                  className="text-[11px] font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {group.totalInDay}{" "}
                  {group.totalInDay === 1 ? "note" : "notes"}
                </span>
              </div>

              {/* Vertical Date Spine for Day */}
              <div className="relative pl-1">
                {group.notes.length > 1 && (
                  <div
                    aria-hidden="true"
                    className="absolute left-[13.5px] top-5 bottom-5 w-px pointer-events-none"
                    style={{ backgroundColor: "var(--spine-line)" }}
                  />
                )}

                <div className="space-y-2">
                  {group.notes.map((note) => {
                    const effectiveIso = getEffectiveSortIso(note);
                    const timeLabel = formatTime(effectiveIso, timeFormat);
                    const nb = note.notebookId
                      ? notebookMap.get(note.notebookId)
                      : null;
                    const { previewText } = getNoteEffectiveMeta(
                      note,
                      noteBodiesMap,
                    );
                    const isTagPopoverOpen = tagPopoverNoteId === note.id;

                    return (
                      <TimelineNoteItem
                        key={note.id}
                        note={note}
                        timeLabel={timeLabel}
                        notebookName={nb?.name ?? null}
                        previewText={previewText}
                        selectedTag={selectedTag}
                        isTagPopoverOpen={isTagPopoverOpen}
                        newTagInput={isTagPopoverOpen ? newTagInput : ""}
                        allWorkspaceTags={allWorkspaceTags}
                        popoverRef={popoverRef}
                        tagInputRef={tagInputRef}
                        onOpenNote={onOpenNote}
                        onOpenContextMenu={onOpenContextMenu}
                        onToggleTagPopover={handleToggleTagPopover}
                        onCloseTagPopover={handleCloseTagPopover}
                        onNewTagInputChange={setNewTagInput}
                        onAddTag={handleAddTagToNote}
                        onToggleTagOnNote={handleToggleTagOnNote}
                        onRemoveTagFromNote={handleRemoveTagFromNote}
                        onSelectTag={onSelectTag}
                        normalizeTag={normalizeTag}
                      />
                    );
                  })}
                </div>
              </div>
            </section>
          ))}

          {hasMore && (
            <div
              ref={loadMoreSentinelRef}
              className="h-4 w-full"
              aria-hidden="true"
            />
          )}
        </div>
      )}
    </div>
  );
};
