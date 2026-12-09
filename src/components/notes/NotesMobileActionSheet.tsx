import React, { useState } from "react";
import {
  Archive,
  CheckSquare,
  Columns2,
  Copy,
  FileText,
  FolderInput,
  PanelTop,
  Pin,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { Entry } from "../../types";
import { NotePageIcon } from "../IconLibrary";
import { BottomSheet } from "../ui/BottomSheet";

export interface NotesMobileActionSheetProps {
  note: Entry | null;
  notebookName: string | null;
  parentTitle: string | null;
  updatedDay: string;
  wordCount: number;
  subCount: number;
  isSelected: boolean;
  onClose: () => void;
  onOpenNote: (note: Entry) => void;
  onOpenInNewTab: (note: Entry) => void;
  onOpenInSplit: (note: Entry) => void;
  onTogglePin: (note: Entry) => void;
  onMoveNote: (note: Entry) => void;
  onDuplicateNote: (note: Entry) => void;
  onToggleSelect: (note: Entry) => void;
  onArchiveOrRestoreNote: (note: Entry) => void;
  onDeleteNote: (note: Entry) => void;
}

export const NotesMobileActionSheet: React.FC<NotesMobileActionSheetProps> = ({
  note,
  notebookName,
  parentTitle,
  updatedDay,
  wordCount,
  subCount,
  isSelected,
  onClose,
  onOpenNote,
  onOpenInNewTab,
  onOpenInSplit,
  onTogglePin,
  onMoveNote,
  onDuplicateNote,
  onToggleSelect,
  onArchiveOrRestoreNote,
  onDeleteNote,
}) => {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const handleClose = () => {
    setConfirmingDelete(false);
    onClose();
  };

  if (!note) return null;

  const metaParts: string[] = [];
  metaParts.push(notebookName || "Unfiled");
  if (parentTitle) metaParts.push(`in ${parentTitle}`);
  if (updatedDay) metaParts.push(updatedDay);
  metaParts.push(`${wordCount}w`);
  if (subCount > 0) {
    metaParts.push(`${subCount} ${subCount === 1 ? "sub-page" : "sub-pages"}`);
  }

  const rowCls =
    "w-full min-h-[44px] px-4 py-2.5 flex items-center gap-3 text-left text-sm font-medium transition-colors active:bg-[var(--bg-surface-hover)] hover:bg-[var(--bg-surface-hover)] cursor-pointer";

  return (
    <BottomSheet
      isOpen={Boolean(note)}
      onClose={handleClose}
      ariaLabel={`Actions for ${note.title || "Untitled Note"}`}
      hideHeader
    >
      {/* Note Preview Header */}
      <div
        className="px-4 pt-1.5 pb-3.5 border-b flex items-center gap-3"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div
          className="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: note.icon ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <NotePageIcon icon={note.icon} className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h2
            className="font-display text-sm font-semibold line-clamp-2 leading-snug"
            style={{ color: "var(--text-primary)" }}
          >
            {note.title || "Untitled Note"}
          </h2>
          <p
            className="text-xs truncate mt-0.5 tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            {metaParts.join(" · ")}
          </p>
        </div>
      </div>

      {/* Action List */}
      <div className="py-1.5 pb-4">
        <button
          type="button"
          onClick={() => {
            onOpenNote(note);
            handleClose();
          }}
          className={rowCls}
          style={{ color: "var(--text-primary)" }}
        >
          <FileText
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <span>Open Note</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenInNewTab(note);
            handleClose();
          }}
          className={rowCls}
          style={{ color: "var(--text-primary)" }}
        >
          <PanelTop
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--text-secondary)" }}
          />
          <span>Open in New Tab</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenInSplit(note);
            handleClose();
          }}
          className={rowCls}
          style={{ color: "var(--text-primary)" }}
        >
          <Columns2
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--text-secondary)" }}
          />
          <span>Open in Split View</span>
        </button>

        <div
          className="my-1.5 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        />

        {!note.archived && (
          <>
            <button
              type="button"
              onClick={() => {
                onTogglePin(note);
                handleClose();
              }}
              className={rowCls}
              style={{ color: "var(--text-primary)" }}
            >
              <Pin
                className="w-4 h-4 shrink-0"
                style={{
                  color: note.pinned
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              />
              <span>{note.pinned ? "Unpin" : "Pin"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                handleClose();
                onMoveNote(note);
              }}
              className={rowCls}
              style={{ color: "var(--text-primary)" }}
            >
              <FolderInput
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span>Move to Notebook...</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onDuplicateNote(note);
                handleClose();
              }}
              className={rowCls}
              style={{ color: "var(--text-primary)" }}
            >
              <Copy
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--text-secondary)" }}
              />
              <span>Duplicate</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleSelect(note);
                handleClose();
              }}
              className={rowCls}
              style={{ color: "var(--text-primary)" }}
            >
              <CheckSquare
                className="w-4 h-4 shrink-0"
                style={{
                  color: isSelected
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              />
              <span>{isSelected ? "Deselect" : "Select"}</span>
            </button>

            <div
              className="my-1.5 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            />
          </>
        )}

        <button
          type="button"
          onClick={() => {
            onArchiveOrRestoreNote(note);
            handleClose();
          }}
          className={rowCls}
          style={{
            color: note.archived ? "var(--accent)" : "var(--text-primary)",
          }}
        >
          {note.archived ? (
            <RotateCcw
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
          ) : (
            <Archive
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--text-secondary)" }}
            />
          )}
          <span>{note.archived ? "Restore Note" : "Archive"}</span>
        </button>

        {confirmingDelete ? (
          <div className="px-4 py-2 flex items-center justify-between gap-2">
            <span className="text-xs font-medium" style={{ color: "var(--danger)" }}>
              Delete permanently?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="h-9 px-3 rounded-lg border text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteNote(note);
                  handleClose();
                }}
                className="h-9 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--danger)",
                  color: "#ffffff",
                }}
              >
                Delete
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (!note.archived && subCount > 0) {
                onDeleteNote(note);
                handleClose();
              } else {
                setConfirmingDelete(true);
              }
            }}
            className={rowCls}
            style={{ color: "var(--danger)" }}
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>{note.archived ? "Delete Permanently" : "Delete"}</span>
          </button>
        )}
      </div>
    </BottomSheet>
  );
};
