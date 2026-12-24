export interface ColorSwatchGroup {
  id: string;
  label: string;
  swatches: { hex: string; name: string }[];
}

export const COLOR_SWATCH_GROUPS: ColorSwatchGroup[] = [
  {
    id: 'warm',
    label: 'Warm',
    swatches: [
      { hex: '#dc2626', name: 'Crimson' },
      { hex: '#e11d48', name: 'Rose Red' },
      { hex: '#ea580c', name: 'Tangerine' },
      { hex: '#b45309', name: 'Amber' },
      { hex: '#ca8a04', name: 'Ochre' },
    ],
  },
  {
    id: 'nature',
    label: 'Nature',
    swatches: [
      { hex: '#65a30d', name: 'Moss' },
      { hex: '#16a34a', name: 'Green' },
      { hex: '#059669', name: 'Emerald' },
      { hex: '#047857', name: 'Forest' },
      { hex: '#0f766e', name: 'Teal' },
    ],
  },
  {
    id: 'ocean',
    label: 'Ocean',
    swatches: [
      { hex: '#0891b2', name: 'Cyan' },
      { hex: '#0284c7', name: 'Sky' },
      { hex: '#2563eb', name: 'Cobalt' },
      { hex: '#4f46e5', name: 'Indigo' },
      { hex: '#1d4ed8', name: 'Royal' },
    ],
  },
  {
    id: 'plum',
    label: 'Berry & Plum',
    swatches: [
      { hex: '#7c3aed', name: 'Violet' },
      { hex: '#9333ea', name: 'Purple' },
      { hex: '#c026d3', name: 'Orchid' },
      { hex: '#be185d', name: 'Magenta' },
      { hex: '#db2777', name: 'Berry' },
    ],
  },
  {
    id: 'neutral',
    label: 'Neutral',
    swatches: [
      { hex: '#78716c', name: 'Stone' },
      { hex: '#57534e', name: 'Warm Slate' },
      { hex: '#334155', name: 'Slate' },
      { hex: '#18181b', name: 'Ink' },
    ],
  },
];

export const UNIFIED_COLOR_SWATCHES: string[] = COLOR_SWATCH_GROUPS.flatMap((group) =>
  group.swatches.map((s) => s.hex),
);

export function isValidHexColor(value: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim());
}

export function normalizeHexColor(value: string, fallback = '#b45309'): string {
  const trimmed = value.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{6}$/.test(withHash)) return withHash.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(withHash)) {
    const [, r, g, b] = withHash;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function getContrastTextColor(hex?: string | null): string {
  if (!hex) return '#ffffff';
  const normalized = normalizeHexColor(hex, '#18181b');
  const r = parseInt(normalized.slice(1, 3), 16) / 255;
  const g = parseInt(normalized.slice(3, 5), 16) / 255;
  const b = parseInt(normalized.slice(5, 7), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  const luminance =
    0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

  return luminance > 0.5 ? '#18181b' : '#ffffff';
}

export function hexToRgba(hex: string, alpha: number): string {
  const normalized = normalizeHexColor(hex, '#b45309');
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
