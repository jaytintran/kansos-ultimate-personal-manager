import React, { useEffect } from "react";
import { X } from "lucide-react";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";

interface MobileTreeDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  fullScreen?: boolean;
  children: React.ReactNode;
}

export const MobileTreeDrawer: React.FC<MobileTreeDrawerProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  headerActions,
  fullScreen = false,
  children,
}) => {
  useBackHandler(isOpen, BACK_PRIORITY.SHEET, onClose);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={
        fullScreen
          ? "fixed inset-0 z-50 flex flex-col bg-[var(--bg-elevated)] overscroll-none"
          : "fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] overscroll-none"
      }
      onClick={fullScreen ? undefined : onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={
          fullScreen
            ? "w-full h-[100dvh] flex flex-col overflow-hidden overscroll-none pt-safe pb-safe bg-[var(--bg-elevated)]"
            : "w-full h-[100dvh] sm:h-[90dvh] sm:max-w-2xl rounded-none sm:rounded-t-2xl border-0 sm:border-t sm:border-x border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl flex flex-col overflow-hidden overscroll-none pt-safe pb-safe sm:pt-0 animate-folio-sheet-up"
        }
      >
        {!fullScreen && (
          <div className="hidden sm:flex pt-2.5 pb-1 justify-center shrink-0">
            <div className="w-10 h-1 rounded-full bg-[var(--border-strong)]" />
          </div>
        )}

        <div className="px-4 py-3 sm:py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {children}
        </div>
      </div>
    </div>
  );
};
