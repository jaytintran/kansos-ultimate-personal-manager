import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  CircleSlash,
  FileText,
  History,
  ListPlus,
  MoreHorizontal,
  RotateCcw,
  Trash2,
  Trophy,
} from "lucide-react";
import {
  AUTOFOCUS_TYPE_META,
  getAutofocusBucket,
  getAutofocusEntryType,
} from "../../lib/autofocusUtils";
import type { Entry } from "../../types";

export interface AutofocusOpenSwipeTray {
  entryId: string;
  side: "left" | "right";
}

interface FocusAutofocusSwipeableRowProps {
  entry: Entry;
  enabled: boolean;
  selectionMode: boolean;
  isDragging: boolean;
  isSelected: boolean;
  isMainBucket: boolean;
  openTray: AutofocusOpenSwipeTray | null;
  onOpenTrayChange: (next: AutofocusOpenSwipeTray | null) => void;
  onSwipeActive?: () => void;
  onCrossOutItem: (entry: Entry) => void;
  onStartReentry: (entryId: string) => void;
  onRestoreItem: (entry: Entry) => void;
  onDismissItem: (entry: Entry) => void;
  onOpenSchedule: (entry: Entry) => void;
  onStartToList: (entry: Entry) => void;
  onPromoteToNote: (entry: Entry) => void;
  onPromoteToCommonplacing: (entry: Entry) => void;
  onSendToCrossedBucket: (entry: Entry) => void;
  onSendToDismissedBucket: (entry: Entry) => void;
  onToggleAchievement: (entry: Entry) => void;
  onOpenLogsHistory: (entry: Entry) => void;
  onRequestDelete: (entry: Entry) => void;
  onOpenContextMenu: (entry: Entry, x: number, y: number) => void;
  children: React.ReactNode;
}

interface SwipeActionItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  color: string;
  onTrigger: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

const LEFT_OPEN_THRESHOLD = 46;
const RESTORE_THRESHOLD = 68;
const RIGHT_OPEN_THRESHOLD = 46;

export const FocusAutofocusSwipeableRow: React.FC<
  FocusAutofocusSwipeableRowProps
> = ({
  entry,
  enabled,
  selectionMode,
  isDragging,
  isSelected,
  isMainBucket,
  openTray,
  onOpenTrayChange,
  onSwipeActive,
  onCrossOutItem,
  onStartReentry,
  onRestoreItem,
  onDismissItem,
  onOpenSchedule,
  onStartToList,
  onPromoteToNote,
  onPromoteToCommonplacing,
  onSendToCrossedBucket,
  onSendToDismissedBucket,
  onToggleAchievement,
  onOpenLogsHistory,
  onRequestDelete,
  onOpenContextMenu,
  children,
}) => {
  const isCompleted = entry.completed;
  const isDismissed = isCompleted && entry.autofocusResolution === "dismissed";
  const isCrossed = isCompleted && !isDismissed;
  const afType = getAutofocusEntryType(entry);
  const currentBucket = getAutofocusBucket(entry);
  const logsCount = entry.autofocusLogs?.length ?? 0;
  const promotedTarget = entry.autofocusPromotedTarget ?? null;

  const canReenter =
    !isCompleted && (afType === "t" || afType === "m" || afType === "i");
  const canSchedule = !isCompleted && afType === "t";
  const canToList = !isCompleted && afType === "m" && !promotedTarget;
  const canToCommonplacing = !isCompleted && afType === "c" && !promotedTarget;
  const canToNote =
    !isCompleted && (afType === "w" || afType === "i") && !promotedTarget;

  const leftTrayWidth = isCompleted ? 60 : canReenter ? 102 : 60;

  const rightActions = useMemo<SwipeActionItem[]>(() => {
    const items: SwipeActionItem[] = [];

    const openMore = (e: React.MouseEvent<HTMLButtonElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      onOpenTrayChange(null);
      onOpenContextMenu(entry, rect.left + rect.width / 2, rect.bottom + 6);
    };

    if (!isCompleted) {
      if (canSchedule) {
        items.push({
          id: "schedule",
          label: "Schedule",
          icon: <CalendarClock className="w-4 h-4 shrink-0" />,
          color: "var(--accent)",
          onTrigger: () => {
            onOpenTrayChange(null);
            onOpenSchedule(entry);
          },
        });
      }

      if (canToList) {
        items.push({
          id: "to-list",
          label: "To List",
          icon: <ListPlus className="w-4 h-4 shrink-0" />,
          color: "var(--color-entity-blue)",
          onTrigger: () => {
            onOpenTrayChange(null);
            onStartToList(entry);
          },
        });
      } else if (canToCommonplacing) {
        items.push({
          id: "to-commonplacing",
          label: "To Commonplacing",
          icon: <BookOpen className="w-4 h-4 shrink-0" />,
          color: AUTOFOCUS_TYPE_META.c.accentCss,
          onTrigger: () => {
            onOpenTrayChange(null);
            onPromoteToCommonplacing(entry);
          },
        });
      } else if (canToNote) {
        items.push({
          id: "to-note",
          label: "To Note",
          icon: <FileText className="w-4 h-4 shrink-0" />,
          color: "var(--success)",
          onTrigger: () => {
            onOpenTrayChange(null);
            onPromoteToNote(entry);
          },
        });
      }

      items.push({
        id: "dismiss",
        label: "Dismiss",
        icon: <CircleSlash className="w-4 h-4 shrink-0" />,
        color: "var(--text-secondary)",
        onTrigger: () => {
          onOpenTrayChange(null);
          onDismissItem(entry);
        },
      });

      items.push({
        id: "delete",
        label: "Delete",
        icon: <Trash2 className="w-4 h-4 shrink-0" />,
        color: "var(--danger)",
        onTrigger: () => {
          onOpenTrayChange(null);
          onRequestDelete(entry);
        },
      });

      items.push({
        id: "more",
        label: "More actions",
        icon: <MoreHorizontal className="w-4 h-4 shrink-0" />,
        color: "var(--text-secondary)",
        onTrigger: openMore,
      });

      return items;
    }

    // Completed (Crossed / Dismissed)
    items.push({
      id: "restore",
      label: "Restore to open",
      icon: <RotateCcw className="w-4 h-4 shrink-0" />,
      color: "var(--accent)",
      onTrigger: () => {
        onOpenTrayChange(null);
        onRestoreItem(entry);
      },
    });

    if (isMainBucket && currentBucket === "main") {
      items.push({
        id: "archive",
        label: isCrossed ? "Send to Crossed" : "Send to Dismissed",
        icon: <Archive className="w-4 h-4 shrink-0" />,
        color: isCrossed ? "var(--success)" : "var(--text-muted)",
        onTrigger: () => {
          onOpenTrayChange(null);
          if (isCrossed) onSendToCrossedBucket(entry);
          else onSendToDismissedBucket(entry);
        },
      });
    }

    if (isCrossed) {
      items.push({
        id: "achievement",
        label: entry.isAchievement
          ? "Remove Achievement"
          : "Mark as Achievement",
        icon: (
          <Trophy
            className={`w-4 h-4 shrink-0 ${entry.isAchievement ? "fill-current" : ""}`}
          />
        ),
        color: "var(--warning)",
        onTrigger: () => {
          onOpenTrayChange(null);
          onToggleAchievement(entry);
        },
      });
    }

    if (logsCount > 0) {
      items.push({
        id: "logs",
        label: "Session Logs History",
        icon: <History className="w-4 h-4 shrink-0" />,
        color: "var(--accent)",
        onTrigger: () => {
          onOpenTrayChange(null);
          onOpenLogsHistory(entry);
        },
      });
    }

    items.push({
      id: "delete",
      label: "Delete",
      icon: <Trash2 className="w-4 h-4 shrink-0" />,
      color: "var(--danger)",
      onTrigger: () => {
        onOpenTrayChange(null);
        onRequestDelete(entry);
      },
    });

    items.push({
      id: "more",
      label: "More actions",
      icon: <MoreHorizontal className="w-4 h-4 shrink-0" />,
      color: "var(--text-secondary)",
      onTrigger: openMore,
    });

    return items;
  }, [
    canSchedule,
    canToCommonplacing,
    canToList,
    canToNote,
    currentBucket,
    entry,
    isCompleted,
    isCrossed,
    isMainBucket,
    logsCount,
    onDismissItem,
    onOpenContextMenu,
    onOpenLogsHistory,
    onOpenSchedule,
    onOpenTrayChange,
    onPromoteToCommonplacing,
    onPromoteToNote,
    onRequestDelete,
    onRestoreItem,
    onSendToCrossedBucket,
    onSendToDismissedBucket,
    onStartToList,
    onToggleAchievement,
  ]);

  const compactActionSize = rightActions.length >= 5 ? 32 : 36;
  const rightTrayWidth =
    rightActions.length * compactActionSize +
    Math.max(0, rightActions.length - 1) * 4 +
    24;

  const isThisRowOpen = openTray?.entryId === entry.id;
  const snappedOffset = isThisRowOpen
    ? openTray.side === "left"
      ? leftTrayWidth
      : -rightTrayWidth
    : 0;

  const SNAP_DURATION_MS = 125;

  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const [thresholdPop, setThresholdPop] = useState(false);
  const [isSnappingOpen, setIsSnappingOpen] = useState(false);

  const touchStateRef = useRef<{
    startX: number;
    startY: number;
    baseOffset: number;
    lockedAxis: "x" | "y" | null;
    crossedRightThreshold: boolean;
    lastOffset: number;
  } | null>(null);
  const suppressTapRef = useRef(false);
  const suppressTapTimerRef = useRef<number | null>(null);
  const popTimerRef = useRef<number | null>(null);
  const snapOpenTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (suppressTapTimerRef.current !== null) {
        window.clearTimeout(suppressTapTimerRef.current);
      }
      if (popTimerRef.current !== null) {
        window.clearTimeout(popTimerRef.current);
      }
      if (snapOpenTimerRef.current !== null) {
        window.clearTimeout(snapOpenTimerRef.current);
      }
    };
  }, []);

  // Reset transient drag state if swiping disabled or selection mode entered
  useEffect(() => {
    if (!enabled || selectionMode || isDragging) {
      touchStateRef.current = null;
      setDragOffset(null);
      setIsSnappingOpen(false);
    }
  }, [enabled, selectionMode, isDragging]);

  useEffect(() => {
    if (!isThisRowOpen) {
      if (snapOpenTimerRef.current !== null) {
        window.clearTimeout(snapOpenTimerRef.current);
        snapOpenTimerRef.current = null;
      }
      setIsSnappingOpen(false);
    }
  }, [isThisRowOpen]);

  const swipeActive = enabled && !selectionMode && !isDragging;
  const allowLeftToRightSwipe = isMainBucket;
  const currentOffset = dragOffset !== null ? dragOffset : snappedOffset;
  const isActivelyDraggingX = dragOffset !== null;

  const leftProgressThreshold = isCompleted
    ? RESTORE_THRESHOLD
    : LEFT_OPEN_THRESHOLD;
  const leftProgress =
    allowLeftToRightSwipe && currentOffset > 0
      ? Math.min(1, currentOffset / leftProgressThreshold)
      : 0;

  const triggerPop = () => {
    setThresholdPop(true);
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      navigator.vibrate(10);
    }
    if (popTimerRef.current !== null) {
      window.clearTimeout(popTimerRef.current);
    }
    popTimerRef.current = window.setTimeout(() => {
      popTimerRef.current = null;
      setThresholdPop(false);
    }, 180);
  };

  const clearSuppressTap = () => {
    if (suppressTapTimerRef.current !== null) {
      window.clearTimeout(suppressTapTimerRef.current);
      suppressTapTimerRef.current = null;
    }
    suppressTapRef.current = false;
  };

  const scheduleSuppressTapClear = () => {
    if (suppressTapTimerRef.current !== null) {
      window.clearTimeout(suppressTapTimerRef.current);
    }
    suppressTapTimerRef.current = window.setTimeout(() => {
      suppressTapTimerRef.current = null;
      suppressTapRef.current = false;
    }, 120);
  };

  const startSnapOpenWindow = () => {
    if (snapOpenTimerRef.current !== null) {
      window.clearTimeout(snapOpenTimerRef.current);
    }
    setIsSnappingOpen(true);
    snapOpenTimerRef.current = window.setTimeout(() => {
      snapOpenTimerRef.current = null;
      setIsSnappingOpen(false);
    }, SNAP_DURATION_MS + 25);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    // A brand-new touch means any previous swipe's touchend has already completed
    clearSuppressTap();

    if (!swipeActive || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("[data-af-swipe-tray]")) return;
    if (target?.closest('[data-af-drag-handle="true"]')) return;
    if (
      !isThisRowOpen &&
      target?.closest('button, a, input, select, textarea, [role="button"]')
    ) {
      return;
    }

    if (openTray && openTray.entryId !== entry.id) {
      onOpenTrayChange(null);
    }

    const touch = e.touches[0];
    const baseOffset = snappedOffset;
    touchStateRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      baseOffset,
      lockedAxis: null,
      crossedRightThreshold:
        allowLeftToRightSwipe && baseOffset >= leftProgressThreshold,
      lastOffset: baseOffset,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = touchStateRef.current;
    if (!state || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const dx = touch.clientX - state.startX;
    const dy = touch.clientY - state.startY;

    if (state.lockedAxis === null) {
      if (Math.hypot(dx, dy) < 8) return;
      if (Math.abs(dy) >= Math.abs(dx) * 1.05) {
        state.lockedAxis = "y";
        touchStateRef.current = null;
        return;
      }
      state.lockedAxis = "x";
      onSwipeActive?.();
    }

    if (state.lockedAxis !== "x") return;

    const raw = state.baseOffset + dx;
    const maxLeft = isCompleted ? 96 : leftTrayWidth + 24;
    const maxRight = rightTrayWidth + 20;

    let clamped = raw;
    if (!allowLeftToRightSwipe && raw > 0) {
      clamped = 0;
    } else if (raw > maxLeft) {
      clamped = maxLeft + (raw - maxLeft) * 0.25;
    } else if (raw < -maxRight) {
      clamped = -maxRight + (raw + maxRight) * 0.25;
    }

    if (allowLeftToRightSwipe) {
      if (
        !state.crossedRightThreshold &&
        clamped >= leftProgressThreshold
      ) {
        state.crossedRightThreshold = true;
        triggerPop();
      } else if (
        state.crossedRightThreshold &&
        clamped < leftProgressThreshold - 8
      ) {
        state.crossedRightThreshold = false;
      }
    }

    state.lastOffset = clamped;
    setDragOffset(clamped);
  };

  const finishTouch = () => {
    const state = touchStateRef.current;
    if (!state) return;
    touchStateRef.current = null;

    if (state.lockedAxis !== "x") {
      setDragOffset(null);
      return;
    }

    suppressTapRef.current = true;
    scheduleSuppressTapClear();

    const finalOffset = state.lastOffset;
    setDragOffset(null);

    if (isCompleted) {
      if (allowLeftToRightSwipe && finalOffset >= RESTORE_THRESHOLD) {
        onOpenTrayChange(null);
        onRestoreItem(entry);
      } else if (finalOffset <= -RIGHT_OPEN_THRESHOLD) {
        startSnapOpenWindow();
        onOpenTrayChange({ entryId: entry.id, side: "right" });
      } else {
        onOpenTrayChange(null);
      }
      return;
    }

    if (allowLeftToRightSwipe && finalOffset >= LEFT_OPEN_THRESHOLD) {
      startSnapOpenWindow();
      onOpenTrayChange({ entryId: entry.id, side: "left" });
    } else if (finalOffset <= -RIGHT_OPEN_THRESHOLD) {
      startSnapOpenWindow();
      onOpenTrayChange({ entryId: entry.id, side: "right" });
    } else {
      onOpenTrayChange(null);
    }
  };

  const foregroundBg = isSelected
    ? "color-mix(in srgb, var(--accent) 10%, var(--bg-surface))"
    : isDragging
      ? "color-mix(in srgb, var(--accent) 12%, var(--bg-surface))"
      : "var(--bg-surface)";

  const showLeftTray = allowLeftToRightSwipe && currentOffset > 0;
  const showRightTray = currentOffset < 0;

  return (
    <div
      data-af-swipe-row={entry.id}
      className="relative overflow-hidden"
      style={{
        touchAction: swipeActive ? "pan-y" : undefined,
        borderColor: "var(--border-subtle)",
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={finishTouch}
      onTouchCancel={finishTouch}
      onClick={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[data-af-swipe-tray]")) {
          return;
        }
        if (suppressTapRef.current) {
          clearSuppressTap();
          return;
        }
        if (isThisRowOpen) {
          e.preventDefault();
          e.stopPropagation();
          onOpenTrayChange(null);
        }
      }}
    >
      {/* Left Revealed Tray (Left-to-Right swipe) */}
      {showLeftTray && (
        <div
          data-af-swipe-tray="left"
          className="absolute inset-y-0 left-0 flex items-center gap-1.5 pl-2.5 pr-3.5 select-none"
          style={{
            width: Math.max(leftTrayWidth, currentOffset),
            backgroundColor: "var(--bg-surface-subtle)",
          }}
          aria-hidden={!isThisRowOpen && !isActivelyDraggingX}
        >
          {isCompleted ? (
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center transition-transform duration-150"
              style={{
                color: "var(--accent)",
                opacity: 0.35 + leftProgress * 0.65,
                transform: `scale(${
                  thresholdPop ? 1.18 : 0.68 + leftProgress * 0.32
                })`,
              }}
              aria-label="Release to restore item"
            >
              <RotateCcw className="w-[18px] h-[18px]" />
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenTrayChange(null);
                  onCrossOutItem(entry);
                }}
                className="w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-all duration-150 shrink-0 touch-manipulation hover:bg-[var(--bg-surface-hover)] active:bg-[var(--bg-surface-hover)] active:scale-90"
                style={{
                  color: "var(--success)",
                  opacity: 0.3 + leftProgress * 0.7,
                  transform: `scale(${
                    thresholdPop ? 1.18 : 0.65 + leftProgress * 0.35
                  })`,
                }}
                title="Cross Out"
                aria-label="Cross Out"
              >
                <CheckCircle2 className="w-[18px] h-[18px]" />
              </button>

              {canReenter && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenTrayChange(null);
                    onStartReentry(entry.id);
                  }}
                  className="w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-all duration-150 shrink-0 touch-manipulation hover:bg-[var(--bg-surface-hover)] active:bg-[var(--bg-surface-hover)] active:scale-90"
                  style={{
                    color: "var(--accent)",
                    opacity: Math.max(0, (leftProgress - 0.25) / 0.75),
                  }}
                  title="Re-enter & Log"
                  aria-label="Re-enter & Log"
                >
                  <RotateCcw className="w-[17px] h-[17px]" />
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Right Revealed Tray (Right-to-Left swipe) */}
      {showRightTray && (
        <div
          data-af-swipe-tray="right"
          className="absolute inset-y-0 right-0 flex items-center justify-end gap-1 pl-3.5 pr-2.5 select-none"
          style={{
            width: Math.max(rightTrayWidth, Math.abs(currentOffset)),
            backgroundColor: "var(--bg-surface-subtle)",
          }}
          aria-hidden={!isThisRowOpen && !isActivelyDraggingX}
        >
          {rightActions.map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                act.onTrigger(e);
              }}
              className={`${
                compactActionSize === 32 ? "w-8 h-8" : "w-9 h-9"
              } rounded-lg flex items-center justify-center cursor-pointer shrink-0 touch-manipulation transition-all duration-150 hover:bg-[var(--bg-surface-hover)] active:bg-[var(--bg-surface-hover)] active:scale-90`}
              style={{
                color: act.color,
              }}
              title={act.label}
              aria-label={act.label}
            >
              {act.icon}
            </button>
          ))}
        </div>
      )}

      {/* Sliding Foreground Row Surface */}
      <div
        className="relative z-10"
        style={{
          backgroundColor: foregroundBg,
          pointerEvents: isSnappingOpen ? "none" : undefined,
          transform:
            currentOffset !== 0 ? `translate3d(${currentOffset}px, 0, 0)` : undefined,
          transition: isActivelyDraggingX
            ? "none"
            : `transform ${SNAP_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
          willChange: currentOffset !== 0 ? "transform" : undefined,
        }}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && e.propertyName === "transform") {
            if (snapOpenTimerRef.current !== null) {
              window.clearTimeout(snapOpenTimerRef.current);
              snapOpenTimerRef.current = null;
            }
            setIsSnappingOpen(false);
          }
        }}
        onClickCapture={(e) => {
          if (suppressTapRef.current) {
            e.preventDefault();
            e.stopPropagation();
            clearSuppressTap();
            return;
          }
          if (isThisRowOpen) {
            e.preventDefault();
            e.stopPropagation();
            onOpenTrayChange(null);
          }
        }}
      >
        {children}
      </div>
    </div>
  );
};
