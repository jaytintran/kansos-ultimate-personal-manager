import type { StreamerState } from "../types";
import { isAndroidCapacitor } from "./androidSaf";

export const STREAMER_LOCAL_TABS_KEY = "kanso_streamer_local_tabs_v1";
export const STREAMER_LOCAL_TABS_EVENT = "kanso:streamer-local-tabs-changed";

export interface StreamerLocalTabsState {
  openPresetIds: string[];
  previewPresetId: string | null;
  scratchTabOpen: boolean;
  activeTabKey: string | null;
}

export const EMPTY_STREAMER_LOCAL_TABS: StreamerLocalTabsState = {
  openPresetIds: [],
  previewPresetId: null,
  scratchTabOpen: false,
  activeTabKey: null,
};

export function isMobileStreamerDevice(): boolean {
  if (isAndroidCapacitor()) return true;
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(max-width: 1023px)").matches;
  }
  return false;
}

export function sanitizeStreamerLocalTabs(
  raw: Partial<StreamerLocalTabsState> | null | undefined,
): StreamerLocalTabsState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...EMPTY_STREAMER_LOCAL_TABS };
  }
  const seen = new Set<string>();
  const openPresetIds: string[] = [];
  if (Array.isArray(raw.openPresetIds)) {
    for (const id of raw.openPresetIds) {
      if (typeof id === "string" && id.trim() && id !== "scratch" && !seen.has(id)) {
        seen.add(id);
        openPresetIds.push(id);
      }
    }
  }
  const previewPresetId =
    typeof raw.previewPresetId === "string" && seen.has(raw.previewPresetId)
      ? raw.previewPresetId
      : null;
  const scratchTabOpen = Boolean(raw.scratchTabOpen);
  let activeTabKey: string | null = null;
  if (raw.activeTabKey === "scratch") {
    activeTabKey = scratchTabOpen ? "scratch" : openPresetIds[0] ?? null;
  } else if (
    typeof raw.activeTabKey === "string" &&
    seen.has(raw.activeTabKey)
  ) {
    activeTabKey = raw.activeTabKey;
  } else {
    activeTabKey = openPresetIds[0] ?? (scratchTabOpen ? "scratch" : null);
  }
  return {
    openPresetIds,
    previewPresetId,
    scratchTabOpen,
    activeTabKey,
  };
}

export function reconcileStreamerLocalTabs(
  tabs: StreamerLocalTabsState,
  validPresetIds: Set<string>,
): StreamerLocalTabsState {
  const seen = new Set<string>();
  const openPresetIds: string[] = [];
  for (const id of tabs.openPresetIds) {
    if (typeof id === "string" && validPresetIds.has(id) && !seen.has(id)) {
      seen.add(id);
      openPresetIds.push(id);
    }
  }
  const previewPresetId =
    typeof tabs.previewPresetId === "string" && seen.has(tabs.previewPresetId)
      ? tabs.previewPresetId
      : null;
  const scratchTabOpen = Boolean(tabs.scratchTabOpen);
  let activeTabKey: string | null;
  if (tabs.activeTabKey === "scratch") {
    activeTabKey = scratchTabOpen ? "scratch" : openPresetIds[0] ?? null;
  } else if (
    typeof tabs.activeTabKey === "string" &&
    seen.has(tabs.activeTabKey)
  ) {
    activeTabKey = tabs.activeTabKey;
  } else {
    activeTabKey = openPresetIds[0] ?? (scratchTabOpen ? "scratch" : null);
  }
  return {
    openPresetIds,
    previewPresetId,
    scratchTabOpen,
    activeTabKey,
  };
}

export function loadStreamerLocalTabs(): StreamerLocalTabsState | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(STREAMER_LOCAL_TABS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StreamerLocalTabsState> | null;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return sanitizeStreamerLocalTabs(parsed);
  } catch {
    return null;
  }
}

export function saveStreamerLocalTabs(
  tabs: StreamerLocalTabsState,
  notify = true,
): StreamerLocalTabsState {
  const clean = sanitizeStreamerLocalTabs(tabs);
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(STREAMER_LOCAL_TABS_KEY, JSON.stringify(clean));
      if (notify && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(STREAMER_LOCAL_TABS_EVENT));
      }
    } catch {
      // Ignore storage quota/private mode errors
    }
  }
  return clean;
}

export function saveStreamerLocalTabsFromState(
  state: Pick<
    StreamerState,
    "openPresetIds" | "previewPresetId" | "scratchTabOpen" | "activeTabKey"
  >,
  notify = true,
): StreamerLocalTabsState {
  return saveStreamerLocalTabs(
    {
      openPresetIds: state.openPresetIds ?? [],
      previewPresetId: state.previewPresetId ?? null,
      scratchTabOpen: Boolean(state.scratchTabOpen),
      activeTabKey: state.activeTabKey ?? null,
    },
    notify,
  );
}

export function areStreamerLocalTabsEqual(
  a: StreamerLocalTabsState,
  b: StreamerLocalTabsState,
): boolean {
  if (a.scratchTabOpen !== b.scratchTabOpen) return false;
  if (a.activeTabKey !== b.activeTabKey) return false;
  if (a.previewPresetId !== b.previewPresetId) return false;
  if (a.openPresetIds.length !== b.openPresetIds.length) return false;
  for (let i = 0; i < a.openPresetIds.length; i++) {
    if (a.openPresetIds[i] !== b.openPresetIds[i]) return false;
  }
  return true;
}

/**
 * One-time backfill for upgrading an existing local workspace into per-device
 * Streamer tab storage without clobbering already-stored local tabs.
 */
export function seedStreamerLocalTabs(
  streamerState?: Partial<StreamerState> | null,
): StreamerLocalTabsState {
  const existing = loadStreamerLocalTabs();
  if (existing !== null) return existing;
  if (!streamerState) {
    return saveStreamerLocalTabs(EMPTY_STREAMER_LOCAL_TABS, false);
  }
  return saveStreamerLocalTabs(
    {
      openPresetIds: Array.isArray(streamerState.openPresetIds)
        ? streamerState.openPresetIds
        : [],
      previewPresetId:
        typeof streamerState.previewPresetId === "string"
          ? streamerState.previewPresetId
          : null,
      scratchTabOpen: Boolean(streamerState.scratchTabOpen),
      activeTabKey: streamerState.activeTabKey ?? null,
    },
    false,
  );
}
