import React, { useMemo, useState } from "react";
import { Check, Clock, Moon, Palette, Sparkles, Sun, Type } from "lucide-react";
import type { ColorMode, ThemeId, WorkspaceSettings } from "../../types";
import { UI_STYLE_DEFAULT_THEME } from "../../types";
import { TypographySettingsPanel } from "./TypographySettingsPanel";
import {
  StylePreviewPalette,
  UiStyleSettingsPanel,
} from "./UiStyleSettingsPanel";

interface ThemePreviewPalette extends StylePreviewPalette {
  cardShadow?: string;
}

export interface ThemeDescriptor {
  id: ThemeId;
  name: string;
  tagline: string;
  pairedStyle?: string;
  light: ThemePreviewPalette;
  dark: ThemePreviewPalette;
}

export const THEME_DESCRIPTORS: ThemeDescriptor[] = [
  {
    id: "paper",
    name: "Paper",
    tagline: "Cream linen & ivory vellum with burnt terracotta",
    pairedStyle: "Editorial",
    light: {
      canvas: "#ede5d6",
      surface: "#f7f3ea",
      subtle: "#e5dccb",
      border: "#d2c5b0",
      text: "#1f1a14",
      muted: "#665b4e",
      accent: "#a84908",
      accentFg: "#faf7f0",
      secondary: "#0f766e",
      cardShadow: "0 2px 8px -2px rgba(72, 52, 26, 0.12)",
    },
    dark: {
      canvas: "#161412",
      surface: "#1e1b18",
      subtle: "#26221e",
      border: "#312c26",
      text: "#f5f0e8",
      muted: "#8c8377",
      accent: "#e5934b",
      accentFg: "#161412",
      secondary: "#2dd4bf",
    },
  },
  {
    id: "swiss",
    name: "Swiss Mono",
    tagline: "Gallery white & obsidian matte with international signal red",
    pairedStyle: "Swiss / Hairline",
    light: {
      canvas: "#f4f5f7",
      surface: "#ffffff",
      subtle: "#eceef2",
      border: "#d6dae2",
      text: "#111318",
      muted: "#596173",
      accent: "#c81e1e",
      accentFg: "#ffffff",
      secondary: "#0f172a",
    },
    dark: {
      canvas: "#0f1115",
      surface: "#161920",
      subtle: "#1f232c",
      border: "#2a2f3a",
      text: "#f1f3f7",
      muted: "#8790a2",
      accent: "#ff5c5c",
      accentFg: "#140a0a",
      secondary: "#94a3b8",
    },
  },
  {
    id: "brutalist",
    name: "Riso Ink",
    tagline: "Newsprint cream & bold ink with risograph cobalt & marigold",
    pairedStyle: "Neo-Brutalist",
    light: {
      canvas: "#f3efe4",
      surface: "#fcfaf3",
      subtle: "#e6dfcc",
      border: "#1c1a17",
      text: "#141311",
      muted: "#595348",
      accent: "#1d4ed8",
      accentFg: "#ffffff",
      secondary: "#d97706",
      cardShadow: "2px 2px 0 #141311",
    },
    dark: {
      canvas: "#141311",
      surface: "#1e1c18",
      subtle: "#292620",
      border: "#e9e3d5",
      text: "#f6f2e8",
      muted: "#9b9282",
      accent: "#facc15",
      accentFg: "#141311",
      secondary: "#60a5fa",
      cardShadow: "2px 2px 0 #e9e3d5",
    },
  },
  {
    id: "glass",
    name: "Aurora Glass",
    tagline: "Glacial mist & twilight obsidian with luminous cerulean",
    pairedStyle: "Frosted Glass",
    light: {
      canvas: "#e6eef7",
      surface: "#f5f9ff",
      subtle: "#dce7f4",
      border: "#c3d4e8",
      text: "#0f1c2e",
      muted: "#4c6480",
      accent: "#0369a1",
      accentFg: "#ffffff",
      secondary: "#7c3aed",
      cardShadow: "0 4px 14px -4px rgba(15, 28, 46, 0.12)",
    },
    dark: {
      canvas: "#0d1422",
      surface: "#151f33",
      subtle: "#1c2942",
      border: "#293a59",
      text: "#eef5ff",
      muted: "#839ab8",
      accent: "#38bdf8",
      accentFg: "#06131f",
      secondary: "#a78bfa",
    },
  },
  {
    id: "pixel",
    name: "Material You",
    tagline: "Indigo-sage tonal wash with expressive periwinkle accents",
    pairedStyle: "Pixel UI",
    light: {
      canvas: "#eef0fa",
      surface: "#f7f8fe",
      subtle: "#e0e4f5",
      border: "#cfd5eb",
      text: "#171a2b",
      muted: "#595f7f",
      accent: "#3751c7",
      accentFg: "#ffffff",
      secondary: "#0f766e",
    },
    dark: {
      canvas: "#12131c",
      surface: "#1a1c28",
      subtle: "#232636",
      border: "#2f3348",
      text: "#eef0fa",
      muted: "#8b92b2",
      accent: "#9cb3ff",
      accentFg: "#111633",
      secondary: "#67e8f9",
    },
  },
  {
    id: "chaos",
    name: "Zine Pop",
    tagline: "Butter-cream zine paper & plum ink with electric magenta",
    pairedStyle: "Gen Z Chaos",
    light: {
      canvas: "#f8f2e2",
      surface: "#fffcf4",
      subtle: "#ede4ca",
      border: "#261c2e",
      text: "#1f1526",
      muted: "#64516e",
      accent: "#c2186e",
      accentFg: "#ffffff",
      secondary: "#0d9488",
      cardShadow: "2px 2px 0 #c2186e",
    },
    dark: {
      canvas: "#15101c",
      surface: "#1f172a",
      subtle: "#2a2038",
      border: "#f472b6",
      text: "#fcf5ff",
      muted: "#9f8bb8",
      accent: "#f472b6",
      accentFg: "#210815",
      secondary: "#2dd4bf",
      cardShadow: "2px 2px 0 #f472b6",
    },
  },
  {
    id: "terminal",
    name: "CAD Phosphor",
    tagline: "Blueprint drafting paper & cyberdeck navy with CRT green",
    pairedStyle: "Terminal / Blueprint",
    light: {
      canvas: "#e7eff6",
      surface: "#f2f7fb",
      subtle: "#d6e4ef",
      border: "#b7cce0",
      text: "#0d1e2b",
      muted: "#46667d",
      accent: "#0369a1",
      accentFg: "#ffffff",
      secondary: "#047857",
    },
    dark: {
      canvas: "#081116",
      surface: "#0e1b22",
      subtle: "#142630",
      border: "#1f3b4a",
      text: "#e6f6ed",
      muted: "#719e88",
      accent: "#22c55e",
      accentFg: "#04140a",
      secondary: "#38bdf8",
    },
  },
  {
    id: "bento",
    name: "Ceramic Bento",
    tagline: "Matte alabaster mat & anodized graphite with crisp cobalt",
    pairedStyle: "Bento Tactile",
    light: {
      canvas: "#e8eaef",
      surface: "#ffffff",
      subtle: "#dde0e8",
      border: "#d3d7e0",
      text: "#131720",
      muted: "#5a6377",
      accent: "#0f52ba",
      accentFg: "#ffffff",
      secondary: "#0d9488",
      cardShadow: "0 4px 12px -4px rgba(15, 23, 42, 0.12)",
    },
    dark: {
      canvas: "#111317",
      surface: "#1b1e24",
      subtle: "#232730",
      border: "#2e3340",
      text: "#f2f4f8",
      muted: "#8791a3",
      accent: "#60a5fa",
      accentFg: "#081426",
      secondary: "#2dd4bf",
    },
  },
  {
    id: "neon",
    name: "Neon",
    tagline: "Lavender-ice mist, crisp lilac cards & electric indigo",
    light: {
      canvas: "#e2e4f6",
      surface: "#f1f2fc",
      subtle: "#d5d8f0",
      border: "#bfc4e6",
      text: "#111329",
      muted: "#535982",
      accent: "#4338ca",
      accentFg: "#f6f7fe",
      secondary: "#0e7490",
      cardShadow:
        "0 3px 10px -2px rgba(67, 56, 202, 0.14), 0 0 0 1px rgba(67, 56, 202, 0.06)",
    },
    dark: {
      canvas: "#090b12",
      surface: "#101421",
      subtle: "#161c2e",
      border: "#232c45",
      text: "#eef2ff",
      muted: "#7684a8",
      accent: "#22d3ee",
      accentFg: "#06131a",
      secondary: "#a78bfa",
    },
  },
  {
    id: "cyberpunk",
    name: "Cyberpunk",
    tagline: "Warm ash concrete, gunmetal edges & signal magenta",
    light: {
      canvas: "#e3e0d8",
      surface: "#f1efea",
      subtle: "#d7d3c9",
      border: "#b4afa3",
      text: "#121216",
      muted: "#565660",
      accent: "#c8035f",
      accentFg: "#f6f4f0",
      secondary: "#8f5504",
      cardShadow: "2px 2px 0 rgba(24, 24, 30, 0.18)",
    },
    dark: {
      canvas: "#0d0c12",
      surface: "#15141e",
      subtle: "#1d1b29",
      border: "#2d2940",
      text: "#f7f5eb",
      muted: "#8a8399",
      accent: "#facc15",
      accentFg: "#121017",
      secondary: "#f43f5e",
    },
  },
  {
    id: "nordic",
    name: "Nordic",
    tagline: "Frosted fjord blue-gray & muted slate minimalism",
    light: {
      canvas: "#dce4ee",
      surface: "#eaf0f6",
      subtle: "#cfd9e6",
      border: "#b5c4d6",
      text: "#172230",
      muted: "#495c73",
      accent: "#2c5885",
      accentFg: "#f1f5fa",
      secondary: "#237277",
      cardShadow: "0 1px 3px rgba(23, 34, 48, 0.08)",
    },
    dark: {
      canvas: "#1b2029",
      surface: "#222935",
      subtle: "#2a3240",
      border: "#354052",
      text: "#eceff4",
      muted: "#8494aa",
      accent: "#88c0d0",
      accentFg: "#141c24",
      secondary: "#4fd1c5",
    },
  },
  {
    id: "emerald",
    name: "Emerald",
    tagline: "Soft celadon jade backdrop & botanical mist cards",
    light: {
      canvas: "#dfece4",
      surface: "#eff6f1",
      subtle: "#d1e3d8",
      border: "#b6cebf",
      text: "#0f241b",
      muted: "#456657",
      accent: "#047857",
      accentFg: "#f4f9f5",
      secondary: "#0f766e",
      cardShadow: "0 3px 10px -2px rgba(15, 36, 27, 0.10)",
    },
    dark: {
      canvas: "#0c1512",
      surface: "#121f1a",
      subtle: "#182922",
      border: "#223930",
      text: "#ebf5ef",
      muted: "#769988",
      accent: "#34d399",
      accentFg: "#071912",
      secondary: "#2dd4bf",
    },
  },
];

type ThemeSubTab = "style" | "palette" | "typography" | "format";

interface ThemeSettingsPanelProps {
  settings: WorkspaceSettings;
  onUpdateSettings: (patch: Partial<WorkspaceSettings>) => void;
}

export const ThemeSettingsPanel: React.FC<ThemeSettingsPanelProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [subTab, setSubTab] = useState<ThemeSubTab>("style");

  const activeTheme =
    THEME_DESCRIPTORS.find((t) => t.id === settings.theme) ??
    THEME_DESCRIPTORS[0];

  const palettesById = useMemo(() => {
    const map = {} as Record<
      ThemeId,
      { name: string; light: StylePreviewPalette; dark: StylePreviewPalette }
    >;
    for (const d of THEME_DESCRIPTORS) {
      map[d.id] = { name: d.name, light: d.light, dark: d.dark };
    }
    return map;
  }, []);

  return (
    <div className="space-y-4">
      {/* Segmented Sub-Tabs for Appearance Settings */}
      <div
        className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl border"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
        }}
        role="tablist"
        aria-label="Appearance settings sections"
      >
        {(
          [
            { id: "style", label: "UI Style", icon: Sparkles },
            { id: "palette", label: "Theme", icon: Palette },
            { id: "typography", label: "Typography", icon: Type },
            { id: "format", label: "Clock & Format", icon: Clock },
          ] as Array<{
            id: ThemeSubTab;
            label: string;
            icon: React.ComponentType<{ className?: string }>;
          }>
        ).map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(item.id)}
              className="min-h-[44px] sm:min-h-[32px] px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? "var(--bg-surface)" : "transparent",
                color: active ? "var(--text-primary)" : "var(--text-muted)",
                boxShadow: active ? "0 1px 2px rgba(0, 0, 0, 0.06)" : undefined,
              }}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* ============================================================ */}
      {/* UI STYLE SUB-TAB                                             */}
      {/* ============================================================ */}
      {subTab === "style" && (
        <UiStyleSettingsPanel
          value={settings.uiStyle ?? "editorial"}
          colorMode={settings.colorMode}
          palettes={palettesById}
          onChange={(nextStyle) =>
            onUpdateSettings({
              uiStyle: nextStyle,
              theme: UI_STYLE_DEFAULT_THEME[nextStyle],
            })
          }
        />
      )}

      {/* ============================================================ */}
      {/* THEME SUB-TAB                                                */}
      {/* ============================================================ */}
      {subTab === "palette" && (
        <div className="space-y-4">
          {/* Header + Compact Light/Dark Segmented Toggle at Top Right */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold">Theme Palette</div>
              <div
                className="text-xs truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {activeTheme.name} ·{" "}
                {settings.colorMode === "dark" ? "Dark Mode" : "Light Mode"}
              </div>
            </div>

            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl border shrink-0"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
              role="group"
              aria-label="Color mode"
            >
              {(
                [
                  { id: "light", label: "Light", icon: Sun },
                  { id: "dark", label: "Dark", icon: Moon },
                ] as Array<{
                  id: ColorMode;
                  label: string;
                  icon: React.ComponentType<{ className?: string }>;
                }>
              ).map((mode) => {
                const Icon = mode.icon;
                const active = settings.colorMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ colorMode: mode.id })}
                    className="min-h-[40px] sm:min-h-[28px] px-3 sm:px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? "var(--bg-surface)"
                        : "transparent",
                      color: active
                        ? "var(--text-primary)"
                        : "var(--text-muted)",
                      boxShadow: active
                        ? "0 1px 2px rgba(0, 0, 0, 0.06)"
                        : undefined,
                    }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 12 Visual Mini-Mockup Theme Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {THEME_DESCRIPTORS.map((theme) => {
              const active = settings.theme === theme.id;
              const p =
                settings.colorMode === "dark" ? theme.dark : theme.light;
              return (
                <button
                  key={theme.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdateSettings({ theme: theme.id })}
                  className="group rounded-xl border p-3 text-left transition-transform cursor-pointer space-y-2.5"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  {/* Visual Mini UI Mockup Box */}
                  <div
                    data-style-preview="true"
                    className="overflow-hidden p-2 flex gap-2 h-[74px]"
                    style={{
                      backgroundColor: p.canvas,
                      border: `1px solid ${p.border}`,
                      borderRadius: 8,
                    }}
                    aria-hidden="true"
                  >
                    {/* Mini sidebar */}
                    <div
                      className="w-10 p-1.5 flex flex-col justify-between shrink-0"
                      style={{
                        backgroundColor: p.subtle,
                        border: `1px solid ${p.border}`,
                        borderRadius: 6,
                        boxShadow: p.cardShadow,
                      }}
                    >
                      <div className="space-y-1">
                        <div
                          className="h-1.5 w-full rounded-sm"
                          style={{ backgroundColor: p.accent }}
                        />
                        <div
                          className="h-1.5 w-4/5 rounded-sm opacity-65"
                          style={{ backgroundColor: p.muted }}
                        />
                        <div
                          className="h-1.5 w-3/4 rounded-sm opacity-50"
                          style={{ backgroundColor: p.muted }}
                        />
                      </div>
                      <div
                        className="h-1.5 w-3 rounded-sm"
                        style={{ backgroundColor: p.secondary }}
                      />
                    </div>

                    {/* Mini workspace surface */}
                    <div
                      className="flex-1 p-2 flex flex-col justify-between min-w-0"
                      style={{
                        backgroundColor: p.surface,
                        border: `1px solid ${p.border}`,
                        borderRadius: 6,
                        boxShadow: p.cardShadow,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div
                          className="h-2 w-16 rounded-sm"
                          style={{ backgroundColor: p.text }}
                        />
                        <div
                          className="h-3.5 px-1.5 rounded-sm flex items-center text-[8px] font-bold leading-none"
                          style={{
                            backgroundColor: p.accent,
                            color: p.accentFg,
                          }}
                        >
                          Focus
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: p.accent }}
                          />
                          <div
                            className="h-1.5 flex-1 rounded-sm opacity-75"
                            style={{ backgroundColor: p.text }}
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: p.secondary }}
                          />
                          <div
                            className="h-1.5 w-3/4 rounded-sm opacity-55"
                            style={{ backgroundColor: p.muted }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer: Title, Tagline & Accent Blocks */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="text-sm font-semibold"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {theme.name}
                        </span>
                        {theme.pairedStyle && (
                          <>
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
                              {theme.pairedStyle}
                            </span>
                          </>
                        )}
                        {active && (
                          <span
                            className="inline-flex items-center justify-center w-4 h-4 rounded-md shrink-0"
                            style={{
                              backgroundColor: "var(--accent)",
                              color: "var(--accent-fg)",
                            }}
                          >
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                      <div
                        className="text-[11px] mt-0.5 line-clamp-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {theme.tagline}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {[p.canvas, p.surface, p.accent, p.secondary].map(
                        (hex, idx) => (
                          <span
                            key={idx}
                            className="w-3.5 h-3.5 rounded-sm border"
                            style={{
                              backgroundColor: hex,
                              borderColor: "rgba(128, 128, 128, 0.28)",
                            }}
                          />
                        ),
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TYPOGRAPHY SUB-TAB                                           */}
      {/* ============================================================ */}
      {subTab === "typography" && (
        <TypographySettingsPanel
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          embedded
        />
      )}

      {/* ============================================================ */}
      {/* CLOCK & FORMAT SUB-TAB                                       */}
      {/* ============================================================ */}
      {subTab === "format" && (
        <div className="space-y-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold">Clock Display Format</div>
            <div
              className="text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              Applies across Timeline spine, Focus anchors, Events, and natural
              language previews.
            </div>
          </div>

          {/* Dedicated Preview Box inside Clock & Format sub-tab */}
          <div
            className="rounded-xl border p-3.5 space-y-2.5"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Time Preview ({settings.timeFormat === "24h" ? "24-Hour" : "12-Hour"})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                {
                  label: "Timeline Anchor",
                  t12: "08:30 AM",
                  t24: "08:30",
                },
                {
                  label: "Afternoon Block",
                  t12: "02:15 PM",
                  t24: "14:15",
                },
                {
                  label: "Evening Review",
                  t12: "09:45 PM",
                  t24: "21:45",
                },
              ].map((sample) => (
                <div
                  key={sample.label}
                  className="px-3 py-2 rounded-lg border flex sm:flex-col items-center sm:items-start justify-between gap-1"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {sample.label}
                  </span>
                  <span
                    className="text-sm font-mono font-semibold tabular-nums"
                    style={{ color: "var(--accent)" }}
                  >
                    {settings.timeFormat === "24h" ? sample.t24 : sample.t12}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Format Choice Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                {
                  id: "12h",
                  title: "12-Hour Clock",
                  sample: "8:30 AM · 2:15 PM",
                  desc: "Standard AM / PM meridiem labels",
                },
                {
                  id: "24h",
                  title: "24-Hour Clock",
                  sample: "08:30 · 14:15",
                  desc: "Compact zero-padded international time",
                },
              ] as const
            ).map((opt) => {
              const active = settings.timeFormat === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ timeFormat: opt.id })}
                  className="min-h-[60px] p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold">{opt.title}</span>
                      {active && (
                        <Check
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      )}
                    </div>
                    <div
                      className="text-[11px] mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {opt.desc}
                    </div>
                  </div>
                  <span
                    className="text-xs font-mono tabular-nums px-2 py-1 rounded-md border shrink-0"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: active
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    {opt.sample}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
