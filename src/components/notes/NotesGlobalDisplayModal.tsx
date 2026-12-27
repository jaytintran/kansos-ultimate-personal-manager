import React, { useEffect, useState } from "react";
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
import {
  GlobalSectionHeading,
  GlobalSegmentedControl,
  GlobalSliderField,
  GlobalToggleSwitch,
  GlobalViewSettingsSheet,
} from "../workspace/GlobalViewSettingsSheet";

export type NotesGlobalViewMode = "grid" | "list" | "split";

interface NotesGlobalDisplayModalProps {
  open: boolean;
  onClose: () => void;
  isDesktop?: boolean;
  defaultViewMode?: NotesGlobalViewMode;
  onChangeDefaultViewMode?: (mode: NotesGlobalViewMode) => void;
  onApplyToAll?: () => void;
}

export const NotesGlobalDisplayModal: React.FC<
  NotesGlobalDisplayModalProps
> = ({
  open,
  onClose,
  isDesktop = true,
  defaultViewMode = "grid",
  onChangeDefaultViewMode,
  onApplyToAll,
}) => {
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
    onChangeDefaultViewMode?.("grid");
  };

  const activePreset = detectDisplayPreset(typoPrefs);
  const letterSpacingDisplay =
    typoPrefs.letterSpacing === 0
      ? "0em"
      : `${typoPrefs.letterSpacing > 0 ? "+" : ""}${typoPrefs.letterSpacing.toFixed(3)}em`;

  const viewModeOptions: Array<{ id: NotesGlobalViewMode; label: string }> = [
    { id: "grid", label: "Grid" },
    { id: "list", label: "Table" },
    ...(isDesktop ? [{ id: "split" as const, label: "Split" }] : []),
  ];

  const effectiveDefaultViewMode: NotesGlobalViewMode =
    !isDesktop && defaultViewMode === "split" ? "grid" : defaultViewMode;

  const layoutContent = (
    <div className="space-y-3.5">
      {onChangeDefaultViewMode && (
        <section className="space-y-2">
          <GlobalSectionHeading>Workspace Default</GlobalSectionHeading>
          <GlobalSegmentedControl<NotesGlobalViewMode>
            label="Default View Mode"
            options={viewModeOptions}
            value={effectiveDefaultViewMode}
            onChange={onChangeDefaultViewMode}
            columns={viewModeOptions.length}
          />
        </section>
      )}

      <section
        className={`space-y-2.5 ${onChangeDefaultViewMode ? "pt-3 border-t" : ""}`}
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <GlobalSectionHeading>Page Layout &amp; Style</GlobalSectionHeading>
        <GlobalSegmentedControl<NotesPageStyle>
          label="Page Style"
          options={[
            { id: "clean", label: "Clean" },
            { id: "paper", label: "Paper" },
            { id: "minimal", label: "Minimal" },
          ]}
          value={pagePrefs.pageStyle}
          onChange={(pageStyle) => patchPage({ pageStyle })}
          columns={3}
        />

        <GlobalSegmentedControl<"reading" | "full">
          label="Page Width Mode"
          options={[
            { id: "reading", label: "Reading Column" },
            { id: "full", label: "Full Width" },
          ]}
          value={pagePrefs.widthMode}
          onChange={(widthMode) => patchPage({ widthMode })}
          columns={2}
        />

        <GlobalSliderField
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

        <GlobalToggleSwitch
          checked={pagePrefs.centerNoteInViewport}
          onChange={(centerNoteInViewport) =>
            patchPage({ centerNoteInViewport })
          }
          label="Center whole note in viewport"
          description="Keep the note column centered even with Table of Contents open"
        />

        <GlobalToggleSwitch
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
    </div>
  );

  const typeContent = (
    <div className="space-y-3">
      <GlobalSectionHeading>Reading Presets</GlobalSectionHeading>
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
                backgroundColor: active ? "var(--bg-surface)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
                boxShadow: active ? "0 1px 2px rgba(0,0,0,0.06)" : undefined,
              }}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-1">
        <GlobalSegmentedControl<ReaderFontFamily>
          label="Typeface"
          options={[
            {
              id: "auto",
              label: "Auto",
              fontFamily: "var(--kanso-font-notes, var(--kanso-font-body))",
            },
            {
              id: "sans",
              label: "Sans",
              fontFamily: "var(--kanso-font-body)",
            },
            {
              id: "serif",
              label: "Serif",
              fontFamily: "var(--kanso-font-serif)",
            },
            {
              id: "mono",
              label: "Mono",
              fontFamily: "var(--kanso-font-mono)",
            },
          ]}
          value={typoPrefs.fontFamily}
          onChange={(fontFamily) => patchTypo({ fontFamily })}
          columns={4}
        />
        <p className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
          Auto follows Settings &gt; Notes; Sans, Serif &amp; Mono map directly
          to your Settings fonts.
        </p>
      </div>

      <GlobalSliderField
        label="Font size"
        valueLabel={`${typoPrefs.fontSize}px`}
        min={13}
        max={22}
        step={1}
        value={typoPrefs.fontSize}
        onChange={(fontSize) => patchTypo({ fontSize })}
      />
      <GlobalSliderField
        label="Line height"
        valueLabel={typoPrefs.lineHeight.toFixed(2)}
        min={1.35}
        max={2.1}
        step={0.05}
        value={typoPrefs.lineHeight}
        onChange={(lineHeight) => patchTypo({ lineHeight })}
      />
      <GlobalSliderField
        label="Letter spacing"
        valueLabel={letterSpacingDisplay}
        min={-0.03}
        max={0.05}
        step={0.005}
        value={typoPrefs.letterSpacing}
        onChange={(letterSpacing) => patchTypo({ letterSpacing })}
      />
      <GlobalSliderField
        label="Paragraph gap"
        valueLabel={`${typoPrefs.paragraphGap.toFixed(2)}rem`}
        min={0.25}
        max={1.25}
        step={0.05}
        value={typoPrefs.paragraphGap}
        onChange={(paragraphGap) => patchTypo({ paragraphGap })}
      />
      <GlobalSliderField
        label="Heading scale"
        valueLabel={`${Math.round(typoPrefs.headingScale * 100)}%`}
        min={0.85}
        max={1.35}
        step={0.05}
        value={typoPrefs.headingScale}
        onChange={(headingScale) => patchTypo({ headingScale })}
      />

      <GlobalSegmentedControl<ReaderHeadingWeight>
        label="Heading weight"
        options={[
          { id: 500, label: "Medium" },
          { id: 600, label: "Semi" },
          { id: 700, label: "Bold" },
        ]}
        value={typoPrefs.headingWeight}
        onChange={(headingWeight) => patchTypo({ headingWeight })}
        columns={3}
      />

      <div
        className="pt-2 border-t"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <GlobalToggleSwitch
          checked={pagePrefs.unifyPastedStyles}
          onChange={(unifyPastedStyles) => patchPage({ unifyPastedStyles })}
          label="Normalize pasted text styling"
          description="Override stray pasted fonts, sizes, and colors inside note bodies"
        />
      </div>
    </div>
  );

  const tocModeValue: "off" | "compact" | "full" = !pagePrefs.desktopTocVisible
    ? "off"
    : pagePrefs.desktopTocMode;

  const elementsContent = (
    <div className="space-y-3">
      <GlobalSectionHeading>In-Page Sections</GlobalSectionHeading>

      <GlobalSegmentedControl<NotesTitleSize>
        label="Title Size"
        options={[
          { id: "compact", label: "Compact" },
          { id: "standard", label: "Standard" },
          { id: "large", label: "Large" },
        ]}
        value={pagePrefs.titleSize}
        onChange={(titleSize) => patchPage({ titleSize })}
        columns={3}
      />

      <GlobalSegmentedControl<NotesPropertiesDisplayMode>
        label="Properties Band"
        options={[
          { id: "remember", label: "Auto" },
          { id: "collapsed", label: "Closed" },
          { id: "expanded", label: "Open" },
          { id: "hidden", label: "Hidden" },
        ]}
        value={pagePrefs.propertiesMode}
        onChange={(propertiesMode) => patchPage({ propertiesMode })}
        columns={4}
      />

      <div className="space-y-1.5">
        <GlobalSegmentedControl<"off" | "compact" | "full">
          label="Floating Table of Contents"
          options={[
            { id: "off", label: "Off" },
            { id: "compact", label: "Compact" },
            { id: "full", label: "Full" },
          ]}
          value={tocModeValue}
          onChange={(mode) => {
            if (mode === "off") {
              patchPage({ desktopTocVisible: false });
            } else {
              patchPage({
                desktopTocVisible: true,
                desktopTocMode: mode,
              });
            }
          }}
          columns={3}
        />
        <p
          className="text-[10.5px] leading-snug"
          style={{ color: "var(--text-muted)" }}
        >
          Show floating headings on the note canvas (auto-hides while Inspector
          is open).
        </p>
      </div>

      <div
        className="pt-2 border-t space-y-1"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <GlobalToggleSwitch
          checked={pagePrefs.showPageIcon}
          onChange={(showPageIcon) => patchPage({ showPageIcon })}
          label="Show page icon"
        />
        <GlobalToggleSwitch
          checked={pagePrefs.showSubPages}
          onChange={(showSubPages) => patchPage({ showSubPages })}
          label="Show bottom Sub-pages section"
        />
        <GlobalToggleSwitch
          checked={pagePrefs.showBacklinks}
          onChange={(showBacklinks) => patchPage({ showBacklinks })}
          label="Show Backlinks & References"
        />
      </div>
    </div>
  );

  return (
    <GlobalViewSettingsSheet
      open={open}
      onClose={onClose}
      title="Global Notes Settings"
      subtitle="Device-local defaults across Notes"
      ariaLabel="Global Notes Settings"
      onResetAll={handleResetAll}
      onApplyToAll={onApplyToAll}
      applyToAllLabel="Apply to All"
      applyToAllDescription="Overwrite saved view mode and per-note width overrides."
      layoutContent={layoutContent}
      typeContent={typeContent}
      elementsContent={elementsContent}
    />
  );
};
