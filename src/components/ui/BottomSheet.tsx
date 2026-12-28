import { X } from 'lucide-react';
import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  ariaLabel: string;
  hideHeader?: boolean;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  maxHeightClass?: string;
  maxWidthClass?: string;
  zIndexClass?: string;
  responsiveModal?: boolean;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  ariaLabel,
  hideHeader = false,
  headerActions,
  footer,
  maxHeightClass = 'max-h-[85dvh]',
  maxWidthClass,
  zIndexClass = 'z-50',
  responsiveModal = false,
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const widthClass = maxWidthClass ?? (responsiveModal ? 'sm:max-w-md' : 'max-w-2xl');
  const overlayClass = responsiveModal
    ? `fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px] overscroll-none`
    : `fixed inset-0 ${zIndexClass} flex items-end justify-center bg-black/50 backdrop-blur-[2px] overscroll-none`;
  const panelClass = responsiveModal
    ? `w-full ${widthClass} ${maxHeightClass} rounded-t-2xl sm:rounded-2xl border-t border-x sm:border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl flex flex-col overflow-hidden overscroll-none pb-safe sm:pb-0 animate-folio-sheet-up sm:animate-none`
    : `w-full ${widthClass} ${maxHeightClass} rounded-t-2xl border-t border-x border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl flex flex-col overflow-hidden overscroll-none pb-safe animate-folio-sheet-up`;

  const content = (
    <div className={overlayClass} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        onClick={(e) => e.stopPropagation()}
        className={panelClass}
      >
        <div
          className={`pt-2.5 pb-1 flex justify-center shrink-0${responsiveModal ? ' sm:hidden' : ''}`}
        >
          <div className="w-10 h-1 rounded-full bg-[var(--border-strong)]" />
        </div>

        {!hideHeader && (
          <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              {title && (
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">{subtitle}</p>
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
        )}

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-none">{children}</div>

        {footer && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
};
