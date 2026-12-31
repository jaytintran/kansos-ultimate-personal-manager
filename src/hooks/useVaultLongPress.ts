import { useCallback, useEffect, useRef } from 'react';

interface VaultLongPressHandlers {
  onTouchStart: (e: React.TouchEvent) => void;
  onTouchMove: (e: React.TouchEvent) => void;
  onTouchEnd: () => void;
  onTouchCancel: () => void;
  consumeLongPress: () => boolean;
}

/**
 * Touch long-press helper tailored for Vault cards & rows.
 * Allows long-pressing on the thumbnail button while ignoring explicit action
 * controls marked with `data-no-long-press="true"` and drag handles.
 */
export function useVaultLongPress(
  onLongPress: (clientX: number, clientY: number) => void,
  disabled = false,
  delayMs = 460,
): VaultLongPressHandlers {
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const onTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (disabled || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'input, select, textarea, [data-no-long-press="true"], [data-stream-drag-handle="true"], [data-channel-drag-handle="true"]',
        )
      ) {
        return;
      }
      const touch = e.touches[0];
      startRef.current = { x: touch.clientX, y: touch.clientY };
      firedRef.current = false;
      clearTimer();
      const x = touch.clientX;
      const y = touch.clientY;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        firedRef.current = true;
        onLongPress(x, y);
      }, delayMs);
    },
    [clearTimer, delayMs, disabled, onLongPress],
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!startRef.current || timerRef.current === null || e.touches.length !== 1) {
        return;
      }
      const touch = e.touches[0];
      const dx = touch.clientX - startRef.current.x;
      const dy = touch.clientY - startRef.current.y;
      if (Math.hypot(dx, dy) > 10) {
        clearTimer();
      }
    },
    [clearTimer],
  );

  const onTouchEnd = useCallback(() => {
    clearTimer();
    startRef.current = null;
  }, [clearTimer]);

  const consumeLongPress = useCallback(() => {
    if (!firedRef.current) return false;
    firedRef.current = false;
    return true;
  }, []);

  return {
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel: onTouchEnd,
    consumeLongPress,
  };
}
