import React, { useMemo } from "react";

export type CompassMapBgId =
  | "theme"
  | "space"
  | "blueprint"
  | "celestial"
  | "topographic"
  | "dots"
  | "zen";

export interface CompassMapBgOption {
  id: CompassMapBgId;
  label: string;
  description: string;
  swatchBackground: string;
  swatchAccent: string;
  isDark?: boolean;
  /** CSS variable overrides scoped to the map container so the entire palette harmonizes. */
  vars: Record<string, string>;
}

export const MAP_BG_STORAGE_KEY = "kanso_compass_map_bg_v1";

export function loadMapBgId(): CompassMapBgId {
  try {
    const raw = window.localStorage.getItem(MAP_BG_STORAGE_KEY);
    if (
      raw === "theme" ||
      raw === "space" ||
      raw === "blueprint" ||
      raw === "celestial" ||
      raw === "topographic" ||
      raw === "dots" ||
      raw === "zen"
    ) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return "theme";
}

export function saveMapBgId(id: CompassMapBgId): void {
  try {
    window.localStorage.setItem(MAP_BG_STORAGE_KEY, id);
  } catch {
    // ignore storage errors
  }
}

export const MAP_BACKGROUND_OPTIONS: CompassMapBgOption[] = [
  {
    id: "theme",
    label: "Theme Canvas",
    description: "Matches your active Kanso theme",
    swatchBackground: "var(--bg-canvas)",
    swatchAccent: "var(--accent)",
    vars: {
      "--map-bg": "var(--bg-canvas)",
      "--map-surface": "var(--bg-surface)",
      "--map-surface-hover": "var(--bg-surface-hover)",
      "--map-border": "var(--border-subtle)",
      "--map-border-strong": "var(--border-strong)",
      "--map-text-primary": "var(--text-primary)",
      "--map-text-secondary": "var(--text-secondary)",
      "--map-text-muted": "var(--text-muted)",
      "--map-accent": "var(--accent)",
      "--map-accent-fg": "var(--accent-fg)",
      "--map-accent-soft": "var(--accent-soft)",
      "--map-evergreen": "var(--evergreen)",
      "--map-evergreen-soft": "rgba(15, 118, 110, 0.14)",
      "--map-spine": "var(--spine-line)",
      "--map-halo": "var(--bg-canvas)",
    },
  },
  {
    id: "space",
    label: "Deep Space",
    description: "Midnight starfield & nebula",
    swatchBackground:
      "radial-gradient(circle at 30% 30%, #24305c 0%, #0d1226 55%, #060912 100%)",
    swatchAccent: "#f5be6b",
    isDark: true,
    vars: {
      "--map-bg": "#070b16",
      "--map-surface": "#10172b",
      "--map-surface-hover": "#18223f",
      "--map-border": "#263356",
      "--map-border-strong": "#425587",
      "--map-text-primary": "#eef2ff",
      "--map-text-secondary": "#b7c4e4",
      "--map-text-muted": "#7d8fb8",
      "--map-accent": "#f5be6b",
      "--map-accent-fg": "#0b1020",
      "--map-accent-soft": "rgba(245, 190, 107, 0.17)",
      "--map-evergreen": "#5eead4",
      "--map-evergreen-soft": "rgba(94, 234, 212, 0.15)",
      "--map-spine": "#32426e",
      "--map-halo": "#0b1020",
    },
  },
  {
    id: "blueprint",
    label: "Blueprint Grid",
    description: "Architectural drafting blue",
    swatchBackground:
      "linear-gradient(rgba(147,197,253,0.22) 1px, transparent 1px) 0 0/8px 8px, linear-gradient(90deg, rgba(147,197,253,0.22) 1px, transparent 1px) 0 0/8px 8px, #0d2342",
    swatchAccent: "#fbbf24",
    isDark: true,
    vars: {
      "--map-bg": "#0d2342",
      "--map-surface": "#122d54",
      "--map-surface-hover": "#1a3c6e",
      "--map-border": "#2c548a",
      "--map-border-strong": "#5a88c4",
      "--map-text-primary": "#f0f7ff",
      "--map-text-secondary": "#bcd5f4",
      "--map-text-muted": "#82a8d8",
      "--map-accent": "#fbbf24",
      "--map-accent-fg": "#0d2342",
      "--map-accent-soft": "rgba(251, 191, 36, 0.16)",
      "--map-evergreen": "#67e8f9",
      "--map-evergreen-soft": "rgba(103, 232, 249, 0.14)",
      "--map-spine": "#3968a6",
      "--map-halo": "#0d2342",
    },
  },
  {
    id: "celestial",
    label: "Celestial Chart",
    description: "Vintage sea-chart rhumblines",
    swatchBackground:
      "radial-gradient(circle at 50% 50%, #f5ead2 0%, #e4d3b0 100%)",
    swatchAccent: "#9c3d10",
    vars: {
      "--map-bg": "#efe3c9",
      "--map-surface": "#f7efe0",
      "--map-surface-hover": "#e5d5b4",
      "--map-border": "#c9b38c",
      "--map-border-strong": "#9e855c",
      "--map-text-primary": "#261a10",
      "--map-text-secondary": "#54402c",
      "--map-text-muted": "#755f45",
      "--map-accent": "#9c3d10",
      "--map-accent-fg": "#faf4e8",
      "--map-accent-soft": "rgba(156, 61, 16, 0.13)",
      "--map-evergreen": "#1b695e",
      "--map-evergreen-soft": "rgba(27, 105, 94, 0.14)",
      "--map-spine": "#bba37c",
      "--map-halo": "#efe3c9",
    },
  },
  {
    id: "topographic",
    label: "Topographic",
    description: "Calm elevation contour waves",
    swatchBackground:
      "radial-gradient(circle at 25% 75%, #dce5d8 0%, #edf1ea 60%, #e1e8dd 100%)",
    swatchAccent: "#a44b24",
    vars: {
      "--map-bg": "#e7ece3",
      "--map-surface": "#f2f5ef",
      "--map-surface-hover": "#dae3d4",
      "--map-border": "#c2cdba",
      "--map-border-strong": "#8f9e86",
      "--map-text-primary": "#1a2820",
      "--map-text-secondary": "#3e5245",
      "--map-text-muted": "#5c7063",
      "--map-accent": "#a44b24",
      "--map-accent-fg": "#f7f5f0",
      "--map-accent-soft": "rgba(164, 75, 36, 0.13)",
      "--map-evergreen": "#1e6e58",
      "--map-evergreen-soft": "rgba(30, 110, 88, 0.14)",
      "--map-spine": "#b1bfa8",
      "--map-halo": "#e7ece3",
    },
  },
  {
    id: "dots",
    label: "Dot Matrix",
    description: "Minimalist stationery dots",
    swatchBackground:
      "radial-gradient(var(--border-strong) 1px, transparent 1px) 0 0/7px 7px, var(--bg-canvas)",
    swatchAccent: "var(--accent)",
    vars: {
      "--map-bg": "var(--bg-canvas)",
      "--map-surface": "var(--bg-surface)",
      "--map-surface-hover": "var(--bg-surface-hover)",
      "--map-border": "var(--border-subtle)",
      "--map-border-strong": "var(--border-strong)",
      "--map-text-primary": "var(--text-primary)",
      "--map-text-secondary": "var(--text-secondary)",
      "--map-text-muted": "var(--text-muted)",
      "--map-accent": "var(--accent)",
      "--map-accent-fg": "var(--accent-fg)",
      "--map-accent-soft": "var(--accent-soft)",
      "--map-evergreen": "var(--evergreen)",
      "--map-evergreen-soft": "rgba(15, 118, 110, 0.14)",
      "--map-spine": "var(--spine-line)",
      "--map-halo": "var(--bg-canvas)",
    },
  },
  {
    id: "zen",
    label: "Zen Ripples",
    description: "Raked garden wave circles",
    swatchBackground:
      "repeating-radial-gradient(circle at 20% 80%, transparent 0 5px, rgba(130,115,95,0.2) 5px 6px), var(--bg-canvas)",
    swatchAccent: "var(--accent)",
    vars: {
      "--map-bg": "var(--bg-canvas)",
      "--map-surface": "var(--bg-surface)",
      "--map-surface-hover": "var(--bg-surface-hover)",
      "--map-border": "var(--border-subtle)",
      "--map-border-strong": "var(--border-strong)",
      "--map-text-primary": "var(--text-primary)",
      "--map-text-secondary": "var(--text-secondary)",
      "--map-text-muted": "var(--text-muted)",
      "--map-accent": "var(--accent)",
      "--map-accent-fg": "var(--accent-fg)",
      "--map-accent-soft": "var(--accent-soft)",
      "--map-evergreen": "var(--evergreen)",
      "--map-evergreen-soft": "rgba(15, 118, 110, 0.14)",
      "--map-spine": "var(--spine-line)",
      "--map-halo": "var(--bg-canvas)",
    },
  },
];

// Deterministic PRNG so starfield positions never jitter across renders
function createSeededRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface StarDot {
  cx: number;
  cy: number;
  r: number;
  opacity: number;
  tint: string;
  sparkle: boolean;
}

export const CompassMapBackgroundLayer: React.FC<{ bgId: CompassMapBgId }> =
  React.memo(({ bgId }) => {
    const stars = useMemo<StarDot[]>(() => {
      if (bgId !== "space") return [];
      const rng = createSeededRng(42079);
      const list: StarDot[] = [];
      const tints = ["#eef2ff", "#dbeafe", "#fef3c7", "#c7d2fe", "#99f6e4"];
      for (let i = 0; i < 165; i++) {
        const tier = rng();
        const r = tier > 0.94 ? 1.75 : tier > 0.72 ? 1.15 : 0.7;
        const opacity =
          tier > 0.94
            ? 0.78 + rng() * 0.2
            : tier > 0.72
              ? 0.42 + rng() * 0.3
              : 0.2 + rng() * 0.28;
        list.push({
          cx: rng() * 1440,
          cy: rng() * 900,
          r,
          opacity,
          tint: tints[Math.floor(rng() * tints.length)],
          sparkle: tier > 0.965,
        });
      }
      return list;
    }, [bgId]);

    if (bgId === "theme") return null;

    if (bgId === "space") {
      return (
        <div
          className="absolute inset-0 pointer-events-none overflow-hidden"
          aria-hidden="true"
          style={{
            background:
              "radial-gradient(ellipse 60% 48% at 18% 22%, rgba(56, 78, 160, 0.22) 0%, transparent 70%), radial-gradient(ellipse 52% 45% at 84% 76%, rgba(88, 52, 132, 0.2) 0%, transparent 68%), radial-gradient(ellipse 40% 35% at 72% 18%, rgba(20, 120, 128, 0.14) 0%, transparent 72%), #070b16",
          }}
        >
          <svg
            viewBox="0 0 1440 900"
            preserveAspectRatio="xMidYMid slice"
            className="w-full h-full block"
          >
            {/* Subtle Milky Way faint diagonal dust veil */}
            <path
              d="M -80 780 Q 420 500 720 420 T 1520 110"
              fill="none"
              stroke="#6c82c9"
              strokeWidth={170}
              strokeLinecap="round"
              opacity={0.045}
            />
            <path
              d="M -80 780 Q 420 500 720 420 T 1520 110"
              fill="none"
              stroke="#b7c6ff"
              strokeWidth={55}
              strokeLinecap="round"
              opacity={0.03}
            />
            {/* Faint distant constellation lines */}
            <g stroke="#7c93d4" strokeWidth={0.75} opacity={0.16} fill="none">
              <polyline points="118,162 178,128 242,158 292,114" />
              <polyline points="1160,210 1235,175 1295,222 1260,295" />
              <polyline points="180,715 248,682 315,728 380,690" />
            </g>
            {/* Pinpoint stars */}
            {stars.map((s, idx) =>
              s.sparkle ? (
                <g
                  key={idx}
                  transform={`translate(${s.cx.toFixed(1)}, ${s.cy.toFixed(1)})`}
                  opacity={s.opacity}
                >
                  <path
                    d="M 0 -5.5 L 1.1 -1.1 L 5.5 0 L 1.1 1.1 L 0 5.5 L -1.1 1.1 L -5.5 0 L -1.1 -1.1 Z"
                    fill={s.tint}
                  />
                </g>
              ) : (
                <circle
                  key={idx}
                  cx={s.cx.toFixed(1)}
                  cy={s.cy.toFixed(1)}
                  r={s.r}
                  fill={s.tint}
                  opacity={s.opacity}
                />
              ),
            )}
          </svg>
        </div>
      );
    }

    if (bgId === "blueprint") {
      return (
        <div
          className="absolute inset-0 pointer-events-none overflow-hidden"
          aria-hidden="true"
          style={{
            backgroundColor: "#0d2342",
            backgroundImage:
              "linear-gradient(rgba(147, 197, 253, 0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(147, 197, 253, 0.14) 1px, transparent 1px), linear-gradient(rgba(147, 197, 253, 0.065) 1px, transparent 1px), linear-gradient(90deg, rgba(147, 197, 253, 0.065) 1px, transparent 1px)",
            backgroundSize: "120px 120px, 120px 120px, 24px 24px, 24px 24px",
            backgroundPosition: "center center",
          }}
        >
          {/* Architectural sheet inner frame & corner registration ticks */}
          <div
            className="absolute inset-3 border"
            style={{ borderColor: "rgba(147, 197, 253, 0.18)" }}
          />
          <svg
            viewBox="0 0 1440 900"
            preserveAspectRatio="none"
            className="w-full h-full block opacity-25"
          >
            <g stroke="#93c5fd" strokeWidth={0.9} fill="none">
              <line x1="0" y1="450" x2="40" y2="450" />
              <line x1="1400" y1="450" x2="1440" y2="450" />
              <line x1="720" y1="0" x2="720" y2="32" />
              <line x1="720" y1="868" x2="720" y2="900" />
            </g>
          </svg>
        </div>
      );
    }

    if (bgId === "celestial") {
      const rays = Array.from({ length: 16 }, (_, i) => i * 22.5);
      return (
        <div
          className="absolute inset-0 pointer-events-none overflow-hidden"
          aria-hidden="true"
          style={{
            background:
              "radial-gradient(circle at 50% 50%, #f5ebda 0%, #ede0c4 62%, #ddcaa6 100%)",
          }}
        >
          <svg
            viewBox="0 0 1440 900"
            preserveAspectRatio="xMidYMid slice"
            className="w-full h-full block"
          >
            {/* Fine antique latitude / longitude graticule */}
            <g stroke="#8c7149" strokeWidth={0.65} opacity={0.18} fill="none">
              <path d="M 0 210 Q 720 145 1440 210" />
              <path d="M 0 450 L 1440 450" />
              <path d="M 0 690 Q 720 755 1440 690" />
              <path d="M 280 0 Q 340 450 280 900" />
              <path d="M 720 0 L 720 900" />
              <path d="M 1160 0 Q 1100 450 1160 900" />
            </g>
            {/* Offset navigator compass roses with rhumb lines */}
            {[
              { cx: 195, cy: 235 },
              { cx: 1255, cy: 675 },
            ].map((rose, rIdx) => (
              <g key={rIdx} transform={`translate(${rose.cx}, ${rose.cy})`}>
                <circle
                  cx={0}
                  cy={0}
                  r={46}
                  fill="none"
                  stroke="#8c7149"
                  strokeWidth={0.8}
                  opacity={0.22}
                />
                <circle
                  cx={0}
                  cy={0}
                  r={38}
                  fill="none"
                  stroke="#8c7149"
                  strokeWidth={0.5}
                  strokeDasharray="2 3"
                  opacity={0.22}
                />
                {rays.map((deg) => {
                  const rad = (deg * Math.PI) / 180;
                  const len = deg % 45 === 0 ? 1500 : 950;
                  return (
                    <line
                      key={deg}
                      x1={Math.cos(rad) * 8}
                      y1={Math.sin(rad) * 8}
                      x2={Math.cos(rad) * len}
                      y2={Math.sin(rad) * len}
                      stroke="#7a5e39"
                      strokeWidth={deg % 90 === 0 ? 0.75 : 0.45}
                      opacity={deg % 90 === 0 ? 0.16 : 0.1}
                    />
                  );
                })}
                <path
                  d="M 0 -22 L 4 -4 L 22 0 L 4 4 L 0 22 L -4 4 L -22 0 L -4 -4 Z"
                  fill="#9c3d10"
                  opacity={0.14}
                />
              </g>
            ))}
          </svg>
        </div>
      );
    }

    if (bgId === "topographic") {
      return (
        <div
          className="absolute inset-0 pointer-events-none overflow-hidden"
          aria-hidden="true"
          style={{
            background:
              "radial-gradient(circle at 60% 40%, #eef2eb 0%, #e4ebe0 65%, #d9e2d4 100%)",
          }}
        >
          <svg
            viewBox="0 0 1440 900"
            preserveAspectRatio="xMidYMid slice"
            className="w-full h-full block"
          >
            <g fill="none" stroke="#536b58" strokeWidth={0.95} opacity={0.19}>
              {/* Upper-left ridge contours */}
              <path d="M -80 260 C 90 210, 175 110, 240 -30" />
              <path d="M -80 315 C 125 250, 225 140, 315 -30" />
              <path d="M -80 375 C 165 295, 285 170, 395 -30" />
              <path d="M -80 440 C 215 350, 345 205, 480 -30" />
              {/* Lower-right valley contours */}
              <path d="M 1520 560 C 1320 585, 1185 690, 1085 930" />
              <path d="M 1520 495 C 1280 535, 1125 655, 1005 930" />
              <path d="M 1520 430 C 1240 480, 1065 615, 920 930" />
              <path d="M 1520 365 C 1190 420, 1005 570, 835 930" />
              {/* Subtle organic center loops */}
              <path d="M 140 730 C 250 650, 410 660, 470 760 C 520 845, 360 925, 210 890 C 95 860, 65 785, 140 730 Z" />
              <path d="M 210 752 C 285 700, 385 708, 420 770 C 450 822, 345 872, 245 848 C 175 830, 158 788, 210 752 Z" />
              <path d="M 1030 140 C 1140 60, 1290 70, 1340 165 C 1390 250, 1265 320, 1125 280 C 1015 248, 965 188, 1030 140 Z" />
              <path d="M 1095 162 C 1165 112, 1260 120, 1290 175 C 1320 225, 1240 270, 1150 245 C 1080 225, 1052 192, 1095 162 Z" />
            </g>
          </svg>
        </div>
      );
    }

    if (bgId === "dots") {
      return (
        <div
          className="absolute inset-0 pointer-events-none overflow-hidden"
          aria-hidden="true"
          style={{
            backgroundColor: "var(--bg-canvas)",
            backgroundImage:
              "radial-gradient(circle, var(--border-strong) 1.05px, transparent 1.05px)",
            backgroundSize: "24px 24px",
            backgroundPosition: "center center",
            opacity: 0.55,
          }}
        />
      );
    }

    // Zen ripples (karesansui raked garden wave arcs)
    const sandRingsA = Array.from({ length: 14 }, (_, i) => 60 + i * 26);
    const sandRingsB = Array.from({ length: 12 }, (_, i) => 48 + i * 26);
    return (
      <div
        className="absolute inset-0 pointer-events-none overflow-hidden"
        aria-hidden="true"
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block"
        >
          <g fill="none" stroke="var(--spine-line)" strokeWidth={1.1} opacity={0.34}>
            {sandRingsA.map((r) => (
              <circle key={`a-${r}`} cx={170} cy={760} r={r} />
            ))}
            {sandRingsB.map((r) => (
              <circle key={`b-${r}`} cx={1290} cy={145} r={r} />
            ))}
            <circle cx={170} cy={760} r={22} fill="var(--border-strong)" stroke="none" opacity={0.28} />
            <circle cx={1290} cy={145} r={16} fill="var(--border-strong)" stroke="none" opacity={0.24} />
          </g>
        </svg>
      </div>
    );
  });

CompassMapBackgroundLayer.displayName = "CompassMapBackgroundLayer";
