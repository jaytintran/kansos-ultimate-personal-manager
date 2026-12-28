import type {
  StreamerState,
  StreamGridDensity,
  StreamLayoutMode,
  StreamMobileGridCols,
  StreamPreset,
  StreamSizingMode,
  StreamViewMode,
} from "../types";

export type StreamSortMode = "custom" | "lastPlayed";

export const STREAMER_TAB_LAYOUTS_KEY = "kanso_streamer_tab_layouts_v1";
export const STREAMER_MAX_MOUNTED_MOBILE_KEY =
  "kanso_streamer_max_mounted_mobile_v1";
export const STREAMER_LOCAL_LAYOUTS_EVENT =
  "kanso:streamer-local-layouts-changed";

export const DEFAULT_MAX_MOUNTED_TABS_MOBILE = 3;
export const MIN_MAX_MOUNTED_TABS_MOBILE = 1;
export const MAX_MAX_MOUNTED_TABS_MOBILE = 6;

export function loadStreamerMaxMountedTabsMobile(): number {
  if (typeof localStorage === "undefined") {
    return DEFAULT_MAX_MOUNTED_TABS_MOBILE;
  }
  try {
    const raw = localStorage.getItem(STREAMER_MAX_MOUNTED_MOBILE_KEY);
    if (!raw) return DEFAULT_MAX_MOUNTED_TABS_MOBILE;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return DEFAULT_MAX_MOUNTED_TABS_MOBILE;
    return Math.max(
      MIN_MAX_MOUNTED_TABS_MOBILE,
      Math.min(MAX_MAX_MOUNTED_TABS_MOBILE, Math.round(parsed)),
    );
  } catch {
    return DEFAULT_MAX_MOUNTED_TABS_MOBILE;
  }
}

export function setStreamerMaxMountedTabsMobile(limit: number): number {
  const clamped = Math.max(
    MIN_MAX_MOUNTED_TABS_MOBILE,
    Math.min(MAX_MAX_MOUNTED_TABS_MOBILE, Math.round(limit)),
  );
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(STREAMER_MAX_MOUNTED_MOBILE_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
  }
  return clamped;
}

export type QueueCoverLimit = 1 | 2 | 4 | 6 | 9 | "auto";

export const STREAMER_QUEUE_COVER_LIMIT_KEY =
  "kanso_streamer_queue_cover_limit_v1";
export const DEFAULT_QUEUE_COVER_LIMIT: QueueCoverLimit = 4;

export const QUEUE_COVER_LIMIT_OPTIONS: {
  id: QueueCoverLimit;
  label: string;
}[] = [
  { id: 1, label: "1" },
  { id: 2, label: "2" },
  { id: 4, label: "4" },
  { id: 6, label: "6" },
  { id: 9, label: "9" },
  { id: "auto", label: "Auto" },
];

export function loadStreamerQueueCoverLimit(): QueueCoverLimit {
  if (typeof localStorage === "undefined") {
    return DEFAULT_QUEUE_COVER_LIMIT;
  }
  try {
    const raw = localStorage.getItem(STREAMER_QUEUE_COVER_LIMIT_KEY);
    if (!raw) return DEFAULT_QUEUE_COVER_LIMIT;
    if (raw === "auto") return "auto";
    const parsed = Number(raw);
    if (
      parsed === 1 ||
      parsed === 2 ||
      parsed === 4 ||
      parsed === 6 ||
      parsed === 9
    ) {
      return parsed;
    }
    return DEFAULT_QUEUE_COVER_LIMIT;
  } catch {
    return DEFAULT_QUEUE_COVER_LIMIT;
  }
}

export function setStreamerQueueCoverLimit(
  limit: QueueCoverLimit,
): QueueCoverLimit {
  const valid: QueueCoverLimit =
    limit === "auto" ||
    limit === 1 ||
    limit === 2 ||
    limit === 4 ||
    limit === 6 ||
    limit === 9
      ? limit
      : DEFAULT_QUEUE_COVER_LIMIT;
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(STREAMER_QUEUE_COVER_LIMIT_KEY, String(valid));
    } catch {
      // Ignore storage errors
    }
  }
  return valid;
}

export interface StreamerLocalTabLayout {
  viewMode: StreamViewMode;
  gridDensity: StreamGridDensity;
  mobileGridCols: StreamMobileGridCols;
  layoutMode: StreamLayoutMode;
  customRows: number;
  customCols: number;
  sizingMode: StreamSizingMode;
  playerMode: "clean" | "native";
  sortMode: StreamSortMode;
}

export const DEFAULT_STREAMER_TAB_LAYOUT: StreamerLocalTabLayout = {
  viewMode: "grid",
  gridDensity: "comfortable",
  mobileGridCols: 1,
  layoutMode: "auto",
  customRows: 2,
  customCols: 2,
  sizingMode: "fit",
  playerMode: "clean",
  sortMode: "custom",
};

const VALID_VIEW_MODES = new Set<StreamViewMode>([
  "grid",
  "mixer",
  "table",
  "audio",
]);
const VALID_GRID_DENSITIES = new Set<StreamGridDensity>([
  "comfortable",
  "compact",
]);
const VALID_MOBILE_GRID_COLS = new Set<StreamMobileGridCols>([1, 2, 3]);
const VALID_SIZING_MODES = new Set<StreamSizingMode>(["fit", "canvas"]);
const VALID_LAYOUT_MODES = new Set<StreamLayoutMode>([
  "auto",
  "1",
  "2",
  "1x1",
  "2x2",
  "3x2",
  "3x3",
  "4x4",
  "5x5",
  "6x6",
  "7x7",
  "8x8",
  "custom",
  "spotlight",
]);

function sanitizeLayoutPatch(
  raw: (Partial<StreamerLocalTabLayout> & { viewMode?: string }) | undefined | null,
): Partial<StreamerLocalTabLayout> {
  if (!raw || typeof raw !== "object") return {};
  const clean: Partial<StreamerLocalTabLayout> = {};
  const rawViewMode: string | undefined = raw.viewMode;
  if (rawViewMode === "tiles") {
    // Migrate legacy "tiles" mode into unified Grid + compact density (+ 2 mobile cols)
    clean.viewMode = "grid";
    clean.gridDensity = "compact";
    clean.mobileGridCols = 2;
  } else if (rawViewMode && VALID_VIEW_MODES.has(rawViewMode as StreamViewMode)) {
    clean.viewMode = rawViewMode as StreamViewMode;
  }
  if (raw.gridDensity && VALID_GRID_DENSITIES.has(raw.gridDensity)) {
    clean.gridDensity = raw.gridDensity;
  }
  if (
    raw.mobileGridCols &&
    VALID_MOBILE_GRID_COLS.has(raw.mobileGridCols as StreamMobileGridCols)
  ) {
    clean.mobileGridCols = raw.mobileGridCols as StreamMobileGridCols;
  }
  if (raw.layoutMode && VALID_LAYOUT_MODES.has(raw.layoutMode)) {
    clean.layoutMode = raw.layoutMode;
  }
  if (
    typeof raw.customRows === "number" &&
    Number.isFinite(raw.customRows) &&
    raw.customRows >= 1
  ) {
    clean.customRows = Math.round(raw.customRows);
  }
  if (
    typeof raw.customCols === "number" &&
    Number.isFinite(raw.customCols) &&
    raw.customCols >= 1
  ) {
    clean.customCols = Math.round(raw.customCols);
  }
  if (raw.sizingMode && VALID_SIZING_MODES.has(raw.sizingMode)) {
    clean.sizingMode = raw.sizingMode;
  }
  if (raw.playerMode === "clean" || raw.playerMode === "native") {
    clean.playerMode = raw.playerMode;
  }
  if (raw.sortMode === "custom" || raw.sortMode === "lastPlayed") {
    clean.sortMode = raw.sortMode;
  }
  return clean;
}

export function loadStreamerLocalTabLayouts(): Record<
  string,
  Partial<StreamerLocalTabLayout>
> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(STREAMER_TAB_LAYOUTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<
      string,
      Partial<StreamerLocalTabLayout>
    >;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, Partial<StreamerLocalTabLayout>> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (!key) continue;
      const entry = sanitizeLayoutPatch(val);
      if (Object.keys(entry).length > 0) {
        clean[key] = entry;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function writeStreamerLocalTabLayouts(
  map: Record<string, Partial<StreamerLocalTabLayout>>,
  notify = true,
): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STREAMER_TAB_LAYOUTS_KEY, JSON.stringify(map));
    if (notify && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(STREAMER_LOCAL_LAYOUTS_EVENT));
    }
  } catch {
    // Ignore localStorage quota/private mode errors
  }
}

export function resolveStreamerTabLocalLayout(
  tabKey: string | null | undefined,
  fallback?: Partial<StreamerLocalTabLayout> | null,
  cachedMap?: Record<string, Partial<StreamerLocalTabLayout>>,
): StreamerLocalTabLayout {
  const map = cachedMap ?? loadStreamerLocalTabLayouts();
  const stored = tabKey ? sanitizeLayoutPatch(map[tabKey]) : {};
  const safeFallback = sanitizeLayoutPatch(fallback);
  return {
    ...DEFAULT_STREAMER_TAB_LAYOUT,
    ...safeFallback,
    ...stored,
  };
}

export function setStreamerTabLocalLayout(
  tabKey: string,
  patch: Partial<StreamerLocalTabLayout>,
  fallbackSeed?: Partial<StreamerLocalTabLayout> | null,
): Record<string, Partial<StreamerLocalTabLayout>> {
  const safePatch = sanitizeLayoutPatch(patch);
  const current = loadStreamerLocalTabLayouts();
  if (!tabKey || Object.keys(safePatch).length === 0) {
    return current;
  }
  const existing = sanitizeLayoutPatch(current[tabKey]);
  const seed = sanitizeLayoutPatch(fallbackSeed);
  const nextEntry: StreamerLocalTabLayout = {
    ...DEFAULT_STREAMER_TAB_LAYOUT,
    ...seed,
    ...existing,
    ...safePatch,
  };
  const nextMap = {
    ...current,
    [tabKey]: nextEntry,
  };
  writeStreamerLocalTabLayouts(nextMap, true);
  return nextMap;
}

export function removeStreamerTabLocalLayout(tabKey: string): void {
  if (!tabKey) return;
  const current = loadStreamerLocalTabLayouts();
  if (!(tabKey in current)) return;
  const next = { ...current };
  delete next[tabKey];
  writeStreamerLocalTabLayouts(next, true);
}

/**
 * One-time backfill: preserves any pre-existing per-tab layout settings from local
 * workspace state into device-local localStorage before a Gist pull can overwrite them.
 */
export function seedStreamerLocalTabLayouts(
  streamerState?: Partial<StreamerState> | null,
  streamPresets?: StreamPreset[] | null,
): Record<string, Partial<StreamerLocalTabLayout>> {
  const current = loadStreamerLocalTabLayouts();
  let changed = false;
  const next: Record<string, Partial<StreamerLocalTabLayout>> = { ...current };

  if (streamerState && !next["scratch"]) {
    const scratchLayout = sanitizeLayoutPatch(streamerState);
    if (Object.keys(scratchLayout).length > 0) {
      next["scratch"] = {
        ...DEFAULT_STREAMER_TAB_LAYOUT,
        ...scratchLayout,
      };
      changed = true;
    }
  }

  if (Array.isArray(streamPresets)) {
    for (const preset of streamPresets) {
      if (!preset?.id || next[preset.id]) continue;
      const presetLayout = sanitizeLayoutPatch(preset);
      if (Object.keys(presetLayout).length > 0) {
        next[preset.id] = {
          ...DEFAULT_STREAMER_TAB_LAYOUT,
          ...presetLayout,
        };
        changed = true;
      }
    }
  }

  if (changed) {
    writeStreamerLocalTabLayouts(next, false);
  }
  return next;
}
