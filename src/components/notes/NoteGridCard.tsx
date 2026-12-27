import React, { useCallback, useEffect, useRef } from "react";
import { Check, GitBranch, GripVertical, Link2, RotateCcw, Trash2 } from "lucide-react";
import type { Entry } from "../../types";
import { NotePageIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import { RichContent } from "../RichContent";
import { TruncatedNoteTitle } from "./TruncatedNoteTitle";

export interface NoteVisibleProperties {
  icon: boolean;
  wrapTitle: boolean;
  context: boolean;
  tags: boolean;
  words: boolean;
  updated: boolean;
  preview: boolean;
}

export interface NoteGridCardProps {
  note: Entry;
  anchorKey: string;
  cachedHtml: string;
  wordCount: number;
  updatedDay: string;
  notebookName: string | null;
  parentTitle: string | null;
  subCount: number;
  totalLinksCount: number;
  linkSummaryTooltip?: string;
  showContextName: boolean;
  showParentSubtitle: boolean;
  quote?: string;
  visibleProps: NoteVisibleProperties;
  isSelected: boolean;
  showCheckbox: boolean;
  isBeingDragged: boolean;
  dropPosition: "before" | "after" | "nest" | null;
  singleCol: boolean;
  isIconPickerOpen: boolean;
  bulkIconCount: number;
  onRegisterRef: (noteId: string, el: HTMLElement | null) => void;
  onDragStartNote: (noteId: string, e: React.DragEvent) => void;
  onDragEndNote: () => void;
  onDragOverNote: (noteId: string, e: React.DragEvent<HTMLElement>) => void;
  onDragLeaveNote: (noteId: string, e: React.DragEvent<HTMLElement>) => void;
  onDropNote: (noteId: string, e: React.DragEvent<HTMLElement>) => void;
  onClickNote: (noteId: string, e: React.MouseEvent) => void;
  onAuxClickNote?: (noteId: string, e: React.MouseEvent) => void;
  onDoubleClickNote: (noteId: string, e: React.MouseEvent) => void;
  onContextMenuNote: (note: Entry, e: React.MouseEvent) => void;
  onLongPressNote?: (note: Entry) => void;
  onGripPointerDown?: (noteId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onGripPointerMove?: (noteId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onGripPointerUp?: (noteId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onGripPointerCancel?: () => void;
  onToggleSelect: (noteId: string) => void;
  onToggleIconPicker: (noteId: string, anchorKey: string) => void;
  onCloseIconPicker: () => void;
  onApplyNoteIcon: (noteId: string, nextIcon: string) => void;
  onDrillParent: (noteId: string) => void;
  onRestoreNote: (noteId: string) => void;
  onDeleteNotePermanently: (noteId: string) => void;
}

export const NoteGridCard = React.memo<NoteGridCardProps>(
  ({
    note,
    anchorKey,
    cachedHtml,
    wordCount,
    updatedDay,
    notebookName,
    parentTitle,
    subCount,
    totalLinksCount,
    linkSummaryTooltip,
    showContextName,
    showParentSubtitle,
    quote,
    visibleProps,
    isSelected,
    showCheckbox,
    isBeingDragged,
    dropPosition,
    singleCol,
    isIconPickerOpen,
    bulkIconCount,
    onRegisterRef,
    onDragStartNote,
    onDragEndNote,
    onDragOverNote,
    onDragLeaveNote,
    onDropNote,
    onClickNote,
    onAuxClickNote,
    onDoubleClickNote,
    onContextMenuNote,
    onLongPressNote,
    onGripPointerDown,
    onGripPointerMove,
    onGripPointerUp,
    onGripPointerCancel,
    onToggleSelect,
    onToggleIconPicker,
    onCloseIconPicker,
    onApplyNoteIcon,
    onDrillParent,
    onRestoreNote,
    onDeleteNotePermanently,
  }) => {
    const isDropTarget = dropPosition !== null;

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
      (e: React.PointerEvent<HTMLElement>) => {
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
      (e: React.PointerEvent<HTMLElement>) => {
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

    const footerItems: React.ReactNode[] = [];
    if (visibleProps.updated) {
      footerItems.push(<span key="updated">{updatedDay}</span>);
    }
    if (visibleProps.words) {
      footerItems.push(<span key="words">{wordCount}w</span>);
    }
    if (visibleProps.context && showContextName && notebookName) {
      footerItems.push(<span key="ctx">{notebookName}</span>);
    }
    if (visibleProps.tags && note.tags.length > 0) {
      footerItems.push(
        <span key="tags">{note.tags.map((t) => `#${t}`).join(" ")}</span>,
      );
    }

    const hasQuote = Boolean(quote);
    const hasBodySection =
      visibleProps.preview || hasQuote || footerItems.length > 0;
    const hasRightHeaderBadges =
      (subCount > 0 && !note.archived) ||
      totalLinksCount > 0 ||
      note.archived;

    return (
      <article
        data-no-preview-promote="true"
        ref={(el) => onRegisterRef(note.id, el)}
        draggable={!note.archived}
        onDragStart={(e) => onDragStartNote(note.id, e)}
        onDragEnd={onDragEndNote}
        onDragOver={(e) => onDragOverNote(note.id, e)}
        onDragLeave={(e) => onDragLeaveNote(note.id, e)}
        onDrop={(e) => onDropNote(note.id, e)}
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
        className={`group relative h-full rounded-xl border flex flex-col cursor-pointer select-none lg:select-text transition-all duration-150 hover:border-[var(--border-strong)] ${
          visibleProps.preview ? "min-h-[164px]" : ""
        } ${
          !note.archived ? "cursor-grab active:cursor-grabbing" : ""
        } ${isBeingDragged ? "opacity-45 scale-[0.98]" : ""} ${
          dropPosition === "nest"
            ? "ring-2 ring-[var(--accent)]"
            : isSelected
              ? "ring-1 ring-[var(--accent)]/70 ring-offset-1 ring-offset-[var(--bg-canvas)]"
              : ""
        }`}
        style={{
          contentVisibility: "auto",
          containIntrinsicSize: visibleProps.preview ? "auto 184px" : "auto 52px",
          WebkitTouchCallout: "none",
          backgroundColor:
            dropPosition === "nest" || isSelected
              ? "var(--accent-soft)"
              : "var(--bg-surface)",
          borderColor:
            dropPosition === "nest" || isSelected
              ? "var(--accent)"
              : "var(--border-subtle)",
        }}
      >
        {isDropTarget && dropPosition === "nest" && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 right-1.5 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <GitBranch className="w-3 h-3" />
            <span>Nest inside</span>
          </div>
        )}

        {isDropTarget && (dropPosition === "before" || dropPosition === "after") && (
          <div
            aria-hidden="true"
            className={
              singleCol
                ? `pointer-events-none absolute inset-x-2 h-[3px] rounded-full bg-[var(--accent)] z-20 ${
                    dropPosition === "before" ? "top-0.5" : "bottom-0.5"
                  }`
                : `pointer-events-none absolute top-1 bottom-1 w-[3px] rounded-full bg-[var(--accent)] z-20 ${
                    dropPosition === "before" ? "left-0.5" : "right-0.5"
                  }`
            }
          />
        )}

        {/* Top Card Header Bar: Page Icon + Note Title + Badges/Archive Actions */}
        <div
          className={`${
            hasBodySection
              ? "rounded-t-[11px] border-b"
              : "rounded-[11px]"
          } px-3 py-2 flex items-start justify-between gap-2 shrink-0`}
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-start gap-1.5 min-w-0 flex-1">
            {!note.archived && onGripPointerDown && (
              <div
                role="button"
                tabIndex={0}
                data-drag-grip="true"
                aria-label={`Reorder ${note.title || "Untitled Note"}`}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => onGripPointerDown(note.id, e)}
                onPointerMove={(e) => onGripPointerMove?.(note.id, e)}
                onPointerUp={(e) => onGripPointerUp?.(note.id, e)}
                onPointerCancel={onGripPointerCancel}
                className="touch-none select-none w-7 h-7 lg:hidden -ml-1.5 -mt-0.5 flex items-center justify-center rounded text-[var(--text-muted)] active:bg-[var(--bg-surface-hover)] shrink-0"
              >
                <GripVertical className="w-4 h-4" />
              </div>
            )}

            {showCheckbox && !note.archived && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSelect(note.id);
                }}
                aria-label={isSelected ? "Deselect note" : "Select note"}
                className="w-5 h-5 mt-0.5 rounded border flex items-center justify-center mr-0.5 shrink-0 cursor-pointer"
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
                {isSelected && <Check className="w-3 h-3" />}
              </button>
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

            <div className="min-w-0 flex-1 pt-[2px]">
              {visibleProps.wrapTitle ? (
                <h2
                  className="text-sm font-medium leading-snug break-words"
                  style={{ color: "var(--text-primary)" }}
                >
                  {note.title || "Untitled Note"}
                </h2>
              ) : (
                <TruncatedNoteTitle
                  as="h2"
                  title={note.title || "Untitled Note"}
                  className="text-sm font-medium leading-snug min-w-0"
                  style={{ color: "var(--text-primary)" }}
                />
              )}
              {showParentSubtitle && parentTitle && (
                <div
                  className="text-[11px] truncate mt-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  in {parentTitle}
                </div>
              )}
            </div>
          </div>

          {hasRightHeaderBadges && (
            <div className="flex items-center gap-0.5 shrink-0 -mr-1">
              {subCount > 0 && !note.archived && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDrillParent(note.id);
                  }}
                  className="h-6 px-1 inline-flex items-center gap-1 rounded-md text-[11px] font-mono tabular-nums transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent)] cursor-pointer shrink-0"
                  style={{ color: "var(--text-muted)" }}
                  title={`${subCount} ${subCount === 1 ? "sub-page" : "sub-pages"} (click to open)`}
                  aria-label={`Open ${subCount} ${subCount === 1 ? "sub-page" : "sub-pages"}`}
                >
                  <span>{subCount}</span>
                  <GitBranch className="w-3 h-3" />
                </button>
              )}
              {totalLinksCount > 0 && (
                <span
                  className="inline-flex items-center gap-1 px-1 h-6 text-[11px] font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                  title={linkSummaryTooltip}
                  aria-label={`${totalLinksCount} ${totalLinksCount === 1 ? "link" : "links"}`}
                >
                  <span>{totalLinksCount}</span>
                  <Link2 className="w-3 h-3" />
                </span>
              )}
              {note.archived && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRestoreNote(note.id);
                    }}
                    title="Restore note"
                    aria-label="Restore note"
                    className="h-6 px-1.5 flex items-center gap-1 rounded-md text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteNotePermanently(note.id);
                    }}
                    title="Delete permanently"
                    aria-label="Delete permanently"
                    className="h-6 w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {hasBodySection && (
          <div
            className={`${
              visibleProps.preview
                ? "p-3 pt-2.5 flex-1 flex flex-col justify-between gap-2.5"
                : "px-3 py-2 flex flex-col gap-1.5"
            } min-w-0`}
          >
            {visibleProps.preview && (
              <div className="min-w-0">
                {cachedHtml ? (
                  <RichContent
                    html={cachedHtml}
                    className="line-clamp-6 text-xs"
                  />
                ) : note.contentPreview ? (
                  <p
                    className="line-clamp-6 text-xs leading-relaxed"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {note.contentPreview}
                  </p>
                ) : (
                  <p
                    className="text-xs italic"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Empty note...
                  </p>
                )}
              </div>
            )}

            {(hasQuote || footerItems.length > 0) && (
              <div className="space-y-1.5 min-w-0">
                {hasQuote && (
                  <blockquote
                    className="border-l-2 pl-2 text-[11px] italic line-clamp-2"
                    style={{
                      borderColor: "var(--accent)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    “{quote}”
                  </blockquote>
                )}

                {footerItems.length > 0 && (
                  <div
                    className={`${
                      visibleProps.preview ? "pt-2 border-t " : ""
                    }text-[11px] font-mono tabular-nums truncate`}
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    {footerItems.map((item, idx) => (
                      <React.Fragment key={idx}>
                        {idx > 0 && <span> · </span>}
                        {item}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </article>
    );
  },
);
