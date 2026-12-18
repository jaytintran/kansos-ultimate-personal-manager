import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
  onTrigger: (e: React.SyntheticEvent<HTMLButtonElement>) => void;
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

    const openMore = (e: React.SyntheticEvent<HTMLButtonElement>) => {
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

  const SNAP_DURATION_MS = 200;
  const SNAP_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";
  const SNAP_TRANSITION = `transform ${SNAP_DURATION_MS}ms ${SNAP_EASING}`;

  const [mountedTraySide, setMountedTraySide] = useState<"left" | "right" | null>(
    null,
  );

  const foregroundRef = useRef<HTMLDivElement | null>(null);
  const leftTrayRef = useRef<HTMLDivElement | null>(null);
  const rightTrayRef = useRef<HTMLDivElement | null>(null);
  const leftPrimaryRef = useRef<HTMLElement | null>(null);
  const leftReenterRef = useRef<HTMLButtonElement | null>(null);

  const currentOffsetRef = useRef<number>(snappedOffset);
  const mountedTraySideRef = useRef<"left" | "right" | null>(null);

  const touchStateRef = useRef<{
    startX: number;
    startY: number;
    baseOffset: number;
    lockedAxis: "x" | "y" | null;
    crossedRightThreshold: boolean;
    lastOffset: number;
  } | null>(null);

  const trayTapRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    pointerType: string;
  } | null>(null);

  const suppressTapRef = useRef(false);
  const suppressTapTimerRef = useRef<number | null>(null);
  const popTimerRef = useRef<number | null>(null);
  const snapOpenTimerRef = useRef<number | null>(null);
  const unmountTrayTimerRef = useRef<number | null>(null);
  const isPoppingRef = useRef(false);

  const swipeActive = enabled && !selectionMode && !isDragging;
  const allowLeftToRightSwipe = isMainBucket;
  const leftProgressThreshold = isCompleted
    ? RESTORE_THRESHOLD
    : LEFT_OPEN_THRESHOLD;

  const visibleTraySide: "left" | "right" | null = isThisRowOpen
    ? openTray.side
    : mountedTraySide;

  const setMountedTraySideSafe = (side: "left" | "right" | null) => {
    if (mountedTraySideRef.current === side) return;
    mountedTraySideRef.current = side;
    setMountedTraySide(side);
  };

  const syncTrayDom = (offset: number) => {
    const progress =
      allowLeftToRightSwipe && offset > 0
        ? Math.min(1, offset / leftProgressThreshold)
        : 0;

    if (leftTrayRef.current) {
      leftTrayRef.current.style.width = `${Math.max(leftTrayWidth, offset)}px`;
    }
    if (rightTrayRef.current) {
      rightTrayRef.current.style.width = `${Math.max(
        rightTrayWidth,
        Math.abs(offset),
      )}px`;
    }
    if (leftPrimaryRef.current) {
      const baseScale = isCompleted ? 0.68 : 0.65;
      const scaleRange = isCompleted ? 0.32 : 0.35;
      const minOpacity = isCompleted ? 0.35 : 0.3;
      const opacityRange = isCompleted ? 0.65 : 0.7;
      leftPrimaryRef.current.style.opacity = String(
        minOpacity + progress * opacityRange,
      );
      leftPrimaryRef.current.style.transform = `scale(${
        isPoppingRef.current ? 1.18 : baseScale + progress * scaleRange
      })`;
    }
    if (leftReenterRef.current) {
      leftReenterRef.current.style.opacity = String(
        Math.max(0, (progress - 0.25) / 0.75),
      );
    }
  };

  const applyForegroundDom = (offset: number, animate: boolean) => {
    currentOffsetRef.current = offset;
    const fg = foregroundRef.current;
    if (fg) {
      fg.style.transition = animate ? SNAP_TRANSITION : "none";
      fg.style.transform = `translate3d(${offset}px, 0, 0)`;
    }
    syncTrayDom(offset);
  };

  const clearSnapOpenPassThrough = () => {
    if (snapOpenTimerRef.current !== null) {
      window.clearTimeout(snapOpenTimerRef.current);
      snapOpenTimerRef.current = null;
    }
    if (foregroundRef.current) {
      foregroundRef.current.style.pointerEvents = "";
    }
  };

  const startSnapOpenPassThrough = () => {
    if (snapOpenTimerRef.current !== null) {
      window.clearTimeout(snapOpenTimerRef.current);
    }
    if (foregroundRef.current) {
      foregroundRef.current.style.pointerEvents = "none";
    }
    snapOpenTimerRef.current = window.setTimeout(() => {
      snapOpenTimerRef.current = null;
      if (foregroundRef.current) {
        foregroundRef.current.style.pointerEvents = "";
      }
    }, SNAP_DURATION_MS + 20);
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
    }, 150);
  };

  const triggerPop = () => {
    isPoppingRef.current = true;
    syncTrayDom(currentOffsetRef.current);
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
      isPoppingRef.current = false;
      syncTrayDom(currentOffsetRef.current);
    }, 180);
  };

  const suppressNextGhostClick = (originX: number, originY: number) => {
    if (typeof window === "undefined") return;
    let cleaned = false;
    let timerId: number | null = null;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      window.removeEventListener("click", onGhostClick, true);
      window.removeEventListener("pointerdown", cleanup, true);
      if (timerId !== null) window.clearTimeout(timerId);
    };
    const onGhostClick = (ev: MouseEvent) => {
      if (
        Math.hypot(ev.clientX - originX, ev.clientY - originY) < 28 ||
        (ev.clientX === 0 && ev.clientY === 0)
      ) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      cleanup();
    };
    window.addEventListener("click", onGhostClick, true);
    window.addEventListener("pointerdown", cleanup, true);
    timerId = window.setTimeout(cleanup, 380);
  };

  const makeTrayButtonHandlers = (
    actionId: string,
    onTrigger: (e: React.SyntheticEvent<HTMLButtonElement>) => void,
  ) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (e.pointerType === "mouse") return;
      trayTapRef.current = {
        id: actionId,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        pointerType: e.pointerType,
      };
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const pending = trayTapRef.current;
      trayTapRef.current = null;
      if (
        !pending ||
        pending.id !== actionId ||
        pending.pointerId !== e.pointerId ||
        e.pointerType === "mouse"
      ) {
        return;
      }
      if (
        Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY) >= 12
      ) {
        return;
      }
      suppressNextGhostClick(e.clientX, e.clientY);
      onTrigger(e);
    },
    onPointerCancel: () => {
      if (trayTapRef.current?.id === actionId) {
        trayTapRef.current = null;
      }
    },
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onTrigger(e);
    },
  });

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
      if (unmountTrayTimerRef.current !== null) {
        window.clearTimeout(unmountTrayTimerRef.current);
      }
    };
  }, []);

  // Keep DOM transforms synced whenever external state changes (close on scroll/outside tap/another row)
  useLayoutEffect(() => {
    if (touchStateRef.current) return;

    if (!enabled || selectionMode || isDragging) {
      clearSnapOpenPassThrough();
      setMountedTraySideSafe(null);
      applyForegroundDom(0, false);
      return;
    }

    if (isThisRowOpen) {
      if (unmountTrayTimerRef.current !== null) {
        window.clearTimeout(unmountTrayTimerRef.current);
        unmountTrayTimerRef.current = null;
      }
      setMountedTraySideSafe(openTray.side);
      applyForegroundDom(snappedOffset, true);
    } else {
      clearSnapOpenPassThrough();
      if (currentOffsetRef.current !== 0) {
        applyForegroundDom(0, true);
        if (unmountTrayTimerRef.current !== null) {
          window.clearTimeout(unmountTrayTimerRef.current);
        }
        unmountTrayTimerRef.current = window.setTimeout(() => {
          unmountTrayTimerRef.current = null;
          if (!touchStateRef.current && currentOffsetRef.current === 0) {
            setMountedTraySideSafe(null);
          }
        }, SNAP_DURATION_MS + 20);
      } else {
        setMountedTraySideSafe(null);
        applyForegroundDom(0, false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, selectionMode, isDragging, isThisRowOpen, snappedOffset]);

  // Whenever the tray DOM mounts mid-gesture, immediately sync its width & icon progress
  useLayoutEffect(() => {
    if (visibleTraySide) {
      syncTrayDom(currentOffsetRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleTraySide]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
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

    if (unmountTrayTimerRef.current !== null) {
      window.clearTimeout(unmountTrayTimerRef.current);
      unmountTrayTimerRef.current = null;
    }
    clearSnapOpenPassThrough();

    const touch = e.touches[0];
    const baseOffset = currentOffsetRef.current;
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

    const nextSide: "left" | "right" | null =
      allowLeftToRightSwipe && clamped > 0
        ? "left"
        : clamped < 0
          ? "right"
          : null;
    if (nextSide !== null) {
      setMountedTraySideSafe(nextSide);
    }

    applyForegroundDom(clamped, false);
  };

  const finishTouch = () => {
    const state = touchStateRef.current;
    if (!state) return;
    touchStateRef.current = null;

    if (state.lockedAxis !== "x") {
      return;
    }

    suppressTapRef.current = true;
    scheduleSuppressTapClear();

    const finalOffset = state.lastOffset;

    const snapClosed = () => {
      clearSnapOpenPassThrough();
      applyForegroundDom(0, true);
      if (unmountTrayTimerRef.current !== null) {
        window.clearTimeout(unmountTrayTimerRef.current);
      }
      unmountTrayTimerRef.current = window.setTimeout(() => {
        unmountTrayTimerRef.current = null;
        if (!touchStateRef.current && currentOffsetRef.current === 0) {
          setMountedTraySideSafe(null);
        }
      }, SNAP_DURATION_MS + 20);
      onOpenTrayChange(null);
    };

    if (isCompleted) {
      if (allowLeftToRightSwipe && finalOffset >= RESTORE_THRESHOLD) {
        snapClosed();
        onRestoreItem(entry);
      } else if (finalOffset <= -RIGHT_OPEN_THRESHOLD) {
        setMountedTraySideSafe("right");
        startSnapOpenPassThrough();
        applyForegroundDom(-rightTrayWidth, true);
        onOpenTrayChange({ entryId: entry.id, side: "right" });
      } else {
        snapClosed();
      }
      return;
    }

    if (allowLeftToRightSwipe && finalOffset >= LEFT_OPEN_THRESHOLD) {
      setMountedTraySideSafe("left");
      startSnapOpenPassThrough();
      applyForegroundDom(leftTrayWidth, true);
      onOpenTrayChange({ entryId: entry.id, side: "left" });
    } else if (finalOffset <= -RIGHT_OPEN_THRESHOLD) {
      setMountedTraySideSafe("right");
      startSnapOpenPassThrough();
      applyForegroundDom(-rightTrayWidth, true);
      onOpenTrayChange({ entryId: entry.id, side: "right" });
    } else {
      snapClosed();
    }
  };

  const foregroundBg = isSelected
    ? "color-mix(in srgb, var(--accent) 10%, var(--bg-surface))"
    : isDragging
      ? "color-mix(in srgb, var(--accent) 12%, var(--bg-surface))"
      : "var(--bg-surface)";

  const showLeftTray = allowLeftToRightSwipe && visibleTraySide === "left";
  const showRightTray = visibleTraySide === "right";

  const crossOutHandlers = makeTrayButtonHandlers("cross-out", () => {
    onOpenTrayChange(null);
    onCrossOutItem(entry);
  });

  const reenterHandlers = makeTrayButtonHandlers("reenter", () => {
    onOpenTrayChange(null);
    onStartReentry(entry.id);
  });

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
          ref={leftTrayRef}
          data-af-swipe-tray="left"
          className="absolute inset-y-0 left-0 flex items-center gap-1.5 pl-2.5 pr-3.5 select-none touch-manipulation"
          style={{
            width: leftTrayWidth,
            backgroundColor: "var(--bg-surface-subtle)",
          }}
          aria-hidden={!isThisRowOpen && mountedTraySide !== "left"}
        >
          {isCompleted ? (
            <div
              ref={(el) => {
                leftPrimaryRef.current = el;
              }}
              className="w-9 h-9 rounded-lg flex items-center justify-center transition-transform duration-150"
              style={{
                color: "var(--accent)",
              }}
              aria-label="Release to restore item"
            >
              <RotateCcw className="w-[18px] h-[18px]" />
            </div>
          ) : (
            <>
              <button
                ref={(el) => {
                  leftPrimaryRef.current = el;
                }}
                type="button"
                {...crossOutHandlers}
                className="w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-transform duration-150 shrink-0 touch-manipulation hover:bg-[var(--bg-surface-hover)] active:bg-[var(--bg-surface-hover)] active:scale-90"
                style={{
                  color: "var(--success)",
                }}
                title="Cross Out"
                aria-label="Cross Out"
              >
                <CheckCircle2 className="w-[18px] h-[18px]" />
              </button>

              {canReenter && (
                <button
                  ref={leftReenterRef}
                  type="button"
                  {...reenterHandlers}
                  className="w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors duration-150 shrink-0 touch-manipulation hover:bg-[var(--bg-surface-hover)] active:bg-[var(--bg-surface-hover)] active:scale-90"
                  style={{
                    color: "var(--accent)",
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
          ref={rightTrayRef}
          data-af-swipe-tray="right"
          className="absolute inset-y-0 right-0 flex items-center justify-end gap-1 pl-3.5 pr-2.5 select-none touch-manipulation"
          style={{
            width: rightTrayWidth,
            backgroundColor: "var(--bg-surface-subtle)",
          }}
          aria-hidden={!isThisRowOpen && mountedTraySide !== "right"}
        >
          {rightActions.map((act) => {
            const handlers = makeTrayButtonHandlers(act.id, act.onTrigger);
            return (
              <button
                key={act.id}
                type="button"
                {...handlers}
                className={`${
                  compactActionSize === 32 ? "w-8 h-8" : "w-9 h-9"
                } rounded-lg flex items-center justify-center cursor-pointer shrink-0 touch-manipulation transition-transform duration-150 hover:bg-[var(--bg-surface-hover)] active:bg-[var(--bg-surface-hover)] active:scale-90`}
                style={{
                  color: act.color,
                }}
                title={act.label}
                aria-label={act.label}
              >
                {act.icon}
              </button>
            );
          })}
        </div>
      )}

      {/* Sliding Foreground Row Surface */}
      <div
        ref={foregroundRef}
        className="relative z-10"
        style={{
          backgroundColor: foregroundBg,
          willChange: swipeActive || isThisRowOpen ? "transform" : undefined,
        }}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && e.propertyName === "transform") {
            clearSnapOpenPassThrough();
            if (
              unmountTrayTimerRef.current !== null &&
              !isThisRowOpen &&
              currentOffsetRef.current === 0
            ) {
              window.clearTimeout(unmountTrayTimerRef.current);
              unmountTrayTimerRef.current = null;
              setMountedTraySideSafe(null);
            }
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
