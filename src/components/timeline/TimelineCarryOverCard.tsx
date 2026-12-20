import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  EyeOff,
  MoreHorizontal,
  Sunrise,
  Trash2,
} from "lucide-react";
import type { Entry, LogTimestampMode } from "../../types";
import {
  addDaysToKey,
  formatTime,
  getEntryDayKey,
  parseLocalDateKey,
} from "../../utils/date";

interface TimelineCarryOverCardProps {
  tasks: Entry[];
  snoozedIds: Set<string>;
  todayKey: string;
  timeFormat: "12h" | "24h";
  logTimestampMode: LogTimestampMode;
  onOpenTask: (task: Entry) => void;
  onCompleteTask: (taskId: string) => void;
  onMoveToToday: (task: Entry) => void;
  onMoveAllToToday: (tasks: Entry[]) => void;
  onMoveToDate: (taskId: string, dateKey: string) => void;
  onJumpToDate: (dateKey: string) => void;
  onSnoozeTask: (taskId: string) => void;
  onUnsnoozeAll: () => void;
  onDeleteTask: (taskId: string) => void;
  onDeleteAll: (taskIds: string[]) => void;
}

type AgeBucketKey = "yesterday" | "this-week" | "older";

interface DecoratedCarryOverTask {
  task: Entry;
  dayKey: string;
  daysAgo: number;
  bucket: AgeBucketKey;
  relativeLabel: string;
  timeLabel: string | null;
}

const BUCKET_META: Array<{ key: AgeBucketKey; label: string }> = [
  { key: "yesterday", label: "Yesterday" },
  { key: "this-week", label: "This week" },
  { key: "older", label: "Older" },
];

const INITIAL_ROW_CAP = 5;

function getDaysAgo(dayKey: string, todayKey: string): number {
  const start = parseLocalDateKey(dayKey);
  const end = parseLocalDateKey(todayKey);
  const diffMs = end.getTime() - start.getTime();
  return Math.max(1, Math.round(diffMs / 86_400_000));
}

function formatRelativeAge(daysAgo: number): string {
  if (daysAgo <= 1) return "Yesterday";
  if (daysAgo < 7) return `${daysAgo}d ago`;
  if (daysAgo < 30) {
    const weeks = Math.round(daysAgo / 7);
    return `${weeks}w ago`;
  }
  const months = Math.max(1, Math.round(daysAgo / 30));
  return `${months}mo ago`;
}

export const TimelineCarryOverCard: React.FC<TimelineCarryOverCardProps> = ({
  tasks,
  snoozedIds,
  todayKey,
  timeFormat,
  logTimestampMode,
  onOpenTask,
  onCompleteTask,
  onMoveToToday,
  onMoveAllToToday,
  onMoveToDate,
  onJumpToDate,
  onSnoozeTask,
  onUnsnoozeAll,
  onDeleteTask,
  onDeleteAll,
}) => {
  // Always starts expanded (capped at 5 rows with Show More)
  const [collapsed, setCollapsed] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [openMenuTaskId, setOpenMenuTaskId] = useState<string | null>(null);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(
    null,
  );
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const cardRef = useRef<HTMLElement | null>(null);

  const logCreatedOnly = logTimestampMode === "created-only";
  const tomorrowKey = useMemo(() => addDaysToKey(todayKey, 1), [todayKey]);

  const activeTasks = useMemo(
    () => tasks.filter((t) => !snoozedIds.has(t.id)),
    [tasks, snoozedIds],
  );
  const snoozedCount = tasks.length - activeTasks.length;

  const decorated = useMemo<DecoratedCarryOverTask[]>(() => {
    return activeTasks
      .map((task) => {
        const dayKey = getEntryDayKey(task, { logCreatedOnly });
        const daysAgo = getDaysAgo(dayKey, todayKey);
        const bucket: AgeBucketKey =
          daysAgo <= 1 ? "yesterday" : daysAgo <= 6 ? "this-week" : "older";
        return {
          task,
          dayKey,
          daysAgo,
          bucket,
          relativeLabel: formatRelativeAge(daysAgo),
          timeLabel: task.scheduledAt
            ? formatTime(task.scheduledAt, timeFormat)
            : null,
        };
      })
      .sort((a, b) => {
        if (b.dayKey !== a.dayKey) return b.dayKey.localeCompare(a.dayKey);
        const aIso = a.task.scheduledAt || a.task.createdAt;
        const bIso = b.task.scheduledAt || b.task.createdAt;
        return bIso.localeCompare(aIso);
      });
  }, [activeTasks, logCreatedOnly, todayKey, timeFormat]);

  const visibleDecorated = useMemo(
    () => (showAll ? decorated : decorated.slice(0, INITIAL_ROW_CAP)),
    [decorated, showAll],
  );
  const hiddenCount = Math.max(0, decorated.length - visibleDecorated.length);

  const visibleGroups = useMemo(() => {
    return BUCKET_META.map((meta) => ({
      ...meta,
      items: visibleDecorated.filter((item) => item.bucket === meta.key),
    })).filter((g) => g.items.length > 0);
  }, [visibleDecorated]);

  useEffect(() => {
    if (!openMenuTaskId && !confirmDeleteAll) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        cardRef.current &&
        e.target instanceof Node &&
        !cardRef.current.contains(e.target)
      ) {
        setOpenMenuTaskId(null);
        setConfirmDeleteTaskId(null);
        setConfirmDeleteAll(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenuTaskId(null);
        setConfirmDeleteTaskId(null);
        setConfirmDeleteAll(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenuTaskId, confirmDeleteAll]);

  if (tasks.length === 0) return null;

  // All overdue tasks are snoozed for today -> render a minimal calm restore bar
  if (activeTasks.length === 0 && snoozedCount > 0) {
    return (
      <section
        className="rounded-xl border px-3.5 py-2 flex items-center justify-between gap-2"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <span
          className="inline-flex items-center gap-2 text-xs min-w-0 truncate"
          style={{ color: "var(--text-muted)" }}
        >
          <EyeOff className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {snoozedCount} overdue {snoozedCount === 1 ? "task" : "tasks"}{" "}
            snoozed for today
          </span>
        </span>
        <button
          type="button"
          onClick={onUnsnoozeAll}
          className="h-7 px-2.5 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          Show
        </button>
      </section>
    );
  }

  return (
    <section
      ref={cardRef}
      className="rounded-xl border"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => {
            setCollapsed((v) => !v);
            setOpenMenuTaskId(null);
            setConfirmDeleteTaskId(null);
            setConfirmDeleteAll(false);
          }}
          className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
          aria-expanded={!collapsed}
        >
          <AlertTriangle
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--warning)" }}
          />
          <span
            className="text-xs font-semibold truncate"
            style={{ color: "var(--text-primary)" }}
          >
            Overdue
          </span>
          <span
            className="h-5 min-w-[20px] px-1.5 rounded-md text-[11px] font-semibold tabular-nums inline-flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "rgba(217, 119, 6, 0.14)",
              color: "var(--warning)",
            }}
          >
            {activeTasks.length}
          </span>
          {collapsed ? (
            <ChevronRight
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
          ) : (
            <ChevronDown
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
          )}
        </button>

        {/* Right Header Actions: Snoozed restore chip + All to Today + Delete All */}
        <div className="flex items-center gap-1.5 shrink-0">
          {snoozedCount > 0 && (
            <button
              type="button"
              onClick={onUnsnoozeAll}
              className="h-7 px-2 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
              title="Show tasks snoozed for today"
            >
              +{snoozedCount} snoozed
            </button>
          )}

          {confirmDeleteAll ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteAll(false);
                  onDeleteAll(activeTasks.map((t) => t.id));
                }}
                className="h-7 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--danger)",
                  color: "#fff",
                }}
              >
                Delete {activeTasks.length}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteAll(false)}
                className="h-7 px-2 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onMoveAllToToday(activeTasks)}
                className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                title="Move all overdue tasks to today"
              >
                <ArrowRight className="w-3 h-3 shrink-0" />
                <span>All to Today</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteAll(true)}
                className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--danger)",
                }}
                title="Delete all overdue tasks"
                aria-label="Delete all overdue tasks"
              >
                <Trash2 className="w-3 h-3 shrink-0" />
                <span>Delete All</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Expanded Grouped Task List */}
      {!collapsed && (
        <div
          className="border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {visibleGroups.map((group, groupIdx) => (
            <div
              key={group.key}
              className={groupIdx > 0 ? "border-t" : undefined}
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div
                className="px-3.5 py-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <span>{group.label}</span>
                <span className="tabular-nums">{group.items.length}</span>
              </div>

              <div
                className="divide-y"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {group.items.map(
                  ({ task, dayKey, relativeLabel, timeLabel }) => {
                    const menuOpen = openMenuTaskId === task.id;
                    const confirmingDelete = confirmDeleteTaskId === task.id;
                    return (
                      <div
                        key={task.id}
                        className="relative flex items-center gap-2 px-3.5 py-2 hover:bg-[var(--bg-surface-hover)]/45 transition-colors"
                      >
                        {/* Clickable row content -> Open Task Details */}
                        <button
                          type="button"
                          onClick={() => onOpenTask(task)}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                          title="Open task details"
                        >
                          <div
                            className="text-xs font-medium truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {task.title}
                          </div>
                          <div
                            className="text-[11px] tabular-nums inline-flex items-center gap-1.5 mt-0.5 max-w-full"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <span>{relativeLabel}</span>
                            {timeLabel && (
                              <span className="inline-flex items-center gap-0.5">
                                <Clock className="w-2.5 h-2.5" />
                                <span>{timeLabel}</span>
                              </span>
                            )}
                          </div>
                        </button>

                        {/* Compact single-row icon actions (mobile & desktop) */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onMoveToToday(task)}
                            className="h-7 w-7 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-elevated)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }}
                            title="Move to today (keeps future time or shifts past time to next hour)"
                            aria-label={`Move ${task.title} to today`}
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onMoveToDate(task.id, tomorrowKey)}
                            className="h-7 w-7 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-elevated)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                            title="Reschedule to tomorrow"
                            aria-label={`Reschedule ${task.title} to tomorrow`}
                          >
                            <Sunrise className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onCompleteTask(task.id)}
                            className="h-7 w-7 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-elevated)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--success)",
                            }}
                            title="Mark complete"
                            aria-label={`Mark ${task.title} complete`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteTaskId(null);
                              setOpenMenuTaskId((curr) =>
                                curr === task.id ? null : task.id,
                              );
                            }}
                            className="h-7 w-7 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{
                              backgroundColor: menuOpen
                                ? "var(--accent-soft)"
                                : "var(--bg-elevated)",
                              borderColor: menuOpen
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: menuOpen
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                            title="More actions"
                            aria-label={`More actions for ${task.title}`}
                            aria-expanded={menuOpen}
                          >
                            <MoreHorizontal className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Per-row Actions Popover */}
                        {menuOpen && (
                          <div
                            className="absolute right-3 top-full mt-1 w-52 rounded-xl border p-1.5 z-40 space-y-0.5"
                            style={{
                              backgroundColor: "var(--bg-elevated)",
                              borderColor: "var(--border-strong)",
                              boxShadow: "var(--shadow-popover)",
                            }}
                            role="menu"
                          >
                            <label
                              className="h-8 px-2.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                              style={{ color: "var(--text-primary)" }}
                            >
                              <span className="inline-flex items-center gap-2 shrink-0">
                                <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                                <span>Pick date</span>
                              </span>
                              <input
                                type="date"
                                defaultValue={todayKey}
                                onChange={(e) => {
                                  const nextDate = e.target.value;
                                  if (!nextDate) return;
                                  setOpenMenuTaskId(null);
                                  onMoveToDate(task.id, nextDate);
                                }}
                                className="text-[11px] bg-transparent text-right w-[108px] outline-none cursor-pointer"
                                style={{ color: "var(--accent)" }}
                                aria-label="Pick a custom date"
                              />
                            </label>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuTaskId(null);
                                onJumpToDate(dayKey);
                              }}
                              className="w-full h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                              style={{ color: "var(--text-primary)" }}
                            >
                              <CalendarDays className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                              <span>Jump to original day</span>
                            </button>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuTaskId(null);
                                onSnoozeTask(task.id);
                              }}
                              className="w-full h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                              style={{ color: "var(--text-primary)" }}
                            >
                              <EyeOff className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                              <span>Snooze for today</span>
                            </button>

                            <div
                              className="my-1 border-t"
                              style={{ borderColor: "var(--border-subtle)" }}
                            />

                            {confirmingDelete ? (
                              <div className="flex items-center gap-1 px-1 py-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuTaskId(null);
                                    setConfirmDeleteTaskId(null);
                                    onDeleteTask(task.id);
                                  }}
                                  className="flex-1 h-7 px-2 rounded-lg text-[11px] font-semibold cursor-pointer"
                                  style={{
                                    backgroundColor: "var(--danger)",
                                    color: "#fff",
                                  }}
                                >
                                  Confirm delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTaskId(null)}
                                  className="h-7 px-2 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                  style={{
                                    borderColor: "var(--border-subtle)",
                                    color: "var(--text-secondary)",
                                  }}
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => setConfirmDeleteTaskId(task.id)}
                                className="w-full h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                style={{ color: "var(--danger)" }}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete task</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  },
                )}
              </div>
            </div>
          ))}

          {/* Cap at 5 rows with Show all toggle */}
          {decorated.length > INITIAL_ROW_CAP && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="w-full px-3.5 py-2 border-t text-xs font-medium hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
            >
              {showAll ? "Show Less" : `Show More (${hiddenCount})`}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
