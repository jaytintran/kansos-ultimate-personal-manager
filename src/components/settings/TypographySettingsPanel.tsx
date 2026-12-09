import React, { useMemo } from "react";
import {
  Check,
  ChevronDown,
  FileText,
  Heading1,
  LayoutGrid,
  RotateCcw,
  Terminal,
  Type,
} from "lucide-react";
import {
  APP_FONT_OPTIONS,
  DEFAULT_FONT_BODY,
  DEFAULT_FONT_DISPLAY,
  DEFAULT_FONT_MONO,
  DEFAULT_FONT_NOTES,
  DISPLAY_FONT_OPTIONS,
  FONT_PAIRING_PRESETS,
  FontOption,
  MONO_FONT_OPTIONS,
  NOTES_FONT_OPTIONS,
  resolveWorkspaceFontStacks,
} from "../../lib/fonts";
import { WorkspaceSettings } from "../../types";

interface TypographySettingsPanelProps {
  settings: WorkspaceSettings;
  onUpdateSettings: (patch: Partial<WorkspaceSettings>) => void;
  embedded?: boolean;
}

interface FontDropdownRowProps<TId extends string> {
  id: string;
  icon: React.ComponentType<{
    className?: string;
    style?: React.CSSProperties;
  }>;
  title: string;
  description: string;
  options: FontOption<TId>[];
  activeId: TId;
  activeStack: string;
  onChange: (id: TId) => void;
}

function FontDropdownRow<TId extends string>({
  id,
  icon: Icon,
  title,
  description,
  options,
  activeId,
  activeStack,
  onChange,
}: FontDropdownRowProps<TId>) {
  const activeOption = options.find((o) => o.id === activeId) ?? options[0];

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-3">
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        <div
          className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 sm:mt-0"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Icon className="w-4 h-4" style={{ color: "var(--accent)" }} />
        </div>
        <div className="min-w-0">
          <label
            htmlFor={id}
            className="block text-xs font-semibold cursor-pointer"
            style={{ color: "var(--text-primary)" }}
          >
            {title}
          </label>
          <div
            className="text-[11px] leading-snug truncate"
            style={{ color: "var(--text-muted)" }}
          >
            {description}
          </div>
        </div>
      </div>

      <div className="relative shrink-0 sm:w-56">
        <select
          id={id}
          value={activeId}
          onChange={(e) => onChange(e.target.value as TId)}
          className="w-full min-h-[38px] appearance-none rounded-lg border pl-3 pr-8 py-1.5 text-xs font-medium outline-none transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] focus:border-[var(--accent)]"
          style={{
            fontFamily: activeStack,
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
          title={`${activeOption.label} — ${activeOption.description}`}
        >
          {options.map((opt) => (
            <option
              key={opt.id}
              value={opt.id}
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-primary)",
              }}
            >
              {opt.label} ({opt.category})
            </option>
          ))}
        </select>
        <ChevronDown
          className="w-3.5 h-3.5 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
          style={{ color: "var(--text-muted)" }}
        />
      </div>
    </div>
  );
}

export const TypographySettingsPanel: React.FC<
  TypographySettingsPanelProps
> = ({ settings, onUpdateSettings, embedded = false }) => {
  const resolved = useMemo(
    () => resolveWorkspaceFontStacks(settings),
    [settings],
  );

  const isDefaultTypography =
    resolved.fontBody === DEFAULT_FONT_BODY &&
    resolved.fontDisplay === DEFAULT_FONT_DISPLAY &&
    resolved.fontNotes === DEFAULT_FONT_NOTES &&
    resolved.fontMono === DEFAULT_FONT_MONO;

  const handleReset = () => {
    onUpdateSettings({
      fontBody: DEFAULT_FONT_BODY,
      fontDisplay: DEFAULT_FONT_DISPLAY,
      fontNotes: DEFAULT_FONT_NOTES,
      fontMono: DEFAULT_FONT_MONO,
    });
  };

  return (
    <div
      className={embedded ? "space-y-4" : "space-y-4 pt-4 border-t"}
      style={embedded ? undefined : { borderColor: "var(--border-subtle)" }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5">
            <Type className="w-4 h-4" style={{ color: "var(--accent)" }} />
            <div className="font-display text-sm font-semibold">
              Typography &amp; Fonts
            </div>
          </div>
          <div className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
            Choose a curated pairing or customize Interface, Headings, Notes,
            and Code separately.
          </div>
        </div>
        {!isDefaultTypography && (
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[36px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium shrink-0 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Live Specimen Card */}
      <div
        className="rounded-xl border p-3.5 space-y-2"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span
            className="text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            Live Specimen
          </span>
          <span
            className="text-[11px] font-medium tabular-nums"
            style={{
              fontFamily: resolved.bodyStack,
              color: "var(--accent)",
            }}
          >
            08:30 AM · 14/20 · $1,240.50
          </span>
        </div>

        <div
          className="text-base font-bold leading-snug"
          style={{
            fontFamily: resolved.displayStack,
            color: "var(--text-primary)",
          }}
        >
          Morning Review &amp; Quiet Reading
        </div>

        <div
          className="text-xs leading-relaxed"
          style={{
            fontFamily: resolved.bodyStack,
            color: "var(--text-secondary)",
          }}
        >
          UI text, counters, and finance figures render in{" "}
          {resolved.bodyOption.label}.
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span
            className="text-xs italic"
            style={{
              fontFamily: resolved.notesStack,
              color: "var(--text-secondary)",
            }}
          >
            “Notes canvas: write without friction.”
          </span>
          <code
            className="text-[11px] px-1.5 py-0.5 rounded border"
            style={{
              fontFamily: resolved.monoStack,
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            const focus = calm();
          </code>
        </div>
      </div>

      {/* 4 Curated Pairing Presets */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div
            className="text-xs font-semibold"
            style={{ color: "var(--text-secondary)" }}
          >
            Curated Pairings
          </div>
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            1-tap sets
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {FONT_PAIRING_PRESETS.map((preset) => {
            const active =
              resolved.fontBody === preset.fontBody &&
              resolved.fontDisplay === preset.fontDisplay &&
              resolved.fontNotes === preset.fontNotes &&
              resolved.fontMono === preset.fontMono;
            const presetResolved = resolveWorkspaceFontStacks({
              ...settings,
              fontBody: preset.fontBody,
              fontDisplay: preset.fontDisplay,
              fontNotes: preset.fontNotes,
              fontMono: preset.fontMono,
            });
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    fontBody: preset.fontBody,
                    fontDisplay: preset.fontDisplay,
                    fontNotes: preset.fontNotes,
                    fontMono: preset.fontMono,
                  })
                }
                className="min-h-[44px] flex flex-col justify-between gap-2 p-3 rounded-xl border text-left transition-colors cursor-pointer"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: active
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="font-display text-xs font-semibold">
                    {preset.name}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className="text-[10px] px-1.5 py-0.5 rounded border"
                      style={{
                        fontFamily: presetResolved.monoStack,
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {"</>"}
                    </span>
                    {active && (
                      <Check
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                  </div>
                </div>

                <div
                  className="w-full rounded-lg border px-2.5 py-2 space-y-0.5"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div
                    className="text-sm font-bold leading-tight truncate"
                    style={{
                      fontFamily: presetResolved.displayStack,
                      color: "var(--text-primary)",
                    }}
                  >
                    Morning Focus &amp; Quiet Notes
                  </div>
                  <div
                    className="text-[11px] leading-snug truncate"
                    style={{
                      fontFamily: presetResolved.bodyStack,
                      color: "var(--text-secondary)",
                    }}
                  >
                    {presetResolved.bodyOption.label} ·{" "}
                    {presetResolved.displayOption.id === "match"
                      ? "Unified"
                      : presetResolved.displayOption.label}{" "}
                    ·{" "}
                    {presetResolved.notesOption.id === "match"
                      ? "Unified"
                      : presetResolved.notesOption.label}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Compact Font Slot Dropdowns */}
      <div className="space-y-2">
        <div
          className="text-xs font-semibold"
          style={{ color: "var(--text-secondary)" }}
        >
          Custom Font Slots
        </div>
        <div
          className="rounded-xl border divide-y overflow-hidden"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <FontDropdownRow
            id="kanso-font-body-select"
            icon={LayoutGrid}
            title="App Interface"
            description="Buttons, sidebars, lists, finance & tabular numbers"
            options={APP_FONT_OPTIONS}
            activeId={resolved.fontBody}
            activeStack={resolved.bodyStack}
            onChange={(fontBody) => onUpdateSettings({ fontBody })}
          />
          <FontDropdownRow
            id="kanso-font-display-select"
            icon={Heading1}
            title="Headings & Titles"
            description="View headers, modals, card titles & H1–H4"
            options={DISPLAY_FONT_OPTIONS}
            activeId={resolved.fontDisplay}
            activeStack={resolved.displayStack}
            onChange={(fontDisplay) => onUpdateSettings({ fontDisplay })}
          />
          <FontDropdownRow
            id="kanso-font-notes-select"
            icon={FileText}
            title="Notes & Journal"
            description="Default writing font inside the Notes canvas"
            options={NOTES_FONT_OPTIONS}
            activeId={resolved.fontNotes}
            activeStack={resolved.notesStack}
            onChange={(fontNotes) => onUpdateSettings({ fontNotes })}
          />
          <FontDropdownRow
            id="kanso-font-mono-select"
            icon={Terminal}
            title="Code & Snippets"
            description="Code blocks, inline code & math expressions"
            options={MONO_FONT_OPTIONS}
            activeId={resolved.fontMono}
            activeStack={resolved.monoStack}
            onChange={(fontMono) => onUpdateSettings({ fontMono })}
          />
        </div>
      </div>

      <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
        EPUB Reader keeps its own per-book font picker inside the reader
        toolbar, while Reader titles and code blocks follow your workspace
        settings above.
      </div>
    </div>
  );
};
