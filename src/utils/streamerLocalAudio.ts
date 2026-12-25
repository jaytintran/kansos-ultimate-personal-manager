import type { StackSlot, StreamerState, StreamPreset } from "../types";

export const STREAMER_LOCAL_AUDIO_KEY = "kanso_streamer_local_audio_v1";
export const STREAMER_LOCAL_AUDIO_EVENT = "kanso:streamer-local-audio-changed";
export const STREAMER_SIDEBAR_OPEN_KEY = "kanso_streamer_left_sidebar_open_v1";

export interface StreamerLocalSlotSettings {
  volume: number; // 0..100
  muted: boolean;
  loopMode: "infinite" | "count";
  loopCount: number; // finite loop target >= 1
  playbackRate: number; // 0.25..2
}

export interface StreamerLocalAudioPrefs {
  masterVolume?: number; // 0..100
  slots: Record<string, Partial<StreamerLocalSlotSettings>>;
}

export const DEFAULT_STREAMER_MASTER_VOLUME = 100;

export const DEFAULT_STREAMER_SLOT_AUDIO: StreamerLocalSlotSettings = {
  volume: 100,
  muted: false,
  loopMode: "infinite",
  loopCount: 10,
  playbackRate: 1,
};

export function makeStreamerLocalSlotKey(tabKey: string, slotId: string): string {
  return `${tabKey}::${slotId}`;
}

export function sanitizeMasterVolume(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return DEFAULT_STREAMER_MASTER_VOLUME;
  }
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function sanitizeSlotAudioPatch(
  raw: Partial<StreamerLocalSlotSettings> | undefined | null,
): Partial<StreamerLocalSlotSettings> {
  if (!raw || typeof raw !== "object") return {};
  const clean: Partial<StreamerLocalSlotSettings> = {};
  if (typeof raw.volume === "number" && Number.isFinite(raw.volume)) {
    clean.volume = Math.max(0, Math.min(100, Math.round(raw.volume)));
  }
  if (typeof raw.muted === "boolean") {
    clean.muted = raw.muted;
  }
  if (raw.loopMode === "infinite" || raw.loopMode === "count") {
    clean.loopMode = raw.loopMode;
  }
  if (typeof raw.loopCount === "number" && Number.isFinite(raw.loopCount)) {
    clean.loopCount = Math.max(1, Math.min(999, Math.round(raw.loopCount)));
  }
  if (typeof raw.playbackRate === "number" && Number.isFinite(raw.playbackRate)) {
    clean.playbackRate = Math.max(0.25, Math.min(2, raw.playbackRate));
  }
  return clean;
}

export function extractSlotAudioSettings(
  slot: Partial<StackSlot> | undefined | null,
): StreamerLocalSlotSettings {
  return {
    ...DEFAULT_STREAMER_SLOT_AUDIO,
    ...sanitizeSlotAudioPatch(slot),
  };
}

export function stripSlotToSyncDefaults(slot: StackSlot): StackSlot {
  const out: StackSlot = {
    slotId: slot.slotId,
    streamId: slot.streamId,
    ...DEFAULT_STREAMER_SLOT_AUDIO,
  };
  if (Array.isArray(slot.queueStreamIds) && slot.queueStreamIds.length >= 1) {
    out.queueStreamIds = [...slot.queueStreamIds];
    out.activeQueueIndex =
      typeof slot.activeQueueIndex === "number" &&
      Number.isFinite(slot.activeQueueIndex)
        ? Math.max(0, Math.min(slot.queueStreamIds.length - 1, Math.floor(slot.activeQueueIndex)))
        : 0;
    out.streamId = slot.queueStreamIds[out.activeQueueIndex] ?? slot.streamId;
  }
  if (typeof slot.queueLabel === "string" && slot.queueLabel.trim()) {
    out.queueLabel = slot.queueLabel.trim();
  }
  if (typeof slot.shuffle === "boolean") {
    out.shuffle = slot.shuffle;
  }
  return out;
}

export function loadStreamerLocalAudioPrefs(): StreamerLocalAudioPrefs {
  if (typeof localStorage === "undefined") {
    return { slots: {} };
  }
  try {
    const raw = localStorage.getItem(STREAMER_LOCAL_AUDIO_KEY);
    if (!raw) return { slots: {} };
    const parsed = JSON.parse(raw) as Partial<StreamerLocalAudioPrefs> | null;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { slots: {} };
    }
    const cleanSlots: Record<string, Partial<StreamerLocalSlotSettings>> = {};
    if (
      parsed.slots &&
      typeof parsed.slots === "object" &&
      !Array.isArray(parsed.slots)
    ) {
      for (const [key, val] of Object.entries(parsed.slots)) {
        if (!key) continue;
        const entry = sanitizeSlotAudioPatch(val);
        if (Object.keys(entry).length > 0) {
          cleanSlots[key] = entry;
        }
      }
    }
    const clean: StreamerLocalAudioPrefs = { slots: cleanSlots };
    if (
      typeof parsed.masterVolume === "number" &&
      Number.isFinite(parsed.masterVolume)
    ) {
      clean.masterVolume = sanitizeMasterVolume(parsed.masterVolume);
    }
    return clean;
  } catch {
    return { slots: {} };
  }
}

function writeStreamerLocalAudioPrefs(
  prefs: StreamerLocalAudioPrefs,
  notify = true,
): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STREAMER_LOCAL_AUDIO_KEY, JSON.stringify(prefs));
    if (notify && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(STREAMER_LOCAL_AUDIO_EVENT));
    }
  } catch {
    // Ignore localStorage quota/private mode errors
  }
}

export function resolveStreamerLocalMasterVolume(
  fallback?: number | null,
  cached?: StreamerLocalAudioPrefs,
): number {
  const prefs = cached ?? loadStreamerLocalAudioPrefs();
  if (
    typeof prefs.masterVolume === "number" &&
    Number.isFinite(prefs.masterVolume)
  ) {
    return sanitizeMasterVolume(prefs.masterVolume);
  }
  return typeof fallback === "number" && Number.isFinite(fallback)
    ? sanitizeMasterVolume(fallback)
    : DEFAULT_STREAMER_MASTER_VOLUME;
}

export function resolveStreamerLocalSlotAudio(
  tabKey: string | null | undefined,
  slot: StackSlot,
  cached?: StreamerLocalAudioPrefs,
): StackSlot {
  const prefs = cached ?? loadStreamerLocalAudioPrefs();
  const key = tabKey ? makeStreamerLocalSlotKey(tabKey, slot.slotId) : "";
  const stored = key ? sanitizeSlotAudioPatch(prefs.slots[key]) : {};
  const fallback = sanitizeSlotAudioPatch(slot);
  return {
    ...slot,
    ...DEFAULT_STREAMER_SLOT_AUDIO,
    ...fallback,
    ...stored,
  };
}

export function setStreamerLocalMasterVolume(
  masterVolume: number,
): StreamerLocalAudioPrefs {
  const current = loadStreamerLocalAudioPrefs();
  const safeVol = sanitizeMasterVolume(masterVolume);
  const next: StreamerLocalAudioPrefs = {
    ...current,
    masterVolume: safeVol,
  };
  writeStreamerLocalAudioPrefs(next, true);
  return next;
}

export function setStreamerLocalSlotAudio(
  tabKey: string,
  slotId: string,
  patch: Partial<StreamerLocalSlotSettings>,
  fallbackSeed?: Partial<StreamerLocalSlotSettings> | null,
): StreamerLocalAudioPrefs {
  const safePatch = sanitizeSlotAudioPatch(patch);
  const current = loadStreamerLocalAudioPrefs();
  if (!tabKey || !slotId || Object.keys(safePatch).length === 0) {
    return current;
  }
  const key = makeStreamerLocalSlotKey(tabKey, slotId);
  const existing = sanitizeSlotAudioPatch(current.slots[key]);
  const seed = sanitizeSlotAudioPatch(fallbackSeed);
  const nextEntry: StreamerLocalSlotSettings = {
    ...DEFAULT_STREAMER_SLOT_AUDIO,
    ...seed,
    ...existing,
    ...safePatch,
  };
  const next: StreamerLocalAudioPrefs = {
    ...current,
    slots: {
      ...current.slots,
      [key]: nextEntry,
    },
  };
  writeStreamerLocalAudioPrefs(next, true);
  return next;
}

export function setStreamerLocalSlotsAudioBatch(
  tabKey: string,
  updates: Array<{
    slotId: string;
    patch: Partial<StreamerLocalSlotSettings>;
    seed?: Partial<StreamerLocalSlotSettings> | null;
  }>,
): StreamerLocalAudioPrefs {
  const current = loadStreamerLocalAudioPrefs();
  if (!tabKey || updates.length === 0) return current;
  const nextSlots = { ...current.slots };
  let changed = false;

  for (const item of updates) {
    if (!item.slotId) continue;
    const safePatch = sanitizeSlotAudioPatch(item.patch);
    if (Object.keys(safePatch).length === 0) continue;
    const key = makeStreamerLocalSlotKey(tabKey, item.slotId);
    const existing = sanitizeSlotAudioPatch(nextSlots[key]);
    const seed = sanitizeSlotAudioPatch(item.seed);
    nextSlots[key] = {
      ...DEFAULT_STREAMER_SLOT_AUDIO,
      ...seed,
      ...existing,
      ...safePatch,
    };
    changed = true;
  }

  if (!changed) return current;
  const next: StreamerLocalAudioPrefs = {
    ...current,
    slots: nextSlots,
  };
  writeStreamerLocalAudioPrefs(next, true);
  return next;
}

export function removeStreamerLocalSlotsForTab(
  tabKey: string,
  slotIds?: string[],
): void {
  if (!tabKey) return;
  const current = loadStreamerLocalAudioPrefs();
  const nextSlots = { ...current.slots };
  let changed = false;

  if (Array.isArray(slotIds)) {
    for (const slotId of slotIds) {
      if (!slotId) continue;
      const key = makeStreamerLocalSlotKey(tabKey, slotId);
      if (key in nextSlots) {
        delete nextSlots[key];
        changed = true;
      }
    }
  } else {
    const prefix = `${tabKey}::`;
    for (const key of Object.keys(nextSlots)) {
      if (key.startsWith(prefix)) {
        delete nextSlots[key];
        changed = true;
      }
    }
  }

  if (!changed) return;
  writeStreamerLocalAudioPrefs(
    {
      ...current,
      slots: nextSlots,
    },
    true,
  );
}

export function loadStreamerLocalSidebarOpen(fallback = true): boolean {
  if (typeof localStorage === "undefined") return fallback;
  try {
    const saved = localStorage.getItem(STREAMER_SIDEBAR_OPEN_KEY);
    if (saved === "true") return true;
    if (saved === "false") return false;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function setStreamerLocalSidebarOpen(open: boolean): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STREAMER_SIDEBAR_OPEN_KEY, String(Boolean(open)));
  } catch {
    // ignore storage errors
  }
}

/**
 * One-time backfill: preserves any pre-existing per-slot audio/playback values and
 * masterVolume from local workspace state into device-local localStorage before a
 * R2/Gist pull can overwrite them.
 */
export function seedStreamerLocalAudioPrefs(
  streamerState?: Partial<StreamerState> | null,
  streamPresets?: StreamPreset[] | null,
): StreamerLocalAudioPrefs {
  const current = loadStreamerLocalAudioPrefs();
  let changed = false;
  const nextSlots = { ...current.slots };
  let nextMaster = current.masterVolume;

  if (
    typeof nextMaster !== "number" &&
    streamerState &&
    typeof streamerState.masterVolume === "number" &&
    Number.isFinite(streamerState.masterVolume)
  ) {
    nextMaster = sanitizeMasterVolume(streamerState.masterVolume);
    changed = true;
  }

  const seedSlot = (tabKey: string, slot: StackSlot | undefined | null) => {
    if (!slot?.slotId) return;
    const key = makeStreamerLocalSlotKey(tabKey, slot.slotId);
    if (key in nextSlots) return;
    const entry = sanitizeSlotAudioPatch(slot);
    if (Object.keys(entry).length > 0) {
      nextSlots[key] = {
        ...DEFAULT_STREAMER_SLOT_AUDIO,
        ...entry,
      };
      changed = true;
    }
  };

  if (Array.isArray(streamerState?.activeSlots)) {
    for (const slot of streamerState.activeSlots) {
      seedSlot("scratch", slot);
    }
  }

  if (Array.isArray(streamPresets)) {
    for (const preset of streamPresets) {
      if (!preset?.id || !Array.isArray(preset.slots)) continue;
      for (const slot of preset.slots) {
        seedSlot(preset.id, slot);
      }
    }
  }

  if (!changed) return current;
  const next: StreamerLocalAudioPrefs = {
    ...(typeof nextMaster === "number" ? { masterVolume: nextMaster } : {}),
    slots: nextSlots,
  };
  writeStreamerLocalAudioPrefs(next, false);
  return next;
}
