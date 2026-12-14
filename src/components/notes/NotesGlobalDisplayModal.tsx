import React, { useEffect, useState } from "react";
import { RotateCcw, Settings2, X } from "lucide-react";
import {
  clearNoteWidthOverrides,
  DEFAULT_NOTES_DISPLAY_PREFS,
  DEFAULT_NOTES_PAGE_DISPLAY_PREFS,
  detectDisplayPreset,
  loadNotesDisplayPrefs,
  loadNotesPageDisplayPrefs,
  NOTES_DISPLAY_PREFS_SYNC_EVENT,
  NOTES_PAGE_DISPLAY_PREFS_SYNC_EVENT,
  READER_DISPLAY_PRESETS,
  saveNotesDisplayPrefs,
  saveNotesPageDisplayPrefs,
  type NotesPageDisplayPrefs,
  type NotesPageStyle,
  type NotesPropertiesDisplayMode,
  type NotesTitleSize,
  type ReaderDisplayPrefs,
  type ReaderFontFamily,
  type ReaderHeadingWeight,
} from "../../utils/readerDisplayPrefs";

interface NotesGlobalDisplayModalProps {
  open: boolean;
  onClose: () => void;
}

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}> = ({ checked, onChange, label, description }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="w-full flex items-center justify-between gap-3 py-1.5 px-2 rounded-lg text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
  >
    <div className="min-w-0">
      <div
        className="text-xs font-medium"
        style={{ color: "var(--text-primary)" }}
      >
        {label}
      </div>
      {description && (
        <div
          className="text-[11px] leading-snug"
          style={{ color: "var(--text-muted)" }}
        >
          {description}
        </div>
      )}
    </div>
    <span
      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors"
      style={{
        backgroundColor: checked
          ? "var(--accent)"
          : "var(--bg-surface-subtle)",
        borderColor: checked ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-[18px]" : "translate-x-[3px]"
        }`}
      />
    </span>
  </button>
);

const SliderField: React.FC<{
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}> = ({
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

export const NotesGlobalDisplayModal: React.FC<
  NotesGlobalDisplayModalProps
> = ({ open, onClose }) => {
  const [typoPrefs, setTypoPrefs] = useState<ReaderDisplayPrefs>(
    loadNotesDisplayPrefs,
  );
  const [pagePrefs, setPagePrefs] = useState<NotesPageDisplayPrefs>(
    loadNotesPageDisplayPrefs,
  );

  useEffect(() => {
    if (!open) return;
    setTypoPrefs(loadNotesDisplayPrefs());
    setPagePrefs(loadNotesPageDisplayPrefs());
  }, [open]);

  useEffect(() => {
    const onTypoSync = (e: Event) => {
      const detail = (e as CustomEvent<ReaderDisplayPrefs>).detail;
      if (detail) setTypoPrefs(detail);
    };
    const onPageSync = (e: Event) => {
      const detail = (e as CustomEvent<NotesPageDisplayPrefs>).detail;
      if (detail) setPagePrefs(detail);
    };
    window.addEventListener(NOTES_DISPLAY_PREFS_SYNC_EVENT, onTypoSync);
    window.addEventListener(NOTES_PAGE_DISPLAY_PREFS_SYNC_EVENT, onPageSync);
    return () => {
      window.removeEventListener(NOTES_DISPLAY_PREFS_SYNC_EVENT, onTypoSync);
      window.removeEventListener(
        NOTES_PAGE_DISPLAY_PREFS_SYNC_EVENT,
        onPageSync,
      );
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const patchTypo = (partial: Partial<ReaderDisplayPrefs>) => {
    const saved = saveNotesDisplayPrefs({ ...typoPrefs, ...partial });
    setTypoPrefs(saved);
  };

  const patchPage = (partial: Partial<NotesPageDisplayPrefs>) => {
    const saved = saveNotesPageDisplayPrefs({ ...pagePrefs, ...partial });
    setPagePrefs(saved);
  };

  const handleResetAll = () => {
    const resetTypo = saveNotesDisplayPrefs({ ...DEFAULT_NOTES_DISPLAY_PREFS });
    const resetPage = saveNotesPageDisplayPrefs({
      ...DEFAULT_NOTES_PAGE_DISPLAY_PREFS,
    });
    clearNoteWidthOverrides();
    setTypoPrefs(resetTypo);
    setPagePrefs(resetPage);
  };

  const activePreset = detectDisplayPreset(typoPrefs);
  const letterSpacingDisplay =
    typoPrefs.letterSpacing === 0
      ? "0em"
      : `${typoPrefs.letterSpacing > 0 ? "+" : ""}${typoPrefs.letterSpacing.toFixed(3)}em`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center lg:justify-start lg:items-start lg:pl-[268px] lg:pt-12 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Global Notes Display Settings"
    >
      <div
        className="fixed inset-0 bg-black/35 sm:bg-black/25 lg:bg-black/10"
        onClick={onClose}
      />

      <div
        className="relative z-10 w-full max-w-full sm:max-w-[380px] max-h-[88dvh] sm:max-h-[85vh] flex flex-col rounded-t-2xl sm:rounded-2xl border overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0 animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
          <div
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>
        {/* Header */}
        <div
          className="shrink-0 px-4 py-3 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Settings2
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <div className="min-w-0">
              <h3 className="font-display text-xs font-semibold tracking-tight truncate">
                Global Page Display
              </h3>
              <p
                className="text-[11px] truncate"
                style={{ color: "var(--text-muted)" }}
              >
                Applies across all notes in workspace
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleResetAll}
              title="Reset all global display defaults"
              className="h-9 sm:h-7 px-2.5 sm:px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close global display settings"
              className="h-9 w-9 sm:h-7 sm:w-7 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Controls */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 text-xs">
          {/* Page Style & Viewport Centering */}
          <section className="space-y-2.5">
            <div
              className="text-[10.5px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Page Layout &amp; Style
            </div>

            <div className="space-y-1">
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Page Style
              </span>
              <div
                className="grid grid-cols-3 gap-1 p-1 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(
                  [
                    { id: "clean", label: "Clean" },
                    { id: "paper", label: "Paper" },
                    { id: "minimal", label: "Minimal" },
                  ] as { id: NotesPageStyle; label: string }[]
                ).map((item) => {
                  const active = pagePrefs.pageStyle === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => patchPage({ pageStyle: item.id })}
                      className="h-7 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                        boxShadow: active
                          ? "0 1px 2px rgba(0,0,0,0.06)"
                          : undefined,
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <ToggleSwitch
              checked={pagePrefs.centerNoteInViewport}
              onChange={(centerNoteInViewport) =>
                patchPage({ centerNoteInViewport })
              }
              label="Center whole note in viewport"
              description="Keep the note column centered even with Table of Contents open"
            />

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Page Width Mode
                </span>
              </div>
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(
                  [
                    { id: "reading", label: "Reading Column" },
                    { id: "full", label: "Full Width" },
                  ] as const
                ).map((opt) => {
                  const active = pagePrefs.widthMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patchPage({ widthMode: opt.id })}
                      className="h-7 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <SliderField
              label="Reading Column Width"
              valueLabel={
                pagePrefs.widthMode === "full"
                  ? `Full (${typoPrefs.pageWidth}px)`
                  : `${typoPrefs.pageWidth}px`
              }
              min={560}
              max={1080}
              step={20}
              value={typoPrefs.pageWidth}
              disabled={pagePrefs.widthMode === "full"}
              onChange={(pageWidth) => patchTypo({ pageWidth })}
            />

            <ToggleSwitch
              checked={pagePrefs.unifyWidthGlobally}
              onChange={(unifyWidthGlobally) => {
                if (unifyWidthGlobally) {
                  clearNoteWidthOverrides();
                }
                patchPage({ unifyWidthGlobally });
              }}
              label="Use same width across all notes"
              description="Ignore per-note width overrides so every note aligns cleanly"
            />
          </section>

          {/* Content & Typography */}
          <section
            className="pt-3 border-t space-y-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div
              className="text-[10.5px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Typography &amp; Content
            </div>

            {/* Presets */}
            <div
              className="grid grid-cols-3 gap-1 p-1 rounded-lg border"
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
                    onClick={() => patchTypo({ ...preset.values })}
                    className="h-7 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? "var(--bg-surface)"
                        : "transparent",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Typeface */}
            <div className="space-y-1">
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Typeface
              </span>
              <div
                className="grid grid-cols-4 gap-1 p-1 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(
                  [
                    {
                      id: "auto",
                      label: "Auto",
                      family: "var(--kanso-font-notes, var(--kanso-font-body))",
                    },
                    {
                      id: "sans",
                      label: "Sans",
                      family: "var(--kanso-font-body)",
                    },
                    {
                      id: "serif",
                      label: "Serif",
                      family: "var(--kanso-font-serif)",
                    },
                    {
                      id: "mono",
                      label: "Mono",
                      family: "var(--kanso-font-mono)",
                    },
                  ] as { id: ReaderFontFamily; label: string; family: string }[]
                ).map((item) => {
                  const active = typoPrefs.fontFamily === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => patchTypo({ fontFamily: item.id })}
                      className="h-7 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                      style={{
                        fontFamily: item.family,
                        backgroundColor: active
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <p
                className="text-[10.5px]"
                style={{ color: "var(--text-muted)" }}
              >
                Auto follows Settings &gt; Notes; Sans, Serif &amp; Mono map
                directly to your Settings fonts.
              </p>
            </div>

            <SliderField
              label="Font size"
              valueLabel={`${typoPrefs.fontSize}px`}
              min={13}
              max={22}
              step={1}
              value={typoPrefs.fontSize}
              onChange={(fontSize) => patchTypo({ fontSize })}
            />
            <SliderField
              label="Line height"
              valueLabel={typoPrefs.lineHeight.toFixed(2)}
              min={1.35}
              max={2.1}
              step={0.05}
              value={typoPrefs.lineHeight}
              onChange={(lineHeight) => patchTypo({ lineHeight })}
            />
            <SliderField
              label="Letter spacing"
              valueLabel={letterSpacingDisplay}
              min={-0.03}
              max={0.05}
              step={0.005}
              value={typoPrefs.letterSpacing}
              onChange={(letterSpacing) => patchTypo({ letterSpacing })}
            />
            <SliderField
              label="Paragraph gap"
              valueLabel={`${typoPrefs.paragraphGap.toFixed(2)}rem`}
              min={0.25}
              max={1.25}
              step={0.05}
              value={typoPrefs.paragraphGap}
              onChange={(paragraphGap) => patchTypo({ paragraphGap })}
            />
            <SliderField
              label="Heading scale"
              valueLabel={`${Math.round(typoPrefs.headingScale * 100)}%`}
              min={0.85}
              max={1.35}
              step={0.05}
              value={typoPrefs.headingScale}
              onChange={(headingScale) => patchTypo({ headingScale })}
            />

            <div className="space-y-1">
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Heading weight
              </span>
              <div
                className="grid grid-cols-3 gap-1 p-1 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(
                  [
                    { value: 500, label: "Medium" },
                    { value: 600, label: "Semi" },
                    { value: 700, label: "Bold" },
                  ] as { value: ReaderHeadingWeight; label: string }[]
                ).map((item) => {
                  const active = typoPrefs.headingWeight === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => patchTypo({ headingWeight: item.value })}
                      className="h-7 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <ToggleSwitch
              checked={pagePrefs.unifyPastedStyles}
              onChange={(unifyPastedStyles) =>
                patchPage({ unifyPastedStyles })
              }
              label="Normalize pasted text styling"
              description="Override stray pasted fonts, sizes, and colors inside note bodies"
            />
          </section>

          {/* In-Page Elements */}
          <section
            className="pt-3 border-t space-y-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div
              className="text-[10.5px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              In-Page Sections
            </div>

            <div className="space-y-1">
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Title Size
              </span>
              <div
                className="grid grid-cols-3 gap-1 p-1 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(
                  [
                    { id: "compact", label: "Compact" },
                    { id: "standard", label: "Standard" },
                    { id: "large", label: "Large" },
                  ] as { id: NotesTitleSize; label: string }[]
                ).map((item) => {
                  const active = pagePrefs.titleSize === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => patchPage({ titleSize: item.id })}
                      className="h-7 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Properties Band
              </span>
              <div
                className="grid grid-cols-4 gap-1 p-1 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(
                  [
                    { id: "remember", label: "Auto" },
                    { id: "collapsed", label: "Closed" },
                    { id: "expanded", label: "Open" },
                    { id: "hidden", label: "Hidden" },
                  ] as { id: NotesPropertiesDisplayMode; label: string }[]
                ).map((item) => {
                  const active = pagePrefs.propertiesMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => patchPage({ propertiesMode: item.id })}
                      className="h-7 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <ToggleSwitch
              checked={pagePrefs.showPageIcon}
              onChange={(showPageIcon) => patchPage({ showPageIcon })}
              label="Show page icon"
            />
            <div className="space-y-1.5 px-2">
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Floating Table of Contents
              </span>
              <div
                className="grid grid-cols-3 gap-1 p-1 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(
                  [
                    { id: "off", label: "Off" },
                    { id: "compact", label: "Compact" },
                    { id: "full", label: "Full" },
                  ] as const
                ).map((item) => {
                  const active =
                    item.id === "off"
                      ? !pagePrefs.desktopTocVisible
                      : pagePrefs.desktopTocVisible &&
                        pagePrefs.desktopTocMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id === "off") {
                          patchPage({ desktopTocVisible: false });
                        } else {
                          patchPage({
                            desktopTocVisible: true,
                            desktopTocMode: item.id,
                          });
                        }
                      }}
                      className="h-7 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <p
                className="text-[10.5px] leading-snug"
                style={{ color: "var(--text-muted)" }}
              >
                Show floating headings on the note canvas (auto-hides while
                Inspector is open).
              </p>
            </div>
            <ToggleSwitch
              checked={pagePrefs.showSubPages}
              onChange={(showSubPages) => patchPage({ showSubPages })}
              label="Show bottom Sub-pages section"
            />
            <ToggleSwitch
              checked={pagePrefs.showBacklinks}
              onChange={(showBacklinks) => patchPage({ showBacklinks })}
              label="Show Backlinks & References"
            />
          </section>
        </div>
      </div>
    </div>
  );
};
