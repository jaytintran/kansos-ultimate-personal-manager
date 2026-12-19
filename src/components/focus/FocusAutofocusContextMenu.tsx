import React, { useEffect } from "react";
import {
  Archive,
  ArrowDownToLine,
  ArrowUpToLine,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  CircleSlash,
  CornerDownRight,
  Edit3,
  ExternalLink,
  FileText,
  History,
  ListPlus,
  RotateCcw,
  Trash2,
  Trophy,
} from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  AUTOFOCUS_TYPE_META,
  getAutofocusBucket,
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
  formatTime,
  getTodayKey,
  toLocalDateKey,
} from "../../utils/date";

export interface AutofocusContextMenuState {
  entry: Entry;
  x: number;
  y: number;
}

interface FocusAutofocusContextMenuProps {
  state: AutofocusContextMenuState | null;
  onClose: () => void;
  onOpenDetail: (target: DetailSheetTarget) => void;
  onOpenLogsHistory: (entry: Entry) => void;
  onEnterSelectMode: (entry: Entry) => void;
  onOpenSchedule: (entry: Entry) => void;
  onStartReentry: (entryId: string) => void;
  onStartNest?: (entry: Entry) => void;
  onStartToList: (entry: Entry) => void;
  onPromoteToNote: (entry: Entry) => void;
  onPromoteToCommonplacing: (entry: Entry) => void;
  onJumpToTarget: (target: AutofocusPromotedTarget) => void;
  onCrossOutItem: (entry: Entry) => void;
  onDismissItem: (entry: Entry) => void;
  onRestoreItem: (entry: Entry) => void;
  onSendToCrossedBucket: (entry: Entry) => void;
  onSendToDismissedBucket: (entry: Entry) => void;
  onToggleAchievement: (entry: Entry) => void;
  onSendToTop: (entry: Entry) => void;
  onSendToBottom: (entry: Entry) => void;
  onRequestDelete: (entry: Entry) => void;
}

export const FocusAutofocusContextMenu: React.FC<
  FocusAutofocusContextMenuProps
> = ({
  state,
  onClose,
  onOpenDetail,
  onOpenLogsHistory,
  onEnterSelectMode,
  onOpenSchedule,
  onStartReentry,
  onStartNest,
  onStartToList,
  onPromoteToNote,
  onPromoteToCommonplacing,
  onJumpToTarget,
  onCrossOutItem,
  onDismissItem,
  onRestoreItem,
  onSendToCrossedBucket,
  onSendToDismissedBucket,
  onToggleAchievement,
  onSendToTop,
  onSendToBottom,
  onRequestDelete,
}) => {
  const { workspace } = useWorkspace();
  const timeFormat = workspace.settings.timeFormat;

  useBackHandler(Boolean(state), BACK_PRIORITY.POPOVER, onClose);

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

  if (!state) return null;

  const freshEntry =
    workspace.entries.find((e) => e.id === state.entry.id) || state.entry;
  const afType = getAutofocusEntryType(freshEntry);
  const meta = AUTOFOCUS_TYPE_META[afType];
  const isCompleted = freshEntry.completed;
  const isDismissed =
    isCompleted && freshEntry.autofocusResolution === "dismissed";
  const isCrossed = isCompleted && !isDismissed;
  const currentBucket = getAutofocusBucket(freshEntry);
  const logsCount = freshEntry.autofocusLogs?.length ?? 0;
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
  const scheduledBadgeLabel =
    freshEntry.scheduledAt && currentScheduledKey
      ? `${
          currentScheduledKey === getTodayKey()
            ? "Today"
            : formatCompactDayHeading(currentScheduledKey)
        } · ${formatTime(freshEntry.scheduledAt, timeFormat)}`
      : null;

  const menuWidth = 256;
  const menuHeight = isCompleted ? 360 : 475;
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

      {logsCount > 0 && (
        <button
          type="button"
          onClick={() => {
            onOpenLogsHistory(freshEntry);
            onClose();
          }}
          className={btnCls}
          style={{ color: "var(--text-primary)" }}
        >
          <History
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <span>Logs Session History</span>
          <span
            className="ml-auto font-mono tabular-nums text-[11px]"
            style={{ color: "var(--text-muted)" }}
          >
            {logsCount}
          </span>
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          onEnterSelectMode(freshEntry);
          onClose();
        }}
        className={btnCls}
        style={{ color: "var(--text-primary)" }}
      >
        <CheckSquare
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: "var(--accent)" }}
        />
        <span>Select</span>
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

          {isCrossed && currentBucket === "main" && (
            <button
              type="button"
              onClick={() => {
                onSendToCrossedBucket(freshEntry);
                onClose();
              }}
              className={btnCls}
              style={{ color: "var(--text-primary)" }}
            >
              <Archive
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--success)" }}
              />
              <span>Send to Crossed</span>
            </button>
          )}

          {isDismissed && currentBucket === "main" && (
            <button
              type="button"
              onClick={() => {
                onSendToDismissedBucket(freshEntry);
                onClose();
              }}
              className={btnCls}
              style={{ color: "var(--text-primary)" }}
            >
              <Archive
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <span>Send to Dismissed</span>
            </button>
          )}

          {isCrossed && (
            <button
              type="button"
              onClick={() => {
                onToggleAchievement(freshEntry);
                onClose();
              }}
              className={btnCls}
              style={{ color: "var(--text-primary)" }}
            >
              <Trophy
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--warning)" }}
              />
              <span>
                {freshEntry.isAchievement
                  ? "Remove Achievement"
                  : "Mark as Achievement"}
              </span>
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
              onRequestDelete(freshEntry);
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
              onClick={() => {
                onOpenSchedule(freshEntry);
                onClose();
              }}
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
                  className="ml-auto font-mono text-[10px] truncate max-w-[110px]"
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

          {onStartNest && !isCompleted && (afType === "t" || afType === "i") && (
            <button
              type="button"
              onClick={() => {
                onStartNest(freshEntry);
                onClose();
              }}
              className={btnCls}
              style={{ color: "var(--text-primary)" }}
            >
              <CornerDownRight
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span>Nest into task…</span>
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
              onRequestDelete(freshEntry);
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
