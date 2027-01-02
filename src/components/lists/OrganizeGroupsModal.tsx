import React, { useEffect, useRef, useState } from "react";
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Eye,
  EyeOff,
  GripVertical,
  RotateCcw,
  X,
} from "lucide-react";
import type { ListsGroupOrderKind } from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";

export interface OrganizeGroupEntry {
  key: string;
  label: string;
  color?: string;
  count: number;
  listId?: string;
  isDirect?: boolean;
  hidden: boolean;
  collapsed: boolean;
}

interface OrganizeGroupsModalProps {
  open: boolean;
  onClose: () => void;
  kind: ListsGroupOrderKind;
  groups: OrganizeGroupEntry[];
  hasCustomOrder: boolean;
  onReorder: (orderedKeys: string[]) => void;
  onToggleHidden: (key: string) => void;
  onToggleCollapsed: (key: string) => void;
  onResetOrder: () => void;
  onShowAll: () => void;
}

const KIND_LABELS: Record<ListsGroupOrderKind, string> = {
  status: "Status",
  sublist: "Sublist",
  tag: "Tag",
  topic: "Topic",
  date: "Date",
  provider: "Provider",
  platform: "Platform",
};

export const OrganizeGroupsModal: React.FC<OrganizeGroupsModalProps> = ({
  open,
  onClose,
  kind,
  groups,
  hasCustomOrder,
  onReorder,
  onToggleHidden,
  onToggleCollapsed,
  onResetOrder,
  onShowAll,
}) => {
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    key: string;
    position: "before" | "after";
  } | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragPointerIdRef = useRef<number | null>(null);

  useBackHandler(open, BACK_PRIORITY.MODAL, () => {
    onClose();
    return true;
  });

  useEffect(() => {
    if (!open) {
      setDraggingKey(null);
      setDropTarget(null);
      dragPointerIdRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const commitReorder = (
    fromKey: string,
    targetKey: string,
    position: "before" | "after",
  ) => {
    if (!fromKey || !targetKey || fromKey === targetKey) return;
    const currentKeys = groups.map((g) => g.key);
    const remaining = currentKeys.filter((k) => k !== fromKey);
    const targetIdx = remaining.indexOf(targetKey);
    if (targetIdx === -1) return;
    const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
    const nextKeys = [
      ...remaining.slice(0, insertIdx),
      fromKey,
      ...remaining.slice(insertIdx),
    ];
    onReorder(nextKeys);
  };

  const handleHandlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    key: string,
  ) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    dragPointerIdRef.current = e.pointerId;
    setDraggingKey(key);
    setDropTarget(null);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleHandlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingKey || dragPointerIdRef.current !== e.pointerId) return;
    const container = listRef.current;
    if (container) {
      const rect = container.getBoundingClientRect();
      const threshold = 48;
      if (e.clientY < rect.top + threshold) {
        container.scrollTop -= 12;
      } else if (e.clientY > rect.bottom - threshold) {
        container.scrollTop += 12;
      }
    }

    let best: { key: string; position: "before" | "after" } | null = null;
    for (const group of groups) {
      if (group.key === draggingKey) continue;
      const el = rowRefs.current.get(group.key);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
        const position =
          e.clientY < rect.top + rect.height / 2 ? "before" : "after";
        best = { key: group.key, position };
        break;
      }
    }
    setDropTarget(best);
  };

  const handleHandlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    if (draggingKey && dropTarget) {
      commitReorder(draggingKey, dropTarget.key, dropTarget.position);
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture already released
    }
    dragPointerIdRef.current = null;
    setDraggingKey(null);
    setDropTarget(null);
  };

  if (!open) return null;

  const hiddenCount = groups.filter((g) => g.hidden).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Organize ${KIND_LABELS[kind]} Groups`}
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full sm:max-w-md max-h-[82dvh] rounded-t-2xl sm:rounded-2xl border flex flex-col overflow-hidden pb-safe sm:pb-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 px-4 py-3 border-b shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="min-w-0">
            <h2
              className="text-sm font-semibold truncate"
              style={{ color: "var(--text-primary)" }}
            >
              Organize {KIND_LABELS[kind]} Groups
            </h2>
            <p
              className="text-[11px] truncate"
              style={{ color: "var(--text-muted)" }}
            >
              Drag handles to reorder · Toggle visibility or default collapse
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close organize groups"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {kind === "sublist" && (
          <div
            className="px-4 py-2 border-b text-[11px]"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            Reordering sublist groups also updates the order of those sublists
            in the sidebar.
          </div>
        )}

        {/* Group List */}
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto p-3 space-y-1.5 min-h-[120px]"
        >
          {groups.length === 0 ? (
            <div
              className="py-10 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No groups to organize in this view.
            </div>
          ) : (
            groups.map((group) => {
              const isDragging = draggingKey === group.key;
              const isDropBefore =
                dropTarget?.key === group.key &&
                dropTarget.position === "before";
              const isDropAfter =
                dropTarget?.key === group.key &&
                dropTarget.position === "after";

              return (
                <div
                  key={group.key}
                  ref={(el) => {
                    if (el) rowRefs.current.set(group.key, el);
                    else rowRefs.current.delete(group.key);
                  }}
                  className={`relative flex items-center gap-2 px-2.5 py-2 rounded-xl border transition-all ${
                    isDragging ? "opacity-50 scale-[0.99]" : ""
                  }`}
                  style={{
                    backgroundColor: group.hidden
                      ? "var(--bg-surface-subtle)"
                      : "var(--bg-surface)",
                    borderColor: isDragging
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  {isDropBefore && (
                    <div
                      className="absolute -top-1 left-2 right-2 h-0.5 rounded-full pointer-events-none"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  )}
                  {isDropAfter && (
                    <div
                      className="absolute -bottom-1 left-2 right-2 h-0.5 rounded-full pointer-events-none"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  )}

                  {/* Drag Handle Only */}
                  <button
                    type="button"
                    onPointerDown={(e) => handleHandlePointerDown(e, group.key)}
                    onPointerMove={handleHandlePointerMove}
                    onPointerUp={handleHandlePointerUp}
                    onPointerCancel={handleHandlePointerUp}
                    className="h-8 w-6 flex items-center justify-center rounded-md cursor-grab active:cursor-grabbing touch-none shrink-0 hover:bg-[var(--bg-surface-subtle)]"
                    style={{ color: "var(--text-muted)" }}
                    aria-label={`Drag to reorder ${group.label}`}
                    title="Drag to reorder"
                  >
                    <GripVertical className="w-4 h-4" />
                  </button>

                  {group.color && (
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: group.color }}
                    />
                  )}

                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-xs font-medium truncate ${
                        group.hidden ? "line-through opacity-60" : ""
                      }`}
                      style={{ color: "var(--text-primary)" }}
                    >
                      {group.label}
                    </div>
                  </div>

                  <span
                    className="text-[11px] font-mono tabular-nums px-1.5 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {group.count}
                  </span>

                  {/* Collapse Toggle */}
                  <button
                    type="button"
                    onClick={() => onToggleCollapsed(group.key)}
                    aria-pressed={group.collapsed}
                    title={group.collapsed ? "Expand group" : "Collapse group"}
                    aria-label={
                      group.collapsed
                        ? `Expand ${group.label}`
                        : `Collapse ${group.label}`
                    }
                    className="h-7 w-7 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 hover:bg-[var(--bg-surface-subtle)]"
                    style={{
                      backgroundColor: group.collapsed
                        ? "var(--accent-soft)"
                        : "var(--bg-elevated)",
                      borderColor: group.collapsed
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: group.collapsed
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    {group.collapsed ? (
                      <ChevronsUpDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronsDownUp className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {/* Hide Toggle */}
                  <button
                    type="button"
                    onClick={() => onToggleHidden(group.key)}
                    aria-pressed={group.hidden}
                    title={group.hidden ? "Show group" : "Hide group"}
                    aria-label={
                      group.hidden ? `Show ${group.label}` : `Hide ${group.label}`
                    }
                    className="h-7 w-7 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 hover:bg-[var(--bg-surface-subtle)]"
                    style={{
                      backgroundColor: group.hidden
                        ? "var(--bg-surface-subtle)"
                        : "var(--bg-elevated)",
                      borderColor: group.hidden
                        ? "var(--border-strong)"
                        : "var(--border-subtle)",
                      color: group.hidden
                        ? "var(--text-muted)"
                        : "var(--text-secondary)",
                    }}
                  >
                    {group.hidden ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between gap-2 px-4 py-2.5 border-t shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResetOrder}
              disabled={!hasCustomOrder}
              className="h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Order</span>
            </button>

            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={onShowAll}
                className="h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent)",
                }}
              >
                <Eye className="w-3 h-3" />
                <span>Show All</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
