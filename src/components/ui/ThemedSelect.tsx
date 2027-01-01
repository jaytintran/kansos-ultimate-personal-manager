import { Check, ChevronDown } from "lucide-react";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { BottomSheet } from "./BottomSheet";

export interface ThemedSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface ThemedSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: ThemedSelectOption[];
  ariaLabel?: string;
  title?: string;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  menuTitle?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: "sm" | "md";
  align?: "left" | "right";
  variant?: "default" | "ghost";
}

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 767px)").matches
      : false,
  );
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return isMobile;
}

/**
 * Consistent themed dropdown replacement for native <select>.
 * Renders a viewport-clamped portal popover on desktop (never clipped by
 * scroll containers or modals) and the shared BottomSheet on mobile.
 */
export const ThemedSelect: React.FC<ThemedSelectProps> = ({
  value,
  onChange,
  options,
  ariaLabel,
  title,
  placeholder = "Select...",
  className = "",
  style,
  menuTitle,
  disabled = false,
  fullWidth = false,
  size = "sm",
  align = "left",
  variant = "default",
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    minWidth: number;
    maxHeight: number;
  } | null>(null);
  const isMobile = useIsMobileViewport();

  const selectedLabel = useMemo(
    () => options.find((o) => o.value === value)?.label ?? placeholder,
    [options, value, placeholder],
  );

  const updateMenuPosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn || typeof window === "undefined") return;
    const rect = btn.getBoundingClientRect();
    const gap = 6;
    const pad = 8;
    const spaceBelow = window.innerHeight - rect.bottom - gap - pad;
    const spaceAbove = rect.top - gap - pad;
    const estimatedHeight = Math.min(256, options.length * 34 + 12);
    const placeAbove = spaceBelow < Math.min(estimatedHeight, 160) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(264, placeAbove ? spaceAbove : spaceBelow));
    const menuHeight = Math.min(estimatedHeight, maxHeight);
    const minWidth = Math.max(rect.width, 148);
    const maxWidth = 280;
    const clampedWidth = Math.min(maxWidth, Math.max(minWidth, rect.width));
    let left = align === "right" ? rect.right - clampedWidth : rect.left;
    left = Math.min(Math.max(pad, left), window.innerWidth - clampedWidth - pad);
    const top = placeAbove
      ? Math.max(pad, rect.top - gap - menuHeight)
      : Math.min(window.innerHeight - pad - 80, rect.bottom + gap);
    setMenuPos({ top, left, minWidth, maxHeight });
  }, [align, options.length]);

  useLayoutEffect(() => {
    if (!open || isMobile) return;
    updateMenuPosition();
  }, [open, isMobile, updateMenuPosition]);

  useEffect(() => {
    if (!open || isMobile) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onScrollOrResize = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updateMenuPosition();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, isMobile, updateMenuPosition]);

  const heightCls =
    size === "md" ? "h-10 px-3 rounded-xl" : "h-8 px-2.5 rounded-lg";
  const isGhost = variant === "ghost";

  return (
    <div
      ref={triggerRef}
      className={`relative ${fullWidth ? "w-full block" : "inline-block"}`}
    >
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`${fullWidth ? "w-full" : ""} ${heightCls} ${
          isGhost
            ? "border border-transparent hover:bg-[var(--bg-surface-hover)] focus:bg-[var(--bg-surface-hover)]"
            : "border hover:bg-[var(--bg-surface-hover)] focus:border-[var(--accent)]"
        } text-xs font-medium inline-flex items-center justify-between gap-2 transition-colors disabled:opacity-50 cursor-pointer outline-none ${className}`}
        style={{
          backgroundColor: isGhost
            ? open
              ? "var(--bg-surface-hover)"
              : "transparent"
            : "var(--bg-surface)",
          borderColor: open
            ? "var(--accent)"
            : isGhost
              ? "transparent"
              : "var(--border-subtle)",
          color: "var(--text-primary)",
          ...style,
        }}
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown
          className="w-3.5 h-3.5 shrink-0 opacity-60 transition-transform"
          style={{ transform: open ? "rotate(180deg)" : undefined }}
        />
      </button>

      {open &&
        !isMobile &&
        menuPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel || menuTitle || "Options"}
            className="fixed z-[260] overflow-y-auto rounded-xl border p-1 space-y-0.5 max-w-[280px]"
            style={{
              top: menuPos.top,
              left: menuPos.left,
              minWidth: menuPos.minWidth,
              maxHeight: menuPos.maxHeight,
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {options.map((opt) => {
              const active = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  disabled={opt.disabled}
                  aria-selected={active}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className="w-full min-h-[30px] py-1 px-2.5 rounded-lg text-xs font-medium flex items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-45 cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  <span className="truncate">{opt.label}</span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>,
          document.body,
        )}

      {isMobile && (
        <BottomSheet
          isOpen={open}
          onClose={() => setOpen(false)}
          title={menuTitle || ariaLabel || "Choose Option"}
          ariaLabel={ariaLabel || menuTitle || "Options"}
        >
          <div className="p-3 space-y-1">
            {options.map((opt) => {
              const active = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  disabled={opt.disabled}
                  aria-selected={active}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className="w-full h-11 px-3.5 rounded-xl text-sm font-medium flex items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-45 cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  <span className="truncate">{opt.label}</span>
                  {active && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        </BottomSheet>
      )}
    </div>
  );
};
