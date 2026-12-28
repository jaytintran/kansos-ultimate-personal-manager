import { Check, ChevronDown } from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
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
}

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 767px)").matches
      : false,
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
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
 * Renders an anchored popover on desktop and the shared BottomSheet on mobile.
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
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const isMobile = useIsMobileViewport();

  const selectedLabel = useMemo(
    () => options.find((o) => o.value === value)?.label ?? placeholder,
    [options, value, placeholder],
  );

  useEffect(() => {
    if (!open || isMobile) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, isMobile]);

  const heightCls = size === "md" ? "h-10 px-3 rounded-xl" : "h-8 px-2.5 rounded-lg";
  const menuAlignCls = fullWidth
    ? "left-0 right-0 w-full"
    : align === "right"
      ? "right-0 min-w-full w-max max-w-[260px]"
      : "left-0 min-w-full w-max max-w-[260px]";

  return (
    <div
      ref={triggerRef}
      className={`relative ${fullWidth ? "w-full block" : "inline-block"}`}
    >
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`${fullWidth ? "w-full" : ""} ${heightCls} border text-xs font-medium inline-flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 cursor-pointer outline-none focus:border-[var(--accent)] ${className}`}
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: open ? "var(--accent)" : "var(--border-subtle)",
          color: "var(--text-primary)",
          ...style,
        }}
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown
          className="w-3.5 h-3.5 shrink-0 opacity-65 transition-transform"
          style={{ transform: open ? "rotate(180deg)" : undefined }}
        />
      </button>

      {open && !isMobile && (
        <div
          role="listbox"
          aria-label={ariaLabel || menuTitle || "Options"}
          className={`absolute top-full mt-1.5 z-50 ${menuAlignCls} max-h-64 overflow-y-auto rounded-xl border p-1 space-y-0.5`}
          style={{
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
                className="w-full h-8 px-2.5 rounded-lg text-xs font-medium flex items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-45 cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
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
                    backgroundColor: active ? "var(--accent-soft)" : "transparent",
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
