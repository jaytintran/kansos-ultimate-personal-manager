import React, { useEffect, useState } from "react";
import {
  AI_VAULT_DISPLAY_PREFS_SYNC_EVENT,
  AI_VAULT_LAYOUT_PREFS_SYNC_EVENT,
  DEFAULT_AI_VAULT_DISPLAY_PREFS,
  DEFAULT_AI_VAULT_LAYOUT_PREFS,
  detectDisplayPreset,
  loadAiVaultDisplayPrefs,
  loadAiVaultLayoutPrefs,
  READER_DISPLAY_PRESETS,
  saveAiVaultDisplayPrefs,
  saveAiVaultLayoutPrefs,
  type AiVaultLayoutPrefs,
  type AiVaultPropertiesMode,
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

export type AiVaultGlobalDisplayMode = "grid" | "table" | "split";
export type AiVaultGlobalSortKey =
  | "updated"
  | "chatDate"
  | "turns"
  | "title"
  | "custom";
export type AiVaultGlobalGroupBy =
  | "none"
  | "date"
  | "folder"
  | "platform"
  | "model"
  | "topic"
  | "tag"
  | "favorites";
export type AiVaultGlobalVisiblePropKey =
  | "model"
  | "turns"
  | "folder"
  | "tags"
  | "chatDate"
  | "updatedAt"
  | "snippet"
  | "wrapTitle";

interface AiVaultGlobalDisplayModalProps {
  open: boolean;
  onClose: () => void;
  isDesktop?: boolean;
  initialDisplayPrefs?: ReaderDisplayPrefs;
  onUpdateDisplayPrefs?: (next: ReaderDisplayPrefs) => void;
  defaultViewMode?: AiVaultGlobalDisplayMode;
  onChangeDefaultViewMode?: (mode: AiVaultGlobalDisplayMode) => void;
  defaultGroupBy?: AiVaultGlobalGroupBy;
  onChangeDefaultGroupBy?: (groupBy: AiVaultGlobalGroupBy) => void;
  defaultSortKey?: AiVaultGlobalSortKey;
  onChangeDefaultSortKey?: (sortKey: AiVaultGlobalSortKey) => void;
  outlineMode?: "full" | "compact";
  onChangeOutlineMode?: (mode: "full" | "compact") => void;
  visibleProps?: Record<AiVaultGlobalVisiblePropKey, boolean>;
  onToggleVisibleProp?: (key: AiVaultGlobalVisiblePropKey) => void;
  onResetAllDefaults?: () => void;
  onApplyToAll?: () => void;
}

const GROUP_OPTIONS: Array<{ value: AiVaultGlobalGroupBy; label: string }> = [
  { value: "none", label: "None" },
  { value: "folder", label: "Folder" },
  { value: "platform", label: "Platform" },
  { value: "model", label: "Model" },
  { value: "topic", label: "Topic" },
  { value: "tag", label: "Tag" },
  { value: "date", label: "Date" },
  { value: "favorites", label: "Favorites" },
];

const SORT_OPTIONS: Array<{ value: AiVaultGlobalSortKey; label: string }> = [
  { value: "updated", label: "Recently Updated" },
  { value: "chatDate", label: "Chat Date" },
  { value: "turns", label: "Turn Count" },
  { value: "title", label: "Title (A–Z)" },
  { value: "custom", label: "Manual Order" },
];

const VISIBLE_PROP_OPTIONS: Array<{
  key: AiVaultGlobalVisiblePropKey;
  label: string;
}> = [
  { key: "model", label: "Model / Platform" },
  { key: "turns", label: "Turn count" },
  { key: "folder", label: "Folder" },
  { key: "tags", label: "Tags" },
  { key: "chatDate", label: "Chat date" },
  { key: "updatedAt", label: "Updated timestamp" },
  { key: "snippet", label: "Preview snippet" },
  { key: "wrapTitle", label: "Wrap long titles" },
];

export const AiVaultGlobalDisplayModal: React.FC<
  AiVaultGlobalDisplayModalProps
> = ({
  open,
  onClose,
  isDesktop = true,
  initialDisplayPrefs,
  onUpdateDisplayPrefs,
  defaultViewMode = "grid",
  onChangeDefaultViewMode,
  defaultGroupBy = "none",
  onChangeDefaultGroupBy,
  defaultSortKey = "updated",
  onChangeDefaultSortKey,
  outlineMode = "full",
  onChangeOutlineMode,
  visibleProps,
  onToggleVisibleProp,
  onResetAllDefaults,
  onApplyToAll,
}) => {
  const [typoPrefs, setTypoPrefs] = useState<ReaderDisplayPrefs>(() =>
    loadAiVaultDisplayPrefs(initialDisplayPrefs),
  );
  const [layoutPrefs, setLayoutPrefs] = useState<AiVaultLayoutPrefs>(
    loadAiVaultLayoutPrefs,
  );

  useEffect(() => {
    if (!open) return;
    setTypoPrefs(loadAiVaultDisplayPrefs(initialDisplayPrefs));
    setLayoutPrefs(loadAiVaultLayoutPrefs());
  }, [open, initialDisplayPrefs]);

  useEffect(() => {
    const onTypoSync = (e: Event) => {
      const detail = (e as CustomEvent<ReaderDisplayPrefs>).detail;
      if (detail) setTypoPrefs(detail);
    };
    const onLayoutSync = (e: Event) => {
      const detail = (e as CustomEvent<AiVaultLayoutPrefs>).detail;
      if (detail) setLayoutPrefs(detail);
    };
    window.addEventListener(AI_VAULT_DISPLAY_PREFS_SYNC_EVENT, onTypoSync);
    window.addEventListener(AI_VAULT_LAYOUT_PREFS_SYNC_EVENT, onLayoutSync);
    return () => {
      window.removeEventListener(AI_VAULT_DISPLAY_PREFS_SYNC_EVENT, onTypoSync);
      window.removeEventListener(
        AI_VAULT_LAYOUT_PREFS_SYNC_EVENT,
        onLayoutSync,
      );
    };
  }, []);

  const patchTypo = (partial: Partial<ReaderDisplayPrefs>) => {
    const saved = saveAiVaultDisplayPrefs({ ...typoPrefs, ...partial });
    setTypoPrefs(saved);
    onUpdateDisplayPrefs?.(saved);
  };

  const patchLayout = (partial: Partial<AiVaultLayoutPrefs>) => {
    const saved = saveAiVaultLayoutPrefs({ ...layoutPrefs, ...partial });
    setLayoutPrefs(saved);
  };

  const handleResetAll = () => {
    const resetTypo = saveAiVaultDisplayPrefs({
      ...DEFAULT_AI_VAULT_DISPLAY_PREFS,
    });
    const resetLayout = saveAiVaultLayoutPrefs({
      ...DEFAULT_AI_VAULT_LAYOUT_PREFS,
    });
    setTypoPrefs(resetTypo);
    setLayoutPrefs(resetLayout);
    onUpdateDisplayPrefs?.(resetTypo);
    onResetAllDefaults?.();
  };

  const activePreset = detectDisplayPreset(typoPrefs);
  const letterSpacingDisplay =
    typoPrefs.letterSpacing === 0
      ? "0em"
      : `${typoPrefs.letterSpacing > 0 ? "+" : ""}${typoPrefs.letterSpacing.toFixed(3)}em`;

  const viewModeOptions: Array<{
    id: AiVaultGlobalDisplayMode;
    label: string;
  }> = [
    { id: "grid", label: "Grid" },
    { id: "table", label: "Table" },
    ...(isDesktop ? [{ id: "split" as const, label: "Split" }] : []),
  ];

  const effectiveDefaultViewMode: AiVaultGlobalDisplayMode =
    !isDesktop && defaultViewMode === "split" ? "grid" : defaultViewMode;

  const layoutContent = (
    <div className="space-y-3.5">
      {onChangeDefaultViewMode && (
        <section className="space-y-2">
          <GlobalSectionHeading>Workspace Default</GlobalSectionHeading>
          <GlobalSegmentedControl<AiVaultGlobalDisplayMode>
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
        <GlobalSectionHeading>Reader Layout</GlobalSectionHeading>

        <GlobalToggleSwitch
          checked={layoutPrefs.centerThreadInViewport}
          onChange={(centerThreadInViewport) =>
            patchLayout({ centerThreadInViewport })
          }
          label="Center thread in viewport"
          description="Keep the conversation column centered even when Outline or Inspector is open"
        />

        <GlobalSliderField
          label="Reading Column Width"
          valueLabel={`${typoPrefs.pageWidth}px`}
          min={560}
          max={1080}
          step={20}
          value={typoPrefs.pageWidth}
          onChange={(pageWidth) => patchTypo({ pageWidth })}
        />
      </section>

      {(onChangeDefaultGroupBy || onChangeDefaultSortKey) && (
        <section
          className="pt-3 border-t space-y-2.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <GlobalSectionHeading>Grouping &amp; Ordering</GlobalSectionHeading>
          <div className="grid grid-cols-2 gap-2">
            {onChangeDefaultGroupBy && (
              <label className="space-y-1">
                <span
                  className="text-[11px] font-medium block"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Default Group By
                </span>
                <select
                  value={defaultGroupBy}
                  onChange={(e) =>
                    onChangeDefaultGroupBy(
                      e.target.value as AiVaultGlobalGroupBy,
                    )
                  }
                  className="w-full h-8 px-2 rounded-lg border text-[11.5px] outline-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  {GROUP_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {onChangeDefaultSortKey && (
              <label className="space-y-1">
                <span
                  className="text-[11px] font-medium block"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Default Sort By
                </span>
                <select
                  value={defaultSortKey}
                  onChange={(e) =>
                    onChangeDefaultSortKey(
                      e.target.value as AiVaultGlobalSortKey,
                    )
                  }
                  className="w-full h-8 px-2 rounded-lg border text-[11.5px] outline-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </section>
      )}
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
              fontFamily: "var(--kanso-font-body)",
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
          Maps directly to your Settings fonts.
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
        label="Turn spacing"
        valueLabel={`${typoPrefs.turnSpacing}px`}
        min={8}
        max={36}
        step={2}
        value={typoPrefs.turnSpacing}
        onChange={(turnSpacing) => patchTypo({ turnSpacing })}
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
    </div>
  );

  const outlineValue: "off" | "compact" | "full" =
    !layoutPrefs.floatingOutlineVisible ? "off" : outlineMode;

  const elementsContent = (
    <div className="space-y-3">
      <GlobalSectionHeading>Reader Chrome</GlobalSectionHeading>

      <div className="space-y-1.5">
        <GlobalSegmentedControl<"off" | "compact" | "full">
          label="Floating Outline"
          options={[
            { id: "off", label: "Off" },
            { id: "compact", label: "Compact" },
            { id: "full", label: "Full" },
          ]}
          value={outlineValue}
          onChange={(mode) => {
            if (mode === "off") {
              patchLayout({ floatingOutlineVisible: false });
            } else {
              patchLayout({ floatingOutlineVisible: true });
              onChangeOutlineMode?.(mode);
            }
          }}
          columns={3}
        />
        <p
          className="text-[10.5px] leading-snug"
          style={{ color: "var(--text-muted)" }}
        >
          Show floating thread outline on desktop (auto-hides while Inspector is
          open).
        </p>
      </div>

      <GlobalSegmentedControl<AiVaultPropertiesMode>
        label="Properties Band"
        options={[
          { id: "collapsed", label: "Closed" },
          { id: "expanded", label: "Open" },
          { id: "hidden", label: "Hidden" },
        ]}
        value={layoutPrefs.propertiesMode}
        onChange={(propertiesMode) => patchLayout({ propertiesMode })}
        columns={3}
      />

      {visibleProps && onToggleVisibleProp && (
        <section
          className="pt-3 border-t space-y-1"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <GlobalSectionHeading>Default Card &amp; Row Properties</GlobalSectionHeading>
          <div className="space-y-0.5 pt-1">
            {VISIBLE_PROP_OPTIONS.map((opt) => (
              <GlobalToggleSwitch
                key={opt.key}
                checked={Boolean(visibleProps[opt.key])}
                onChange={() => onToggleVisibleProp(opt.key)}
                label={opt.label}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );

  return (
    <GlobalViewSettingsSheet
      open={open}
      onClose={onClose}
      title="Global AI Vault Settings"
      subtitle="Device-local defaults across AI Vault"
      ariaLabel="Global AI Vault Settings"
      onResetAll={handleResetAll}
      onApplyToAll={onApplyToAll}
      applyToAllLabel="Apply to All"
      applyToAllDescription="Overwrite saved view mode overrides across all folders."
      layoutContent={layoutContent}
      typeContent={typeContent}
      elementsContent={elementsContent}
    />
  );
};
