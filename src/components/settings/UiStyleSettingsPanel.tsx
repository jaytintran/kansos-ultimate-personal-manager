import React from "react";
import { Check } from "lucide-react";
import type { ColorMode, ThemeId, UiStyleId } from "../../types";
import { UI_STYLE_DEFAULT_THEME } from "../../types";

export interface UiStyleDescriptor {
  id: UiStyleId;
  name: string;
  origin: string;
  tagline: string;
}

export interface StylePreviewPalette {
  canvas: string;
  surface: string;
  subtle: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentFg: string;
  secondary: string;
}

export const UI_STYLE_DESCRIPTORS: UiStyleDescriptor[] = [
  {
    id: "editorial",
    name: "Editorial",
    origin: "Default",
    tagline: "Calm literary workspace with hairline borders & warm shadows",
  },
  {
    id: "swiss",
    name: "Swiss / Hairline",
    origin: "Linear / Things",
    tagline: "Flat matte planes, crisp 1px rules, underline tabs & zero shadows",
  },
  {
    id: "brutalist",
    name: "Neo-Brutalist",
    origin: "Risograph Ink",
    tagline: "Thick 2px ink borders, hard offset shadows & tactile press-slam",
  },
  {
    id: "glass",
    name: "Frosted Glass",
    origin: "VisionOS / macOS",
    tagline: "Multi-bloom aurora backdrop, frosted chrome & specular edges",
  },
  {
    id: "pixel",
    name: "Pixel UI",
    origin: "Google M3 Expressive",
    tagline: "Borderless tonal washes, subtle sidebars & full-pill controls",
  },
  {
    id: "chaos",
    name: "Gen Z Chaos",
    origin: "Sticker Zine",
    tagline: "Confetti dot canvas, dual-tone shadows, tilted asymmetric stickers",
  },
  {
    id: "terminal",
    name: "Terminal / Blueprint",
    origin: "CAD Cyberdeck",
    tagline: "Dual-scale drafting grid, 0px corners, phosphor beams & mono UI",
  },
  {
    id: "bento",
    name: "Bento Tactile",
    origin: "Structured iOS",
    tagline: "Borderless ceramic bento tiles, 22px corners & silky lift shadows",
  },
];

interface UiStyleSettingsPanelProps {
  value: UiStyleId;
  colorMode: ColorMode;
  palettes: Record<ThemeId, { name: string; light: StylePreviewPalette; dark: StylePreviewPalette }>;
  onChange: (next: UiStyleId) => void;
}

const renderStyleMockup = (
  id: UiStyleId,
  p: StylePreviewPalette,
  isDark: boolean,
) => {
  const { canvas, surface, subtle, border, text, muted, accent, accentFg, secondary } = p;

  if (id === "swiss") {
    return (
      <div
        data-style-preview="true"
        className="h-24 overflow-hidden flex"
        style={{
          backgroundColor: canvas,
          border: `1px solid ${border}`,
          borderRadius: 3,
        }}
      >
        <div
          className="w-11 h-full p-1.5 flex flex-col gap-1.5"
          style={{ borderRight: `1px solid ${border}`, backgroundColor: subtle }}
        >
          <div
            className="h-2.5 w-full pl-1 flex items-center"
            style={{
              backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)",
              boxShadow: `inset 2px 0 0 ${accent}`,
            }}
          >
            <div className="h-1 w-5" style={{ backgroundColor: text, opacity: 0.85 }} />
          </div>
          <div className="h-1.5 w-4/5 ml-1" style={{ backgroundColor: muted, opacity: 0.4 }} />
          <div className="h-1.5 w-3/5 ml-1" style={{ backgroundColor: muted, opacity: 0.3 }} />
        </div>
        <div className="flex-1 p-2 flex flex-col gap-1.5">
          <div
            className="flex items-center gap-2 pb-1"
            style={{ borderBottom: `1px solid ${border}` }}
          >
            <span
              className="text-[8px] font-semibold pb-0.5 tracking-tight"
              style={{ color: text, borderBottom: `2px solid ${accent}` }}
            >
              Today
            </span>
            <span className="text-[8px] pb-0.5" style={{ color: muted }}>
              Queue
            </span>
            <div
              className="ml-auto h-3 px-1.5 text-[7px] font-semibold flex items-center"
              style={{ backgroundColor: accent, color: accentFg, borderRadius: 2 }}
            >
              + New
            </div>
          </div>
          <div className="flex-1 grid grid-cols-2 gap-1.5">
            <div
              className="p-1.5 flex flex-col gap-1"
              style={{ backgroundColor: surface, border: `1px solid ${border}`, borderRadius: 2 }}
            >
              <div className="h-1.5 w-8" style={{ backgroundColor: text, opacity: 0.72 }} />
              <div className="h-1 w-full" style={{ backgroundColor: subtle }} />
            </div>
            <div
              className="p-1.5 flex flex-col gap-1"
              style={{ backgroundColor: surface, border: `1px solid ${border}`, borderRadius: 2 }}
            >
              <div className="h-1.5 w-6" style={{ backgroundColor: accent, opacity: 0.9 }} />
              <div className="h-1 w-4/5" style={{ backgroundColor: subtle }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (id === "brutalist") {
    return (
      <div
        data-style-preview="true"
        className="h-24 overflow-hidden flex p-2 gap-2"
        style={{
          backgroundColor: canvas,
          backgroundImage: `radial-gradient(${isDark ? "rgba(255,255,255,0.14)" : "rgba(20,19,17,0.16)"} 1px, transparent 1px)`,
          backgroundSize: "10px 10px",
          border: `2px solid ${text}`,
          borderRadius: 6,
          boxShadow: `3px 3px 0 ${text}`,
        }}
      >
        <div className="w-10 h-full flex flex-col gap-1.5">
          <div
            className="h-4 w-full flex items-center justify-center text-[7px] font-black"
            style={{
              backgroundColor: accent,
              border: `2px solid ${text}`,
              borderRadius: 4,
              color: accentFg,
              boxShadow: `2px 2px 0 ${text}`,
            }}
          >
            NOW
          </div>
          <div
            className="h-3 w-full"
            style={{ backgroundColor: surface, border: `2px solid ${text}`, borderRadius: 4 }}
          />
          <div
            className="h-3 w-full"
            style={{ backgroundColor: surface, border: `2px solid ${text}`, borderRadius: 4 }}
          />
        </div>
        <div className="flex-1 flex flex-col gap-1.5">
          <div
            className="flex-1 p-2 flex flex-col justify-between"
            style={{
              backgroundColor: surface,
              border: `2px solid ${text}`,
              borderRadius: 5,
              boxShadow: `3px 3px 0 ${text}`,
            }}
          >
            <div className="h-2 w-12" style={{ backgroundColor: text, borderRadius: 2 }} />
            <div className="flex items-center justify-between">
              <div className="h-1.5 w-8" style={{ backgroundColor: muted, opacity: 0.5, borderRadius: 2 }} />
              <div
                className="h-4 px-1.5 text-[7px] font-black flex items-center"
                style={{
                  backgroundColor: accent,
                  border: `2px solid ${text}`,
                  borderRadius: 3,
                  color: accentFg,
                  boxShadow: `2px 2px 0 ${text}`,
                }}
              >
                GO
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (id === "glass") {
    return (
      <div
        data-style-preview="true"
        className="h-24 overflow-hidden flex p-2 gap-2"
        style={{
          backgroundImage: `radial-gradient(ellipse 70% 60% at 15% 15%, color-mix(in srgb, ${accent} 44%, transparent), transparent 65%), radial-gradient(ellipse 65% 65% at 88% 20%, color-mix(in srgb, ${secondary} 34%, transparent), transparent 62%), radial-gradient(ellipse 70% 60% at 75% 90%, rgba(168, 85, 247, 0.28), transparent 65%)`,
          backgroundColor: canvas,
          border: `1px solid ${isDark ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.7)"}`,
          borderRadius: 16,
        }}
      >
        <div
          className="w-10 h-full p-1.5 flex flex-col gap-1.5"
          style={{
            backgroundColor: isDark ? "rgba(21,31,51,0.68)" : "rgba(255,255,255,0.62)",
            border: `1px solid ${isDark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.78)"}`,
            borderRadius: 11,
            boxShadow: isDark ? "inset 0 1px 0 rgba(255,255,255,0.16)" : "inset 0 1px 0 rgba(255,255,255,0.85)",
          }}
        >
          <div className="h-2.5 w-full" style={{ backgroundColor: accent, borderRadius: 9999 }} />
          <div className="h-1.5 w-4/5" style={{ backgroundColor: text, opacity: 0.26, borderRadius: 9999 }} />
          <div className="h-1.5 w-full" style={{ backgroundColor: text, opacity: 0.18, borderRadius: 9999 }} />
        </div>
        <div className="flex-1 flex flex-col gap-1.5">
          <div
            className="flex-1 p-2 flex flex-col justify-between"
            style={{
              backgroundColor: isDark ? "rgba(21,31,51,0.64)" : "rgba(255,255,255,0.66)",
              border: `1px solid ${isDark ? "rgba(255,255,255,0.15)" : "rgba(255,255,255,0.8)"}`,
              borderRadius: 13,
              boxShadow: isDark
                ? "0 6px 16px -6px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.16)"
                : "0 6px 16px -6px rgba(15,23,42,0.16), inset 0 1px 0 rgba(255,255,255,0.9)",
            }}
          >
            <div className="h-1.5 w-12" style={{ backgroundColor: text, opacity: 0.52, borderRadius: 9999 }} />
            <div
              className="h-4 px-2 self-end flex items-center text-[7px] font-semibold"
              style={{
                backgroundColor: accent,
                color: accentFg,
                borderRadius: 9999,
                boxShadow: `0 4px 10px -3px color-mix(in srgb, ${accent} 60%, transparent)`,
              }}
            >
              Open
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (id === "pixel") {
    return (
      <div
        data-style-preview="true"
        className="h-24 overflow-hidden flex p-2 gap-2"
        style={{ backgroundColor: canvas, borderRadius: 16 }}
      >
        <div
          className="w-11 h-full p-1 flex flex-col gap-1.5"
          style={{ backgroundColor: subtle, borderRadius: 10 }}
        >
          <div
            className="h-4 w-full px-1.5 flex items-center"
            style={{ backgroundColor: accent, borderRadius: 9999 }}
          >
            <div className="h-1.5 w-5" style={{ backgroundColor: accentFg, borderRadius: 9999 }} />
          </div>
          <div className="h-2 w-4/5 mx-0.5" style={{ backgroundColor: surface, borderRadius: 9999 }} />
          <div className="h-2 w-full" style={{ backgroundColor: surface, borderRadius: 9999 }} />
        </div>
        <div className="flex-1 flex flex-col gap-1.5">
          <div
            className="h-4.5 w-full px-2 flex items-center gap-1"
            style={{ backgroundColor: surface, borderRadius: 9999 }}
          >
            <div className="h-1.5 w-1.5" style={{ backgroundColor: accent, borderRadius: 9999 }} />
            <div className="h-1.5 w-10" style={{ backgroundColor: text, opacity: 0.34, borderRadius: 9999 }} />
          </div>
          <div
            className="flex-1 p-2 flex items-end justify-between"
            style={{ backgroundColor: surface, borderRadius: 14 }}
          >
            <div className="h-1.5 w-8" style={{ backgroundColor: subtle, borderRadius: 9999 }} />
            <div
              className="h-4.5 px-2.5 text-[7px] font-semibold flex items-center"
              style={{ backgroundColor: accent, color: accentFg, borderRadius: 9999 }}
            >
              Add
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (id === "chaos") {
    return (
      <div
        data-style-preview="true"
        className="h-24 overflow-hidden flex p-2 gap-2"
        style={{
          backgroundColor: canvas,
          backgroundImage: `radial-gradient(color-mix(in srgb, ${accent} 34%, transparent) 1.5px, transparent 1.5px), radial-gradient(color-mix(in srgb, ${secondary} 30%, transparent) 1.5px, transparent 1.5px)`,
          backgroundSize: "14px 14px",
          backgroundPosition: "0 0, 7px 7px",
          border: `2px solid ${text}`,
          borderRadius: "18px 6px 18px 8px",
          boxShadow: `3px 3px 0 ${accent}, 5px 5px 0 ${text}`,
        }}
      >
        <div
          className="flex-1 p-2 flex flex-col justify-between"
          style={{
            backgroundColor: surface,
            border: `2px solid ${text}`,
            borderRadius: "12px 4px 14px 6px",
            transform: "rotate(-1.5deg)",
            boxShadow: `3px 3px 0 ${accent}`,
          }}
        >
          <div className="flex items-center justify-between">
            <span
              className="text-[7px] font-black px-1.5 py-0.5"
              style={{
                backgroundColor: `color-mix(in srgb, ${secondary} 24%, transparent)`,
                border: `1px solid ${text}`,
                borderRadius: "6px 2px 6px 2px",
                color: text,
              }}
            >
              ZINE
            </span>
            <div className="h-2 w-2" style={{ backgroundColor: accent, borderRadius: 9999 }} />
          </div>
          <div
            className="h-4.5 px-2 self-end text-[7px] font-black flex items-center"
            style={{
              backgroundColor: accent,
              border: `2px solid ${text}`,
              color: accentFg,
              borderRadius: "9px 3px 9px 3px",
              transform: "rotate(2deg)",
              boxShadow: `2px 2px 0 ${text}`,
            }}
          >
            Go →
          </div>
        </div>
      </div>
    );
  }

  if (id === "terminal") {
    return (
      <div
        data-style-preview="true"
        className="h-24 overflow-hidden flex p-2 gap-1.5 font-mono"
        style={{
          backgroundColor: canvas,
          backgroundImage: `linear-gradient(to right, color-mix(in srgb, ${accent} 20%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, ${accent} 20%, transparent) 1px, transparent 1px), linear-gradient(to right, color-mix(in srgb, ${border} 52%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, ${border} 52%, transparent) 1px, transparent 1px)`,
          backgroundSize: "36px 36px, 36px 36px, 9px 9px, 9px 9px",
          border: `1px solid ${accent}`,
          borderRadius: 0,
        }}
      >
        <div
          className="flex-1 p-2 flex flex-col justify-between"
          style={{
            backgroundColor: `color-mix(in srgb, ${surface} 92%, transparent)`,
            border: `1px solid color-mix(in srgb, ${accent} 48%, ${border})`,
            boxShadow: `inset 0 2px 0 ${accent}`,
            borderRadius: 0,
          }}
        >
          <div className="text-[8px] font-bold tracking-widest" style={{ color: accent }}>
            &gt;_ CAD.GRID
          </div>
          <div className="flex items-center justify-between gap-1">
            <div className="h-1.5 w-12" style={{ backgroundColor: text, opacity: 0.45 }} />
            <div
              className="h-3.5 px-1.5 text-[6px] font-bold flex items-center tracking-wider"
              style={{ border: `1px solid ${accent}`, color: accent, borderRadius: 0 }}
            >
              OPEN
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (id === "bento") {
    return (
      <div
        data-style-preview="true"
        className="h-24 overflow-hidden grid grid-cols-3 grid-rows-2 gap-1.5 p-2"
        style={{ backgroundColor: canvas, borderRadius: 18 }}
      >
        <div
          className="col-span-2 row-span-2 p-2 flex flex-col justify-between"
          style={{
            backgroundColor: surface,
            borderRadius: 13,
            boxShadow: isDark
              ? "0 6px 16px -6px rgba(0,0,0,0.52), inset 0 1px 0 rgba(255,255,255,0.08)"
              : "0 6px 16px -6px rgba(15,23,42,0.14), 0 1px 3px rgba(15,23,42,0.06)",
          }}
        >
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4" style={{ backgroundColor: accent, borderRadius: 9999 }} />
            <div className="h-1.5 w-10" style={{ backgroundColor: text, opacity: 0.65, borderRadius: 9999 }} />
          </div>
          <div className="space-y-1">
            <div className="h-1.5 w-full" style={{ backgroundColor: subtle, borderRadius: 9999 }} />
            <div className="h-1.5 w-3/5" style={{ backgroundColor: subtle, borderRadius: 9999 }} />
          </div>
        </div>
        <div
          style={{
            backgroundColor: surface,
            borderRadius: 11,
            boxShadow: isDark
              ? "0 4px 12px -4px rgba(0,0,0,0.45)"
              : "0 4px 12px -4px rgba(15,23,42,0.12)",
          }}
        />
        <div
          className="flex items-center justify-center text-[9px] font-bold"
          style={{
            backgroundColor: accent,
            color: accentFg,
            borderRadius: 11,
            boxShadow: `0 6px 14px -6px color-mix(in srgb, ${accent} 65%, transparent)`,
          }}
        >
          +
        </div>
      </div>
    );
  }

  // Default: Editorial
  return (
    <div
      data-style-preview="true"
      className="h-24 overflow-hidden flex p-2 gap-1.5"
      style={{
        backgroundColor: canvas,
        border: `1px solid ${border}`,
        borderRadius: 12,
        boxShadow: isDark ? "none" : "0 2px 8px -2px rgba(0,0,0,0.08)",
      }}
    >
      <div
        className="w-10 h-full p-1.5 flex flex-col gap-1"
        style={{ backgroundColor: subtle, border: `1px solid ${border}`, borderRadius: 8 }}
      >
        <div className="h-2 w-full" style={{ backgroundColor: accent, borderRadius: 4 }} />
        <div className="h-1.5 w-4/5" style={{ backgroundColor: muted, opacity: 0.4, borderRadius: 4 }} />
        <div className="h-1.5 w-full" style={{ backgroundColor: muted, opacity: 0.3, borderRadius: 4 }} />
      </div>
      <div
        className="flex-1 p-2 flex flex-col justify-between"
        style={{ backgroundColor: surface, border: `1px solid ${border}`, borderRadius: 8 }}
      >
        <div className="h-2 w-12" style={{ backgroundColor: text, opacity: 0.65, borderRadius: 4 }} />
        <div className="space-y-1">
          <div className="h-1.5 w-full" style={{ backgroundColor: subtle, borderRadius: 4 }} />
          <div className="h-1.5 w-3/4" style={{ backgroundColor: subtle, borderRadius: 4 }} />
        </div>
      </div>
    </div>
  );
};

export const UiStyleSettingsPanel: React.FC<UiStyleSettingsPanelProps> = ({
  value,
  colorMode,
  palettes,
  onChange,
}) => {
  const isDark = colorMode === "dark";
  const activeMeta =
    UI_STYLE_DESCRIPTORS.find((d) => d.id === value) ?? UI_STYLE_DESCRIPTORS[0];
  const activeThemeName = palettes[UI_STYLE_DEFAULT_THEME[activeMeta.id]]?.name ?? "Paper";

  return (
    <div className="space-y-4">
      <div className="min-w-0">
        <div className="text-sm font-semibold">App UI Style</div>
        <div className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
          {activeMeta.name} · Auto-applies {activeThemeName} palette ({isDark ? "Dark" : "Light"}). Mix freely anytime in the Theme tab.
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {UI_STYLE_DESCRIPTORS.map((style) => {
          const active = value === style.id;
          const pairedThemeId = UI_STYLE_DEFAULT_THEME[style.id];
          const pairedTheme = palettes[pairedThemeId];
          const p = isDark ? pairedTheme.dark : pairedTheme.light;

          return (
            <button
              key={style.id}
              type="button"
              onClick={() => onChange(style.id)}
              aria-pressed={active}
              className="group rounded-xl border p-3 text-left transition-transform cursor-pointer space-y-2.5"
              style={{
                backgroundColor: active
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {renderStyleMockup(style.id, p, isDark)}
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap text-xs">
                    <span
                      className="font-semibold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {style.name}
                    </span>
                    <span
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                      aria-hidden="true"
                    >
                      ·
                    </span>
                    <span
                      className="text-[11px]"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {pairedTheme.name}
                    </span>
                  </div>
                  <p
                    className="text-[11px] leading-snug mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {style.tagline}
                  </p>
                </div>
                {active && (
                  <span
                    className="w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
