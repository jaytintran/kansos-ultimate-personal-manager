import React, { useEffect } from "react";
import { Calendar, Trash2, X } from "lucide-react";
import { Entry } from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { isVisibleOnTimeline } from "../../utils/date";

export interface AutofocusDeletePromptState {
  entries: Entry[];
  isBulk: boolean;
}

interface FocusAutofocusDeleteModalProps {
  state: AutofocusDeletePromptState | null;
  onClose: () => void;
  onDeleteBoth: (entries: Entry[]) => void;
  onKeepOnTimeline: (entries: Entry[]) => void;
}

export const FocusAutofocusDeleteModal: React.FC<
  FocusAutofocusDeleteModalProps
> = ({ state, onClose, onDeleteBoth, onKeepOnTimeline }) => {
  useBackHandler(Boolean(state), BACK_PRIORITY.MODAL, onClose);

  useEffect(() => {
    if (!state) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state, onClose]);

  if (!state || state.entries.length === 0) return null;

  const totalCount = state.entries.length;
  const timelineVisibleCount = state.entries.filter((e) =>
    isVisibleOnTimeline(e),
  ).length;
  const isSingle = totalCount === 1 && !state.isBulk;
  const singleTitle = state.entries[0]?.title || "Untitled";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm Autofocus delete"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        className="relative z-10 w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-4 animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center -mt-2 mb-1">
          <div
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-bold">
              {isSingle
                ? state.entries[0]?.completed
                  ? "Delete crossed item?"
                  : "Delete scheduled item?"
                : `Delete ${totalCount} ${totalCount === 1 ? "item" : "items"}?`}
            </h3>
            {isSingle && (
              <p
                className="text-xs truncate mt-0.5"
                style={{ color: "var(--text-muted)" }}
              >
                {singleTitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {timelineVisibleCount > 0 ? (
          <>
            <p
              className="text-xs leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {isSingle
                ? "This item also appears in your Timeline View (and Achievements if marked). Do you want to delete it everywhere, or remove it only from Autofocus?"
                : `${timelineVisibleCount} of ${totalCount} selected ${
                    timelineVisibleCount === 1 ? "item also appears" : "items also appear"
                  } in Timeline View. Keep those on Timeline, or delete everything?`}
            </p>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onKeepOnTimeline(state.entries);
                  onClose();
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border text-left transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--accent)",
                }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold">
                    {isSingle
                      ? "Remove from Autofocus only"
                      : `Remove from Autofocus · Keep ${timelineVisibleCount} on Timeline`}
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Preserves the record in Timeline &amp; Achievements
                  </div>
                </div>
                <Calendar
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  onDeleteBoth(state.entries);
                  onClose();
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border text-left transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div
                    className="text-xs font-semibold"
                    style={{ color: "var(--danger)" }}
                  >
                    {isSingle
                      ? "Delete from Autofocus & Timeline"
                      : `Delete all ${totalCount} everywhere`}
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Permanently removes from both Autofocus and Timeline
                  </div>
                </div>
                <Trash2
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--danger)" }}
                />
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full h-9 rounded-xl text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                style={{ color: "var(--text-secondary)" }}
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <p
              className="text-xs leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              This will permanently remove the selected Autofocus{" "}
              {totalCount === 1 ? "entry" : "entries"} from your workspace.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="h-10 sm:h-9 px-3.5 rounded-xl border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteBoth(state.entries);
                  onClose();
                }}
                className="h-10 sm:h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--danger)",
                  color: "#fff",
                }}
              >
                Delete {totalCount}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
