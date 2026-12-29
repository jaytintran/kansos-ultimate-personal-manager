import React from "react";
import { Check } from "lucide-react";
import type { UiStyleId } from "../../types";

export interface UiStyleDescriptor {
  id: UiStyleId;
  name: string;
  origin: string;
  tagline: string;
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
    tagline: "Multi-bloom aurora backdrop, liquid blur panes & specular edges",
  },
  {
    id: "pixel",
    name: "Pixel UI",
    origin: "Google M3 Expressive",
    tagline: "Borderless tonal washes, full-pill controls & shape-morph press",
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
  onChange: (next: UiStyleId) => void;
}

const renderStyleMockup = (id: UiStyleId) => {
  const surface = "var(--bg-surface)";
  const subtle = "var(--bg-surface-subtle)";
  const border = "var(--border-subtle)";
  const strong = "var(--border-strong)";
  const accent = "var(--accent)";
  const text = "var(--text-primary)";

  if (id === "swiss") {
    return (
      <div
        data-style-preview="true"
        className="h-24 rounded-[3px] border overflow-hidden flex"
        style={{ backgroundColor: "var(--bg-canvas)", borderColor: strong }}
      >
        <div
          className="w-11 h-full border-r p-1.5 flex flex-col gap-1.5"
          style={{ borderColor: strong, backgroundColor: "var(--bg-sidebar)" }}
        >
          <div
            className="h-2.5 w-full pl-1 flex items-center"
            style={{
              backgroundColor: "color-mix(in srgb, var(--text-primary) 7%, transparent)",
              boxShadow: `inset 2px 0 0 ${accent}`,
            }}
          >
            <div className="h-1 w-5" style={{ backgroundColor: text, opacity: 0.85 }} />
          </div>
          <div className="h-1.5 w-4/5 ml-1" style={{ backgroundColor: subtle }} />
          <div className="h-1.5 w-3/5 ml-1" style={{ backgroundColor: subtle }} />
        </div>
        <div className="flex-1 p-2 flex flex-col gap-1.5">
          <div className="flex items-center gap-2 border-b pb-1" style={{ borderColor: strong }}>
            <span
              className="text-[8px] font-semibold pb-0.5 tracking-tight"
              style={{ color: text, borderBottom: `2px solid ${accent}` }}
            >
              Today
            </span>
            <span className="text-[8px] pb-0.5" style={{ color: "var(--text-muted)" }}>
              Queue
            </span>
            <div
              className="ml-auto h-3 px-1.5 rounded-[2px] text-[7px] font-semibold flex items-center"
              style={{ backgroundColor: accent, color: "var(--accent-fg)" }}
            >
              + New
            </div>
          </div>
          <div className="flex-1 grid grid-cols-2 gap-1.5">
            <div className="border rounded-[2px] p-1.5 flex flex-col gap-1" style={{ backgroundColor: surface, borderColor: strong }}>
              <div className="h-1.5 w-8" style={{ backgroundColor: text, opacity: 0.7 }} />
              <div className="h-1 w-full" style={{ backgroundColor: subtle }} />
            </div>
            <div className="border rounded-[2px] p-1.5 flex flex-col gap-1" style={{ backgroundColor: surface, borderColor: strong }}>
              <div className="h-1.5 w-6" style={{ backgroundColor: accent, opacity: 0.85 }} />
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
        className="h-24 rounded-[6px] border-2 overflow-hidden flex p-2 gap-2"
        style={{
          backgroundColor: "var(--bg-canvas)",
          backgroundImage: `radial-gradient(color-mix(in srgb, ${text} 16%, transparent) 1px, transparent 1px)`,
          backgroundSize: "10px 10px",
          borderColor: text,
          boxShadow: `4px 4px 0 ${text}`,
        }}
      >
        <div className="w-10 h-full flex flex-col gap-1.5">
          <div
            className="h-4 w-full rounded-[4px] border-2 flex items-center justify-center text-[7px] font-black"
            style={{
              backgroundColor: accent,
              borderColor: text,
              color: "var(--accent-fg)",
              boxShadow: `2px 2px 0 ${text}`,
            }}
          >
            NOW
          </div>
          <div
            className="h-3 w-full rounded-[4px] border-2"
            style={{ backgroundColor: surface, borderColor: text }}
          />
          <div
            className="h-3 w-full rounded-[4px] border-2"
            style={{ backgroundColor: surface, borderColor: text }}
          />
        </div>
        <div className="flex-1 flex flex-col gap-1.5">
          <div
            className="flex-1 rounded-[5px] border-2 p-2 flex flex-col justify-between"
            style={{
              backgroundColor: surface,
              borderColor: text,
              boxShadow: `3px 3px 0 ${text}`,
            }}
          >
            <div className="h-2 w-12 rounded-[2px]" style={{ backgroundColor: text }} />
            <div className="flex items-center justify-between">
              <div className="h-1.5 w-8 rounded-[2px]" style={{ backgroundColor: subtle }} />
              <div
                className="h-4 px-1.5 rounded-[3px] border-2 text-[7px] font-black flex items-center"
                style={{
                  backgroundColor: accent,
                  borderColor: text,
                  color: "var(--accent-fg)",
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
        className="h-24 rounded-2xl border overflow-hidden flex p-2 gap-2"
        style={{
          backgroundImage: `radial-gradient(ellipse 70% 60% at 15% 15%, color-mix(in srgb, ${accent} 48%, transparent), transparent 65%), radial-gradient(ellipse 65% 65% at 88% 20%, rgba(56, 189, 248, 0.36), transparent 62%), radial-gradient(ellipse 70% 60% at 75% 90%, rgba(168, 85, 247, 0.32), transparent 65%)`,
          backgroundColor: "var(--bg-canvas)",
          borderColor: "rgba(255, 255, 255, 0.45)",
        }}
      >
        <div
          className="w-10 h-full rounded-xl border p-1.5 flex flex-col gap-1.5"
          style={{
            backgroundColor: "color-mix(in srgb, var(--bg-surface) 58%, transparent)",
            borderColor: "rgba(255, 255, 255, 0.55)",
            backdropFilter: "blur(10px)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.65)",
          }}
        >
          <div className="h-2.5 w-full rounded-full" style={{ backgroundColor: accent, opacity: 0.9 }} />
          <div className="h-1.5 w-4/5 rounded-full" style={{ backgroundColor: text, opacity: 0.25 }} />
          <div className="h-1.5 w-full rounded-full" style={{ backgroundColor: text, opacity: 0.18 }} />
        </div>
        <div className="flex-1 flex flex-col gap-1.5">
          <div
            className="flex-1 rounded-2xl border p-2 flex flex-col justify-between"
            style={{
              backgroundColor: "color-mix(in srgb, var(--bg-surface) 56%, transparent)",
              borderColor: "rgba(255, 255, 255, 0.55)",
              backdropFilter: "blur(12px)",
              boxShadow: "0 6px 18px -6px rgba(15,23,42,0.22), inset 0 1px 0 rgba(255,255,255,0.7)",
            }}
          >
            <div className="h-1.5 w-12 rounded-full" style={{ backgroundColor: text, opacity: 0.5 }} />
            <div
              className="h-4 px-2 rounded-full self-end flex items-center text-[7px] font-semibold"
              style={{
                backgroundColor: accent,
                color: "var(--accent-fg)",
                boxShadow: "0 4px 12px -4px color-mix(in srgb, var(--accent) 65%, transparent), inset 0 1px 0 rgba(255,255,255,0.35)",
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
        className="h-24 rounded-[24px] overflow-hidden flex p-2 gap-2"
        style={{ backgroundColor: `color-mix(in srgb, ${accent} 12%, var(--bg-canvas))` }}
      >
        <div className="w-11 h-full flex flex-col gap-1.5">
          <div
            className="h-4 w-full rounded-full px-1.5 flex items-center"
            style={{ backgroundColor: `color-mix(in srgb, ${accent} 24%, var(--bg-surface))` }}
          >
            <div className="h-1.5 w-5 rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <div className="h-2.5 w-4/5 rounded-full" style={{ backgroundColor: surface }} />
          <div className="h-2.5 w-full rounded-full" style={{ backgroundColor: surface }} />
        </div>
        <div className="flex-1 flex flex-col gap-1.5">
          <div
            className="h-4.5 w-full rounded-full px-2 flex items-center gap-1"
            style={{ backgroundColor: surface }}
          >
            <div className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accent }} />
            <div className="h-1.5 w-10 rounded-full" style={{ backgroundColor: text, opacity: 0.3 }} />
          </div>
          <div
            className="flex-1 rounded-[18px] p-2 flex items-end justify-between"
            style={{ backgroundColor: surface }}
          >
            <div className="h-1.5 w-8 rounded-full" style={{ backgroundColor: subtle }} />
            <div
              className="h-4.5 px-2.5 rounded-full text-[7px] font-semibold flex items-center"
              style={{ backgroundColor: accent, color: "var(--accent-fg)" }}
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
        className="h-24 border-2 overflow-hidden flex p-2 gap-2"
        style={{
          backgroundColor: "var(--bg-canvas)",
          backgroundImage: `radial-gradient(color-mix(in srgb, ${accent} 38%, transparent) 1.5px, transparent 1.5px), radial-gradient(rgba(236, 72, 153, 0.34) 1.5px, transparent 1.5px)`,
          backgroundSize: "14px 14px",
          backgroundPosition: "0 0, 7px 7px",
          borderColor: text,
          borderRadius: "20px 6px 22px 8px",
          boxShadow: `4px 4px 0 ${accent}, 6px 6px 0 ${text}`,
        }}
      >
        <div
          className="flex-1 border-2 p-2 flex flex-col justify-between"
          style={{
            backgroundColor: surface,
            borderColor: text,
            borderRadius: "14px 4px 16px 6px",
            transform: "rotate(-1.8deg)",
            boxShadow: `3px 3px 0 ${accent}`,
          }}
        >
          <div className="flex items-center justify-between">
            <span
              className="text-[7px] font-black px-1.5 py-0.5 border"
              style={{
                backgroundColor: "rgba(236, 72, 153, 0.2)",
                borderColor: text,
                borderRadius: "6px 2px 6px 2px",
                color: text,
              }}
            >
              VIBE!
            </span>
            <div className="h-2 w-2 rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <div
            className="h-4.5 px-2 border-2 self-end text-[7px] font-black flex items-center"
            style={{
              backgroundColor: accent,
              borderColor: text,
              color: "var(--accent-fg)",
              borderRadius: "10px 3px 10px 3px",
              transform: "rotate(2.6deg)",
              boxShadow: `2px 2px 0 ${text}`,
            }}
          >
            YEP →
          </div>
        </div>
      </div>
    );
  }

  if (id === "terminal") {
    return (
      <div
        data-style-preview="true"
        className="h-24 rounded-none border overflow-hidden flex p-2 gap-1.5 font-mono"
        style={{
          backgroundColor: "var(--bg-canvas)",
          backgroundImage: `linear-gradient(to right, color-mix(in srgb, ${accent} 22%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, ${accent} 22%, transparent) 1px, transparent 1px), linear-gradient(to right, color-mix(in srgb, ${border} 55%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, ${border} 55%, transparent) 1px, transparent 1px)`,
          backgroundSize: "36px 36px, 36px 36px, 9px 9px, 9px 9px",
          borderColor: accent,
        }}
      >
        <div
          className="flex-1 border p-2 flex flex-col justify-between"
          style={{
            backgroundColor: "color-mix(in srgb, var(--bg-surface) 92%, transparent)",
            borderColor: `color-mix(in srgb, ${accent} 45%, ${strong})`,
            boxShadow: `inset 0 2px 0 ${accent}`,
          }}
        >
          <div className="text-[8px] font-bold tracking-widest" style={{ color: accent }}>
            &gt;_ WORKSPACE.CAD
          </div>
          <div className="flex items-center justify-between gap-1">
            <div className="h-1.5 w-12" style={{ backgroundColor: text, opacity: 0.45 }} />
            <div
              className="h-3.5 px-1.5 border text-[6px] font-bold flex items-center tracking-wider"
              style={{ borderColor: accent, color: accent }}
            >
              [EXEC]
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
        className="h-24 rounded-[20px] overflow-hidden grid grid-cols-3 grid-rows-2 gap-1.5 p-2"
        style={{ backgroundColor: `color-mix(in srgb, ${text} 4%, var(--bg-canvas))` }}
      >
        <div
          className="col-span-2 row-span-2 rounded-[14px] p-2 flex flex-col justify-between"
          style={{
            backgroundColor: surface,
            boxShadow: "0 8px 18px -8px rgba(15,23,42,0.16), 0 1px 3px rgba(15,23,42,0.06)",
          }}
        >
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4 rounded-full" style={{ backgroundColor: accent }} />
            <div className="h-1.5 w-10 rounded-full" style={{ backgroundColor: text, opacity: 0.65 }} />
          </div>
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full" style={{ backgroundColor: subtle }} />
            <div className="h-1.5 w-3/5 rounded-full" style={{ backgroundColor: subtle }} />
          </div>
        </div>
        <div
          className="rounded-[12px]"
          style={{
            backgroundColor: surface,
            boxShadow: "0 6px 14px -6px rgba(15,23,42,0.14)",
          }}
        />
        <div
          className="rounded-[12px] flex items-center justify-center text-[8px] font-bold"
          style={{
            backgroundColor: accent,
            color: "var(--accent-fg)",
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
      className="h-24 rounded-xl border overflow-hidden flex p-2 gap-1.5"
      style={{
        backgroundColor: "var(--bg-canvas)",
        borderColor: border,
        boxShadow: "0 2px 8px -2px rgba(0,0,0,0.08)",
      }}
    >
      <div
        className="w-10 h-full rounded-lg border p-1.5 flex flex-col gap-1"
        style={{ backgroundColor: "var(--bg-sidebar)", borderColor: border }}
      >
        <div className="h-2 w-full rounded" style={{ backgroundColor: accent, opacity: 0.85 }} />
        <div className="h-1.5 w-4/5 rounded" style={{ backgroundColor: subtle }} />
        <div className="h-1.5 w-full rounded" style={{ backgroundColor: subtle }} />
      </div>
      <div
        className="flex-1 rounded-lg border p-2 flex flex-col justify-between"
        style={{ backgroundColor: surface, borderColor: border }}
      >
        <div className="h-2 w-12 rounded" style={{ backgroundColor: text, opacity: 0.6 }} />
        <div className="space-y-1">
          <div className="h-1.5 w-full rounded" style={{ backgroundColor: subtle }} />
          <div className="h-1.5 w-3/4 rounded" style={{ backgroundColor: subtle }} />
        </div>
      </div>
    </div>
  );
};

export const UiStyleSettingsPanel: React.FC<UiStyleSettingsPanelProps> = ({
  value,
  onChange,
}) => {
  const activeMeta =
    UI_STYLE_DESCRIPTORS.find((d) => d.id === value) ?? UI_STYLE_DESCRIPTORS[0];

  return (
    <div className="space-y-4">
      <div className="min-w-0">
        <div className="text-sm font-semibold">App UI Style</div>
        <div className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
          {activeMeta.name} · Transforms cards, buttons, sidebars, modals,
          tabs &amp; canvas atmosphere across every view. Pairs with any theme.
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {UI_STYLE_DESCRIPTORS.map((style) => {
          const active = value === style.id;
          return (
            <button
              key={style.id}
              type="button"
              onClick={() => onChange(style.id)}
              aria-pressed={active}
              className="group rounded-xl border p-3 text-left transition-all cursor-pointer space-y-2.5"
              style={{
                backgroundColor: active
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
              }}
            >
              {renderStyleMockup(style.id)}

              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold">{style.name}</span>
                    <span
                      className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {style.origin}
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
