import { useCallback, useEffect, useRef } from "react";

export type ContextMenuTriggerEvent =
  | React.MouseEvent
  | { clientX: number; clientY: number };

export function useRowTouchLongPress<T>(
  onLongPress: (item: T, coords: { clientX: number; clientY: number }) => void,
  delayMs = 450,
) {
  const timerRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);
  const suppressResetTimerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    originRef.current = null;
  }, []);

  const scheduleSuppressReset = useCallback(() => {
    if (suppressResetTimerRef.current !== null) {
      window.clearTimeout(suppressResetTimerRef.current);
    }
    suppressResetTimerRef.current = window.setTimeout(() => {
      suppressResetTimerRef.current = null;
      suppressClickRef.current = false;
    }, 350);
  }, []);

  useEffect(() => {
    return () => {
      clearTimer();
      if (suppressResetTimerRef.current !== null) {
        window.clearTimeout(suppressResetTimerRef.current);
      }
    };
  }, [clearTimer]);

  const onPointerDown = useCallback(
    (item: T, e: React.PointerEvent) => {
      if (e.pointerType === "mouse") return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'button, a, input, select, textarea, [role="button"], [data-drag-handle="true"], [data-af-drag-handle="true"]',
        )
      ) {
        return;
      }
      clearTimer();
      suppressClickRef.current = false;
      const clientX = e.clientX;
      const clientY = e.clientY;
      originRef.current = { x: clientX, y: clientY };
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        originRef.current = null;
        suppressClickRef.current = true;
        if (typeof window !== "undefined") {
          window.getSelection?.()?.removeAllRanges();
        }
        if (
          typeof navigator !== "undefined" &&
          typeof navigator.vibrate === "function"
        ) {
          navigator.vibrate(12);
        }
        onLongPress(item, { clientX, clientY });
      }, delayMs);
    },
    [clearTimer, delayMs, onLongPress],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!originRef.current || e.pointerType === "mouse") return;
      if (
        Math.hypot(
          e.clientX - originRef.current.x,
          e.clientY - originRef.current.y,
        ) > 8
      ) {
        clearTimer();
      }
    },
    [clearTimer],
  );

  const onPointerUp = useCallback(() => {
    clearTimer();
    if (suppressClickRef.current) {
      scheduleSuppressReset();
    }
  }, [clearTimer, scheduleSuppressReset]);

  const onPointerCancel = useCallback(() => {
    clearTimer();
    if (suppressClickRef.current) {
      scheduleSuppressReset();
    }
  }, [clearTimer, scheduleSuppressReset]);

  const consumeLongPressClick = useCallback(() => {
    if (!suppressClickRef.current) return false;
    suppressClickRef.current = false;
    if (suppressResetTimerRef.current !== null) {
      window.clearTimeout(suppressResetTimerRef.current);
      suppressResetTimerRef.current = null;
    }
    return true;
  }, []);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    consumeLongPressClick,
  };
}
