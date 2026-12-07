import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export interface DossierDragItemMeta {
  id: string;
  containerId: string;
  kind: string;
  label: string;
}

export type DossierDropTarget =
  | {
      type: "item";
      containerId: string;
      targetId: string;
      position: "before" | "after";
    }
  | {
      type: "container";
      containerId: string;
    };

export interface DossierActiveDrag {
  item: DossierDragItemMeta;
  pointerX: number;
  pointerY: number;
  mode: "grip" | "longpress";
}

interface UseDossierDndOptions {
  /** Allowed container IDs for cross-container dropping (defaults to same container only if omitted). */
  acceptDrop?: (dragItem: DossierDragItemMeta, targetContainerId: string) => boolean;
  onCommitDrop: (
    dragItem: DossierDragItemMeta,
    target: DossierDropTarget,
  ) => void;
  longPressMs?: number;
}

const INTERACTIVE_TAG_RE = /^(INPUT|TEXTAREA|SELECT|OPTION|BUTTON|A)$/;

export function useDossierDnd({
  acceptDrop,
  onCommitDrop,
  longPressMs = 320,
}: UseDossierDndOptions) {
  const [activeDrag, setActiveDrag] = useState<DossierActiveDrag | null>(null);
  const [dropTarget, setDropTarget] = useState<DossierDropTarget | null>(null);

  // Registered DOM nodes: containerId -> Map<itemId, HTMLElement>
  const itemNodesRef = useRef<Map<string, Map<string, HTMLElement>>>(new Map());
  const containerNodesRef = useRef<Map<string, HTMLElement>>(new Map());
  const itemOrderRef = useRef<Map<string, string[]>>(new Map());
  const containerAxisRef = useRef<Map<string, "vertical" | "grid">>(new Map());

  const activeDragRef = useRef<DossierActiveDrag | null>(null);
  const dropTargetRef = useRef<DossierDropTarget | null>(null);
  const acceptDropRef = useRef(acceptDrop);
  acceptDropRef.current = acceptDrop;
  const onCommitDropRef = useRef(onCommitDrop);
  onCommitDropRef.current = onCommitDrop;

  const pendingMouseRef = useRef<{
    item: DossierDragItemMeta;
    startX: number;
    startY: number;
  } | null>(null);

  const pendingTouchRef = useRef<{
    item: DossierDragItemMeta;
    startX: number;
    startY: number;
    timerId: number;
  } | null>(null);

  const rafRef = useRef<number | null>(null);
  const lastCoordsRef = useRef<{ x: number; y: number } | null>(null);

  const setContainerOrder = useCallback((containerId: string, orderedIds: string[]) => {
    itemOrderRef.current.set(containerId, orderedIds);
  }, []);

  const setContainerAxis = useCallback(
    (containerId: string, axis: "vertical" | "grid") => {
      containerAxisRef.current.set(containerId, axis);
    },
    [],
  );

  const registerItemRef = useCallback(
    (containerId: string, itemId: string, el: HTMLElement | null) => {
      let map = itemNodesRef.current.get(containerId);
      if (!map) {
        map = new Map();
        itemNodesRef.current.set(containerId, map);
      }
      if (el) map.set(itemId, el);
      else map.delete(itemId);
    },
    [],
  );

  const registerContainerRef = useCallback(
    (containerId: string, el: HTMLElement | null) => {
      if (el) containerNodesRef.current.set(containerId, el);
      else containerNodesRef.current.delete(containerId);
    },
    [],
  );

  const canDropInContainer = useCallback(
    (item: DossierDragItemMeta, targetContainerId: string) => {
      if (acceptDropRef.current) {
        return acceptDropRef.current(item, targetContainerId);
      }
      return item.containerId === targetContainerId;
    },
    [],
  );

  const resolveDropAtPoint = useCallback(
    (clientX: number, clientY: number, dragItem: DossierDragItemMeta): DossierDropTarget | null => {
      // 1. Check dedicated container drop targets first (e.g. track tabs or empty column dropzones)
      // Prefer containers whose bounding box contains (clientX, clientY)
      const matchingContainers: Array<{ id: string; rect: DOMRect }> = [];
      for (const [cId, cEl] of containerNodesRef.current.entries()) {
        if (!canDropInContainer(dragItem, cId)) continue;
        const rect = cEl.getBoundingClientRect();
        if (
          rect.width > 0 &&
          rect.height > 0 &&
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          matchingContainers.push({ id: cId, rect });
        }
      }

      // 2. Check registered items across allowed containers
      let bestItemHit: {
        containerId: string;
        targetId: string;
        position: "before" | "after";
        dist: number;
      } | null = null;

      for (const [cId, map] of itemNodesRef.current.entries()) {
        if (!canDropInContainer(dragItem, cId)) continue;
        // If pointer is explicitly inside a *different* matching container (like a track tab or column), skip items outside it when containers are disjoint
        const cEl = containerNodesRef.current.get(cId);
        if (cEl) {
          const cRect = cEl.getBoundingClientRect();
          const insideThisContainer =
            clientX >= cRect.left - 12 &&
            clientX <= cRect.right + 12 &&
            clientY >= cRect.top - 12 &&
            clientY <= cRect.bottom + 12;
          if (!insideThisContainer && matchingContainers.length > 0) continue;
        }

        const ordered = itemOrderRef.current.get(cId);
        const ids = ordered ? ordered : Array.from(map.keys());
        const axis = containerAxisRef.current.get(cId) ?? "vertical";

        for (const id of ids) {
          if (id === dragItem.id) continue;
          const el = map.get(id);
          if (!el) continue;
          const rect = el.getBoundingClientRect();
          if (rect.height <= 0 || rect.width <= 0) continue;

          if (axis === "grid") {
            const withinBox =
              clientX >= rect.left - 14 &&
              clientX <= rect.right + 14 &&
              clientY >= rect.top - 10 &&
              clientY <= rect.bottom + 10;
            if (!withinBox) continue;
            const midX = rect.left + rect.width / 2;
            const midY = rect.top + rect.height / 2;
            const dist = Math.hypot(clientX - midX, clientY - midY);
            if (!bestItemHit || dist < bestItemHit.dist) {
              bestItemHit = {
                containerId: cId,
                targetId: id,
                position: clientX < midX ? "before" : "after",
                dist,
              };
            }
          } else {
            // Must be horizontally near this item list
            if (clientX < rect.left - 36 || clientX > rect.right + 36) continue;

            const midY = rect.top + rect.height / 2;
            const withinY = clientY >= rect.top - 8 && clientY <= rect.bottom + 8;
            const dist = Math.abs(clientY - midY);

            if (withinY && (!bestItemHit || dist < bestItemHit.dist)) {
              bestItemHit = {
                containerId: cId,
                targetId: id,
                position: clientY < midY ? "before" : "after",
                dist,
              };
            }
          }
        }
      }

      if (bestItemHit) {
        return {
          type: "item",
          containerId: bestItemHit.containerId,
          targetId: bestItemHit.targetId,
          position: bestItemHit.position,
        };
      }

      // 3. Fallback to container hit (for empty columns, bottom of list, or track filter tabs)
      if (matchingContainers.length > 0) {
        // Pick smallest area container (most specific nested target)
        matchingContainers.sort(
          (a, b) => a.rect.width * a.rect.height - b.rect.width * b.rect.height,
        );
        return {
          type: "container",
          containerId: matchingContainers[0].id,
        };
      }

      return null;
    },
    [canDropInContainer],
  );

  const clearAll = useCallback(() => {
    if (pendingTouchRef.current) {
      window.clearTimeout(pendingTouchRef.current.timerId);
      pendingTouchRef.current = null;
    }
    pendingMouseRef.current = null;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastCoordsRef.current = null;
    activeDragRef.current = null;
    dropTargetRef.current = null;
    setActiveDrag(null);
    setDropTarget(null);
  }, []);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      // Check armed mouse grip drag threshold (4px)
      if (pendingMouseRef.current && !activeDragRef.current) {
        const dx = e.clientX - pendingMouseRef.current.startX;
        const dy = e.clientY - pendingMouseRef.current.startY;
        if (Math.hypot(dx, dy) >= 4) {
          const started: DossierActiveDrag = {
            item: pendingMouseRef.current.item,
            pointerX: e.clientX,
            pointerY: e.clientY,
            mode: "grip",
          };
          pendingMouseRef.current = null;
          activeDragRef.current = started;
          setActiveDrag(started);
          const resolved = resolveDropAtPoint(e.clientX, e.clientY, started.item);
          dropTargetRef.current = resolved;
          setDropTarget(resolved);
        }
        return;
      }

      // Check armed touch long-press cancellation if user scrolled before timer fired
      if (pendingTouchRef.current && !activeDragRef.current) {
        const dx = e.clientX - pendingTouchRef.current.startX;
        const dy = e.clientY - pendingTouchRef.current.startY;
        if (Math.hypot(dx, dy) > 8) {
          window.clearTimeout(pendingTouchRef.current.timerId);
          pendingTouchRef.current = null;
        }
        return;
      }

      // Active drag tracking
      if (!activeDragRef.current) return;
      lastCoordsRef.current = { x: e.clientX, y: e.clientY };
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const coords = lastCoordsRef.current;
        const current = activeDragRef.current;
        if (!coords || !current) return;

        const nextDrag: DossierActiveDrag = {
          ...current,
          pointerX: coords.x,
          pointerY: coords.y,
        };
        activeDragRef.current = nextDrag;
        setActiveDrag(nextDrag);

        const nextTarget = resolveDropAtPoint(coords.x, coords.y, current.item);
        const prev = dropTargetRef.current;
        const same =
          prev?.type === nextTarget?.type &&
          prev?.containerId === nextTarget?.containerId &&
          (prev?.type !== "item" ||
            nextTarget?.type !== "item" ||
            (prev.targetId === nextTarget.targetId &&
              prev.position === nextTarget.position));
        if (!same) {
          dropTargetRef.current = nextTarget;
          setDropTarget(nextTarget);
        }
      });
    };

    const handleTouchMove = (e: TouchEvent) => {
      // Prevent page scrolling while actively touch-dragging via long-press
      if (activeDragRef.current?.mode === "longpress") {
        e.preventDefault();
      }
    };

    const handlePointerUpOrCancel = () => {
      if (pendingMouseRef.current) {
        pendingMouseRef.current = null;
      }
      if (pendingTouchRef.current) {
        window.clearTimeout(pendingTouchRef.current.timerId);
        pendingTouchRef.current = null;
      }
      const current = activeDragRef.current;
      const target = dropTargetRef.current;
      if (current && target) {
        onCommitDropRef.current(current.item, target);
      }
      if (current) {
        clearAll();
      }
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("pointerup", handlePointerUpOrCancel);
    window.addEventListener("pointercancel", handlePointerUpOrCancel);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("pointerup", handlePointerUpOrCancel);
      window.removeEventListener("pointercancel", handlePointerUpOrCancel);
    };
  }, [clearAll, resolveDropAtPoint]);

  useEffect(() => () => clearAll(), [clearAll]);

  const getGripProps = useCallback(
    (item: DossierDragItemMeta) => ({
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.stopPropagation();
        if (e.pointerType !== "touch") {
          e.preventDefault();
        }
        pendingMouseRef.current = {
          item,
          startX: e.clientX,
          startY: e.clientY,
        };
      },
      style: {
        touchAction: "none" as const,
      },
    }),
    [],
  );

  const getCardTouchProps = useCallback(
    (item: DossierDragItemMeta) => ({
      onPointerDown: (e: React.PointerEvent) => {
        if (e.pointerType !== "touch") return;
        const target = e.target as HTMLElement | null;
        if (target && INTERACTIVE_TAG_RE.test(target.tagName)) {
          return;
        }
        e.stopPropagation();
        if (pendingTouchRef.current) {
          window.clearTimeout(pendingTouchRef.current.timerId);
        }
        const startX = e.clientX;
        const startY = e.clientY;
        const timerId = window.setTimeout(() => {
          pendingTouchRef.current = null;
          const started: DossierActiveDrag = {
            item,
            pointerX: startX,
            pointerY: startY,
            mode: "longpress",
          };
          activeDragRef.current = started;
          setActiveDrag(started);
          const resolved = resolveDropAtPoint(startX, startY, item);
          dropTargetRef.current = resolved;
          setDropTarget(resolved);
          try {
            if (typeof navigator !== "undefined" && "vibrate" in navigator) {
              navigator.vibrate(14);
            }
          } catch {
            // Ignore haptic unsupported
          }
        }, longPressMs);

        pendingTouchRef.current = {
          item,
          startX,
          startY,
          timerId,
        };
      },
    }),
    [longPressMs, resolveDropAtPoint],
  );

  const getItemInsertionPosition = useCallback(
    (containerId: string, itemId: string): "before" | "after" | null => {
      if (
        dropTarget?.type === "item" &&
        dropTarget.containerId === containerId &&
        dropTarget.targetId === itemId
      ) {
        return dropTarget.position;
      }
      return null;
    },
    [dropTarget],
  );

  const isContainerDropActive = useCallback(
    (containerId: string): boolean => {
      return (
        dropTarget?.type === "container" &&
        dropTarget.containerId === containerId
      );
    },
    [dropTarget],
  );

  return useMemo(
    () => ({
      activeDrag,
      dropTarget,
      setContainerOrder,
      setContainerAxis,
      registerItemRef,
      registerContainerRef,
      getGripProps,
      getCardTouchProps,
      getItemInsertionPosition,
      isContainerDropActive,
    }),
    [
      activeDrag,
      dropTarget,
      setContainerOrder,
      setContainerAxis,
      registerItemRef,
      registerContainerRef,
      getGripProps,
      getCardTouchProps,
      getItemInsertionPosition,
      isContainerDropActive,
    ],
  );
}
