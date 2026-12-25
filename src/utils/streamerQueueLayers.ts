export type QueuePlayMode = "queue" | "simultaneous";
export type QueueDrawerViewMode = "rows" | "cards";

export interface QueueLayerState {
  playing: boolean;
  muted: boolean;
  volume: number; // 0..100
  playbackRate: number;
}

export interface QueueLayerPrefs {
  slotPlayModes: Record<string, QueuePlayMode>;
  drawerViewMode: QueueDrawerViewMode;
  layerStates: Record<string, QueueLayerState>;
}

const STORAGE_KEY = "kanso_streamer_queue_layers_v1";
const CHANGE_EVENT = "kanso:streamer-queue-layers-changed";

export const DEFAULT_QUEUE_LAYER_STATE: QueueLayerState = {
  playing: false,
  muted: false,
  volume: 100,
  playbackRate: 1,
};

export const SIMULTANEOUS_SOFT_WARNING_THRESHOLD = 8;

export function makeQueueLayerKey(slotId: string, streamId: string): string {
  return `${slotId}::${streamId}`;
}

export function loadQueueLayerPrefs(): QueueLayerPrefs {
  if (typeof localStorage === "undefined") {
    return { slotPlayModes: {}, drawerViewMode: "rows", layerStates: {} };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { slotPlayModes: {}, drawerViewMode: "rows", layerStates: {} };
    }
    const parsed = JSON.parse(raw) as Partial<QueueLayerPrefs>;
    const slotPlayModes: Record<string, QueuePlayMode> = {};
    if (parsed.slotPlayModes && typeof parsed.slotPlayModes === "object") {
      for (const [k, v] of Object.entries(parsed.slotPlayModes)) {
        if (v === "queue" || v === "simultaneous") {
          slotPlayModes[k] = v;
        }
      }
    }
    const drawerViewMode: QueueDrawerViewMode =
      parsed.drawerViewMode === "cards" ? "cards" : "rows";
    const layerStates: Record<string, QueueLayerState> = {};
    if (parsed.layerStates && typeof parsed.layerStates === "object") {
      for (const [k, v] of Object.entries(parsed.layerStates)) {
        if (v && typeof v === "object") {
          const item = v as Partial<QueueLayerState>;
          layerStates[k] = {
            playing: false, // Never auto-resume all layers cold across page reloads
            muted: Boolean(item.muted),
            volume:
              typeof item.volume === "number" && Number.isFinite(item.volume)
                ? Math.max(0, Math.min(100, Math.round(item.volume)))
                : 100,
            playbackRate:
              typeof item.playbackRate === "number" &&
              Number.isFinite(item.playbackRate)
                ? Math.max(0.25, Math.min(2, item.playbackRate))
                : 1,
          };
        }
      }
    }
    return { slotPlayModes, drawerViewMode, layerStates };
  } catch {
    return { slotPlayModes: {}, drawerViewMode: "rows", layerStates: {} };
  }
}

function persistQueueLayerPrefs(prefs: QueueLayerPrefs): void {
  if (typeof localStorage === "undefined") return;
  try {
    // Save persisted layer settings without transient playing flags
    const sanitizedLayers: Record<string, QueueLayerState> = {};
    for (const [k, v] of Object.entries(prefs.layerStates)) {
      sanitizedLayers[k] = {
        playing: false,
        muted: v.muted,
        volume: v.volume,
        playbackRate: v.playbackRate,
      };
    }
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        slotPlayModes: prefs.slotPlayModes,
        drawerViewMode: prefs.drawerViewMode,
        layerStates: sanitizedLayers,
      }),
    );
  } catch {
    // ignore storage quota errors
  }
}

let memoryPrefs: QueueLayerPrefs | null = null;

function getMemoryPrefs(): QueueLayerPrefs {
  if (!memoryPrefs) {
    memoryPrefs = loadQueueLayerPrefs();
  }
  return memoryPrefs;
}

function emitQueueLayersChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export function subscribeQueueLayerPrefs(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => listener();
  window.addEventListener(CHANGE_EVENT, handler);
  return () => window.removeEventListener(CHANGE_EVENT, handler);
}

export function getQueueSlotPlayMode(slotId: string): QueuePlayMode {
  return getMemoryPrefs().slotPlayModes[slotId] ?? "queue";
}

export function setQueueSlotPlayMode(slotId: string, mode: QueuePlayMode): void {
  const prefs = getMemoryPrefs();
  const nextModes = { ...prefs.slotPlayModes };
  if (mode === "queue") {
    delete nextModes[slotId];
  } else {
    nextModes[slotId] = mode;
  }
  memoryPrefs = { ...prefs, slotPlayModes: nextModes };
  persistQueueLayerPrefs(memoryPrefs);
  emitQueueLayersChanged();
}

export function getQueueDrawerViewMode(): QueueDrawerViewMode {
  return getMemoryPrefs().drawerViewMode;
}

export function setQueueDrawerViewMode(mode: QueueDrawerViewMode): void {
  const prefs = getMemoryPrefs();
  memoryPrefs = { ...prefs, drawerViewMode: mode };
  persistQueueLayerPrefs(memoryPrefs);
  emitQueueLayersChanged();
}

export function getQueueLayerState(
  slotId: string,
  streamId: string,
): QueueLayerState {
  const key = makeQueueLayerKey(slotId, streamId);
  return getMemoryPrefs().layerStates[key] ?? DEFAULT_QUEUE_LAYER_STATE;
}

export function patchQueueLayerState(
  slotId: string,
  streamId: string,
  patch: Partial<QueueLayerState>,
): QueueLayerState {
  const prefs = getMemoryPrefs();
  const key = makeQueueLayerKey(slotId, streamId);
  const current = prefs.layerStates[key] ?? DEFAULT_QUEUE_LAYER_STATE;
  const next: QueueLayerState = {
    playing: patch.playing ?? current.playing,
    muted: patch.muted ?? current.muted,
    volume:
      patch.volume !== undefined
        ? Math.max(0, Math.min(100, Math.round(patch.volume)))
        : current.volume,
    playbackRate:
      patch.playbackRate !== undefined
        ? Math.max(0.25, Math.min(2, patch.playbackRate))
        : current.playbackRate,
  };
  memoryPrefs = {
    ...prefs,
    layerStates: {
      ...prefs.layerStates,
      [key]: next,
    },
  };
  persistQueueLayerPrefs(memoryPrefs);
  emitQueueLayersChanged();
  return next;
}

export function patchAllQueueLayersForSlot(
  slotId: string,
  streamIds: string[],
  updater: (current: QueueLayerState, streamId: string) => QueueLayerState,
): void {
  const prefs = getMemoryPrefs();
  const nextLayerStates = { ...prefs.layerStates };
  for (const streamId of streamIds) {
    const key = makeQueueLayerKey(slotId, streamId);
    const current = nextLayerStates[key] ?? DEFAULT_QUEUE_LAYER_STATE;
    nextLayerStates[key] = updater(current, streamId);
  }
  memoryPrefs = {
    ...prefs,
    layerStates: nextLayerStates,
  };
  persistQueueLayerPrefs(memoryPrefs);
  emitQueueLayersChanged();
}

export function getQueueSlotPlayModesSnapshot(): Record<string, QueuePlayMode> {
  return getMemoryPrefs().slotPlayModes;
}

export function getQueueLayerStatesSnapshot(): Record<string, QueueLayerState> {
  return getMemoryPrefs().layerStates;
}
