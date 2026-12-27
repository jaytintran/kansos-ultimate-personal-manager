import React, { useEffect, useState } from "react";
import {
  DEFAULT_LISTS_EDITOR_DISPLAY_PREFS,
  detectDisplayPreset,
  LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT,
  loadListsEditorDisplayPrefs,
  READER_DISPLAY_PRESETS,
  saveListsEditorDisplayPrefs,
  type ReaderDisplayPrefs,
  type ReaderFontFamily,
  type ReaderHeadingWeight,
} from "../../utils/readerDisplayPrefs";
import type { ListsCardStyle } from "./ListsCardStylePicker";
import type { ListsItemVisibility } from "./ListItemVisuals";
import type { ListsGroupBy, ListsSortMode, ListsViewMode } from "./ListsModals";
import {
  GlobalSectionHeading,
  GlobalSegmentedControl,
  GlobalSliderField,
  GlobalToggleSwitch,
  GlobalViewSettingsSheet,
} from "../workspace/GlobalViewSettingsSheet";

export interface ListsGlobalDisplayModalProps {
  open: boolean;
  onClose: () => void;
  isDesktop: boolean;
  defaultViewMode: ListsViewMode;
  cardStyle: ListsCardStyle;
  colorCardsByStatus: boolean;
  defaultGroupBy: ListsGroupBy;
  defaultSortBy: ListsSortMode;
  includeNestedDefault: boolean;
  itemVisibility: ListsItemVisibility;
  droppedCollapsedDefault: boolean;
  onChangeDefaultViewMode: (mode: ListsViewMode) => void;
  onChangeCardStyle: (style: ListsCardStyle) => void;
  onChangeColorCardsByStatus: (enabled: boolean) => void;
  onChangeDefaultGroupBy: (groupBy: ListsGroupBy) => void;
  onChangeDefaultSortBy: (sortBy: ListsSortMode) => void;
  onChangeIncludeNestedDefault: (enabled: boolean) => void;
  onToggleItemVisibility: (key: keyof ListsItemVisibility) => void;
  onChangeDroppedCollapsedDefault: (collapsed: boolean) => void;
  onResetAll: () => void;
  onApplyToAll: () => void;
}

const VISIBILITY_OPTIONS: Array<{
  key: keyof ListsItemVisibility;
  label: string;
  description?: string;
}> = [
  { key: "checkbox", label: "Checkbox" },
  { key: "dragHandle", label: "Drag handle" },
  { key: "status", label: "Status badge" },
  { key: "subtitle", label: "Subtitle / Provider" },
  { key: "content", label: "Note snippet" },
  { key: "dueDate", label: "Due / Review date" },
  { key: "tags", label: "Tags" },
  { key: "link", label: "External link" },
  { key: "cover", label: "Cover image" },
  { key: "resourceBadge", label: "Resource type badge" },
  { key: "moreActions", label: "More actions button" },
  {
    key: "hideGridFooter",
    label: "Hide grid card footer",
    description: "Keep cards ultra-compact by hiding bottom metadata row",
  },
];

const GROUP_OPTIONS: Array<{ value: ListsGroupBy; label: string }> = [
  { value: "status", label: "Status" },
  { value: "sublist", label: "Sublist" },
  { value: "tag", label: "Tag" },
  { value: "date", label: "Date" },
  { value: "none", label: "None" },
];

const SORT_OPTIONS: Array<{ value: ListsSortMode; label: string }> = [
  { value: "custom", label: "Manual Order" },
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "title", label: "Title (A–Z)" },
  { value: "title-desc", label: "Title (Z–A)" },
  { value: "status", label: "Status" },
  { value: "status-desc", label: "Status (Reverse)" },
  { value: "dueDate", label: "Due Date (Soonest)" },
  { value: "dueDate-desc", label: "Due Date (Latest)" },
];

export const ListsGlobalDisplayModal: React.FC<
  ListsGlobalDisplayModalProps
> = ({
  open,
  onClose,
  isDesktop,
  defaultViewMode,
  cardStyle,
  colorCardsByStatus,
  defaultGroupBy,
  defaultSortBy,
  includeNestedDefault,
  itemVisibility,
  droppedCollapsedDefault,
  onChangeDefaultViewMode,
  onChangeCardStyle,
  onChangeColorCardsByStatus,
  onChangeDefaultGroupBy,
  onChangeDefaultSortBy,
  onChangeIncludeNestedDefault,
  onToggleItemVisibility,
  onChangeDroppedCollapsedDefault,
  onResetAll,
  onApplyToAll,
}) => {
  const [editorTypo, setEditorTypo] = useState<ReaderDisplayPrefs>(
    loadListsEditorDisplayPrefs,
  );

  useEffect(() => {
    if (!open) return;
    setEditorTypo(loadListsEditorDisplayPrefs());
  }, [open]);

  useEffect(() => {
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<ReaderDisplayPrefs>).detail;
      if (detail) setEditorTypo(detail);
    };
    window.addEventListener(LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT, onSync);
    return () => {
      window.removeEventListener(LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT, onSync);
    };
  }, []);

  const patchEditorTypo = (partial: Partial<ReaderDisplayPrefs>) => {
    const saved = saveListsEditorDisplayPrefs({ ...editorTypo, ...partial });
    setEditorTypo(saved);
  };

  const handleResetAll = () => {
    const resetTypo = saveListsEditorDisplayPrefs({
      ...DEFAULT_LISTS_EDITOR_DISPLAY_PREFS,
    });
    setEditorTypo(resetTypo);
    onResetAll();
  };

  const activePreset = detectDisplayPreset(editorTypo);
  const letterSpacingDisplay =
    editorTypo.letterSpacing === 0
      ? "0em"
      : `${editorTypo.letterSpacing > 0 ? "+" : ""}${editorTypo.letterSpacing.toFixed(3)}em`;

  const viewModeOptions: Array<{ id: ListsViewMode; label: string }> = [
    { id: "grid", label: "Grid" },
    { id: "table", label: "Table" },
    { id: "board", label: "Kanban" },
    ...(isDesktop ? [{ id: "split" as const, label: "Split" }] : []),
  ];

  const effectiveDefaultViewMode: ListsViewMode =
    !isDesktop && defaultViewMode === "split" ? "grid" : defaultViewMode;

  const layoutContent = (
    <div className="space-y-3.5">
      <section className="space-y-2.5">
        <GlobalSectionHeading>Workspace Default</GlobalSectionHeading>
        <GlobalSegmentedControl<ListsViewMode>
          label="Default View Mode"
          options={viewModeOptions}
          value={effectiveDefaultViewMode}
          onChange={onChangeDefaultViewMode}
          columns={viewModeOptions.length}
        />

        <GlobalSegmentedControl<ListsCardStyle>
          label="Card Style"
          options={[
            { id: "editorial", label: "Editorial" },
            { id: "gallery", label: "Gallery" },
            { id: "bento", label: "Bento" },
            { id: "quiet", label: "Quiet" },
          ]}
          value={cardStyle}
          onChange={onChangeCardStyle}
          columns={4}
        />

        <GlobalToggleSwitch
          checked={colorCardsByStatus}
          onChange={onChangeColorCardsByStatus}
          label="Color cards by status"
          description="Apply subtle status-tinted borders and backgrounds on cards"
        />
      </section>

      <section
        className="pt-3 border-t space-y-2.5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <GlobalSectionHeading>Grouping &amp; Ordering</GlobalSectionHeading>

        <div className="grid grid-cols-2 gap-2">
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
                onChangeDefaultGroupBy(e.target.value as ListsGroupBy)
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

          <label className="space-y-1">
            <span
              className="text-[11px] font-medium block"
              style={{ color: "var(--text-secondary)" }}
            >
              Default Sort By
            </span>
            <select
              value={defaultSortBy}
              onChange={(e) =>
                onChangeDefaultSortBy(e.target.value as ListsSortMode)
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
        </div>

        <GlobalToggleSwitch
          checked={includeNestedDefault}
          onChange={onChangeIncludeNestedDefault}
          label="Include nested items by default"
          description="Show sublist items when opening parent lists"
        />
      </section>
    </div>
  );

  const typeContent = (
    <div className="space-y-3">
      <GlobalSectionHeading>Item Note Editor Typography</GlobalSectionHeading>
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
              onClick={() => patchEditorTypo({ ...preset.values })}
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
          value={editorTypo.fontFamily}
          onChange={(fontFamily) => patchEditorTypo({ fontFamily })}
          columns={4}
        />
        <p className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
          Applies to the rich note editor inside list items.
        </p>
      </div>

      <GlobalSliderField
        label="Font size"
        valueLabel={`${editorTypo.fontSize}px`}
        min={13}
        max={22}
        step={1}
        value={editorTypo.fontSize}
        onChange={(fontSize) => patchEditorTypo({ fontSize })}
      />
      <GlobalSliderField
        label="Line height"
        valueLabel={editorTypo.lineHeight.toFixed(2)}
        min={1.35}
        max={2.1}
        step={0.05}
        value={editorTypo.lineHeight}
        onChange={(lineHeight) => patchEditorTypo({ lineHeight })}
      />
      <GlobalSliderField
        label="Letter spacing"
        valueLabel={letterSpacingDisplay}
        min={-0.03}
        max={0.05}
        step={0.005}
        value={editorTypo.letterSpacing}
        onChange={(letterSpacing) => patchEditorTypo({ letterSpacing })}
      />
      <GlobalSliderField
        label="Paragraph gap"
        valueLabel={`${editorTypo.paragraphGap.toFixed(2)}rem`}
        min={0.25}
        max={1.25}
        step={0.05}
        value={editorTypo.paragraphGap}
        onChange={(paragraphGap) => patchEditorTypo({ paragraphGap })}
      />
      <GlobalSliderField
        label="Heading scale"
        valueLabel={`${Math.round(editorTypo.headingScale * 100)}%`}
        min={0.85}
        max={1.35}
        step={0.05}
        value={editorTypo.headingScale}
        onChange={(headingScale) => patchEditorTypo({ headingScale })}
      />

      <GlobalSegmentedControl<ReaderHeadingWeight>
        label="Heading weight"
        options={[
          { id: 500, label: "Medium" },
          { id: 600, label: "Semi" },
          { id: 700, label: "Bold" },
        ]}
        value={editorTypo.headingWeight}
        onChange={(headingWeight) => patchEditorTypo({ headingWeight })}
        columns={3}
      />
    </div>
  );

  const elementsContent = (
    <div className="space-y-3">
      <GlobalSectionHeading>Default Item Properties</GlobalSectionHeading>
      <div className="space-y-0.5">
        {VISIBILITY_OPTIONS.map((opt) => (
          <GlobalToggleSwitch
            key={opt.key}
            checked={Boolean(itemVisibility[opt.key])}
            onChange={() => onToggleItemVisibility(opt.key)}
            label={opt.label}
            description={opt.description}
          />
        ))}
      </div>

      <div
        className="pt-2 border-t"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <GlobalToggleSwitch
          checked={droppedCollapsedDefault}
          onChange={onChangeDroppedCollapsedDefault}
          label="Collapse dropped items by default"
          description="Keep dropped items tucked away until expanded"
        />
      </div>
    </div>
  );

  return (
    <GlobalViewSettingsSheet
      open={open}
      onClose={onClose}
      title="Global Lists Settings"
      subtitle="Device-local defaults across Lists"
      ariaLabel="Global Lists Settings"
      onResetAll={handleResetAll}
      onApplyToAll={onApplyToAll}
      applyToAllLabel="Apply to All"
      applyToAllDescription="Overwrite per-list layout, visibility, and nesting overrides."
      layoutContent={layoutContent}
      typeContent={typeContent}
      elementsContent={elementsContent}
    />
  );
};
