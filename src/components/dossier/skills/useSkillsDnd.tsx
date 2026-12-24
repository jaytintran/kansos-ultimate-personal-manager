import React, { useCallback, useEffect, useRef, useState } from "react";
import { GripVertical } from "lucide-react";

export type SkillsDragItem =
  | {
      kind: "skill";
      skillId: string;
      sourceGroupId: string;
      label: string;
    }
  | {
      kind: "group";
      groupId: string;
      label: string;
      count: number;
    };

export type SkillsDropTarget =
  | {
      kind: "track-assign";
      trackId: string; // "unassigned" | actual track ID
    }
  | {
      kind: "group-move-skill";
      targetGroupId: string;
    }
  | {
      kind: "group-reorder";
      targetGroupId: string;
      position: "before" | "after";
    }
  | {
      kind: "skill-reorder";
      groupId: string;
      targetSkillId: string;
      position: "before" | "after";
    };

interface CachedBox {
  key: string;
  rect: DOMRect;
}

interface UseSkillsDndOptions {
  onCommitDrop: (drag: SkillsDragItem, target: SkillsDropTarget) => void;
}

function sameDropTarget(
  a: SkillsDropTarget | null,
  b: SkillsDropTarget | null,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.kind !== b.kind) return false;
  if (a.kind === "track-assign" && b.kind === "track-assign") {
    return a.trackId === b.trackId;
  }
  if (a.kind === "group-move-skill" && b.kind === "group-move-skill") {
    return a.targetGroupId === b.targetGroupId;
  }
  if (a.kind === "group-reorder" && b.kind === "group-reorder") {
    return a.targetGroupId === b.targetGroupId && a.position === b.position;
  }
  if (a.kind === "skill-reorder" && b.kind === "skill-reorder") {
    return (
      a.groupId === b.groupId &&
      a.targetSkillId === b.targetSkillId &&
      a.position === b.position
    );
  }
  return false;
}

const INTERACTIVE_RE = /^(INPUT|TEXTAREA|SELECT|OPTION|BUTTON|A)$/;

/**
 * GPU-friendly drag-and-drop hook for the Bio Skills 2-pane workspace.
 * - Floating preview pill moves via direct DOM transform (zero React re-renders per pixel)
 * - Drop-target bounding boxes are cached at drag start (and on scroll) instead of querying layout every frame
 * - React state only updates when drag starts/ends or the hovered drop target actually changes
 */
export function useSkillsDnd({ onCommitDrop }: UseSkillsDndOptions) {
  const [activeDrag, setActiveDrag] = useState<SkillsDragItem | null>(null);
  const [dropTarget, setDropTarget] = useState<SkillsDropTarget | null>(null);

  const onCommitRef = useRef(onCommitDrop);
  onCommitRef.current = onCommitDrop;

  const ghostRef = useRef<HTMLDivElement | null>(null);

  const trackNodesRef = useRef<Map<string, HTMLElement>>(new Map());
  const groupRowNodesRef = useRef<Map<string, HTMLElement>>(new Map());
  const groupOverviewNodesRef = useRef<Map<string, HTMLElement>>(new Map());
  const skillChipNodesRef = useRef<Map<string, HTMLElement>>(new Map());

  const cachedBoxesRef = useRef<{
    tracks: CachedBox[];
    groupRows: CachedBox[];
    groupOverviews: CachedBox[];
    skillChips: { groupId: string; skillId: string; rect: DOMRect }[];
  }>({
    tracks: [],
    groupRows: [],
    groupOverviews: [],
    skillChips: [],
  });

  const activeDragRef = useRef<SkillsDragItem | null>(null);
  const dropTargetRef = useRef<SkillsDropTarget | null>(null);
  const pendingMouseRef = useRef<{
    item: SkillsDragItem;
    startX: number;
    startY: number;
  } | null>(null);
  const pendingTouchRef = useRef<{
    item: SkillsDragItem;
    startX: number;
    startY: number;
    timerId: number;
  } | null>(null);
  const rafRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const coordsRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchModeRef = useRef(false);

  const registerTrackRef = useCallback((trackId: string, el: HTMLElement | null) => {
    if (el) trackNodesRef.current.set(trackId, el);
    else trackNodesRef.current.delete(trackId);
  }, []);

  const registerGroupRowRef = useCallback((groupId: string, el: HTMLElement | null) => {
    if (el) groupRowNodesRef.current.set(groupId, el);
    else groupRowNodesRef.current.delete(groupId);
  }, []);

  const registerGroupOverviewRef = useCallback(
    (groupId: string, el: HTMLElement | null) => {
      if (el) groupOverviewNodesRef.current.set(groupId, el);
      else groupOverviewNodesRef.current.delete(groupId);
    },
    [],
  );

  const registerSkillChipRef = useCallback(
    (groupId: string, skillId: string, el: HTMLElement | null) => {
      const key = `${groupId}::${skillId}`;
      if (el) skillChipNodesRef.current.set(key, el);
      else skillChipNodesRef.current.delete(key);
    },
    [],
  );

  const rebuildCache = useCallback(() => {
    const tracks: CachedBox[] = [];
    for (const [key, el] of trackNodesRef.current.entries()) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) tracks.push({ key, rect });
    }
    const groupRows: CachedBox[] = [];
    for (const [key, el] of groupRowNodesRef.current.entries()) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) groupRows.push({ key, rect });
    }
    const groupOverviews: CachedBox[] = [];
    for (const [key, el] of groupOverviewNodesRef.current.entries()) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) groupOverviews.push({ key, rect });
    }
    const skillChips: { groupId: string; skillId: string; rect: DOMRect }[] = [];
    for (const [key, el] of skillChipNodesRef.current.entries()) {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const sepIdx = key.indexOf("::");
      if (sepIdx < 0) continue;
      skillChips.push({
        groupId: key.slice(0, sepIdx),
        skillId: key.slice(sepIdx + 2),
        rect,
      });
    }
    cachedBoxesRef.current = { tracks, groupRows, groupOverviews, skillChips };
  }, []);

  const updateGhostTransform = useCallback((x: number, y: number) => {
    const el = ghostRef.current;
    if (el) {
      el.style.transform = `translate3d(${Math.round(x + 14)}px, ${Math.round(y + 14)}px, 0)`;
    }
  }, []);

  const hitTest = useCallback(
    (x: number, y: number, drag: SkillsDragItem): SkillsDropTarget | null => {
      const cache = cachedBoxesRef.current;

      if (drag.kind === "group") {
        // 1. Track rows first (assign group to track / Unassigned)
        for (const box of cache.tracks) {
          const r = box.rect;
          if (x >= r.left - 4 && x <= r.right + 4 && y >= r.top && y <= r.bottom) {
            return { kind: "track-assign", trackId: box.key };
          }
        }
        // 2. Group rows (reorder within list)
        let best: { key: string; pos: "before" | "after"; dist: number } | null = null;
        for (const box of cache.groupRows) {
          if (box.key === drag.groupId) continue;
          const r = box.rect;
          if (x < r.left - 16 || x > r.right + 16) continue;
          if (y < r.top - 6 || y > r.bottom + 6) continue;
          const midY = r.top + r.height / 2;
          const dist = Math.abs(y - midY);
          if (!best || dist < best.dist) {
            best = {
              key: box.key,
              pos: y < midY ? "before" : "after",
              dist,
            };
          }
        }
        if (best) {
          return {
            kind: "group-reorder",
            targetGroupId: best.key,
            position: best.pos,
          };
        }
        return null;
      }

      // drag.kind === "skill"
      // 1. Left-pane group rows (move individual skill chip to group)
      for (const box of cache.groupRows) {
        if (box.key === drag.sourceGroupId) continue;
        const r = box.rect;
        if (x >= r.left - 4 && x <= r.right + 4 && y >= r.top && y <= r.bottom) {
          return { kind: "group-move-skill", targetGroupId: box.key };
        }
      }

      // 2. Skill chips in right canvas (reorder inside same group)
      let bestChip: {
        groupId: string;
        skillId: string;
        pos: "before" | "after";
        dist: number;
      } | null = null;
      for (const chip of cache.skillChips) {
        if (chip.groupId !== drag.sourceGroupId) continue;
        if (chip.skillId === drag.skillId) continue;
        const r = chip.rect;
        if (
          x >= r.left - 8 &&
          x <= r.right + 8 &&
          y >= r.top - 6 &&
          y <= r.bottom + 6
        ) {
          const midX = r.left + r.width / 2;
          const midY = r.top + r.height / 2;
          const dist = Math.hypot(x - midX, y - midY);
          if (!bestChip || dist < bestChip.dist) {
            bestChip = {
              groupId: chip.groupId,
              skillId: chip.skillId,
              pos: x < midX ? "before" : "after",
              dist,
            };
          }
        }
      }
      if (bestChip) {
        return {
          kind: "skill-reorder",
          groupId: bestChip.groupId,
          targetSkillId: bestChip.skillId,
          position: bestChip.pos,
        };
      }

      // 3. Overview group blocks on right canvas (move skill between visible groups)
      for (const box of cache.groupOverviews) {
        if (box.key === drag.sourceGroupId) continue;
        const r = box.rect;
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
          return { kind: "group-move-skill", targetGroupId: box.key };
        }
      }

      return null;
    },
    [],
  );

  const clearDrag = useCallback(() => {
    if (pendingTouchRef.current) {
      window.clearTimeout(pendingTouchRef.current.timerId);
      pendingTouchRef.current = null;
    }
    pendingMouseRef.current = null;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (scrollRafRef.current !== null) {
      window.cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = null;
    }
    touchModeRef.current = false;
    activeDragRef.current = null;
    dropTargetRef.current = null;
    setActiveDrag(null);
    setDropTarget(null);
  }, []);

  const beginDrag = useCallback(
    (item: SkillsDragItem, x: number, y: number, isTouch: boolean) => {
      rebuildCache();
      touchModeRef.current = isTouch;
      coordsRef.current = { x, y };
      activeDragRef.current = item;
      setActiveDrag(item);
      const nextTarget = hitTest(x, y, item);
      dropTargetRef.current = nextTarget;
      setDropTarget(nextTarget);
      window.requestAnimationFrame(() => updateGhostTransform(x, y));
    },
    [hitTest, rebuildCache, updateGhostTransform],
  );

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (pendingMouseRef.current && !activeDragRef.current) {
        const dx = e.clientX - pendingMouseRef.current.startX;
        const dy = e.clientY - pendingMouseRef.current.startY;
        if (Math.hypot(dx, dy) >= 5) {
          const started = pendingMouseRef.current.item;
          pendingMouseRef.current = null;
          beginDrag(started, e.clientX, e.clientY, false);
        }
        return;
      }

      if (pendingTouchRef.current && !activeDragRef.current) {
        const dx = e.clientX - pendingTouchRef.current.startX;
        const dy = e.clientY - pendingTouchRef.current.startY;
        if (Math.hypot(dx, dy) > 8) {
          window.clearTimeout(pendingTouchRef.current.timerId);
          pendingTouchRef.current = null;
        }
        return;
      }

      if (!activeDragRef.current) return;
      coordsRef.current = { x: e.clientX, y: e.clientY };
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const current = activeDragRef.current;
        if (!current) return;
        const { x, y } = coordsRef.current;
        updateGhostTransform(x, y);
        const nextTarget = hitTest(x, y, current);
        if (!sameDropTarget(dropTargetRef.current, nextTarget)) {
          dropTargetRef.current = nextTarget;
          setDropTarget(nextTarget);
        }
      });
    };

    const onScrollRefresh = () => {
      if (!activeDragRef.current) return;
      if (scrollRafRef.current !== null) return;
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = null;
        const current = activeDragRef.current;
        if (!current) return;
        rebuildCache();
        const { x, y } = coordsRef.current;
        const nextTarget = hitTest(x, y, current);
        if (!sameDropTarget(dropTargetRef.current, nextTarget)) {
          dropTargetRef.current = nextTarget;
          setDropTarget(nextTarget);
        }
      });
    };

    const onTouchMove = (e: TouchEvent) => {
      if (activeDragRef.current && touchModeRef.current) {
        e.preventDefault();
      }
    };

    const onPointerUp = () => {
      if (pendingMouseRef.current) pendingMouseRef.current = null;
      if (pendingTouchRef.current) {
        window.clearTimeout(pendingTouchRef.current.timerId);
        pendingTouchRef.current = null;
      }
      const current = activeDragRef.current;
      const target = dropTargetRef.current;
      if (current && target) {
        onCommitRef.current(current, target);
      }
      if (current) clearDrag();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScrollRefresh, {
      passive: true,
      capture: true,
    });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", onScrollRefresh, { capture: true });
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [beginDrag, clearDrag, hitTest, rebuildCache, updateGhostTransform]);

  useEffect(() => () => clearDrag(), [clearDrag]);

  const startGripPointerDown = useCallback(
    (item: SkillsDragItem, e: React.PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      if (e.pointerType !== "touch") e.preventDefault();
      pendingMouseRef.current = { item, startX: e.clientX, startY: e.clientY };
    },
    [],
  );

  const startTouchLongPress = useCallback(
    (item: SkillsDragItem, e: React.PointerEvent) => {
      if (e.pointerType !== "touch") return;
      const target = e.target as HTMLElement | null;
      if (target && INTERACTIVE_RE.test(target.tagName)) return;
      if (pendingTouchRef.current) {
        window.clearTimeout(pendingTouchRef.current.timerId);
      }
      const startX = e.clientX;
      const startY = e.clientY;
      const timerId = window.setTimeout(() => {
        pendingTouchRef.current = null;
        beginDrag(item, startX, startY, true);
        try {
          if (typeof navigator !== "undefined" && "vibrate" in navigator) {
            navigator.vibrate(14);
          }
        } catch {
          // Ignore unsupported haptics
        }
      }, 300);
      pendingTouchRef.current = { item, startX, startY, timerId };
    },
    [beginDrag],
  );

  return {
    activeDrag,
    dropTarget,
    ghostRef,
    coordsRef,
    registerTrackRef,
    registerGroupRowRef,
    registerGroupOverviewRef,
    registerSkillChipRef,
    startGripPointerDown,
    startTouchLongPress,
  };
}

export const SkillsDragGhost: React.FC<{
  activeDrag: SkillsDragItem | null;
  ghostRef: React.RefObject<HTMLDivElement | null>;
  initialCoords: { x: number; y: number };
}> = ({ activeDrag, ghostRef, initialCoords }) => {
  if (!activeDrag) return null;
  return (
    <div
      ref={ghostRef}
      aria-hidden="true"
      className="fixed left-0 top-0 z-[95] pointer-events-none flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium max-w-[240px] will-change-transform"
      style={{
        transform: `translate3d(${Math.round(initialCoords.x + 14)}px, ${Math.round(initialCoords.y + 14)}px, 0)`,
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--accent)",
        color: "var(--text-primary)",
        boxShadow: "var(--shadow-popover)",
      }}
    >
      <GripVertical
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: "var(--accent)" }}
      />
      <span className="truncate">{activeDrag.label}</span>
      {activeDrag.kind === "group" && (
        <span
          className="text-[11px] tabular-nums shrink-0"
          style={{ color: "var(--text-muted)" }}
        >
          {activeDrag.count}
        </span>
      )}
    </div>
  );
};
