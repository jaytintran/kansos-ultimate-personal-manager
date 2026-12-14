import React, { useCallback, useEffect, useRef } from "react";
import {
  BookOpen,
  Check,
  GitBranch,
  GripVertical,
  ListChecks,
  MoreVertical,
  Pin,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { BookFormat, Entry } from "../../types";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import type { NoteVisibleProperties } from "./NoteGridCard";
import { TruncatedNoteTitle } from "./TruncatedNoteTitle";

const LEGACY_EMOJI_ICON_MAP: Record<string, string> = {
  "📚": "BookOpen",
  "🌿": "Leaf",
  "✍️": "PenLine",
  "📓": "NotebookPen",
  "📝": "FileText",
};

function resolveNotebookIconName(rawIcon?: string | null): string {
  if (!rawIcon) return "BookOpen";
  if (LEGACY_EMOJI_ICON_MAP[rawIcon]) return LEGACY_EMOJI_ICON_MAP[rawIcon];
  return rawIcon;
}

export type TableSecondColMode =
  | "notebook"
  | "book_location"
  | "book_title_page"
  | "list_item_list";

export interface NoteRowBookColInfo {
  bookTitle: string;
  locationLabel: string;
  canJump: boolean;
  jumpPayload?: {
    bookId: string;
    bookTitle: string;
    bookAuthor?: string;
    bookFormat: BookFormat;
    unitIndex: number;
    scrollRatio: number;
    locationLabel: string;
  };
}

export interface NoteRowListColInfo {
  itemTitle: string;
  listTitle?: string;
  extraCount: number;
  jumpItemId?: string;
}

export interface NoteListRowProps {
  note: Entry;
  anchorKey: string;
  secondColMode: TableSecondColMode;
  wordCount: number;
  updatedDay: string;
  notebookId: string | null;
  notebookName: string | null;
  notebookIcon: string | null;
  parentTitle: string | null;
  showParentSubtitle: boolean;
  subCount: number;
  quote?: string;
  bookColInfo: NoteRowBookColInfo | null;
  listColInfo: NoteRowListColInfo | null;
  visibleProps: NoteVisibleProperties;
  selectedTag: string;
  isSelected: boolean;
  showCheckbox: boolean;
  isBeingDragged: boolean;
  dropPosition: "before" | "after" | "nest" | null;
  isKeyboardFocused: boolean;
  isIconPickerOpen: boolean;
  bulkIconCount: number;
  onRegisterRef: (noteId: string, el: HTMLElement | null) => void;
  onDragStartNote: (noteId: string, e: React.DragEvent) => void;
  onDragEndNote: () => void;
  onDragOverRow: (noteId: string, e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeaveNote: (noteId: string, e: React.DragEvent<HTMLDivElement>) => void;
  onDropRow: (noteId: string, e: React.DragEvent<HTMLDivElement>) => void;
  onClickNote: (noteId: string, e: React.MouseEvent) => void;
  onAuxClickNote?: (noteId: string, e: React.MouseEvent) => void;
  onDoubleClickNote: (noteId: string, e: React.MouseEvent) => void;
  onContextMenuNote: (note: Entry, e: React.MouseEvent) => void;
  onLongPressNote?: (note: Entry) => void;
  onToggleSelect: (noteId: string) => void;
  onGripPointerDown: (noteId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onGripPointerMove: (noteId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onGripPointerUp: (noteId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onGripPointerCancel: () => void;
  onToggleIconPicker: (noteId: string, anchorKey: string) => void;
  onCloseIconPicker: () => void;
  onApplyNoteIcon: (noteId: string, nextIcon: string) => void;
  onDrillParent: (noteId: string) => void;
  onSelectNotebookScope: (notebookId: string, preview: boolean) => void;
  onJumpToBookLocation?: (target: NonNullable<NoteRowBookColInfo["jumpPayload"]>) => void;
  onJumpToListItem?: (itemId: string) => void;
  onToggleTagFilter: (tag: string) => void;
  onTogglePinNote: (noteId: string, pinned: boolean) => void;
  onRestoreNote: (noteId: string) => void;
  onDeleteNotePermanently: (noteId: string) => void;
}

export const NoteListRow = React.memo<NoteListRowProps>(
  ({
    note,
    anchorKey,
    secondColMode,
    wordCount,
    updatedDay,
    notebookId,
    notebookName,
    notebookIcon,
    parentTitle,
    showParentSubtitle,
    subCount,
    quote,
    bookColInfo,
    listColInfo,
    visibleProps,
    selectedTag,
    isSelected,
    showCheckbox,
    isBeingDragged,
    dropPosition,
    isKeyboardFocused,
    isIconPickerOpen,
    bulkIconCount,
    onRegisterRef,
    onDragStartNote,
    onDragEndNote,
    onDragOverRow,
    onDragLeaveNote,
    onDropRow,
    onClickNote,
    onAuxClickNote,
    onDoubleClickNote,
    onContextMenuNote,
    onLongPressNote,
    onToggleSelect,
    onGripPointerDown,
    onGripPointerMove,
    onGripPointerUp,
    onGripPointerCancel,
    onToggleIconPicker,
    onCloseIconPicker,
    onApplyNoteIcon,
    onDrillParent,
    onSelectNotebookScope,
    onJumpToBookLocation,
    onJumpToListItem,
    onToggleTagFilter,
    onTogglePinNote,
    onRestoreNote,
    onDeleteNotePermanently,
  }) => {
    const longPressTimerRef = useRef<number | null>(null);
    const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);
    const suppressClickRef = useRef(false);

    const cancelLongPress = useCallback(() => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      longPressOriginRef.current = null;
    }, []);

    useEffect(() => cancelLongPress, [cancelLongPress]);

    const handlePointerDown = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (!onLongPressNote || e.pointerType === "mouse") return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('button, a, input, [role="button"], [data-drag-grip="true"]')) {
          return;
        }
        cancelLongPress();
        longPressOriginRef.current = { x: e.clientX, y: e.clientY };
        longPressTimerRef.current = window.setTimeout(() => {
          longPressTimerRef.current = null;
          longPressOriginRef.current = null;
          suppressClickRef.current = true;
          if (typeof window !== "undefined") {
            window.getSelection?.()?.removeAllRanges();
          }
          if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
            navigator.vibrate(12);
          }
          onLongPressNote(note);
        }, 450);
      },
      [cancelLongPress, note, onLongPressNote],
    );

    const handlePointerMove = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (!longPressOriginRef.current || e.pointerType === "mouse") return;
        if (
          Math.hypot(
            e.clientX - longPressOriginRef.current.x,
            e.clientY - longPressOriginRef.current.y,
          ) > 8
        ) {
          cancelLongPress();
        }
      },
      [cancelLongPress],
    );

    return (
      <div
        data-no-preview-promote="true"
        ref={(el) => onRegisterRef(note.id, el)}
        draggable={!note.archived}
        onDragStart={(e) => onDragStartNote(note.id, e)}
        onDragEnd={onDragEndNote}
        onDragOver={(e) => onDragOverRow(note.id, e)}
        onDragLeave={(e) => onDragLeaveNote(note.id, e)}
        onDrop={(e) => onDropRow(note.id, e)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={cancelLongPress}
        onPointerCancel={cancelLongPress}
        onClick={(e) => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          onClickNote(note.id, e);
        }}
        onAuxClick={(e) => {
          if (e.button === 1 && onAuxClickNote) {
            e.preventDefault();
            e.stopPropagation();
            onAuxClickNote(note.id, e);
          }
        }}
        onDoubleClick={(e) => onDoubleClickNote(note.id, e)}
        onContextMenu={(e) => {
          cancelLongPress();
          if (
            onLongPressNote &&
            typeof window !== "undefined" &&
            window.innerWidth < 1024
          ) {
            e.preventDefault();
            e.stopPropagation();
            onLongPressNote(note);
            return;
          }
          onContextMenuNote(note, e);
        }}
        style={{
          contentVisibility: "auto",
          containIntrinsicSize: visibleProps.wrapTitle ? "auto 48px" : "auto 38px",
          WebkitTouchCallout: "none",
          backgroundColor:
            dropPosition === "nest" || isSelected || isKeyboardFocused
              ? "var(--accent-soft)"
              : undefined,
          ...(dropPosition
            ? {
                boxShadow:
                  dropPosition === "nest"
                    ? "inset 0 0 0 1.5px var(--accent)"
                    : dropPosition === "before"
                      ? "inset 0 2px 0 var(--accent)"
                      : "inset 0 -2px 0 var(--accent)",
              }
            : undefined),
        }}
        className={`group relative min-h-[38px] px-3 py-1.5 flex ${
          visibleProps.wrapTitle ? "items-start" : "items-center"
        } gap-3 cursor-pointer select-none lg:select-text transition-colors hover:bg-[var(--bg-surface-subtle)] ${
          !note.archived ? "cursor-grab active:cursor-grabbing" : ""
        } ${isBeingDragged ? "opacity-45 bg-[var(--accent-soft)]" : ""} ${
          isKeyboardFocused
            ? "ring-1 ring-inset ring-[var(--accent)]/60"
            : ""
        }`}
      >
        {dropPosition === "nest" && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <GitBranch className="w-3 h-3" />
            <span>Nest inside</span>
          </span>
        )}
        {/* Column 1: Page Title + Context + Sub-pages */}
        <div
          className={`flex ${
            visibleProps.wrapTitle ? "items-start" : "items-center"
          } gap-2 min-w-0 flex-1`}
        >
          {showCheckbox && !note.archived && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelect(note.id);
              }}
              aria-label={isSelected ? "Deselect note" : "Select note"}
              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                visibleProps.wrapTitle ? "mt-1" : ""
              }`}
              style={{
                backgroundColor: isSelected
                  ? "var(--accent)"
                  : "var(--bg-surface)",
                borderColor: isSelected
                  ? "var(--accent)"
                  : "var(--border-strong)",
                color: "var(--accent-fg)",
              }}
            >
              {isSelected && <Check className="w-2.5 h-2.5" />}
            </button>
          )}

          {!note.archived && (
            <div
              role="button"
              tabIndex={0}
              data-drag-grip="true"
              aria-label={`Reorder ${note.title || "Untitled Note"}`}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => onGripPointerDown(note.id, e)}
              onPointerMove={(e) => onGripPointerMove(note.id, e)}
              onPointerUp={(e) => onGripPointerUp(note.id, e)}
              onPointerCancel={onGripPointerCancel}
              className="touch-none select-none w-7 h-8 lg:w-5 lg:h-6 -ml-1.5 lg:-ml-1 flex items-center justify-center rounded text-[var(--text-muted)] cursor-grab active:cursor-grabbing shrink-0"
            >
              <GripVertical className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
            </div>
          )}

          {visibleProps.icon && (
            <div
              className="relative shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleIconPicker(note.id, anchorKey);
                }}
                title={
                  bulkIconCount > 1
                    ? `Change icon for ${bulkIconCount} selected notes`
                    : note.icon
                      ? "Change page icon"
                      : "Add page icon"
                }
                aria-label={note.icon ? "Change page icon" : "Add page icon"}
                aria-expanded={isIconPickerOpen}
                className={`w-6 h-6 -ml-1 rounded-md flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                  isIconPickerOpen ? "bg-[var(--bg-surface-hover)]" : ""
                }`}
                style={{
                  color: note.icon ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                <NotePageIcon icon={note.icon} className="w-3.5 h-3.5" />
              </button>

              <IconPickerPopover
                open={isIconPickerOpen}
                onClose={onCloseIconPicker}
                value={note.icon}
                onChange={(nextIcon) => onApplyNoteIcon(note.id, nextIcon)}
                onClear={() => onApplyNoteIcon(note.id, "")}
                allowClear
                clearLabel="Default"
                title={
                  bulkIconCount > 1
                    ? `Page Icon (${bulkIconCount} selected)`
                    : "Page Icon"
                }
                align="left"
              />
            </div>
          )}

          <div
            className={`flex ${
              visibleProps.wrapTitle
                ? "flex-wrap gap-x-2 gap-y-0.5 pt-[3px]"
                : "gap-2"
            } items-baseline min-w-0 flex-1`}
          >
            {visibleProps.wrapTitle ? (
              <span
                className="text-[13px] font-medium leading-snug break-words"
                style={{ color: "var(--text-primary)" }}
              >
                {note.title || "Untitled Note"}
              </span>
            ) : (
              <TruncatedNoteTitle
                as="span"
                title={note.title || "Untitled Note"}
                className="text-[13px] font-medium leading-snug"
                style={{ color: "var(--text-primary)" }}
              />
            )}
            {showParentSubtitle && parentTitle && (
              <span
                className="hidden sm:inline text-[11px] truncate max-w-[140px] shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                in {parentTitle}
              </span>
            )}
            {quote && (
              <span
                className="hidden xl:inline text-[11px] italic truncate max-w-[200px] shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                “{quote}”
              </span>
            )}
          </div>

          {subCount > 0 && !note.archived && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDrillParent(note.id);
              }}
              className={`h-5 px-1.5 inline-flex items-center gap-1 rounded text-[11px] font-mono tabular-nums transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent)] cursor-pointer shrink-0 ${
                visibleProps.wrapTitle ? "mt-0.5" : ""
              }`}
              style={{ color: "var(--text-muted)" }}
              title={`${subCount} ${subCount === 1 ? "sub-page" : "sub-pages"} (click to open)`}
              aria-label={`Open ${subCount} ${subCount === 1 ? "sub-page" : "sub-pages"}`}
            >
              <span>{subCount}</span>
              <GitBranch className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Column 2: Notebook / Book Location / Book+Page / List Item+List */}
        {visibleProps.context && (
          <div
            className={`hidden md:flex items-center w-[184px] shrink-0 min-w-0 ${
              visibleProps.wrapTitle ? "min-h-6" : ""
            }`}
          >
            {secondColMode === "book_title_page" && bookColInfo ? (
              bookColInfo.canJump &&
              bookColInfo.jumpPayload &&
              onJumpToBookLocation ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onJumpToBookLocation(bookColInfo.jumpPayload!);
                  }}
                  className="inline-flex items-center gap-1.5 min-w-0 max-w-full text-xs hover:text-[var(--accent)] transition-colors cursor-pointer text-left"
                  style={{ color: "var(--text-secondary)" }}
                  title={`${bookColInfo.bookTitle}${bookColInfo.locationLabel ? ` · ${bookColInfo.locationLabel}` : ""}`}
                >
                  <BookOpen
                    className="w-3 h-3 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <span className="truncate">{bookColInfo.bookTitle}</span>
                  {bookColInfo.locationLabel && (
                    <span
                      className="text-[11px] tabular-nums shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      · {bookColInfo.locationLabel}
                    </span>
                  )}
                </button>
              ) : (
                <span
                  className="inline-flex items-center gap-1.5 min-w-0 max-w-full text-xs"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <BookOpen
                    className="w-3 h-3 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <span className="truncate">{bookColInfo.bookTitle}</span>
                  {bookColInfo.locationLabel && (
                    <span
                      className="text-[11px] tabular-nums shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      · {bookColInfo.locationLabel}
                    </span>
                  )}
                </span>
              )
            ) : secondColMode === "list_item_list" && listColInfo ? (
              listColInfo.jumpItemId && onJumpToListItem ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onJumpToListItem(listColInfo.jumpItemId!);
                  }}
                  className="inline-flex items-center gap-1.5 min-w-0 max-w-full text-xs hover:text-[var(--accent)] transition-colors cursor-pointer text-left"
                  style={{ color: "var(--text-secondary)" }}
                  title={`${listColInfo.itemTitle}${listColInfo.listTitle ? ` · ${listColInfo.listTitle}` : ""}`}
                >
                  <ListChecks
                    className="w-3 h-3 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <span className="truncate">{listColInfo.itemTitle}</span>
                  {listColInfo.listTitle && (
                    <span
                      className="text-[11px] truncate max-w-[68px] shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      · {listColInfo.listTitle}
                    </span>
                  )}
                  {listColInfo.extraCount > 0 && (
                    <span
                      className="text-[10px] tabular-nums shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      +{listColInfo.extraCount}
                    </span>
                  )}
                </button>
              ) : (
                <span
                  className="inline-flex items-center gap-1.5 min-w-0 max-w-full text-xs"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <ListChecks
                    className="w-3 h-3 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <span className="truncate">{listColInfo.itemTitle}</span>
                  {listColInfo.listTitle && (
                    <span
                      className="text-[11px] truncate max-w-[68px] shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      · {listColInfo.listTitle}
                    </span>
                  )}
                </span>
              )
            ) : secondColMode === "book_location" &&
              note.bookLink?.locationLabel ? (
              <span
                className="text-[11px] tabular-nums truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {note.bookLink.locationLabel}
              </span>
            ) : notebookId && notebookName ? (
              <button
                type="button"
                data-no-preview-promote="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectNotebookScope(notebookId, false);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                }}
                className="inline-flex items-center gap-1.5 min-w-0 max-w-full text-xs hover:text-[var(--accent)] transition-colors cursor-pointer text-left"
                style={{ color: "var(--text-secondary)" }}
                title={`Open ${notebookName}`}
              >
                <DynamicIcon
                  name={resolveNotebookIconName(notebookIcon)}
                  className="w-3 h-3 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
                <span className="truncate">{notebookName}</span>
              </button>
            ) : (
              <span
                className="text-xs opacity-60"
                style={{ color: "var(--text-muted)" }}
              >
                Unfiled
              </span>
            )}
          </div>
        )}

        {/* Column 3: Tags (unboxed zero-pill style) */}
        {visibleProps.tags && (
          <div
            className={`hidden lg:flex items-center gap-1.5 w-[150px] shrink-0 overflow-hidden ${
              visibleProps.wrapTitle ? "min-h-6" : ""
            }`}
          >
            {note.tags && note.tags.length > 0 ? (
              note.tags.slice(0, 3).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleTagFilter(tag);
                  }}
                  className="text-[11px] truncate hover:underline cursor-pointer"
                  style={{
                    color:
                      selectedTag === tag
                        ? "var(--accent)"
                        : "var(--text-muted)",
                  }}
                >
                  #{tag}
                </button>
              ))
            ) : (
              <span
                className="text-[11px] opacity-40"
                style={{ color: "var(--text-muted)" }}
              >
                —
              </span>
            )}
          </div>
        )}

        {/* Column 4: Words */}
        {visibleProps.words && (
          <span
            className={`hidden xl:flex items-center justify-end w-[72px] shrink-0 text-right text-[11px] font-mono tabular-nums ${
              visibleProps.wrapTitle ? "min-h-6" : ""
            }`}
            style={{ color: "var(--text-muted)" }}
          >
            {wordCount}w
          </span>
        )}

        {/* Column 5: Updated */}
        {visibleProps.updated && (
          <span
            className={`flex items-center justify-end w-[92px] shrink-0 text-right text-[11px] font-mono tabular-nums ${
              visibleProps.wrapTitle ? "min-h-6" : ""
            }`}
            style={{ color: "var(--text-muted)" }}
          >
            {updatedDay}
          </span>
        )}

        {/* Column 6: Quick Row Actions */}
        <div
          className="w-[56px] shrink-0 flex items-center justify-end gap-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          {note.archived ? (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRestoreNote(note.id);
                }}
                title="Restore note"
                aria-label="Restore note"
                className="h-9 w-9 sm:h-6 sm:w-6 flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteNotePermanently(note.id);
                }}
                title="Delete permanently"
                aria-label="Delete permanently"
                className="h-9 w-9 sm:h-6 sm:w-6 flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--danger)" }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePinNote(note.id, !note.pinned);
                }}
                title={note.pinned ? "Unpin note" : "Pin note"}
                aria-label={note.pinned ? "Unpin note" : "Pin note"}
                aria-pressed={Boolean(note.pinned)}
                className={`h-9 w-9 sm:h-6 sm:w-6 flex items-center justify-center rounded transition-opacity hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                  note.pinned
                    ? "opacity-100"
                    : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                }`}
                style={{
                  color: note.pinned ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                <Pin className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (
                    onLongPressNote &&
                    typeof window !== "undefined" &&
                    window.innerWidth < 1024
                  ) {
                    onLongPressNote(note);
                    return;
                  }
                  onContextMenuNote(note, e);
                }}
                aria-label="Note actions"
                className="h-9 w-9 sm:h-6 sm:w-6 flex items-center justify-center rounded opacity-70 lg:opacity-60 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <MoreVertical className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    );
  },
);
