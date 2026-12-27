import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

export type SplitSidebarContextMenuItem =
  | { kind: "divider"; key: string }
  | {
      kind: "action";
      key: string;
      label: string;
      icon: React.ReactNode;
      danger?: boolean;
      disabled?: boolean;
      onSelect: () => void;
    };

export interface SplitSidebarContextMenuProps {
  open: boolean;
  x: number;
  y: number;
  title?: string;
  items: SplitSidebarContextMenuItem[];
  onClose: () => void;
}

export const SplitSidebarContextMenu: React.FC<SplitSidebarContextMenuProps> = ({
  open,
  x,
  y,
  title,
  items,
  onClose,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({
    left: x,
    top: y,
  });

  useLayoutEffect(() => {
    if (!open) return;
    const el = menuRef.current;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const rect = el?.getBoundingClientRect();
    const width = rect?.width || 228;
    const height = rect?.height || 260;
    const pad = 10;
    const left = Math.max(pad, Math.min(x, vw - width - pad));
    const top = Math.max(pad, Math.min(y, vh - height - pad));
    setPos({ left, top });
  }, [open, x, y, items.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    const onScrollOrResize = () => onClose();
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70]"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        ref={menuRef}
        role="menu"
        aria-label={title ? `${title} actions` : "Row actions"}
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className="fixed w-[232px] max-w-[calc(100vw-20px)] py-1.5 rounded-xl border animate-in fade-in zoom-in-95 duration-100"
        style={{
          left: pos.left,
          top: pos.top,
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {title && (
          <div
            className="px-3 pt-1 pb-1.5 mb-1 border-b text-[11px] font-semibold truncate"
            style={{
              color: "var(--text-muted)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {title}
          </div>
        )}

        {items.map((item) => {
          if (item.kind === "divider") {
            return (
              <div
                key={item.key}
                className="my-1 mx-2 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              />
            );
          }
          return (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                if (item.disabled) return;
                onClose();
                item.onSelect();
              }}
              className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-xs font-medium transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              style={{
                color: item.danger ? "var(--danger)" : "var(--text-primary)",
              }}
            >
              <span
                className="w-3.5 h-3.5 shrink-0 flex items-center justify-center"
                style={{
                  color: item.danger ? "var(--danger)" : "var(--text-muted)",
                }}
              >
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
