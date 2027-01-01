import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ListFilter, Search, X } from "lucide-react";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";

export interface MobileSearchMenuButtonProps {
  onOpenMasterSearch: () => void;
  onOpenScopeSearch: () => void;
  hasActiveScopeQuery?: boolean;
  isScopeSearchOpen?: boolean;
  masterLabel?: string;
  masterDescription?: string;
  scopeLabel?: string;
  scopeDescription?: string;
  className?: string;
}

/**
 * Shared mobile bottom-bar Search button.
 * Opens an upward viewport-clamped popover offering two choices:
 * - Master Search (workspace-wide quick switcher)
 * - Scope Search (filters items inside the current view/container)
 */
export const MobileSearchMenuButton: React.FC<MobileSearchMenuButtonProps> = ({
  onOpenMasterSearch,
  onOpenScopeSearch,
  hasActiveScopeQuery = false,
  isScopeSearchOpen = false,
  masterLabel = "Master Search",
  masterDescription = "Jump anywhere across workspace",
  scopeLabel = "Scope Search",
  scopeDescription = "Filter items in current view",
  className = "",
}) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ bottom: number; right: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useBackHandler(open, BACK_PRIORITY.POPOVER, () => setOpen(false));

  const computePos = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return null;
    const rect = btn.getBoundingClientRect();
    const margin = 10;
    const bottom = Math.max(margin, window.innerHeight - rect.top + 8);
    const right = Math.max(margin, window.innerWidth - rect.right);
    return { bottom, right };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onReposition = () => {
      const next = computePos();
      if (next) setPos(next);
      else setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onReposition);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onReposition);
    };
  }, [open, computePos]);

  const highlighted = open || isScopeSearchOpen || hasActiveScopeQuery;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (open) {
            setOpen(false);
            return;
          }
          setPos(computePos());
          setOpen(true);
        }}
        aria-label={hasActiveScopeQuery ? "Search (scope filter active)" : "Search"}
        aria-expanded={open}
        aria-haspopup="menu"
        title="Search"
        className={`relative h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${className}`}
        style={{
          backgroundColor: highlighted ? "var(--accent-soft)" : "var(--bg-surface)",
          borderColor: highlighted ? "var(--accent)" : "var(--border-subtle)",
          color: highlighted ? "var(--accent)" : "var(--text-secondary)",
        }}
      >
        <Search className="w-4 h-4 shrink-0" />
        {hasActiveScopeQuery && (
          <span
            aria-hidden="true"
            className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: "var(--accent)" }}
          />
        )}
      </button>

      {open &&
        pos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            role="menu"
            aria-label="Search options"
            className="fixed z-[130] w-60 rounded-xl border p-1.5 space-y-0.5"
            style={{
              bottom: pos.bottom,
              right: pos.right,
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div
              className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Search
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenMasterSearch();
              }}
              className="w-full px-2 py-2 rounded-lg text-left flex items-start gap-2.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
            >
              <Search
                className="w-3.5 h-3.5 mt-0.5 shrink-0"
                style={{ color: "var(--text-secondary)" }}
              />
              <div className="min-w-0 flex-1">
                <div
                  className="text-xs font-medium truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {masterLabel}
                </div>
                <div
                  className="text-[10.5px] truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {masterDescription}
                </div>
              </div>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenScopeSearch();
              }}
              className="w-full px-2 py-2 rounded-lg text-left flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  isScopeSearchOpen || hasActiveScopeQuery
                    ? "var(--accent-soft)"
                    : "transparent",
              }}
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <ListFilter
                  className="w-3.5 h-3.5 mt-0.5 shrink-0"
                  style={{
                    color:
                      isScopeSearchOpen || hasActiveScopeQuery
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                />
                <div className="min-w-0 flex-1">
                  <div
                    className="text-xs font-medium truncate"
                    style={{
                      color:
                        isScopeSearchOpen || hasActiveScopeQuery
                          ? "var(--accent)"
                          : "var(--text-primary)",
                    }}
                  >
                    {scopeLabel}
                  </div>
                  <div
                    className="text-[10.5px] truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {scopeDescription}
                  </div>
                </div>
              </div>
              {(isScopeSearchOpen || hasActiveScopeQuery) && (
                <Check
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
              )}
            </button>
          </div>,
          document.body,
        )}
    </>
  );
};

export interface MobileScopeSearchBarProps {
  open: boolean;
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
  placeholder?: string;
  ariaLabel?: string;
}

/**
 * Thumb-zone inline Scope Search input bar revealed directly above the mobile bottom bar.
 */
export const MobileScopeSearchBar: React.FC<MobileScopeSearchBarProps> = ({
  open,
  value,
  onChange,
  onClose,
  placeholder = "Search in current view...",
  ariaLabel = "Search in current view",
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useBackHandler(open, BACK_PRIORITY.SHEET, onClose);

  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="px-3.5 py-2 border-b flex items-center gap-2"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div
        className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border flex items-center gap-1.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: value.trim() ? "var(--accent)" : "var(--border-subtle)",
        }}
      >
        <Search
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: value.trim() ? "var(--accent)" : "var(--text-muted)" }}
        />
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
          }}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className="flex-1 min-w-0 bg-transparent text-xs outline-none"
          style={{ color: "var(--text-primary)" }}
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search query"
            className="h-5 w-5 rounded inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close scope search"
        className="h-8 px-2.5 rounded-lg border text-xs font-medium shrink-0 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
      >
        Done
      </button>
    </div>
  );
};
