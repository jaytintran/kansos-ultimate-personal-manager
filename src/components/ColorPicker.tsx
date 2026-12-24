import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Pipette, X } from 'lucide-react';
import {
  COLOR_SWATCH_GROUPS,
  getContrastTextColor,
  isValidHexColor,
  normalizeHexColor,
} from '../utils/color';

interface ColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  compact?: boolean;
  showGroups?: boolean;
}

export const ColorPicker: React.FC<ColorPickerProps> = ({
  value,
  onChange,
  compact = false,
  showGroups = true,
}) => {
  const normalized = normalizeHexColor(value, '#b45309');
  const [hexDraft, setHexDraft] = useState(normalized);
  const nativeInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setHexDraft(normalized);
  }, [normalized]);

  const handleHexDraftChange = (raw: string) => {
    setHexDraft(raw);
    const cleaned = raw.trim().startsWith('#') ? raw.trim() : `#${raw.trim()}`;
    if (isValidHexColor(cleaned)) {
      onChange(normalizeHexColor(cleaned, normalized));
    }
  };

  const handleHexBlur = () => {
    const cleaned = hexDraft.trim().startsWith('#')
      ? hexDraft.trim()
      : `#${hexDraft.trim()}`;
    if (isValidHexColor(cleaned)) {
      const next = normalizeHexColor(cleaned, normalized);
      setHexDraft(next);
      onChange(next);
    } else {
      setHexDraft(normalized);
    }
  };

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      {showGroups ? (
        <div className="space-y-2">
          {COLOR_SWATCH_GROUPS.map((group) => (
            <div key={group.id} className="space-y-1">
              <div
                className="text-[10px] font-medium uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                {group.label}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {group.swatches.map((swatch) => {
                  const selected =
                    normalized.toLowerCase() === swatch.hex.toLowerCase();
                  const contrastFg = getContrastTextColor(swatch.hex);
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => onChange(swatch.hex)}
                      title={`${swatch.name} (${swatch.hex})`}
                      aria-label={`Select ${swatch.name} (${swatch.hex})`}
                      aria-pressed={selected}
                      className={`${
                        compact ? 'w-6 h-6' : 'w-6.5 h-6.5'
                      } rounded-full flex items-center justify-center transition-transform hover:scale-110 cursor-pointer shrink-0`}
                      style={{
                        backgroundColor: swatch.hex,
                        boxShadow: selected
                          ? `0 0 0 2px var(--bg-elevated), 0 0 0 3.5px ${swatch.hex}`
                          : 'inset 0 0 0 1px rgba(0,0,0,0.08)',
                      }}
                    >
                      {selected && (
                        <Check
                          className="w-3.5 h-3.5 stroke-[2.75]"
                          style={{ color: contrastFg }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          {COLOR_SWATCH_GROUPS.flatMap((g) => g.swatches).map((swatch) => {
            const selected =
              normalized.toLowerCase() === swatch.hex.toLowerCase();
            const contrastFg = getContrastTextColor(swatch.hex);
            return (
              <button
                key={swatch.hex}
                type="button"
                onClick={() => onChange(swatch.hex)}
                title={`${swatch.name} (${swatch.hex})`}
                aria-label={`Select ${swatch.name} (${swatch.hex})`}
                aria-pressed={selected}
                className="w-5.5 h-5.5 rounded-full flex items-center justify-center transition-transform hover:scale-110 cursor-pointer shrink-0"
                style={{
                  backgroundColor: swatch.hex,
                  boxShadow: selected
                    ? `0 0 0 2px var(--bg-elevated), 0 0 0 3.5px ${swatch.hex}`
                    : 'inset 0 0 0 1px rgba(0,0,0,0.08)',
                }}
              >
                {selected && (
                  <Check
                    className="w-3 h-3 stroke-[2.75]"
                    style={{ color: contrastFg }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Custom Hex + Native Spectrum Picker */}
      <div
        className="pt-2 border-t flex items-center gap-2"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <button
          type="button"
          onClick={() => nativeInputRef.current?.click()}
          title="Open color spectrum picker"
          aria-label="Open color spectrum picker"
          className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-transform hover:scale-105 relative overflow-hidden"
          style={{
            backgroundColor: normalized,
            borderColor: 'var(--border-strong)',
          }}
        >
          <Pipette
            className="w-3.5 h-3.5"
            style={{ color: getContrastTextColor(normalized) }}
          />
          <input
            ref={nativeInputRef}
            type="color"
            value={normalized}
            onChange={(e) => onChange(normalizeHexColor(e.target.value, normalized))}
            tabIndex={-1}
            aria-hidden="true"
            className="sr-only"
          />
        </button>

        <div className="flex-1 min-w-0">
          <input
            type="text"
            value={hexDraft}
            onChange={(e) => handleHexDraftChange(e.target.value)}
            onBlur={handleHexBlur}
            placeholder="#b45309"
            aria-label="Custom hex color"
            maxLength={7}
            className="w-full h-8 px-2.5 rounded-lg border font-mono text-xs outline-none transition-colors focus:border-[var(--accent)]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        <span
          className="h-8 px-2.5 rounded-lg inline-flex items-center justify-center text-[11px] font-semibold shrink-0"
          style={{
            backgroundColor: normalized,
            color: getContrastTextColor(normalized),
          }}
          title="Auto-contrast text preview"
        >
          Aa
        </span>
      </div>
    </div>
  );
};

interface ColorPickerPopoverProps {
  open: boolean;
  onClose: () => void;
  value: string;
  onChange: (hex: string) => void;
  align?: 'left' | 'right';
  title?: string;
}

function isAnchorVisible(anchor: HTMLElement | null | undefined): boolean {
  if (!anchor || !anchor.isConnected) return false;
  if (anchor.getClientRects().length === 0) return false;
  const rect = anchor.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

export const ColorPickerPopover: React.FC<ColorPickerPopoverProps> = ({
  open,
  onClose,
  value,
  onChange,
  align = 'left',
  title = 'Choose Color',
}) => {
  const placeholderRef = useRef<HTMLSpanElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const [anchorVisible, setAnchorVisible] = useState(false);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      setAnchorVisible(false);
      return;
    }

    const updatePosition = () => {
      const anchor = placeholderRef.current?.parentElement;
      if (!isAnchorVisible(anchor)) {
        setAnchorVisible(false);
        setCoords(null);
        return;
      }
      setAnchorVisible(true);
      const rect = anchor!.getBoundingClientRect();
      const popWidth = containerRef.current?.offsetWidth || 276;
      const popHeight = containerRef.current?.offsetHeight || 310;
      const margin = 12;

      let left = align === 'right' ? rect.right - popWidth : rect.left;
      left = Math.max(margin, Math.min(left, window.innerWidth - popWidth - margin));

      let top = rect.bottom + 6;
      if (top + popHeight > window.innerHeight - margin && rect.top - popHeight - 6 >= margin) {
        top = rect.top - popHeight - 6;
      } else {
        top = Math.max(margin, Math.min(top, window.innerHeight - popHeight - margin));
      }

      setCoords({ top, left });
    };

    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, align]);

  useEffect(() => {
    if (!open || !anchorVisible) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const targetNode = e.target as Node;
      if (containerRef.current?.contains(targetNode)) return;
      if (placeholderRef.current?.parentElement?.contains(targetNode)) return;
      onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, anchorVisible, onClose]);

  return (
    <>
      <span ref={placeholderRef} className="hidden" aria-hidden="true" />
      {open &&
        anchorVisible &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={containerRef}
            role="dialog"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[95] w-[276px] rounded-xl border p-3"
            style={{
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-popover)',
            }}
          >
            <div className="flex items-center justify-between mb-2">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                {title}
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close color picker"
                className="h-5 w-5 flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <ColorPicker value={value} onChange={onChange} compact showGroups />
          </div>,
          document.body,
        )}
    </>
  );
};
