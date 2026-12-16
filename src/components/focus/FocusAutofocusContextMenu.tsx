import React, { useEffect, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpToLine,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  CircleSlash,
  Edit3,
  ExternalLink,
  FileText,
  ListPlus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  AUTOFOCUS_TYPE_META,
  getAutofocusEntryType,
} from "../../lib/autofocusUtils";
import {
  AutofocusPromotedTarget,
  DetailSheetTarget,
  Entry,
} from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import {
  formatCompactDayHeading,
  getTodayKey,
  toLocalDateKey,
} from "../../utils/date";
import { KansoCalendarPanel } from "../ui/KansoDatePicker";

export interface AutofocusContextMenuState {
  entry: Entry;
  x: number;
  y: number;
}

interface FocusAutofocusContextMenuProps {
  state: AutofocusContextMenuState | null;
  onClose: () => void;
  onOpenDetail: (target: DetailSheetTarget) => void;
  onScheduleDate: (entry: Entry, dateKey: string | null) => void;
  onStartReentry: (entryId: string) => void;
  onStartToList: (entry: Entry) => void;
  onPromoteToNote: (entry: Entry) => void;
  onPromoteToCommonplacing: (entry: Entry) => void;
  onJumpToTarget: (target: AutofocusPromotedTarget) => void;
  onCrossOutItem: (entry: Entry) => void;
  onDismissItem: (entry: Entry) => void;
  onRestoreItem: (entry: Entry) => void;
  onSendToTop: (entry: Entry) => void;
  onSendToBottom: (entry: Entry) => void;
  onDeleteWithUndo: (entryId: string) => void;
}

export const FocusAutofocusContextMenu: React.FC<
  FocusAutofocusContextMenuProps
> = ({
  state,
  onClose,
  onOpenDetail,
  onScheduleDate,
  onStartReentry,
  onStartToList,
  onPromoteToNote,
  onPromoteToCommonplacing,
  onJumpToTarget,
  onCrossOutItem,
  onDismissItem,
  onRestoreItem,
  onSendToTop,
  onSendToBottom,
  onDeleteWithUndo,
}) => {
  const { workspace } = useWorkspace();
  const [subPanel, setSubPanel] = useState<"none" | "schedule">("none");

  useEffect(() => {
    setSubPanel("none");
  }, [state]);

  useBackHandler(Boolean(state), BACK_PRIORITY.POPOVER, () => {
    if (subPanel !== "none") {
      setSubPanel("none");
    } else {
      onClose();
    }
  });

  useEffect(() => {
    if (!state) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (subPanel !== "none") setSubPanel("none");
        else onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state, subPanel, onClose]);

  if (!state) return null;

  const freshEntry =
    workspace.entries.find((e) => e.id === state.entry.id) || state.entry;
  const afType = getAutofocusEntryType(freshEntry);
  const meta = AUTOFOCUS_TYPE_META[afType];
  const isCompleted = freshEntry.completed;
  const promotedTarget = freshEntry.autofocusPromotedTarget ?? null;

  const canSchedule = !isCompleted && afType === "t";
  const canReenter =
    !isCompleted && (afType === "t" || afType === "m" || afType === "i");
  const canToList =
    !isCompleted && (afType === "m" || afType === "i") && !promotedTarget;
  const canToNote =
    !isCompleted &&
    (afType === "w" || afType === "i" || afType === "c") &&
    !promotedTarget;
  const canToCommonplacing = !isCompleted && afType === "c" && !promotedTarget;

  const currentScheduledKey = freshEntry.scheduledAt
    ? toLocalDateKey(freshEntry.scheduledAt)
    : "";
  const scheduledBadgeLabel = currentScheduledKey
    ? currentScheduledKey === getTodayKey()
      ? "Today"
      : formatCompactDayHeading(currentScheduledKey)
    : null;

  const menuWidth = subPanel === "schedule" ? 296 : 244;
  const menuHeight = subPanel === "schedule" ? 380 : isCompleted ? 260 : 445;
  const safeX =
    typeof window !== "undefined"
      ? Math.min(Math.max(12, state.x), window.innerWidth - menuWidth - 12)
      : state.x;
  const safeY =
    typeof window !== "undefined"
      ? Math.min(Math.max(12, state.y), window.innerHeight - menuHeight - 12)
      : state.y;

  const btnCls =
    "w-full flex items-center gap-2.5 px-3 py-2.5 sm:py-2 rounded-lg text-xs font-medium text-left transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer";

  const menuContent = (
    <div className="space-y-0.5">
      <div
        className="px-3 py-1.5 flex items-center gap-2 border-b mb-1"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <span
          className="font-mono text-[11px] font-bold shrink-0"
          style={{ color: isCompleted ? "var(--text-muted)" : meta.accentCss }}
        >
          [{afType}]
        </span>
        <span
          className={`text-[11px] font-semibold truncate ${
            isCompleted ? "line-through opacity-75" : ""
          }`}
          style={{ color: "var(--text-muted)" }}
        >
          {freshEntry.title || "Untitled"}
        </span>
      </div>

      {subPanel === "none" && (
        <>
          <button
            type="button"
            onClick={() => {
              onOpenDetail({ mode: "task", id: freshEntry.id });
              onClose();
            }}
            className={btnCls}
            style={{ color: "var(--text-primary)" }}
          >
            <Edit3
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-secondary)" }}
            />
            <span>Edit Details</span>
          </button>

          {isCompleted ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onRestoreItem(freshEntry);
                  onClose();
                }}
                className={btnCls}
                style={{ color: "var(--text-primary)" }}
              >
                <RotateCcw
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
                <span>Restore</span>
              </button>

              {promotedTarget && (
                <button
                  type="button"
                  onClick={() => {
                    onJumpToTarget(promotedTarget);
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: "var(--text-primary)" }}
                >
                  <ExternalLink
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span className="truncate">
                    Jump to{" "}
                    {promotedTarget.kind === "note"
                      ? "Note"
                      : promotedTarget.title}
                  </span>
                </button>
              )}

              <div
                className="my-1 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              />

              <button
                type="button"
                onClick={() => {
                  onSendToBottom(freshEntry);
                  onClose();
                }}
                className={btnCls}
                style={{ color: "var(--text-primary)" }}
              >
                <ArrowDownToLine
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                />
                <span>Send to Bottom</span>
              </button>

              <div
                className="my-1 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              />

              <button
                type="button"
                onClick={() => {
                  onDeleteWithUndo(freshEntry.id);
                  onClose();
                }}
                className={btnCls}
                style={{ color: "var(--danger)" }}
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Delete</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  onCrossOutItem(freshEntry);
                  onClose();
                }}
                className={btnCls}
                style={{ color: "var(--text-primary)" }}
              >
                <CheckCircle2
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--success)" }}
                />
                <span>Cross Out</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onDismissItem(freshEntry);
                  onClose();
                }}
                className={btnCls}
                style={{ color: "var(--text-primary)" }}
              >
                <CircleSlash
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
                <span>Dismiss</span>
              </button>

              {canSchedule && (
                <button
                  type="button"
                  onClick={() => setSubPanel("schedule")}
                  className={btnCls}
                  style={{ color: "var(--text-primary)" }}
                >
                  <CalendarClock
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>Schedule</span>
                  {scheduledBadgeLabel && (
                    <span
                      className="ml-auto font-mono text-[10px] truncate max-w-[90px]"
                      style={{ color: "var(--accent)" }}
                    >
                      {scheduledBadgeLabel}
                    </span>
                  )}
                </button>
              )}

              {canReenter && (
                <button
                  type="button"
                  onClick={() => {
                    onStartReentry(freshEntry.id);
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: "var(--text-primary)" }}
                >
                  <RotateCcw
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>Re-enter</span>
                </button>
              )}

              {canToList && (
                <button
                  type="button"
                  onClick={() => {
                    onStartToList(freshEntry);
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: "var(--text-primary)" }}
                >
                  <ListPlus
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--color-entity-blue)" }}
                  />
                  <span>To List</span>
                </button>
              )}

              {canToCommonplacing && (
                <button
                  type="button"
                  onClick={() => {
                    onPromoteToCommonplacing(freshEntry);
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: "var(--text-primary)" }}
                >
                  <BookOpen
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: AUTOFOCUS_TYPE_META.c.accentCss }}
                  />
                  <span>To Commonplacing</span>
                </button>
              )}

              {canToNote && (
                <button
                  type="button"
                  onClick={() => {
                    onPromoteToNote(freshEntry);
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: "var(--text-primary)" }}
                >
                  <FileText
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--success)" }}
                  />
                  <span>To Note</span>
                </button>
              )}

              {promotedTarget && (
                <button
                  type="button"
                  onClick={() => {
                    onJumpToTarget(promotedTarget);
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: "var(--text-primary)" }}
                >
                  <ExternalLink
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span className="truncate">
                    Jump to{" "}
                    {promotedTarget.kind === "note"
                      ? "Note"
                      : promotedTarget.title}
                  </span>
                </button>
              )}

              <div
                className="my-1 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              />

              <button
                type="button"
                onClick={() => {
                  onSendToTop(freshEntry);
                  onClose();
                }}
                className={btnCls}
                style={{ color: "var(--text-primary)" }}
              >
                <ArrowUpToLine
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                />
                <span>Send to Top</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSendToBottom(freshEntry);
                  onClose();
                }}
                className={btnCls}
                style={{ color: "var(--text-primary)" }}
              >
                <ArrowDownToLine
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                />
                <span>Send to Bottom</span>
              </button>

              <div
                className="my-1 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              />

              <button
                type="button"
                onClick={() => {
                  onDeleteWithUndo(freshEntry.id);
                  onClose();
                }}
                className={btnCls}
                style={{ color: "var(--danger)" }}
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Delete</span>
              </button>
            </>
          )}
        </>
      )}

      {subPanel === "schedule" && canSchedule && (
        <div className="space-y-2 p-1.5">
          <div className="flex items-center justify-between px-1">
            <span
              className="text-[11px] font-semibold"
              style={{ color: "var(--text-secondary)" }}
            >
              Schedule Task
            </span>
            <button
              type="button"
              onClick={() => setSubPanel("none")}
              className="text-[11px] cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              Back
            </button>
          </div>
          <KansoCalendarPanel
            compact
            value={currentScheduledKey}
            onSelectDate={(dateKey) => {
              onScheduleDate(freshEntry, dateKey);
              onClose();
            }}
          />
        </div>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-label="Autofocus item actions"
    >
      <div
        className="fixed inset-0 bg-black/25 sm:bg-transparent"
        onClick={onClose}
      />

      {/* Desktop Floating Popover */}
      <div
        className="hidden sm:block fixed z-10 rounded-xl border p-1.5 max-h-[min(82vh,520px)] overflow-y-auto"
        style={{
          width: menuWidth,
          left: safeX,
          top: safeY,
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {menuContent}
      </div>

      {/* Mobile Slide-Up Bottom Action Sheet */}
      <div
        className="sm:hidden fixed bottom-0 left-0 right-0 z-10 rounded-t-2xl border-t px-3 pt-2.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] max-h-[80vh] overflow-y-auto animate-in slide-in-from-bottom-4 duration-200"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pb-2">
          <span
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>
        {menuContent}
      </div>
    </div>
  );
};
