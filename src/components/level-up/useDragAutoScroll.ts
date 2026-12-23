import { useEffect, useRef } from "react";

export type AutoScrollAxis = "x" | "y" | "both";

export interface AutoScrollEntry {
  element: HTMLElement;
  axis: AutoScrollAxis;
}

const EDGE_PX = 56;
const MAX_STEP_PX = 18;

/**
 * Smoothly edge-scrolls registered scrollable containers during both
 * HTML5 desktop drags (`dragover`) and touch/pen pointer drags (`pointermove`).
 */
export function useDragAutoScroll(
  active: boolean,
  getTargets: () => AutoScrollEntry[],
) {
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number | null>(null);
  const getTargetsRef = useRef(getTargets);
  getTargetsRef.current = getTargets;

  useEffect(() => {
    if (!active) {
      pointerRef.current = null;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const computeDelta = (pos: number, min: number, max: number): number => {
      const size = max - min;
      if (size <= 0) return 0;
      const zone = Math.min(EDGE_PX, size * 0.28);
      if (pos >= min && pos < min + zone) {
        const strength = 1 - (pos - min) / zone;
        return -Math.max(2, Math.round(strength * strength * MAX_STEP_PX));
      }
      if (pos <= max && pos > max - zone) {
        const strength = 1 - (max - pos) / zone;
        return Math.max(2, Math.round(strength * strength * MAX_STEP_PX));
      }
      return 0;
    };

    const tick = () => {
      const pt = pointerRef.current;
      if (pt) {
        const targets = getTargetsRef.current();
        for (const { element, axis } of targets) {
          if (!element.isConnected) continue;
          const rect = element.getBoundingClientRect();
          const insideX = pt.x >= rect.left - 16 && pt.x <= rect.right + 16;
          const insideY = pt.y >= rect.top - 16 && pt.y <= rect.bottom + 16;
          if (!insideX || !insideY) continue;

          if ((axis === "x" || axis === "both") && element.scrollWidth > element.clientWidth + 1) {
            const dx = computeDelta(pt.x, rect.left, rect.right);
            if (dx !== 0) element.scrollLeft += dx;
          }
          if ((axis === "y" || axis === "both") && element.scrollHeight > element.clientHeight + 1) {
            const dy = computeDelta(pt.y, rect.top, rect.bottom);
            if (dy !== 0) element.scrollTop += dy;
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    const onDragOver = (e: DragEvent) => {
      pointerRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current = { x: e.clientX, y: e.clientY };
    };
    const clearPoint = () => {
      pointerRef.current = null;
    };

    window.addEventListener("dragover", onDragOver);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("dragend", clearPoint);
    window.addEventListener("drop", clearPoint);
    window.addEventListener("pointerup", clearPoint);
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("dragend", clearPoint);
      window.removeEventListener("drop", clearPoint);
      window.removeEventListener("pointerup", clearPoint);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [active]);
}
