import React from "react";
import type {
  ResumeBulletStyle,
  ResumeDateAlignment,
  ResumeDisplayConfig,
  ResumeHeaderAlign,
  ResumeHeaderContactLayout,
  ResumeHeaderStyle,
  ResumeInkTone,
  ResumeSectionHeadingStyle,
  ResumeSectionRuleStyle,
  ResumeSidebarTint,
  ResumeSkillsLayout,
} from "../../types/dossier";
import {
  isTwoColumnTemplate,
  RESUME_ACCENT_SWATCHES,
  RESUME_FONT_PAIRINGS,
} from "../../lib/dossierUtils";

interface ResumeDisplayTabProps {
  display: ResumeDisplayConfig;
  onPatchDisplay: (patch: Partial<ResumeDisplayConfig>) => void;
}

const OptionSegmented: React.FC<{
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (val: string) => void;
  columns?: number;
}> = ({ label, value, options, onChange, columns }) => {
  const colsClass =
    columns === 5
      ? "grid-cols-5"
      : columns === 4
        ? "grid-cols-4"
        : columns === 2
          ? "grid-cols-2"
          : "grid-cols-3";
  return (
    <div className="space-y-1.5">
      <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
        {label}
      </div>
      <div className={`grid ${colsClass} gap-1.5`}>
        {options.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className="py-1.5 px-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors truncate"
              style={{
                backgroundColor: active ? "var(--accent)" : "var(--bg-canvas)",
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                color: active ? "var(--accent-fg)" : "var(--text-primary)",
              }}
              title={opt.label}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const ResumeDisplayTab: React.FC<ResumeDisplayTabProps> = ({
  display,
  onPatchDisplay,
}) => {
  const twoCol = isTwoColumnTemplate(display.templateId);

  return (
    <div className="space-y-4 pb-10">
      {/* 1. Typography */}
      <div
        className="rounded-xl border p-3.5 space-y-3"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="text-xs font-semibold">Typography</div>
        <div className="space-y-1.5">
          <label className="block space-y-1">
            <span
              className="text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              Font Pairing
            </span>
            <select
              value={display.fontPairing}
              onChange={(e) =>
                onPatchDisplay({
                  fontPairing: e.target.value as ResumeDisplayConfig["fontPairing"],
                })
              }
              className="w-full px-2.5 py-1.5 rounded-lg border text-xs"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {RESUME_FONT_PAIRINGS.map((fp) => (
                <option key={fp.id} value={fp.id}>
                  {fp.label}
                </option>
              ))}
            </select>
          </label>
          {(() => {
            const activeFont =
              RESUME_FONT_PAIRINGS.find((fp) => fp.id === display.fontPairing) ??
              RESUME_FONT_PAIRINGS[0];
            return (
              <div
                className="px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[11px]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span
                  className="font-semibold truncate"
                  style={{
                    fontFamily: activeFont.headingFont,
                    color: "var(--text-primary)",
                  }}
                >
                  Hồ sơ Năng lực
                </span>
                <span
                  className="truncate"
                  style={{
                    fontFamily: activeFont.bodyFont,
                    color: "var(--text-muted)",
                  }}
                >
                  Tiếng Việt · Aa Bb Cc 123
                </span>
              </div>
            );
          })()}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: "var(--text-muted)" }}>Font Size</span>
              <span className="tabular-nums font-medium">
                {display.baseFontSizePt}pt
              </span>
            </div>
            <input
              type="range"
              min={8.5}
              max={12}
              step={0.25}
              value={display.baseFontSizePt}
              onChange={(e) =>
                onPatchDisplay({ baseFontSizePt: parseFloat(e.target.value) })
              }
              className="w-full accent-[var(--accent)]"
            />
          </label>

          <label className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: "var(--text-muted)" }}>Line Height</span>
              <span className="tabular-nums font-medium">
                {display.lineHeight.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={1.15}
              max={1.65}
              step={0.02}
              value={display.lineHeight}
              onChange={(e) =>
                onPatchDisplay({ lineHeight: parseFloat(e.target.value) })
              }
              className="w-full accent-[var(--accent)]"
            />
          </label>
        </div>
      </div>

      {/* 2. Colors & Neutral Ink */}
      <div
        className="rounded-xl border p-3.5 space-y-3"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="text-xs font-semibold">Color & Neutral Ink</div>
        <div className="flex flex-wrap items-center gap-2">
          {RESUME_ACCENT_SWATCHES.map((hex) => {
            const active =
              display.accentColor.toLowerCase() === hex.toLowerCase();
            return (
              <button
                key={hex}
                type="button"
                onClick={() => onPatchDisplay({ accentColor: hex })}
                className="w-6 h-6 rounded-md border cursor-pointer transition-transform hover:scale-105"
                style={{
                  backgroundColor: hex,
                  borderColor: active ? "var(--text-primary)" : "transparent",
                  boxShadow: active
                    ? "0 0 0 2px var(--bg-surface), 0 0 0 3.5px var(--accent)"
                    : "none",
                }}
                aria-label={`Accent ${hex}`}
              />
            );
          })}
          <input
            type="color"
            value={display.accentColor}
            onChange={(e) => onPatchDisplay({ accentColor: e.target.value })}
            className="w-7 h-6 rounded border cursor-pointer bg-transparent"
            style={{ borderColor: "var(--border-subtle)" }}
            title="Custom accent color"
          />
        </div>

        <OptionSegmented
          label="Ink Tone"
          value={display.inkTone}
          columns={3}
          options={[
            { id: "pure-black", label: "Pure Black" },
            { id: "charcoal", label: "Charcoal" },
            { id: "slate", label: "Slate" },
          ]}
          onChange={(val) => onPatchDisplay({ inkTone: val as ResumeInkTone })}
        />
      </div>

      {/* 3. Header Style & Contact Layout */}
      <div
        className="rounded-xl border p-3.5 space-y-3"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="text-xs font-semibold">Header & Contact Bar</div>
        <OptionSegmented
          label="Header Alignment"
          value={display.headerAlign}
          columns={3}
          options={[
            { id: "left", label: "Left" },
            { id: "center", label: "Center" },
            { id: "split", label: "Split" },
          ]}
          onChange={(val) =>
            onPatchDisplay({ headerAlign: val as ResumeHeaderAlign })
          }
        />
        <OptionSegmented
          label="Header Variant"
          value={display.headerStyle}
          columns={4}
          options={[
            { id: "classic", label: "Classic" },
            { id: "banner", label: "Banner" },
            { id: "ruled", label: "Ruled" },
            { id: "compact", label: "Compact" },
          ]}
          onChange={(val) =>
            onPatchDisplay({ headerStyle: val as ResumeHeaderStyle })
          }
        />
        <OptionSegmented
          label="Contact Info Layout"
          value={display.headerContactLayout ?? "separator-dots"}
          columns={3}
          options={[
            { id: "separator-dots", label: "Dots" },
            { id: "inline-icons", label: "Inline Icons" },
            { id: "stacked-grid", label: "2-Col Grid" },
          ]}
          onChange={(val) =>
            onPatchDisplay({
              headerContactLayout: val as ResumeHeaderContactLayout,
            })
          }
        />
      </div>

      {/* 4. Section Headings & Horizontal Rules */}
      <div
        className="rounded-xl border p-3.5 space-y-3"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="text-xs font-semibold">Section Headings & Borders</div>
        <OptionSegmented
          label="Heading Treatment"
          value={display.sectionHeadingStyle ?? "underline"}
          columns={5}
          options={[
            { id: "underline", label: "Plain" },
            { id: "left-bar", label: "Left Bar" },
            { id: "pill", label: "Pill" },
            { id: "minimal", label: "Minimal" },
            { id: "none", label: "Clean" },
          ]}
          onChange={(val) =>
            onPatchDisplay({
              sectionHeadingStyle: val as ResumeSectionHeadingStyle,
            })
          }
        />
        <OptionSegmented
          label="Horizontal Bar / Border Style"
          value={display.sectionRuleStyle ?? "solid"}
          columns={5}
          options={[
            { id: "solid", label: "Solid" },
            { id: "thin", label: "Thin" },
            { id: "double", label: "Double" },
            { id: "dashed", label: "Dashed" },
            { id: "none", label: "None" },
          ]}
          onChange={(val) =>
            onPatchDisplay({
              sectionRuleStyle: val as ResumeSectionRuleStyle,
            })
          }
        />
        <OptionSegmented
          label="Heading Case"
          value={display.sectionHeadingCaps ?? "uppercase"}
          columns={2}
          options={[
            { id: "uppercase", label: "UPPERCASE" },
            { id: "titlecase", label: "Title Case" },
          ]}
          onChange={(val) =>
            onPatchDisplay({
              sectionHeadingCaps: val as "uppercase" | "titlecase",
            })
          }
        />
      </div>

      {/* 5. Entries, Skills & Spacing */}
      <div
        className="rounded-xl border p-3.5 space-y-3"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="text-xs font-semibold">Skills, Bullets & Spacing</div>
        <OptionSegmented
          label="Skills Display Style"
          value={display.skillsLayout ?? "comma"}
          columns={5}
          options={[
            { id: "comma", label: "Comma" },
            { id: "chips", label: "Chips" },
            { id: "table", label: "Table" },
            { id: "bars", label: "Bars" },
            { id: "grid", label: "Grid" },
          ]}
          onChange={(val) =>
            onPatchDisplay({ skillsLayout: val as ResumeSkillsLayout })
          }
        />
        <OptionSegmented
          label="Bullet Markers"
          value={display.bulletStyle ?? "disc"}
          columns={5}
          options={[
            { id: "disc", label: "• Disc" },
            { id: "square", label: "▪ Square" },
            { id: "dash", label: "– Dash" },
            { id: "chevron", label: "▸ Arrow" },
            { id: "none", label: "None" },
          ]}
          onChange={(val) =>
            onPatchDisplay({ bulletStyle: val as ResumeBulletStyle })
          }
        />
        <OptionSegmented
          label="Entry Date Alignment"
          value={display.dateAlignment ?? "right"}
          columns={2}
          options={[
            { id: "right", label: "Right Aligned" },
            { id: "stacked", label: "Stacked Under Title" },
          ]}
          onChange={(val) =>
            onPatchDisplay({ dateAlignment: val as ResumeDateAlignment })
          }
        />

        <div className="grid grid-cols-2 gap-3 pt-1">
          <label className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: "var(--text-muted)" }}>Section Gap</span>
              <span className="tabular-nums font-medium">
                {display.sectionSpacingPx}px
              </span>
            </div>
            <input
              type="range"
              min={6}
              max={26}
              step={1}
              value={display.sectionSpacingPx}
              onChange={(e) =>
                onPatchDisplay({
                  sectionSpacingPx: parseInt(e.target.value, 10),
                })
              }
              className="w-full accent-[var(--accent)]"
            />
          </label>

          <label className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: "var(--text-muted)" }}>Item Gap</span>
              <span className="tabular-nums font-medium">
                {display.itemSpacingPx}px
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={16}
              step={1}
              value={display.itemSpacingPx}
              onChange={(e) =>
                onPatchDisplay({ itemSpacingPx: parseInt(e.target.value, 10) })
              }
              className="w-full accent-[var(--accent)]"
            />
          </label>
        </div>
      </div>

      {/* 6. Two-Column Sidebar Options */}
      {twoCol && (
        <div
          className="rounded-xl border p-3.5 space-y-3"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="text-xs font-semibold">Two-Column Sidebar</div>
          <label className="block space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: "var(--text-muted)" }}>Sidebar Width</span>
              <span className="tabular-nums font-medium">
                {display.sidebarWidthPct ?? 33}%
              </span>
            </div>
            <input
              type="range"
              min={25}
              max={42}
              step={1}
              value={display.sidebarWidthPct ?? 33}
              onChange={(e) =>
                onPatchDisplay({
                  sidebarWidthPct: parseInt(e.target.value, 10),
                })
              }
              className="w-full accent-[var(--accent)]"
            />
          </label>
          <OptionSegmented
            label="Sidebar Background Tint"
            value={display.sidebarTint ?? "subtle"}
            columns={3}
            options={[
              { id: "none", label: "None" },
              { id: "subtle", label: "Subtle" },
              { id: "accent", label: "Accent Tint" },
            ]}
            onChange={(val) =>
              onPatchDisplay({ sidebarTint: val as ResumeSidebarTint })
            }
          />
        </div>
      )}
    </div>
  );
};
