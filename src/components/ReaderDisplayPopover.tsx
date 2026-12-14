import React, { useEffect, useRef, useState } from "react";
import { RotateCcw, Type } from "lucide-react";
import {
  detectDisplayPreset,
  READER_DISPLAY_PRESETS,
  type ReaderDisplayPrefs,
  type ReaderFontFamily,
  type ReaderHeadingWeight,
} from "../utils/readerDisplayPrefs";

interface ReaderDisplayPopoverProps {
  prefs: ReaderDisplayPrefs;
  defaults: ReaderDisplayPrefs;
  onChange: (next: ReaderDisplayPrefs) => void;
  onReset: () => void;
  showTurnSpacing?: boolean;
  widthMode?: "reading" | "full";
  onWidthModeChange?: (mode: "reading" | "full") => void;
  widthOverriddenLabel?: string;
  extraFooter?: React.ReactNode;
  buttonHeightClass?: string;
  align?: "left" | "right";
  onOpenChange?: (open: boolean) => void;
}

interface SliderRowProps {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  disabled = false,
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between gap-2">
      <span
        className="text-[11px] font-medium"
        style={{ color: "var(--text-secondary)" }}
      >
        {label}
      </span>
      <span
        className="text-[11px] font-mono tabular-nums"
        style={{ color: "var(--text-muted)" }}
      >
        {valueLabel}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full h-1.5 rounded-full appearance-none cursor-pointer accent-[var(--accent)] disabled:opacity-45 disabled:cursor-not-allowed"
      style={{ backgroundColor: "var(--bg-surface-hover)" }}
    />
  </div>
);

export const ReaderDisplayPopover: React.FC<ReaderDisplayPopoverProps> = ({
  prefs,
  defaults,
  onChange,
  onReset,
  showTurnSpacing = false,
  widthMode,
  onWidthModeChange,
  widthOverriddenLabel,
  extraFooter,
  buttonHeightClass = "h-8",
  align = "right",
  onOpenChange,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const setOpenState = (next: boolean | ((prev: boolean) => boolean)) => {
    setOpen((prev) => {
      const resolved = typeof next === "function" ? next(prev) : next;
      if (resolved !== prev) onOpenChange?.(resolved);
      return resolved;
    });
  };

  useEffect(() => {
    if (!open) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (rootRef.current && target && rootRef.current.contains(target)) {
        return;
      }
      setOpenState(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenState(false);
      }
    };
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const activePreset = detectDisplayPreset(prefs);
  const isAtDefaults =
    prefs.fontFamily === defaults.fontFamily &&
    prefs.fontSize === defaults.fontSize &&
    Math.abs(prefs.lineHeight - defaults.lineHeight) < 0.005 &&
    Math.abs(prefs.letterSpacing - defaults.letterSpacing) < 0.001 &&
    Math.abs(prefs.headingScale - defaults.headingScale) < 0.005 &&
    prefs.headingWeight === defaults.headingWeight &&
    Math.abs(prefs.headingTopSpacing - defaults.headingTopSpacing) < 0.005 &&
    Math.abs(prefs.paragraphGap - defaults.paragraphGap) < 0.005 &&
    (!showTurnSpacing || prefs.turnSpacing === defaults.turnSpacing) &&
    prefs.pageWidth === defaults.pageWidth;

  const patch = (partial: Partial<ReaderDisplayPrefs>) => {
    onChange({ ...prefs, ...partial });
  };

  const letterSpacingDisplay =
    prefs.letterSpacing === 0
      ? "0em"
      : `${prefs.letterSpacing > 0 ? "+" : ""}${prefs.letterSpacing.toFixed(3)}em`;

  return (
    <div ref={rootRef} className="relative" data-ai-popover-root>
      <button
        type="button"
        onClick={() => setOpenState((v) => !v)}
        aria-expanded={open}
        title="Display typography & layout"
        className={`${buttonHeightClass} px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap transition-colors`}
        style={{
          backgroundColor: open ? "var(--accent-soft)" : "transparent",
          borderColor: open ? "var(--accent)" : "var(--border-subtle)",
          color: open ? "var(--accent)" : "var(--text-secondary)",
        }}
      >
        <Type className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Display</span>
      </button>

      {open && (
        <div
          className={`absolute ${
            align === "left" ? "left-0" : "right-0"
          } top-full mt-1.5 w-[308px] max-w-[calc(100vw-24px)] max-h-[78vh] overflow-y-auto rounded-xl border p-3.5 space-y-3.5 z-50 text-xs`}
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          {/* Header + Reset */}
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Display &amp; Typography
            </span>
            <button
              type="button"
              disabled={isAtDefaults}
              onClick={onReset}
              title="Reset all display settings to defaults"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
              style={{ color: isAtDefaults ? "var(--text-muted)" : "var(--accent)" }}
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          {/* Quick Presets */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                Preset
              </span>
              {!activePreset && (
                <span
                  className="text-[10.5px] font-mono"
                  style={{ color: "var(--text-muted)" }}
                >
                  Custom
                </span>
              )}
            </div>
            <div
              className="grid grid-cols-3 gap-1 p-0.5 rounded-lg border"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {READER_DISPLAY_PRESETS.map((preset) => {
                const active = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => patch(preset.values)}
                    className="py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? "var(--bg-surface)" : "transparent",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font Family */}
          <div className="space-y-1.5">
            <div
              className="text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              Typeface
            </div>
            <div
              className="grid grid-cols-3 gap-1 p-0.5 rounded-lg border"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {(
                [
                  { id: "sans", label: "Sans" },
                  { id: "serif", label: "Serif" },
                  { id: "mono", label: "Mono" },
                ] as Array<{ id: ReaderFontFamily; label: string }>
              ).map((f) => {
                const active = prefs.fontFamily === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => patch({ fontFamily: f.id })}
                    className="py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? "var(--bg-surface)" : "transparent",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                      fontFamily:
                        f.id === "serif"
                          ? "'Source Serif 4', Georgia, serif"
                          : f.id === "mono"
                            ? "var(--kanso-font-mono, ui-monospace, monospace)"
                            : "inherit",
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Body Text */}
          <div
            className="pt-2.5 border-t space-y-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div
              className="text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              Body Text
            </div>
            <SliderRow
              label="Font size"
              valueLabel={`${prefs.fontSize}px`}
              min={13}
              max={22}
              step={1}
              value={prefs.fontSize}
              onChange={(fontSize) => patch({ fontSize })}
            />
            <SliderRow
              label="Line height"
              valueLabel={prefs.lineHeight.toFixed(2)}
              min={1.35}
              max={2.1}
              step={0.05}
              value={prefs.lineHeight}
              onChange={(lineHeight) => patch({ lineHeight })}
            />
            <SliderRow
              label="Letter spacing"
              valueLabel={letterSpacingDisplay}
              min={-0.03}
              max={0.05}
              step={0.005}
              value={prefs.letterSpacing}
              onChange={(letterSpacing) => patch({ letterSpacing })}
            />
          </div>

          {/* Headings */}
          <div
            className="pt-2.5 border-t space-y-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div
              className="text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              Headings
            </div>
            <SliderRow
              label="Heading scale"
              valueLabel={`${prefs.headingScale.toFixed(2)}×`}
              min={0.85}
              max={1.35}
              step={0.05}
              value={prefs.headingScale}
              onChange={(headingScale) => patch({ headingScale })}
            />
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Heading weight
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {prefs.headingWeight}
                </span>
              </div>
              <div
                className="grid grid-cols-3 gap-1 p-0.5 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(
                  [
                    { w: 500, label: "Medium" },
                    { w: 600, label: "Semibold" },
                    { w: 700, label: "Bold" },
                  ] as Array<{ w: ReaderHeadingWeight; label: string }>
                ).map((item) => {
                  const active = prefs.headingWeight === item.w;
                  return (
                    <button
                      key={item.w}
                      type="button"
                      onClick={() => patch({ headingWeight: item.w })}
                      className="py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: active ? "var(--accent)" : "var(--text-secondary)",
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <SliderRow
              label="Heading top spacing"
              valueLabel={`${prefs.headingTopSpacing.toFixed(2)}×`}
              min={0.6}
              max={1.6}
              step={0.1}
              value={prefs.headingTopSpacing}
              onChange={(headingTopSpacing) => patch({ headingTopSpacing })}
            />
          </div>

          {/* Spacing & Page Width */}
          <div
            className="pt-2.5 border-t space-y-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div
              className="text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              Spacing &amp; Layout
            </div>
            <SliderRow
              label="Paragraph gap"
              valueLabel={`${prefs.paragraphGap.toFixed(2)}rem`}
              min={0.25}
              max={1.25}
              step={0.05}
              value={prefs.paragraphGap}
              onChange={(paragraphGap) => patch({ paragraphGap })}
            />
            {showTurnSpacing && (
              <SliderRow
                label="Turn spacing"
                valueLabel={`${prefs.turnSpacing}px`}
                min={8}
                max={36}
                step={2}
                value={prefs.turnSpacing}
                onChange={(turnSpacing) => patch({ turnSpacing })}
              />
            )}
            {widthMode && onWidthModeChange && (
              <div className="space-y-1">
                <span
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Width mode
                </span>
                <div
                  className="grid grid-cols-2 gap-1 p-0.5 rounded-lg border"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {(
                    [
                      { id: "reading", label: "Reading" },
                      { id: "full", label: "Full width" },
                    ] as const
                  ).map((opt) => {
                    const active = widthMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onWidthModeChange(opt.id)}
                        className="py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: active ? "var(--accent)" : "var(--text-secondary)",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <SliderRow
              label="Page width"
              valueLabel={
                widthMode === "full"
                  ? `Full (${prefs.pageWidth}px)`
                  : widthOverriddenLabel
                    ? `${widthOverriddenLabel} (${prefs.pageWidth}px)`
                    : `${prefs.pageWidth}px`
              }
              min={560}
              max={1080}
              step={20}
              value={prefs.pageWidth}
              disabled={widthMode === "full" || Boolean(widthOverriddenLabel)}
              onChange={(pageWidth) => patch({ pageWidth })}
            />
          </div>

          {/* Optional extra footer (e.g. AI Vault collapse/expand shortcuts) */}
          {extraFooter && (
            <div
              className="pt-2.5 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {extraFooter}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
