import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  History,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import {
  AUTOFOCUS_TYPE_META,
  getAutofocusEntryType,
} from "../../lib/autofocusUtils";
import { Entry } from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import {
  buildDateAtTime,
  formatCompactDayHeading,
  formatTime,
  toLocalDateKey,
} from "../../utils/date";

export interface AutofocusLogsModalState {
  entryId: string;
  mode: "reenter" | "history";
}

interface FocusAutofocusLogsModalProps {
  state: AutofocusLogsModalState | null;
  entry: Entry | null;
  timeFormat: "12h" | "24h";
  onClose: () => void;
  onSwitchMode: (mode: "reenter" | "history") => void;
  onReenterAndLog: (entryId: string, logText: string) => void;
  onDoneInstead: (entryId: string, logText: string) => void;
  onAddLogNote: (entryId: string, text: string, loggedAt?: string) => void;
  onUpdateLog: (
    entryId: string,
    logId: string,
    updates: { text?: string; loggedAt?: string },
  ) => void;
  onDeleteLog: (entryId: string, logId: string) => void;
}

function toLocalTimeInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "09:00";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export const FocusAutofocusLogsModal: React.FC<
  FocusAutofocusLogsModalProps
> = ({
  state,
  entry,
  timeFormat,
  onClose,
  onSwitchMode,
  onReenterAndLog,
  onDoneInstead,
  onAddLogNote,
  onUpdateLog,
  onDeleteLog,
}) => {
  const [reentryText, setReentryText] = useState("");
  const [newNoteText, setNewNoteText] = useState("");
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editDateKey, setEditDateKey] = useState("");
  const [editTimeStr, setEditTimeStr] = useState("");

  const reentryTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const newNoteInputRef = useRef<HTMLInputElement | null>(null);

  useBackHandler(Boolean(state && entry), BACK_PRIORITY.MODAL, onClose);

  useEffect(() => {
    if (!state) return;
    setReentryText("");
    setNewNoteText("");
    setEditingLogId(null);
    if (state.mode === "reenter") {
      requestAnimationFrame(() => reentryTextareaRef.current?.focus());
    }
  }, [state?.entryId, state?.mode]);

  useEffect(() => {
    if (!state || !entry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (editingLogId) {
          e.preventDefault();
          setEditingLogId(null);
          return;
        }
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state, entry, editingLogId, onClose]);

  if (!state || !entry) return null;

  const afType = getAutofocusEntryType(entry);
  const meta = AUTOFOCUS_TYPE_META[afType];
  const logs = entry.autofocusLogs ?? [];
  const canReenter =
    !entry.completed && (afType === "t" || afType === "m" || afType === "i");

  const startEditLog = (logId: string, text: string, loggedAt: string) => {
    setEditingLogId(logId);
    setEditText(text);
    setEditDateKey(toLocalDateKey(loggedAt));
    setEditTimeStr(toLocalTimeInputValue(loggedAt));
  };

  const commitEditLog = (logId: string) => {
    const trimmed = editText.trim();
    if (!trimmed) return;
    let nextIso: string | undefined;
    if (editDateKey && /^\d{4}-\d{2}-\d{2}$/.test(editDateKey)) {
      const [hhRaw, mmRaw] = (editTimeStr || "09:00").split(":");
      const hh = Number(hhRaw);
      const mm = Number(mmRaw);
      if (Number.isFinite(hh) && Number.isFinite(mm)) {
        nextIso = buildDateAtTime(editDateKey, hh, mm);
      }
    }
    onUpdateLog(entry.id, logId, {
      text: trimmed,
      ...(nextIso ? { loggedAt: nextIso } : {}),
    });
    setEditingLogId(null);
  };

  const handleSubmitReenter = (e: React.FormEvent) => {
    e.preventDefault();
    onReenterAndLog(entry.id, reentryText);
    onClose();
  };

  const handleAddNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newNoteText.trim();
    if (!trimmed) return;
    onAddLogNote(entry.id, trimmed);
    setNewNoteText("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        state.mode === "reenter"
          ? "Log session and re-enter item"
          : "Session History"
      }
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border overflow-hidden animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2">
          <div
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>

        {/* Modal Header */}
        <div
          className="px-5 pt-4 pb-3 border-b flex items-start justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              {state.mode === "reenter" ? (
                <RotateCcw
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
              ) : (
                <History
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
              )}
              <h3 className="font-display text-sm font-bold">
                {state.mode === "reenter"
                  ? "Re-enter & Log Session"
                  : `Session History (${logs.length})`}
              </h3>
            </div>
            <div className="flex items-center gap-1.5 min-w-0 text-xs">
              <span
                className="font-mono font-bold text-[11px] shrink-0"
                style={{ color: meta.accentCss }}
              >
                [{afType}]
              </span>
              <span
                className="truncate font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                {entry.title || "Untitled"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg cursor-pointer shrink-0 hover:bg-[var(--bg-surface-subtle)]"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          {state.mode === "reenter" ? (
            <form onSubmit={handleSubmitReenter} className="space-y-3">
              <p
                className="text-xs leading-relaxed"
                style={{ color: "var(--text-secondary)" }}
              >
                Crosses out this row, logs progress to your Timeline, and adds a
                fresh open copy at the end of your list.
              </p>
              <textarea
                ref={reentryTextareaRef}
                rows={3}
                value={reentryText}
                onChange={(e) => setReentryText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    onReenterAndLog(entry.id, reentryText);
                    onClose();
                  }
                }}
                placeholder="What did you do or notice? e.g. Finished chapter 1..."
                className="w-full p-3 rounded-xl border text-sm outline-none resize-y min-h-[84px]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-primary)",
                }}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onDoneInstead(entry.id, reentryText);
                    onClose();
                  }}
                  className="h-10 sm:h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--success)",
                  }}
                  title="Finished 100% — cross out without re-entering"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Done Instead</span>
                </button>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-10 sm:h-9 px-3 rounded-xl border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-10 sm:h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Re-enter &amp; Log</span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleAddNoteSubmit} className="flex items-center gap-2">
              <input
                ref={newNoteInputRef}
                type="text"
                value={newNoteText}
                onChange={(e) => setNewNoteText(e.target.value)}
                placeholder="Add a session note without re-entering..."
                className="flex-1 h-10 sm:h-9 px-3 rounded-xl border text-xs sm:text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="submit"
                disabled={!newNoteText.trim()}
                className="h-10 sm:h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          )}

          {/* Session History List */}
          {(state.mode === "history" || logs.length > 0) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-[11px] font-mono uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  {state.mode === "reenter"
                    ? `Previous Sessions (${logs.length})`
                    : `Logged Sessions (${logs.length})`}
                </span>
                {state.mode === "history" && canReenter && (
                  <button
                    type="button"
                    onClick={() => onSwitchMode("reenter")}
                    className="inline-flex items-center gap-1 text-xs font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Log &amp; Re-enter</span>
                  </button>
                )}
                {state.mode === "reenter" && logs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSwitchMode("history")}
                    className="text-xs font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    Manage all
                  </button>
                )}
              </div>

              {logs.length === 0 ? (
                <div
                  className="rounded-xl border px-3 py-5 text-center text-xs"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  No session logs recorded yet. Add a quick note above or
                  re-enter this item after working on it.
                </div>
              ) : (
                <div
                  className="rounded-xl border divide-y overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {logs.map((log, idx) => {
                    const isEditing = editingLogId === log.id;
                    const dayKey = toLocalDateKey(log.loggedAt);
                    return (
                      <div
                        key={log.id}
                        className="px-3 py-2.5 space-y-2"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              rows={2}
                              value={editText}
                              onChange={(e) => setEditText(e.target.value)}
                              className="w-full p-2.5 rounded-lg border text-xs sm:text-sm outline-none resize-y"
                              style={{
                                backgroundColor: "var(--bg-elevated)",
                                borderColor: "var(--border-strong)",
                                color: "var(--text-primary)",
                              }}
                              autoFocus
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="date"
                                value={editDateKey}
                                onChange={(e) => setEditDateKey(e.target.value)}
                                className="h-8 px-2 rounded-lg border text-xs font-mono outline-none"
                                style={{
                                  backgroundColor: "var(--bg-elevated)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-primary)",
                                }}
                              />
                              <input
                                type="time"
                                value={editTimeStr}
                                onChange={(e) => setEditTimeStr(e.target.value)}
                                className="h-8 px-2 rounded-lg border text-xs font-mono outline-none"
                                style={{
                                  backgroundColor: "var(--bg-elevated)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-primary)",
                                }}
                              />
                              <div className="flex items-center gap-1.5 ml-auto">
                                <button
                                  type="button"
                                  onClick={() => setEditingLogId(null)}
                                  className="h-8 px-2.5 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                                  style={{
                                    borderColor: "var(--border-subtle)",
                                    color: "var(--text-secondary)",
                                  }}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={!editText.trim()}
                                  onClick={() => commitEditLog(log.id)}
                                  className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                                  style={{
                                    backgroundColor: "var(--accent)",
                                    color: "var(--accent-fg)",
                                  }}
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Save</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <div
                                className="text-[11px] font-mono tabular-nums flex items-center gap-1.5"
                                style={{ color: "var(--text-muted)" }}
                              >
                                <span>#{idx + 1}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {formatCompactDayHeading(dayKey)} ·{" "}
                                  {formatTime(log.loggedAt, timeFormat)}
                                </span>
                              </div>
                              <p
                                className="text-xs sm:text-sm break-words leading-relaxed"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {log.text}
                              </p>
                            </div>

                            {state.mode === "history" && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    startEditLog(
                                      log.id,
                                      log.text,
                                      log.loggedAt,
                                    )
                                  }
                                  className="h-8 w-8 sm:h-7 sm:w-7 rounded-lg inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                  style={{ color: "var(--text-muted)" }}
                                  title="Edit log"
                                  aria-label="Edit log"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteLog(entry.id, log.id)}
                                  className="h-8 w-8 sm:h-7 sm:w-7 rounded-lg inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                  style={{ color: "var(--danger)" }}
                                  title="Delete log"
                                  aria-label="Delete log"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer for History Mode */}
        {state.mode === "history" && (
          <div
            className="px-5 py-3 border-t flex items-center justify-end gap-2 shrink-0 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:pb-3"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={onClose}
              className="h-10 sm:h-9 px-4 rounded-xl border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
