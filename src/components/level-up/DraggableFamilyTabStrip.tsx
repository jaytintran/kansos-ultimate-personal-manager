import React, { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { arrayMoveItem } from "../../lib/levelUpUtils";
import { useDragAutoScroll } from "./useDragAutoScroll";
import { DropActionPill } from "./DragDockBar";

export interface FamilyTabItem {
  id: string;
  label: string;
  meta: string;
  active: boolean;
  title?: string;
}

interface DraggableFamilyTabStripProps {
  items: FamilyTabItem[];
  pinnedStart?: React.ReactNode;
  pinnedAfterFamilies?: React.ReactNode;
  onSelect: (familyId: string) => void;
  onReorder?: (orderedFamilyIds: string[]) => void;
  onCreateFamily?: () => void;
  externalDragActive?: boolean;
  externalDragLabel?: string;
  onExternalDropOnFamily?: (familyId: string, e: React.DragEvent) => void;
}

const LONG_PRESS_MS = 320;
const MOVE_CANCEL_PX = 10;

export const DraggableFamilyTabStrip: React.FC<DraggableFamilyTabStripProps> = ({
  items,
  pinnedStart,
  pinnedAfterFamilies,
  onSelect,
  onReorder,
  onCreateFamily,
  externalDragActive = false,
  externalDragLabel = "Move here",
  onExternalDropOnFamily,
}) => {
  const [dragId, setDragId] = useState<string | null>(null);
  const [externalDropId, setExternalDropId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    side: "before" | "after";
  } | null>(null);
  const [touchGhost, setTouchGhost] = useState<{
    label: string;
    x: number;
    y: number;
  } | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef(new Map<string, HTMLDivElement>());
  const longPressTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const pointerStateRef = useRef<{
    familyId: string;
    label: string;
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);

  const dropTargetRef = useRef(dropTarget);
  dropTargetRef.current = dropTarget;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  // Horizontal edge auto-scrolling when dragging a tab (or external item) near strip edges
  useDragAutoScroll(Boolean(dragId || externalDragActive), () => {
    const el = scrollContainerRef.current;
    return el ? [{ element: el, axis: "x" }] : [];
  });

  useEffect(() => {
    if (!externalDragActive) setExternalDropId(null);
  }, [externalDragActive]);

  const commitDrop = (
    sourceId: string,
    target: { id: string; side: "before" | "after" } | null,
  ) => {
    if (!target || !onReorderRef.current || sourceId === target.id) return;
    const ids = itemsRef.current.map((it) => it.id);
    const fromIdx = ids.indexOf(sourceId);
    let toIdx = ids.indexOf(target.id);
    if (fromIdx === -1 || toIdx === -1) return;
    if (target.side === "after") toIdx += 1;
    if (fromIdx < toIdx) toIdx -= 1;
    if (fromIdx === toIdx) return;
    onReorderRef.current(arrayMoveItem(ids, fromIdx, toIdx));
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearLongPress();
  }, []);

  useEffect(() => {
    if (!dragId) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        clearLongPress();
        pointerStateRef.current = null;
        setDragId(null);
        setDropTarget(null);
        setTouchGhost(null);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [dragId]);

  const resolveDropAtPoint = (
    clientX: number,
    sourceId: string,
  ): { id: string; side: "before" | "after" } | null => {
    for (const item of itemsRef.current) {
      if (item.id === sourceId) continue;
      const el = tabRefs.current.get(item.id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientX >= rect.left - 10 && clientX <= rect.right + 10) {
        const side: "before" | "after" =
          clientX < rect.left + rect.width / 2 ? "before" : "after";
        return { id: item.id, side };
      }
    }
    return null;
  };

  // Touch/pen long-press drag (no grip button needed; normal swipe still scrolls)
  const handleTabPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    item: FamilyTabItem,
  ) => {
    if (!onReorder) return;
    if (e.pointerType === "mouse") return; // Desktop uses whole-tab HTML5 drag
    clearLongPress();
    const startX = e.clientX;
    const startY = e.clientY;
    pointerStateRef.current = {
      familyId: item.id,
      label: item.label,
      startX,
      startY,
      active: false,
    };

    const onMove = (ev: PointerEvent) => {
      const st = pointerStateRef.current;
      if (!st) return;
      if (!st.active) {
        const dist = Math.hypot(ev.clientX - st.startX, ev.clientY - st.startY);
        if (dist > MOVE_CANCEL_PX) {
          // User is scrolling horizontally — cancel long-press cleanly
          cleanup();
        }
        return;
      }
      ev.preventDefault();
      setTouchGhost({ label: st.label, x: ev.clientX, y: ev.clientY });
      setDropTarget(resolveDropAtPoint(ev.clientX, st.familyId));
    };

    const cleanup = () => {
      clearLongPress();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      pointerStateRef.current = null;
      setDragId(null);
      setDropTarget(null);
      setTouchGhost(null);
    };

    const onUp = () => {
      const st = pointerStateRef.current;
      if (st?.active) {
        suppressClickRef.current = true;
        commitDrop(st.familyId, dropTargetRef.current);
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
      }
      cleanup();
    };

    longPressTimerRef.current = window.setTimeout(() => {
      const st = pointerStateRef.current;
      if (!st) return;
      st.active = true;
      setDragId(st.familyId);
      setTouchGhost({ label: st.label, x: st.startX, y: st.startY });
      try {
        navigator.vibrate?.(12);
      } catch {
        // Ignore if unsupported
      }
    }, LONG_PRESS_MS);

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  return (
    <div
      className="px-2.5 sm:px-4 border-b flex items-center justify-between gap-2 shrink-0"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-surface)",
      }}
    >
      <div
        ref={scrollContainerRef}
        className="flex items-center gap-0.5 overflow-x-auto no-scrollbar min-w-0 flex-1"
      >
        {pinnedStart}

        {items.map((item) => {
          const isDragging = dragId === item.id;
          const showBefore =
            dropTarget?.id === item.id && dropTarget.side === "before";
          const showAfter =
            dropTarget?.id === item.id && dropTarget.side === "after";

          const isExternalHot =
            externalDragActive && externalDropId === item.id;

          return (
            <div
              key={item.id}
              ref={(node) => {
                if (node) tabRefs.current.set(item.id, node);
                else tabRefs.current.delete(item.id);
              }}
              draggable={Boolean(onReorder)}
              onPointerDown={(e) => handleTabPointerDown(e, item)}
              onDragStart={(e) => {
                if (!onReorder) return;
                clearLongPress();
                setDragId(item.id);
                e.dataTransfer.setData("text/kanso-family", item.id);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragEnd={() => {
                setDragId(null);
                setDropTarget(null);
              }}
              onDragOver={(e) => {
                if (externalDragActive && onExternalDropOnFamily && !dragId) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (externalDropId !== item.id) setExternalDropId(item.id);
                  return;
                }
                if (!onReorder || !dragId || dragId === item.id) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                const rect = e.currentTarget.getBoundingClientRect();
                const side: "before" | "after" =
                  e.clientX < rect.left + rect.width / 2 ? "before" : "after";
                if (dropTarget?.id !== item.id || dropTarget.side !== side) {
                  setDropTarget({ id: item.id, side });
                }
              }}
              onDragLeave={(e) => {
                if (e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  return;
                }
                if (dropTarget?.id === item.id) setDropTarget(null);
                if (externalDropId === item.id) setExternalDropId(null);
              }}
              onDrop={(e) => {
                if (externalDragActive && onExternalDropOnFamily && !dragId) {
                  e.preventDefault();
                  setExternalDropId(null);
                  onExternalDropOnFamily(item.id, e);
                  return;
                }
                if (!onReorder) return;
                e.preventDefault();
                const src =
                  dragId || e.dataTransfer.getData("text/kanso-family");
                if (src && src !== item.id) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const side: "before" | "after" =
                    e.clientX < rect.left + rect.width / 2
                      ? "before"
                      : "after";
                  commitDrop(src, { id: item.id, side });
                }
                setDragId(null);
                setDropTarget(null);
              }}
              className={`relative h-10 inline-flex items-center shrink-0 transition-all select-none ${
                onReorder ? "cursor-grab active:cursor-grabbing" : ""
              } ${isDragging ? "opacity-35 scale-[0.97]" : "opacity-100"}`}
              title={
                item.title ??
                (onReorder
                  ? "Drag tab to reorder (press & hold on touch)"
                  : undefined)
              }
            >
              {showBefore && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full z-10 pointer-events-none"
                  style={{ backgroundColor: "var(--accent)" }}
                >
                  <span
                    className="absolute -top-0.5 -left-[2.5px] w-[7px] h-[7px] rounded-full"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                </span>
              )}
              {showAfter && (
                <span
                  aria-hidden="true"
                  className="absolute right-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full z-10 pointer-events-none"
                  style={{ backgroundColor: "var(--accent)" }}
                >
                  <span
                    className="absolute -top-0.5 -left-[2.5px] w-[7px] h-[7px] rounded-full"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  if (suppressClickRef.current) return;
                  onSelect(item.id);
                }}
                className="relative h-10 px-3 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors inline-flex items-center gap-1.5 shrink-0 rounded-t-md hover:bg-[var(--bg-surface-hover)]"
                style={{
                  color: isExternalHot
                    ? "var(--accent)"
                    : item.active
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  backgroundColor:
                    showBefore || showAfter || isExternalHot
                      ? "var(--accent-soft)"
                      : undefined,
                  outline: isExternalHot
                    ? "1.5px dashed var(--accent)"
                    : undefined,
                }}
              >
                <span>{item.label}</span>
                {isExternalHot ? (
                  <DropActionPill label={externalDragLabel} tone="accent" />
                ) : (
                  <span
                    className="text-[10px] tabular-nums"
                    style={{
                      color: item.active
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                  >
                    {item.meta}
                  </span>
                )}
                {item.active && (
                  <span
                    className="absolute inset-x-2 bottom-0 h-[2px] rounded-t-full"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                )}
              </button>
            </div>
          );
        })}

        {pinnedAfterFamilies}
      </div>

      {onCreateFamily && (
        <button
          type="button"
          onClick={onCreateFamily}
          className="h-7 px-2.5 rounded-md border text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] inline-flex items-center gap-1 shrink-0"
          style={{
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
            backgroundColor: "var(--bg-canvas)",
          }}
          title="Create a new skill family with 3 starter skills"
        >
          <Plus className="w-3 h-3" />
          <span>Family</span>
        </button>
      )}

      {touchGhost && (
        <div
          className="fixed z-[90] pointer-events-none px-3 py-1.5 rounded-lg border text-xs font-semibold shadow-xl flex items-center gap-1.5"
          style={{
            left: touchGhost.x,
            top: touchGhost.y - 42,
            transform: "translateX(-50%)",
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--accent)",
            color: "var(--text-primary)",
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: "var(--accent)" }}
          />
          <span>{touchGhost.label}</span>
        </div>
      )}
    </div>
  );
};
