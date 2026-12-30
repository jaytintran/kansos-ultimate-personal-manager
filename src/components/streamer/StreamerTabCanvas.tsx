import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Bookmark,
  Clock,
  Equal,
  FolderKanban,
  Headphones,
  LayoutGrid,
  Link2,
  ListMusic,
  MonitorPlay,
  Pin,
  Plus,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { resolveAudioPlaybackUrl } from "../../lib/audioFileLoader";
import { emitDomainJump } from "../../lib/crossViewBacklinks";
import {
  StackSlot,
  StreamGridDensity,
  StreamItem,
  StreamLayoutMode,
  StreamMobileGridCols,
  StreamPreset,
  StreamSizingMode,
  StreamViewMode,
} from "../../types";
import type { AudioTrackRecord } from "../../types/audio";
import { isAndroidCapacitor } from "../../utils/androidSaf";
import {
  findMatchedAudioTrack,
  isAudioStreamItem,
} from "../../utils/streamerAudio";
import type { StreamSortMode } from "../../utils/streamerLocalLayout";
import { computeStreamProgressPct } from "../../utils/streamerHistory";
import {
  formatMediaTimestamp,
  getYouTubeWatchUrl,
  parseYouTubeMessage,
  registerYouTubeListener,
  sendYouTubeCommand,
} from "../../utils/youtube";
import {
  ActiveStreamSlotDrag,
  isPlaylistDragEvent,
  isVaultStreamDragEvent,
  readPlaylistDragId,
  readVaultStreamDragId,
  STREAM_SLOT_DRAG_MIME,
  STREAM_SLOT_PAYLOAD_MIME,
  StreamSlotDropHover,
} from "../../utils/streamerSlotDrag";
import {
  appendStreamIdToTargetSlot,
  clampQueueIndex,
  getSlotQueueStreamIds,
  isQueueSlot,
  mergeSlotIntoTargetSlot,
  resolveNextQueueIndex,
  resolvePrevQueueIndex,
} from "../../utils/streamerQueue";
import {
  DEFAULT_QUEUE_LAYER_STATE,
  getQueueLayerStatesSnapshot,
  getQueueSlotPlayModesSnapshot,
  makeQueueLayerKey,
  patchAllQueueLayersForSlot,
  subscribeQueueLayerPrefs,
  type QueueLayerState,
  type QueuePlayMode,
} from "../../utils/streamerQueueLayers";
import { SimultaneousLayerHost } from "./SimultaneousLayerHost";
import { AudioArtwork } from "../audio/AudioArtwork";
import { StreamCardContextMenu } from "./StreamCardContextMenu";
import { StreamSlotCard } from "./StreamSlotCard";

export interface TabRuntimeSummary {
  tabKey: string;
  tabLabel: string;
  activeCount: number;
  playingCount: number;
  isPlaying: boolean;
  isAllPaused: boolean;
  allActiveMuted: boolean;
  usesWebViewMedia: boolean;
  primaryTitle: string;
  primarySubtitle: string;
}

export interface TabPlaybackController {
  togglePauseAll: (silentToast?: boolean) => void;
  pauseAll: (silentToast?: boolean) => void;
  resumeAll: (silentToast?: boolean) => void;
  toggleMuteAll: (silentToast?: boolean) => void;
  muteAll: () => void;
  syncAll: () => void;
  stopAll: (silentToast?: boolean) => void;
  queuePrev: (slotId: string) => void;
  queueNext: (slotId: string) => void;
  queueJumpTo: (slotId: string, index: number) => void;
  toggleSlotPlayPause: (slotId: string) => void;
  seekSlot: (slotId: string, seconds: number) => void;
  getSlotPlaybackState: (slotId: string) => {
    isPlaying: boolean;
    completedLoops: number;
    currentTime: number;
    duration: number;
  };
}

interface StreamerTabCanvasProps {
  tabKey: string;
  tabLabel: string;
  slots: StackSlot[];
  viewMode: StreamViewMode;
  gridDensity?: StreamGridDensity;
  mobileGridCols?: StreamMobileGridCols;
  layoutMode: StreamLayoutMode;
  customCols: number;
  sizingMode: StreamSizingMode;
  playerMode: "clean" | "native";
  sortMode?: StreamSortMode;
  lowPowerMode?: boolean;
  queueCoverLimit?: import("../../utils/streamerLocalLayout").QueueCoverLimit;
  isAndroidBackgrounded?: boolean;
  throttleBackgroundUi?: boolean;
  sleepTimerActive?: boolean;
  masterVolume: number;
  sleepFadeMultiplier: number;
  isVisible: boolean;
  isDesktopGridViewport: boolean;
  streamById: Map<string, StreamItem>;
  recentVaultStreams?: StreamItem[];
  pinnedPlaylists?: StreamPreset[];
  firstSortedPlaylist: StreamPreset | null;
  onBrowseVault: () => void;
  onLoadFirstPlaylist: (presetId: string) => void;
  onQuickAddUrl?: (rawUrl: string) => Promise<boolean>;
  onStackStreamToTab?: (streamId: string) => void;
  onUpdateStream?: (id: string, patch: Partial<StreamItem>) => void;
  onIncrementListen?: (streamId: string) => void;
  onUpdateSlot: (slotId: string, patch: Partial<StackSlot>) => void;
  onUpdateAllSlots: (updater: (slot: StackSlot) => StackSlot) => void;
  onRemoveSlot: (slotId: string) => void;
  onReorderSlots: (fromIndex: number, toIndex: number) => void;
  onNotify: (message: string, tone?: "success" | "error") => void;
  onRuntimeChange: (tabKey: string, summary: TabRuntimeSummary) => void;
  onRegisterController: (
    tabKey: string,
    controller: TabPlaybackController | null,
  ) => void;
  onQuickEditStream: (streamId: string) => void;
  onToggleFavoriteStream: (streamId: string) => void;
  onChangeMasterVolume?: (vol: number) => void;
  onQuietLayer?: () => void;
  onBalanceAll?: () => void;
  onSlotDragStart?: (
    drag: ActiveStreamSlotDrag,
    clientX: number,
    clientY: number,
    isCopyModifier: boolean,
  ) => void;
  onSlotDragEnd?: () => void;
  onTouchSlotDragMove?: (
    clientX: number,
    clientY: number,
    hover: StreamSlotDropHover | null,
  ) => void;
  onTouchDropSlotToTab?: (
    drag: ActiveStreamSlotDrag,
    targetTabKey: string,
  ) => void;
  onCanvasInteract?: () => void;
  audioTracks?: AudioTrackRecord[];
  audioTrackById?: Map<string, AudioTrackRecord>;
  availableAudioTrackIds?: Set<string>;
  canPullCloudAudio?: boolean;
  downloadingAudioIds?: Set<string>;
  onPullAudioStream?: (stream: StreamItem) => void;
  onRelinkAudioStream?: (stream: StreamItem) => void;
  onOpenAddSourceModal?: () => void;
  onReplaceSlots?: (updater: (slots: StackSlot[]) => StackSlot[]) => void;
  onDropPlaylistToTab?: (presetId: string) => void;
  onOpenQueueDrawer?: (slotId: string) => void;
  onSaveQueueAsPlaylist?: (slotId: string) => void;
  onConvertSlotToQueue?: (slotId: string) => void;
  onUnwrapQueue?: (slotId: string) => void;
}

function resolveCardDropZone(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  singleColDropAxis: boolean,
): "before" | "after" | "queue" {
  if (singleColDropAxis) {
    const h = Math.max(1, rect.height);
    const ratio = (clientY - rect.top) / h;
    if (ratio < 0.25) return "before";
    if (ratio > 0.75) return "after";
    return "queue";
  }
  const w = Math.max(1, rect.width);
  const ratio = (clientX - rect.left) / w;
  if (ratio < 0.25) return "before";
  if (ratio > 0.75) return "after";
  return "queue";
}

function resolveGridColumns(
  layoutMode: StreamLayoutMode,
  count: number,
  customCols: number,
): number {
  switch (layoutMode) {
    case "1":
    case "1x1":
      return 1;
    case "2":
    case "2x2":
      return 2;
    case "3x2":
    case "3x3":
      return 3;
    case "4x4":
      return 4;
    case "5x5":
      return 5;
    case "6x6":
      return 6;
    case "7x7":
      return 7;
    case "8x8":
      return 8;
    case "custom":
      return Math.max(1, Math.min(8, customCols || 2));
    case "spotlight":
      return 2;
    case "auto":
    default:
      if (count <= 1) return 1;
      if (count <= 4) return 2;
      if (count <= 9) return 3;
      return 4;
  }
}

export const StreamerTabCanvas: React.FC<StreamerTabCanvasProps> = ({
  tabKey,
  tabLabel,
  slots,
  viewMode,
  gridDensity = "comfortable",
  mobileGridCols = 1,
  layoutMode,
  customCols,
  sizingMode,
  playerMode,
  sortMode = "custom",
  lowPowerMode = false,
  queueCoverLimit = 4,
  isAndroidBackgrounded = false,
  throttleBackgroundUi = true,
  sleepTimerActive = false,
  masterVolume,
  sleepFadeMultiplier,
  isVisible,
  isDesktopGridViewport,
  streamById,
  recentVaultStreams = [],
  pinnedPlaylists = [],
  firstSortedPlaylist,
  onBrowseVault,
  onLoadFirstPlaylist,
  onQuickAddUrl,
  onStackStreamToTab,
  onUpdateStream,
  onIncrementListen,
  onUpdateSlot,
  onUpdateAllSlots,
  onRemoveSlot,
  onReorderSlots,
  onNotify,
  onRuntimeChange,
  onRegisterController,
  onQuickEditStream,
  onToggleFavoriteStream,
  onChangeMasterVolume,
  onQuietLayer,
  onBalanceAll,
  onSlotDragStart,
  onSlotDragEnd,
  onTouchSlotDragMove,
  onTouchDropSlotToTab,
  onCanvasInteract,
  audioTracks = [],
  audioTrackById,
  availableAudioTrackIds,
  canPullCloudAudio = false,
  downloadingAudioIds,
  onPullAudioStream,
  onRelinkAudioStream,
  onOpenAddSourceModal,
  onReplaceSlots,
  onDropPlaylistToTab,
  onOpenQueueDrawer,
  onSaveQueueAsPlaylist,
  onConvertSlotToQueue,
  onUnwrapQueue,
}) => {
  const onCanvasInteractRef = useRef(onCanvasInteract);
  onCanvasInteractRef.current = onCanvasInteract;
  const masterSliderRef = useRef<HTMLDivElement | null>(null);
  const activeMasterPointerIdRef = useRef<number | null>(null);
  const pendingMasterTouchRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
  } | null>(null);

  const computeMasterVolFromClientX = (clientX: number): number => {
    const el = masterSliderRef.current;
    if (!el) return masterVolume;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return masterVolume;
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(frac * 100);
  };

  const activeSlots = useMemo(() => {
    const valid = slots.filter((sl) => streamById.has(sl.streamId));
    if (sortMode !== "lastPlayed") return valid;
    return valid
      .map((sl, originalIdx) => {
        const raw = streamById.get(sl.streamId)?.lastListenedAt;
        const ts = raw ? Date.parse(raw) : 0;
        return { sl, originalIdx, ts: Number.isFinite(ts) ? ts : 0 };
      })
      .sort((a, b) => {
        if (b.ts !== a.ts) return b.ts - a.ts;
        return a.originalIdx - b.originalIdx;
      })
      .map((entry) => entry.sl);
  }, [slots, streamById, sortMode]);

  // Render slots in a stable DOM order keyed by slotId and use CSS `order`
  // so reordering cards NEVER moves/reloads live YouTube iframes or drops audio.
  const domOrderedSlots = useMemo<StackSlot[]>(
    () => [...activeSlots].sort((a, b) => a.slotId.localeCompare(b.slotId)),
    [activeSlots],
  );

  const slotOrderIndexById = useMemo(() => {
    const map = new Map<string, number>();
    activeSlots.forEach((sl, idx) => map.set(sl.slotId, idx));
    return map;
  }, [activeSlots]);

  const activeSlotByIdMap = useMemo(() => {
    const map = new Map<string, StackSlot>();
    for (const sl of activeSlots) map.set(sl.slotId, sl);
    return map;
  }, [activeSlots]);
  const activeSlotByIdMapRef = useRef(activeSlotByIdMap);
  activeSlotByIdMapRef.current = activeSlotByIdMap;

  const activeSlotIdSet = useMemo(
    () => new Set(activeSlots.map((sl) => sl.slotId)),
    [activeSlots],
  );

  // Runtime audio & loop tracking keyed by slotId
  const [viewMuted, setViewMuted] = useState(false);
  const [allPaused, setAllPaused] = useState(false);
  const [playerStates, setPlayerStates] = useState<Record<string, number>>({});
  const [slotPlayModes, setSlotPlayModes] = useState<Record<string, QueuePlayMode>>(
    () => getQueueSlotPlayModesSnapshot(),
  );
  const [layerStates, setLayerStates] = useState<Record<string, QueueLayerState>>(
    () => getQueueLayerStatesSnapshot(),
  );
  const prevSlotPlayModesRef = useRef<Record<string, QueuePlayMode>>(slotPlayModes);

  useEffect(() => {
    return subscribeQueueLayerPrefs(() => {
      setSlotPlayModes(getQueueSlotPlayModesSnapshot());
      setLayerStates(getQueueLayerStatesSnapshot());
    });
  }, []);
  const [playbackProgress, setPlaybackProgress] = useState<
    Record<string, { currentTime: number; duration: number }>
  >({});
  const [completedLoops, setCompletedLoops] = useState<Record<string, number>>(
    {},
  );
  const [loopDoneMap, setLoopDoneMap] = useState<Record<string, boolean>>({});
  const [stopNonces, setStopNonces] = useState<Record<string, number>>({});
  const [simultaneousStopSignal, setSimultaneousStopSignal] = useState<{
    slotId: string | "all";
    nonce: number;
  } | null>(null);
  const [cardContextMenu, setCardContextMenu] = useState<{
    slotId: string;
    x: number;
    y: number;
  } | null>(null);

  const [emptyQuickUrl, setEmptyQuickUrl] = useState("");
  const [emptyQuickBusy, setEmptyQuickBusy] = useState(false);
  const [isVaultDragOverCanvas, setIsVaultDragOverCanvas] = useState(false);
  const [isPlaylistDragOverCanvas, setIsPlaylistDragOverCanvas] = useState(false);

  const pendingQueueAutoplayRef = useRef<Record<string, boolean>>({});
  const queueSkipAttemptsRef = useRef<Record<string, number>>({});
  const queueSkipTimerRef = useRef<Record<string, number>>({});
  const queueTrackTimesRef = useRef<Record<string, number>>({});
  const ignoreZeroResumeUntilRef = useRef<Record<string, number>>({});

  const iframeRefs = useRef<Record<string, HTMLIFrameElement | null>>({});
  const iframeWindowToSlotRef = useRef<WeakMap<Window, string>>(new WeakMap());
  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const audioMetaSeekedRef = useRef<Set<string>>(new Set());
  const resolvedAudioCacheRef = useRef<
    Record<string, { key: string; url: string; revoke: () => void }>
  >({});
  const [resolvedAudioUrlMap, setResolvedAudioUrlMap] = useState<
    Record<string, string>
  >({});
  const pausedSlotIdsRef = useRef<string[]>([]);
  const handshakeTimersRef = useRef<Record<string, number[]>>({});
  const allPausedRef = useRef(allPaused);
  allPausedRef.current = allPaused;
  const playerStatesRef = useRef(playerStates);
  playerStatesRef.current = playerStates;
  const intentionalPauseUntilRef = useRef<number>(0);
  const lastBackgroundAtRef = useRef<number>(0);
  const preBackgroundPlayingRef = useRef<Set<string>>(new Set());
  const playingIntentsRef = useRef<Set<string>>(new Set());
  const backgroundRecoveryCountsRef = useRef<Record<string, number>>({});
  const backgroundRecoveryTimersRef = useRef<Record<string, number>>({});

  const isMobilePlayback = isAndroidCapacitor() || !isDesktopGridViewport;
  const shouldThrottleProgress = Boolean(
    isAndroidCapacitor() && isAndroidBackgrounded && throttleBackgroundUi,
  );
  const lowPowerModeRef = useRef(lowPowerMode);
  lowPowerModeRef.current = lowPowerMode;
  const isMobilePlaybackRef = useRef(isMobilePlayback);
  isMobilePlaybackRef.current = isMobilePlayback;
  const shouldThrottleProgressRef = useRef(shouldThrottleProgress);
  shouldThrottleProgressRef.current = shouldThrottleProgress;
  const sleepTimerActiveRef = useRef(Boolean(sleepTimerActive));
  sleepTimerActiveRef.current = Boolean(sleepTimerActive);
  const streamByIdRef = useRef(streamById);
  streamByIdRef.current = streamById;
  const onUpdateStreamRef = useRef(onUpdateStream);
  onUpdateStreamRef.current = onUpdateStream;
  const onIncrementListenRef = useRef(onIncrementListen);
  onIncrementListenRef.current = onIncrementListen;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const historyTrackRef = useRef<
    Record<
      string,
      {
        streamId: string;
        lastWriteAtMs: number;
        lastPct: number | null;
        completedThisPlay: boolean;
      }
    >
  >({});
  const pendingProgressRef = useRef<
    Record<string, { currentTime: number; duration: number }>
  >({});
  const latestProgressRef = useRef<
    Record<string, { currentTime: number; duration: number }>
  >({});
  const lastProgressCommitAtRef = useRef<Record<string, number>>({});
  const lastSavedResumeRef = useRef<
    Record<string, { atMs: number; sec: number }>
  >({});

  const trackSlotHistory = useCallback(
    (
      slot: StackSlot,
      currentTime: number,
      duration: number,
      opts?: { completed?: boolean; forcePct?: boolean },
    ) => {
      const activeStreamId = isQueueSlot(slot)
        ? getSlotQueueStreamIds(slot)[clampQueueIndex(slot)] || slot.streamId
        : slot.streamId;
      if (!activeStreamId) return;

      const hasDur = Number.isFinite(duration) && duration > 0;
      const pct = computeStreamProgressPct(
        currentTime,
        duration,
        opts?.completed,
      );
      const reachedEnd = Boolean(opts?.completed || (hasDur && currentTime / duration >= 0.98));
      const now = Date.now();
      const prev = historyTrackRef.current[slot.slotId];
      const sameStream = Boolean(prev && prev.streamId === activeStreamId);

      // Reset completion lock when a replay/loop restarts near the beginning
      const wasCompleted =
        sameStream &&
        prev!.completedThisPlay &&
        !(hasDur && currentTime / duration < 0.2);

      // Increment listenCount strictly on 100% / completion (once per playthrough)
      if (reachedEnd) {
        if (!wasCompleted) {
          const patch: Partial<StreamItem> = {
            lastListenedAt: new Date(now).toISOString(),
            lastProgressPct: 100,
          };
          if (hasDur) {
            const existingDur = streamByIdRef.current.get(activeStreamId)?.durationSeconds;
            const roundedDur = Math.floor(duration);
            if (!existingDur || Math.abs(existingDur - roundedDur) > 2) {
              patch.durationSeconds = roundedDur;
            }
          }
          onUpdateStreamRef.current?.(activeStreamId, patch);
          onIncrementListenRef.current?.(activeStreamId);
          historyTrackRef.current[slot.slotId] = {
            streamId: activeStreamId,
            lastWriteAtMs: now,
            lastPct: 100,
            completedThisPlay: true,
          };
        }
        return;
      }

      // Skip updating progress during the first 15s (unless paused explicitly)
      const forcePct = Boolean(opts?.forcePct);
      if (!forcePct && (!Number.isFinite(currentTime) || currentTime < 15)) {
        if (!sameStream || wasCompleted !== Boolean(prev?.completedThisPlay)) {
          historyTrackRef.current[slot.slotId] = {
            streamId: activeStreamId,
            lastWriteAtMs: prev?.lastWriteAtMs ?? 0,
            lastPct: sameStream ? prev!.lastPct : null,
            completedThisPlay: false,
          };
        }
        return;
      }

      const lastWrite = sameStream ? prev!.lastWriteAtMs : 0;
      const lastPct = sameStream ? prev!.lastPct : null;
      const pctChanged = pct !== null && pct !== lastPct;
      if (!forcePct && now - lastWrite < 30_000) {
        return;
      }
      if (sameStream && !pctChanged && now - lastWrite < 60_000) {
        return;
      }

      const patch: Partial<StreamItem> = {
        lastListenedAt: new Date(now).toISOString(),
      };
      if (pct !== null) {
        patch.lastProgressPct = pct;
      }
      if (hasDur) {
        const existingDur = streamByIdRef.current.get(activeStreamId)?.durationSeconds;
        const roundedDur = Math.floor(duration);
        if (!existingDur || Math.abs(existingDur - roundedDur) > 2) {
          patch.durationSeconds = roundedDur;
        }
      }
      onUpdateStreamRef.current?.(activeStreamId, patch);
      historyTrackRef.current[slot.slotId] = {
        streamId: activeStreamId,
        lastWriteAtMs: now,
        lastPct: pct ?? lastPct,
        completedThisPlay: wasCompleted,
      };
    },
    [],
  );

  const clearSlotTimers = useCallback((slotId: string) => {
    const handshakeTimers = handshakeTimersRef.current[slotId];
    if (handshakeTimers) {
      for (const timer of handshakeTimers) {
        window.clearTimeout(timer);
      }
      delete handshakeTimersRef.current[slotId];
    }
    if (backgroundRecoveryTimersRef.current[slotId]) {
      window.clearTimeout(backgroundRecoveryTimersRef.current[slotId]);
      delete backgroundRecoveryTimersRef.current[slotId];
    }
    if (queueSkipTimerRef.current[slotId]) {
      window.clearTimeout(queueSkipTimerRef.current[slotId]);
      delete queueSkipTimerRef.current[slotId];
    }
  }, []);

  const flushSlotProgress = useCallback((slotId: string) => {
    const latest = latestProgressRef.current[slotId];
    if (!latest) return;
    delete pendingProgressRef.current[slotId];
    lastProgressCommitAtRef.current[slotId] = Date.now();
    setPlaybackProgress((prev) => {
      const cur = prev[slotId];
      if (
        cur &&
        cur.currentTime === latest.currentTime &&
        cur.duration === latest.duration
      ) {
        return prev;
      }
      return {
        ...prev,
        [slotId]: { ...latest },
      };
    });
  }, []);

  const clearSlotResumeSeconds = useCallback(
    (slotId: string, streamId: string, durationHint = 0) => {
      delete ignoreZeroResumeUntilRef.current[slotId];
      const streamObj = streamByIdRef.current.get(streamId);
      const hadSaved = Boolean(
        streamObj &&
          typeof streamObj.resumeSeconds === "number" &&
          streamObj.resumeSeconds > 0,
      );
      lastSavedResumeRef.current[slotId] = { atMs: Date.now(), sec: 0 };
      if (hadSaved || durationHint > 2700) {
        const patch: Partial<StreamItem> = { resumeSeconds: 0 };
        if (durationHint > 0) {
          patch.durationSeconds = Math.floor(durationHint);
        }
        onUpdateStreamRef.current?.(streamId, patch);
      }
    },
    [],
  );

  const persistResumeIfLongVideo = useCallback(
    (slot: StackSlot, currentTime: number, duration: number, force = false) => {
      if (duration <= 2700) return;
      const nowMs = Date.now();
      const lastSaved = lastSavedResumeRef.current[slot.slotId];
      const nearEnd = duration - currentTime <= 15;
      if (nearEnd) {
        if (!lastSaved || lastSaved.sec !== 0) {
          lastSavedResumeRef.current[slot.slotId] = { atMs: nowMs, sec: 0 };
          onUpdateStreamRef.current?.(slot.streamId, {
            resumeSeconds: 0,
            durationSeconds: Math.floor(duration),
          });
        }
      } else if (currentTime <= 15) {
        const ignoreUntil = ignoreZeroResumeUntilRef.current[slot.slotId] || 0;
        if (!force && nowMs < ignoreUntil) return;
        const streamObj = streamByIdRef.current.get(slot.streamId);
        const hadSaved = Boolean(
          (lastSaved && lastSaved.sec > 0) ||
            (streamObj?.resumeSeconds && streamObj.resumeSeconds > 0),
        );
        if (force || hadSaved) {
          lastSavedResumeRef.current[slot.slotId] = { atMs: nowMs, sec: 0 };
          onUpdateStreamRef.current?.(slot.streamId, {
            resumeSeconds: 0,
            durationSeconds: Math.floor(duration),
          });
        }
      } else {
        const targetSec = Math.floor(currentTime);
        const elapsedMs = lastSaved ? nowMs - lastSaved.atMs : Infinity;
        const deltaSec = lastSaved ? Math.abs(targetSec - lastSaved.sec) : Infinity;
        if (force || elapsedMs >= 12_000 || deltaSec >= 20) {
          lastSavedResumeRef.current[slot.slotId] = { atMs: nowMs, sec: targetSec };
          onUpdateStreamRef.current?.(slot.streamId, {
            resumeSeconds: targetSec,
            durationSeconds: Math.floor(duration),
          });
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (sleepTimerActive) return;
    // Cancel pending background recovery timers when sleep timer ends
    for (const timer of Object.values(backgroundRecoveryTimersRef.current)) {
      window.clearTimeout(timer);
    }
    backgroundRecoveryTimersRef.current = {};
  }, [sleepTimerActive]);

  const prevPlayerModeRef = useRef(playerMode);
  useEffect(() => {
    if (prevPlayerModeRef.current !== playerMode) {
      prevPlayerModeRef.current = playerMode;
      setPlayerStates({});
    }
  }, [playerMode]);

  // Detect clicks inside native YouTube iframes on the visible tab (iframes steal window focus)
  useEffect(() => {
    if (!isVisible) return;
    const handleWindowBlur = () => {
      window.setTimeout(() => {
        const active = document.activeElement;
        if (!active || active.tagName !== "IFRAME") return;
        const iframes = Object.values(iframeRefs.current);
        if (iframes.some((el) => el === active)) {
          onCanvasInteractRef.current?.();
        }
      }, 0);
    };
    window.addEventListener("blur", handleWindowBlur);
    return () => window.removeEventListener("blur", handleWindowBlur);
  }, [isVisible]);

  const markIntentionalPause = useCallback(() => {
    intentionalPauseUntilRef.current = Date.now() + 2000;
    preBackgroundPlayingRef.current.clear();
    playingIntentsRef.current.clear();
    backgroundRecoveryCountsRef.current = {};
    for (const timer of Object.values(backgroundRecoveryTimersRef.current)) {
      window.clearTimeout(timer);
    }
    backgroundRecoveryTimersRef.current = {};
  }, []);

  // Drag-and-drop reorder state (keyed by slotId)
  const activeDragSlotIdRef = useRef<string | null>(null);
  const dragStartRafRef = useRef<number | null>(null);
  const slotElRefs = useRef<Map<string, HTMLElement>>(new Map());
  const slotsGridRef = useRef<HTMLDivElement | null>(null);
  const canvasScrollRef = useRef<HTMLDivElement | null>(null);
  const touchDragPointerRef = useRef<{ x: number; y: number } | null>(null);
  const [draggingSlotId, setDraggingSlotId] = useState<string | null>(null);
  const [slotDropTarget, setSlotDropTarget] = useState<{
    slotId: string;
    position: "before" | "after" | "queue";
  } | null>(null);

  const clearSlotDragState = useCallback(() => {
    if (dragStartRafRef.current !== null) {
      window.cancelAnimationFrame(dragStartRafRef.current);
      dragStartRafRef.current = null;
    }
    activeDragSlotIdRef.current = null;
    touchDragPointerRef.current = null;
    setDraggingSlotId(null);
    setSlotDropTarget(null);
    onSlotDragEnd?.();
  }, [onSlotDragEnd]);

  useEffect(() => {
    window.addEventListener("dragend", clearSlotDragState);
    window.addEventListener("drop", clearSlotDragState);
    window.addEventListener("blur", clearSlotDragState);
    return () => {
      if (dragStartRafRef.current !== null) {
        window.cancelAnimationFrame(dragStartRafRef.current);
      }
      window.removeEventListener("dragend", clearSlotDragState);
      window.removeEventListener("drop", clearSlotDragState);
      window.removeEventListener("blur", clearSlotDragState);
    };
  }, [clearSlotDragState]);

  // Refs for stable access inside window message & load callbacks
  const activeSlotsRef = useRef(activeSlots);
  activeSlotsRef.current = activeSlots;
  const viewMutedRef = useRef(viewMuted);
  viewMutedRef.current = viewMuted;
  const masterVolumeRef = useRef(masterVolume);
  masterVolumeRef.current = masterVolume;
  const sleepFadeRef = useRef(sleepFadeMultiplier);
  sleepFadeRef.current = sleepFadeMultiplier;
  const completedLoopsRef = useRef(completedLoops);
  completedLoopsRef.current = completedLoops;
  const onUpdateSlotRef = useRef(onUpdateSlot);
  onUpdateSlotRef.current = onUpdateSlot;
  const audioTracksRef = useRef(audioTracks);
  audioTracksRef.current = audioTracks;
  const audioTrackByIdRef = useRef(audioTrackById);
  audioTrackByIdRef.current = audioTrackById;
  const availableAudioTrackIdsRef = useRef(availableAudioTrackIds);
  availableAudioTrackIdsRef.current = availableAudioTrackIds;

  useEffect(() => {
    return () => {
      for (const timer of Object.values(queueSkipTimerRef.current)) {
        window.clearTimeout(timer);
      }
      queueSkipTimerRef.current = {};
    };
  }, []);

  const applySlotAudio = useCallback(
    (
      slot: StackSlot,
      iframe: HTMLIFrameElement | null,
      fadeMult = sleepFadeRef.current,
    ) => {
      const baseVol = Math.max(
        0,
        Math.min(100, Math.round(slot.volume * (masterVolumeRef.current / 100))),
      );
      const effectiveVol = Math.max(
        0,
        Math.min(100, Math.round(baseVol * fadeMult)),
      );
      const shouldMute =
        viewMutedRef.current || slot.muted || baseVol === 0;

      const audioEl = audioRefs.current[slot.slotId] || null;
      if (audioEl) {
        audioEl.volume = Math.max(0, Math.min(1, effectiveVol / 100));
        audioEl.muted = shouldMute;
        audioEl.playbackRate = slot.playbackRate ?? 1;
      }

      if (!iframe) return;
      if (shouldMute || effectiveVol === 0) {
        sendYouTubeCommand(iframe, "mute", [], slot.slotId);
      } else {
        sendYouTubeCommand(iframe, "unMute", [], slot.slotId);
        sendYouTubeCommand(iframe, "setVolume", [effectiveVol], slot.slotId);
      }
    },
    [],
  );

  const controlSlotPlay = useCallback(
    (slot: StackSlot) => {
      const audioEl = audioRefs.current[slot.slotId] || null;
      if (audioEl) {
        applySlotAudio(slot, null, sleepFadeRef.current);
        audioEl.playbackRate = slot.playbackRate ?? 1;
        void audioEl.play().catch(() => {});
        return;
      }
      const iframe = iframeRefs.current[slot.slotId] || null;
      sendYouTubeCommand(iframe, "playVideo", [], slot.slotId);
    },
    [applySlotAudio],
  );

  const controlSlotPause = useCallback((slotId: string) => {
    const audioEl = audioRefs.current[slotId] || null;
    if (audioEl) {
      audioEl.pause();
      return;
    }
    const iframe = iframeRefs.current[slotId] || null;
    sendYouTubeCommand(iframe, "pauseVideo", [], slotId);
  }, []);

  const controlSlotSeek = useCallback((slotId: string, seconds: number) => {
    const safeSeconds = Math.max(0, seconds);
    const audioEl = audioRefs.current[slotId] || null;
    if (audioEl) {
      const dur = Number.isFinite(audioEl.duration) ? audioEl.duration : Infinity;
      audioEl.currentTime = Math.min(dur, safeSeconds);
      return;
    }
    const iframe = iframeRefs.current[slotId] || null;
    sendYouTubeCommand(iframe, "seekTo", [safeSeconds, true], slotId);
  }, []);

  const controlSlotMute = useCallback((slotId: string) => {
    const audioEl = audioRefs.current[slotId] || null;
    if (audioEl) {
      audioEl.muted = true;
      return;
    }
    const iframe = iframeRefs.current[slotId] || null;
    sendYouTubeCommand(iframe, "mute", [], slotId);
  }, []);

  // Resolve and cache local playback URLs for audio StreamItems
  useEffect(() => {
    let cancelled = false;
    const desired = new Map<
      string,
      { key: string; track: AudioTrackRecord }
    >();

    for (const slot of activeSlots) {
      const stream = streamById.get(slot.streamId);
      if (!stream || !isAudioStreamItem(stream)) continue;
      const matched = findMatchedAudioTrack(
        stream,
        audioTracks,
        audioTrackById,
      );
      if (!matched || !availableAudioTrackIds?.has(matched.id)) continue;
      const key = `${slot.slotId}::${matched.id}::${matched.externalUri || matched.fileHash || ""}`;
      desired.set(slot.slotId, { key, track: matched });
    }

    // Revoke stale URLs no longer desired
    let urlMapChanged = false;
    for (const slotId of Object.keys(resolvedAudioCacheRef.current)) {
      const target = desired.get(slotId);
      if (!target || resolvedAudioCacheRef.current[slotId].key !== target.key) {
        try {
          resolvedAudioCacheRef.current[slotId].revoke();
        } catch {
          // ignore
        }
        delete resolvedAudioCacheRef.current[slotId];
        urlMapChanged = true;
      }
    }

    const syncUrlState = () => {
      const next: Record<string, string> = {};
      for (const [sid, entry] of Object.entries(resolvedAudioCacheRef.current)) {
        next[sid] = entry.url;
      }
      setResolvedAudioUrlMap((prev) => {
        const prevKeys = Object.keys(prev);
        const nextKeys = Object.keys(next);
        if (
          prevKeys.length === nextKeys.length &&
          nextKeys.every((k) => prev[k] === next[k])
        ) {
          return prev;
        }
        return next;
      });
    };

    if (urlMapChanged) {
      syncUrlState();
    }

    for (const [slotId, target] of desired.entries()) {
      const cached = resolvedAudioCacheRef.current[slotId];
      if (cached && cached.key === target.key) continue;
      void resolveAudioPlaybackUrl(target.track)
        .then((res) => {
          if (cancelled) {
            try {
              res.revoke();
            } catch {
              // ignore
            }
            return;
          }
          const prev = resolvedAudioCacheRef.current[slotId];
          if (prev) {
            try {
              prev.revoke();
            } catch {
              // ignore
            }
          }
          resolvedAudioCacheRef.current[slotId] = {
            key: target.key,
            url: res.url,
            revoke: res.revoke,
          };
          syncUrlState();
        })
        .catch(() => {
          // Missing binary will stay flagged as unavailable
        });
    }

    return () => {
      cancelled = true;
    };
  }, [activeSlots, streamById, audioTracks, audioTrackById, availableAudioTrackIds]);

  useEffect(() => {
    const cacheRef = resolvedAudioCacheRef;
    return () => {
      for (const entry of Object.values(cacheRef.current)) {
        try {
          entry.revoke();
        } catch {
          // ignore
        }
      }
      cacheRef.current = {};
    };
  }, []);

  // Re-sync volume/mute commands whenever slot volumes, mutes, masterVolume, viewMuted, fade, or resolved audio URLs change
  useEffect(() => {
    for (const slot of activeSlots) {
      const iframe = iframeRefs.current[slot.slotId] || null;
      const audioEl = audioRefs.current[slot.slotId] || null;
      if (iframe || audioEl) {
        applySlotAudio(slot, iframe, sleepFadeMultiplier);
      }
    }
  }, [
    activeSlots,
    masterVolume,
    viewMuted,
    sleepFadeMultiplier,
    resolvedAudioUrlMap,
    applySlotAudio,
  ]);

  // Re-sync playback speeds whenever slot.playbackRate changes
  useEffect(() => {
    for (const slot of activeSlots) {
      const audioEl = audioRefs.current[slot.slotId] || null;
      if (audioEl) {
        audioEl.playbackRate = slot.playbackRate ?? 1;
      }
      const iframe = iframeRefs.current[slot.slotId] || null;
      if (iframe) {
        sendYouTubeCommand(
          iframe,
          "setPlaybackRate",
          [slot.playbackRate ?? 1],
          slot.slotId,
        );
      }
    }
  }, [activeSlots, resolvedAudioUrlMap]);

  // Apply YouTube quality hint ('tiny' in Low-Power mode, 'medium' on mobile video, 'default' on desktop)
  useEffect(() => {
    const quality = lowPowerMode
      ? "tiny"
      : isMobilePlayback
        ? "medium"
        : "default";
    for (const slot of activeSlots) {
      const iframe = iframeRefs.current[slot.slotId] || null;
      if (iframe) {
        sendYouTubeCommand(iframe, "setPlaybackQuality", [quality], slot.slotId);
      }
    }
  }, [lowPowerMode, isMobilePlayback, activeSlots]);

  // Clean up runtime playback state & handshake timers when slots leave the stack
  useEffect(() => {
    setPlayerStates((prev) => {
      let changed = false;
      const next: Record<string, number> = {};
      for (const key of Object.keys(prev)) {
        if (activeSlotIdSet.has(key)) next[key] = prev[key];
        else changed = true;
      }
      return changed ? next : prev;
    });

    setPlaybackProgress((prev) => {
      let changed = false;
      const next: Record<string, { currentTime: number; duration: number }> =
        {};
      for (const key of Object.keys(prev)) {
        if (activeSlotIdSet.has(key)) next[key] = prev[key];
        else changed = true;
      }
      return changed ? next : prev;
    });

    setCompletedLoops((prev) => {
      let changed = false;
      const next: Record<string, number> = {};
      for (const key of Object.keys(prev)) {
        if (activeSlotIdSet.has(key)) next[key] = prev[key];
        else changed = true;
      }
      return changed ? next : prev;
    });

    setLoopDoneMap((prev) => {
      let changed = false;
      const next: Record<string, boolean> = {};
      for (const key of Object.keys(prev)) {
        if (activeSlotIdSet.has(key)) next[key] = prev[key];
        else changed = true;
      }
      return changed ? next : prev;
    });

    for (const key of Object.keys(handshakeTimersRef.current)) {
      if (!activeSlotIdSet.has(key)) {
        for (const timer of handshakeTimersRef.current[key]) {
          window.clearTimeout(timer);
        }
        delete handshakeTimersRef.current[key];
      }
    }

    for (const key of Object.keys(latestProgressRef.current)) {
      if (!activeSlotIdSet.has(key)) {
        delete latestProgressRef.current[key];
        delete lastSavedResumeRef.current[key];
      }
    }

    for (const key of Array.from(playingIntentsRef.current)) {
      if (!activeSlotIdSet.has(key)) {
        playingIntentsRef.current.delete(key);
        if (backgroundRecoveryTimersRef.current[key]) {
          window.clearTimeout(backgroundRecoveryTimersRef.current[key]);
          delete backgroundRecoveryTimersRef.current[key];
        }
      }
    }

    if (activeSlots.length === 0) {
      setViewMuted(false);
      setAllPaused(false);
      pausedSlotIdsRef.current = [];
      playingIntentsRef.current.clear();
    }
  }, [activeSlotIdSet, activeSlots.length]);

  // Close desktop card context menu when switching tabs, resizing to mobile, or removing slot
  useEffect(() => {
    if (!isVisible || !isDesktopGridViewport) {
      setCardContextMenu(null);
      return;
    }
    if (cardContextMenu && !activeSlotIdSet.has(cardContextMenu.slotId)) {
      setCardContextMenu(null);
    }
  }, [isVisible, isDesktopGridViewport, cardContextMenu, activeSlotIdSet]);

  // Clean up handshake & recovery timers on unmount
  useEffect(() => {
    return () => {
      for (const timers of Object.values(handshakeTimersRef.current)) {
        for (const timer of timers) {
          window.clearTimeout(timer);
        }
      }
      handshakeTimersRef.current = {};
      for (const timer of Object.values(backgroundRecoveryTimersRef.current)) {
        window.clearTimeout(timer);
      }
      backgroundRecoveryTimersRef.current = {};
    };
  }, []);

  // Flush buffered progress & sync native/iframe snapshots whenever returning to foreground
  const flushBufferedProgressAndResync = useCallback(() => {
    const buffered = pendingProgressRef.current;
    const bufferedKeys = Object.keys(buffered);
    if (bufferedKeys.length > 0) {
      pendingProgressRef.current = {};
      setPlaybackProgress((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const key of bufferedKeys) {
          const entry = buffered[key];
          const cur = next[key];
          if (
            !cur ||
            cur.currentTime !== entry.currentTime ||
            cur.duration !== entry.duration
          ) {
            next[key] = entry;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }

    for (const sl of activeSlotsRef.current) {
      const latest = latestProgressRef.current[sl.slotId];
      if (latest && latest.duration > 2700) {
        persistResumeIfLongVideo(sl, latest.currentTime, latest.duration, false);
      }
      const iframe = iframeRefs.current[sl.slotId] || null;
      if (iframe) {
        registerYouTubeListener(iframe, sl.slotId);
      }
    }
  }, [persistResumeIfLongVideo]);

  useEffect(() => {
    if (!shouldThrottleProgress) {
      flushBufferedProgressAndResync();
    }
  }, [shouldThrottleProgress, lowPowerMode, isVisible, flushBufferedProgressAndResync]);

  // Snapshot active playing streams before Android backgrounds/locks
  useEffect(() => {
    if (!isAndroidCapacitor()) return;

    const recordBackgroundTransition = () => {
      for (const sl of activeSlotsRef.current) {
        const prog = latestProgressRef.current[sl.slotId];
        if (prog && prog.duration > 2700) {
          persistResumeIfLongVideo(sl, prog.currentTime, prog.duration, true);
        }
      }
      if (
        allPausedRef.current ||
        Date.now() <= intentionalPauseUntilRef.current
      ) {
        return;
      }
      const playingSet = new Set<string>(playingIntentsRef.current);
      for (const sl of activeSlotsRef.current) {
        const st = playerStatesRef.current[sl.slotId];
        if (st === 1 || st === 3) {
          playingSet.add(sl.slotId);
        }
      }
      if (playingSet.size > 0) {
        lastBackgroundAtRef.current = Date.now();
        preBackgroundPlayingRef.current = playingSet;
        backgroundRecoveryCountsRef.current = {};
      }
    };

    const resetOnForeground = () => {
      preBackgroundPlayingRef.current.clear();
      backgroundRecoveryCountsRef.current = {};
      flushBufferedProgressAndResync();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        recordBackgroundTransition();
      } else {
        resetOnForeground();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", recordBackgroundTransition);
    window.addEventListener("pagehide", recordBackgroundTransition);
    window.addEventListener(
      "kanso:android-background",
      recordBackgroundTransition,
    );
    window.addEventListener("kanso:android-foreground", resetOnForeground);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", recordBackgroundTransition);
      window.removeEventListener("pagehide", recordBackgroundTransition);
      window.removeEventListener(
        "kanso:android-background",
        recordBackgroundTransition,
      );
      window.removeEventListener("kanso:android-foreground", resetOnForeground);
    };
  }, [flushBufferedProgressAndResync, persistResumeIfLongVideo]);

  // Listen for real-time YouTube IFrame postMessage state changes
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const parsed = parseYouTubeMessage(event);
      if (!parsed) return;

      let matchedSlotId: string | null =
        event.source && typeof event.source === "object"
          ? iframeWindowToSlotRef.current.get(event.source as Window) ?? null
          : null;

      if (!matchedSlotId) {
        for (const [slotId, iframe] of Object.entries(iframeRefs.current)) {
          if (
            iframe &&
            iframe.contentWindow &&
            iframe.contentWindow === event.source
          ) {
            matchedSlotId = slotId;
            iframeWindowToSlotRef.current.set(iframe.contentWindow, slotId);
            break;
          }
        }
      }
      if (!matchedSlotId) return;

      if (handshakeTimersRef.current[matchedSlotId]) {
        for (const timer of handshakeTimersRef.current[matchedSlotId]) {
          window.clearTimeout(timer);
        }
        delete handshakeTimersRef.current[matchedSlotId];
      }

      if (parsed.playerState !== undefined) {
        const nextState = parsed.playerState;
        const slot = activeSlotByIdMapRef.current.get(matchedSlotId);
        const iframe = iframeRefs.current[matchedSlotId] || null;

        const isBackgroundedOrTransitioning =
          document.hidden ||
          !document.hasFocus() ||
          Date.now() - lastBackgroundAtRef.current < 8000;

        if (
          nextState === 2 &&
          isAndroidCapacitor() &&
          !allPausedRef.current &&
          !sleepTimerActiveRef.current &&
          Date.now() > intentionalPauseUntilRef.current &&
          isBackgroundedOrTransitioning &&
          (preBackgroundPlayingRef.current.has(matchedSlotId) ||
            playingIntentsRef.current.has(matchedSlotId))
        ) {
          const withinLockWindow =
            Date.now() - lastBackgroundAtRef.current <= 8000;
          const retries =
            backgroundRecoveryCountsRef.current[matchedSlotId] || 0;
          if (withinLockWindow && retries < 2 && slot && iframe) {
            backgroundRecoveryCountsRef.current[matchedSlotId] = retries + 1;
            sendYouTubeCommand(iframe, "playVideo", [], matchedSlotId);
            applySlotAudio(slot, iframe, sleepFadeRef.current);
            if (backgroundRecoveryTimersRef.current[matchedSlotId]) {
              window.clearTimeout(
                backgroundRecoveryTimersRef.current[matchedSlotId],
              );
            }
            backgroundRecoveryTimersRef.current[matchedSlotId] =
              window.setTimeout(() => {
                delete backgroundRecoveryTimersRef.current[matchedSlotId!];
                if (
                  !allPausedRef.current &&
                  !sleepTimerActiveRef.current &&
                  Date.now() > intentionalPauseUntilRef.current &&
                  playingIntentsRef.current.has(matchedSlotId!)
                ) {
                  const latestIframe =
                    iframeRefs.current[matchedSlotId!] || null;
                  const latestSlot =
                    activeSlotByIdMapRef.current.get(matchedSlotId!);
                  if (latestIframe && latestSlot) {
                    sendYouTubeCommand(
                      latestIframe,
                      "playVideo",
                      [],
                      matchedSlotId!,
                    );
                    applySlotAudio(
                      latestSlot,
                      latestIframe,
                      sleepFadeRef.current,
                    );
                  }
                }
              }, 250);
            return;
          }

          // Retries exhausted — halt silently without overnight summary notice
          playingIntentsRef.current.delete(matchedSlotId);
          preBackgroundPlayingRef.current.delete(matchedSlotId);
        }

        if (nextState === 1 || nextState === 3) {
          if (nextState === 1) {
            queueSkipAttemptsRef.current[matchedSlotId] = 0;
          }
          playingIntentsRef.current.add(matchedSlotId);
          setAllPaused(false);
          if (slot && iframe) {
            applySlotAudio(slot, iframe, sleepFadeRef.current);
          }
        } else if (nextState === 2) {
          playingIntentsRef.current.delete(matchedSlotId);
          flushSlotProgress(matchedSlotId);
          if (slot) {
            const prog = latestProgressRef.current[matchedSlotId];
            if (prog) {
              persistResumeIfLongVideo(slot, prog.currentTime, prog.duration, true);
              trackSlotHistory(slot, prog.currentTime, prog.duration, {
                forcePct: true,
              });
            }
          }
        } else if (nextState === 0 && slot) {
          const endProg = latestProgressRef.current[matchedSlotId];
          trackSlotHistory(
            slot,
            endProg?.currentTime ?? 0,
            endProg?.duration ?? 0,
            { completed: true, forcePct: true },
          );
          const queueIds = getSlotQueueStreamIds(slot);
          if (isQueueSlot(slot) && queueIds.length > 1) {
            const { nextIndex, wrappedLoop } = resolveNextQueueIndex(slot);
            if (wrappedLoop) {
              const nextCount = (completedLoopsRef.current[matchedSlotId] || 0) + 1;
              completedLoopsRef.current = {
                ...completedLoopsRef.current,
                [matchedSlotId!]: nextCount,
              };
              setCompletedLoops((prev) => ({
                ...prev,
                [matchedSlotId!]: nextCount,
              }));
              if (slot.loopMode !== "infinite" && nextCount >= slot.loopCount) {
                playingIntentsRef.current.delete(matchedSlotId);
                markIntentionalPause();
                setLoopDoneMap((prev) => ({ ...prev, [matchedSlotId!]: true }));
                sendYouTubeCommand(iframe, "pauseVideo", [], slot.slotId);
                setPlayerStates((prev) =>
                  prev[matchedSlotId!] === 2
                    ? prev
                    : { ...prev, [matchedSlotId!]: 2 },
                );
                return;
              }
            }
            playingIntentsRef.current.add(matchedSlotId);
            setLoopDoneMap((prev) => ({ ...prev, [matchedSlotId!]: false }));
            advanceQueueSlotRef.current(slot, nextIndex, {
              autoplay: true,
              isAutoSkip: false,
              completedPrevious: true,
            });
            return;
          }

          const nextCount = (completedLoopsRef.current[matchedSlotId] || 0) + 1;
          completedLoopsRef.current = {
            ...completedLoopsRef.current,
            [matchedSlotId!]: nextCount,
          };
          setCompletedLoops((prev) => ({
            ...prev,
            [matchedSlotId!]: nextCount,
          }));

          if (slot.loopMode === "infinite" || nextCount < slot.loopCount) {
            playingIntentsRef.current.add(matchedSlotId);
            setLoopDoneMap((prev) => ({ ...prev, [matchedSlotId!]: false }));
            sendYouTubeCommand(iframe, "seekTo", [0, true], slot.slotId);
            sendYouTubeCommand(iframe, "playVideo", [], slot.slotId);
            applySlotAudio(slot, iframe, sleepFadeRef.current);
          } else {
            playingIntentsRef.current.delete(matchedSlotId);
            markIntentionalPause();
            setLoopDoneMap((prev) => ({ ...prev, [matchedSlotId!]: true }));
            sendYouTubeCommand(iframe, "pauseVideo", [], slot.slotId);
            const prog = latestProgressRef.current[matchedSlotId];
            if (prog && prog.duration > 2700) {
              persistResumeIfLongVideo(slot, 0, prog.duration, true);
            }
          }
        }

        setPlayerStates((prev) =>
          prev[matchedSlotId!] === nextState
            ? prev
            : { ...prev, [matchedSlotId!]: nextState },
        );
      }

      if (parsed.errorCode !== undefined) {
        const slot = activeSlotByIdMapRef.current.get(matchedSlotId);
        if (slot && isQueueSlot(slot) && getSlotQueueStreamIds(slot).length > 1) {
          skipBrokenQueueTrackRef.current(
            slot,
            "YouTube track unavailable",
          );
        }
      }

      if (parsed.currentTime !== undefined || parsed.duration !== undefined) {
        const prevBuffered =
          pendingProgressRef.current[matchedSlotId] ??
          latestProgressRef.current[matchedSlotId] ?? {
            currentTime: 0,
            duration: 0,
          };
        const ignoreZeroUntil = ignoreZeroResumeUntilRef.current[matchedSlotId] || 0;
        const isTransientZero =
          parsed.currentTime !== undefined &&
          parsed.currentTime < 2 &&
          prevBuffered.currentTime > 15 &&
          Date.now() < ignoreZeroUntil;
        const nextBufferedTime =
          parsed.currentTime !== undefined && !isTransientZero
            ? parsed.currentTime
            : prevBuffered.currentTime;
        const nextBufferedDur =
          parsed.duration !== undefined && parsed.duration > 0
            ? parsed.duration
            : prevBuffered.duration;
        pendingProgressRef.current[matchedSlotId] = {
          currentTime: nextBufferedTime,
          duration: nextBufferedDur,
        };
        latestProgressRef.current[matchedSlotId] = {
          currentTime: nextBufferedTime,
          duration: nextBufferedDur,
        };

        // Skip UI/state commits completely while Android is backgrounded; flush on foreground
        if (shouldThrottleProgressRef.current) {
          return;
        }

        // Auto-save resume position for YouTube videos longer than 45 minutes (> 2700s)
        const matchedSlot = activeSlotByIdMapRef.current.get(matchedSlotId);
        if (matchedSlot) {
          trackSlotHistory(matchedSlot, nextBufferedTime, nextBufferedDur);
          if (nextBufferedDur > 2700) {
            persistResumeIfLongVideo(
              matchedSlot,
              nextBufferedTime,
              nextBufferedDur,
              false,
            );
          }
        }

        const now = Date.now();
        const lastCommit = lastProgressCommitAtRef.current[matchedSlotId] || 0;
        const throttleMs = isMobilePlaybackRef.current
          ? lowPowerModeRef.current
            ? 5_000
            : 1_000
          : 0;
        const skipRenderForThrottle =
          throttleMs > 0 &&
          parsed.event !== "initialDelivery" &&
          now - lastCommit < throttleMs;

        if (skipRenderForThrottle) {
          return;
        }

        lastProgressCommitAtRef.current[matchedSlotId] = now;
        delete pendingProgressRef.current[matchedSlotId];

        setPlaybackProgress((prev) => {
          const cur = prev[matchedSlotId!] ?? { currentTime: 0, duration: 0 };
          const nextTime =
            parsed.currentTime !== undefined
              ? parsed.currentTime
              : cur.currentTime;
          const nextDur =
            parsed.duration !== undefined && parsed.duration > 0
              ? parsed.duration
              : cur.duration;
          if (cur.currentTime === nextTime && cur.duration === nextDur) {
            return prev;
          }
          return {
            ...prev,
            [matchedSlotId!]: { currentTime: nextTime, duration: nextDur },
          };
        });
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [
    applySlotAudio,
    markIntentionalPause,
    persistResumeIfLongVideo,
  ]);

  // Native HTML5 <audio> element lifecycle handlers (matching YouTube event semantics)
  const handleAudioLoadedMetadata = useCallback(
    (slot: StackSlot, stream: StreamItem, el: HTMLAudioElement) => {
      applySlotAudio(slot, null, sleepFadeRef.current);
      const mountKey = `${slot.slotId}:${stream.audioTrackId || stream.id}`;
      if (!audioMetaSeekedRef.current.has(mountKey)) {
        audioMetaSeekedRef.current.add(mountKey);
        const initialSec =
          typeof stream.resumeSeconds === "number" && stream.resumeSeconds > 0
            ? Math.floor(stream.resumeSeconds)
            : typeof stream.startSeconds === "number" && stream.startSeconds > 0
              ? Math.floor(stream.startSeconds)
              : 0;
        if (initialSec > 0 && Number.isFinite(el.duration) && el.duration > initialSec) {
          el.currentTime = initialSec;
        }
      }
      const dur = Number.isFinite(el.duration) ? el.duration : 0;
      const cur = Number.isFinite(el.currentTime) ? el.currentTime : 0;
      latestProgressRef.current[slot.slotId] = { currentTime: cur, duration: dur };
      setPlaybackProgress((prev) => ({
        ...prev,
        [slot.slotId]: { currentTime: cur, duration: dur },
      }));
      if (pendingQueueAutoplayRef.current[slot.slotId]) {
        delete pendingQueueAutoplayRef.current[slot.slotId];
        el.playbackRate = slot.playbackRate ?? 1;
        applySlotAudio(slot, null, sleepFadeRef.current);
        void el.play().catch(() => {});
        playingIntentsRef.current.add(slot.slotId);
        setPlayerStates((prev) =>
          prev[slot.slotId] === 1 ? prev : { ...prev, [slot.slotId]: 1 },
        );
      }
    },
    [applySlotAudio],
  );

  const handleAudioTimeUpdate = useCallback(
    (slot: StackSlot, el: HTMLAudioElement) => {
      const cur = Number.isFinite(el.currentTime) ? el.currentTime : 0;
      const dur = Number.isFinite(el.duration) ? el.duration : 0;
      pendingProgressRef.current[slot.slotId] = { currentTime: cur, duration: dur };
      latestProgressRef.current[slot.slotId] = { currentTime: cur, duration: dur };
      trackSlotHistory(slot, cur, dur);

      if (dur > 2700) {
        const nowMs = Date.now();
        const lastSaved = lastSavedResumeRef.current[slot.slotId];
        const nearEnd = dur - cur <= 15;
        if (nearEnd) {
          if (!lastSaved || lastSaved.sec !== 0) {
            lastSavedResumeRef.current[slot.slotId] = { atMs: nowMs, sec: 0 };
            onUpdateStreamRef.current?.(slot.streamId, {
              resumeSeconds: 0,
              durationSeconds: Math.floor(dur),
            });
          }
        } else if (cur > 15) {
          const targetSec = Math.floor(cur);
          const elapsedMs = lastSaved ? nowMs - lastSaved.atMs : Infinity;
          const deltaSec = lastSaved ? Math.abs(targetSec - lastSaved.sec) : Infinity;
          if (elapsedMs >= 12_000 || deltaSec >= 20) {
            lastSavedResumeRef.current[slot.slotId] = { atMs: nowMs, sec: targetSec };
            onUpdateStreamRef.current?.(slot.streamId, {
              resumeSeconds: targetSec,
              durationSeconds: Math.floor(dur),
            });
          }
        }
      }

      const now = Date.now();
      const lastCommit = lastProgressCommitAtRef.current[slot.slotId] || 0;
      const throttleMs = shouldThrottleProgressRef.current
        ? Infinity
        : isMobilePlaybackRef.current
          ? lowPowerModeRef.current
            ? 5_000
            : 1_000
          : 0;
      if (throttleMs > 0 && now - lastCommit < throttleMs) {
        return;
      }
      lastProgressCommitAtRef.current[slot.slotId] = now;
      delete pendingProgressRef.current[slot.slotId];

      setPlaybackProgress((prev) => {
        const existing = prev[slot.slotId];
        if (existing && existing.currentTime === cur && existing.duration === dur) {
          return prev;
        }
        return { ...prev, [slot.slotId]: { currentTime: cur, duration: dur } };
      });
    },
    [],
  );

  const handleAudioPlayEvent = useCallback(
    (slot: StackSlot) => {
      queueSkipAttemptsRef.current[slot.slotId] = 0;
      playingIntentsRef.current.add(slot.slotId);
      setAllPaused(false);
      applySlotAudio(slot, null, sleepFadeRef.current);
      setPlayerStates((prev) =>
        prev[slot.slotId] === 1 ? prev : { ...prev, [slot.slotId]: 1 },
      );
    },
    [applySlotAudio],
  );

  const handleAudioPauseEvent = useCallback(
    (slot: StackSlot, el: HTMLAudioElement) => {
      if (el.ended) return;
      playingIntentsRef.current.delete(slot.slotId);
      const prog = latestProgressRef.current[slot.slotId];
      if (prog) {
        trackSlotHistory(slot, prog.currentTime, prog.duration, { forcePct: true });
      }
      if (prog && prog.duration > 2700 && prog.currentTime > 15) {
        const sec =
          prog.duration - prog.currentTime <= 15 ? 0 : Math.floor(prog.currentTime);
        lastSavedResumeRef.current[slot.slotId] = { atMs: Date.now(), sec };
        onUpdateStreamRef.current?.(slot.streamId, {
          resumeSeconds: sec,
          durationSeconds: Math.floor(prog.duration),
        });
      }
      setPlayerStates((prev) =>
        prev[slot.slotId] === 2 ? prev : { ...prev, [slot.slotId]: 2 },
      );
    },
    [trackSlotHistory],
  );

  const handleAudioEndedEvent = useCallback(
    (slot: StackSlot, el: HTMLAudioElement) => {
      const endProg = latestProgressRef.current[slot.slotId];
      trackSlotHistory(
        slot,
        endProg?.currentTime ?? el.duration ?? 0,
        endProg?.duration ?? el.duration ?? 0,
        { completed: true, forcePct: true },
      );
      const queueIds = getSlotQueueStreamIds(slot);
      if (isQueueSlot(slot) && queueIds.length > 1) {
        const { nextIndex, wrappedLoop } = resolveNextQueueIndex(slot);
        if (wrappedLoop) {
          const nextCount = (completedLoopsRef.current[slot.slotId] || 0) + 1;
          completedLoopsRef.current = {
            ...completedLoopsRef.current,
            [slot.slotId]: nextCount,
          };
          setCompletedLoops((prev) => ({
            ...prev,
            [slot.slotId]: nextCount,
          }));
          if (slot.loopMode !== "infinite" && nextCount >= slot.loopCount) {
            playingIntentsRef.current.delete(slot.slotId);
            markIntentionalPause();
            setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: true }));
            setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 2 }));
            return;
          }
        }
        playingIntentsRef.current.add(slot.slotId);
        setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: false }));
        advanceQueueSlotRef.current(slot, nextIndex, {
          autoplay: true,
          isAutoSkip: false,
          completedPrevious: true,
        });
        return;
      }

      const nextCount = (completedLoopsRef.current[slot.slotId] || 0) + 1;
      completedLoopsRef.current = {
        ...completedLoopsRef.current,
        [slot.slotId]: nextCount,
      };
      setCompletedLoops((prev) => ({
        ...prev,
        [slot.slotId]: nextCount,
      }));

      if (slot.loopMode === "infinite" || nextCount < slot.loopCount) {
        playingIntentsRef.current.add(slot.slotId);
        setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: false }));
        el.currentTime = 0;
        applySlotAudio(slot, null, sleepFadeRef.current);
        void el.play().catch(() => {});
        setPlayerStates((prev) =>
          prev[slot.slotId] === 1 ? prev : { ...prev, [slot.slotId]: 1 },
        );
      } else {
        playingIntentsRef.current.delete(slot.slotId);
        markIntentionalPause();
        setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: true }));
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 2 }));
        const prog = latestProgressRef.current[slot.slotId];
        if (prog && prog.duration > 2700) {
          lastSavedResumeRef.current[slot.slotId] = { atMs: Date.now(), sec: 0 };
          onUpdateStreamRef.current?.(slot.streamId, {
            resumeSeconds: 0,
            durationSeconds: Math.floor(prog.duration),
          });
        }
      }
    },
    [applySlotAudio, markIntentionalPause],
  );

  // Register YouTube IFrame listener & initial audio state on iframe load
  const handleIframeLoad = useCallback(
    (slot: StackSlot, iframe: HTMLIFrameElement | null) => {
      if (!iframe) return;
      const slotId = slot.slotId;
      if (handshakeTimersRef.current[slotId]) {
        for (const timer of handshakeTimersRef.current[slotId]) {
          window.clearTimeout(timer);
        }
      }

      registerYouTubeListener(iframe, slotId);
      applySlotAudio(slot, iframe, sleepFadeRef.current);
      if ((slot.playbackRate ?? 1) !== 1) {
        sendYouTubeCommand(
          iframe,
          "setPlaybackRate",
          [slot.playbackRate ?? 1],
          slotId,
        );
      }
      if (lowPowerModeRef.current) {
        sendYouTubeCommand(iframe, "setPlaybackQuality", ["tiny"], slotId);
      } else if (isMobilePlaybackRef.current) {
        sendYouTubeCommand(iframe, "setPlaybackQuality", ["medium"], slotId);
      }

      const wantsPlay = playingIntentsRef.current.has(slotId);
      const delays = wantsPlay
        ? [450, 1100, 2200, 4200]
        : [600, 2000];
      handshakeTimersRef.current[slotId] = delays.map((delayMs) =>
        window.setTimeout(() => {
          const el = iframeRefs.current[slotId] || iframe;
          registerYouTubeListener(el, slotId);
          const latestSlot =
            activeSlotsRef.current.find((sl) => sl.slotId === slotId) || slot;
          applySlotAudio(latestSlot, el, sleepFadeRef.current);
          if ((latestSlot.playbackRate ?? 1) !== 1) {
            sendYouTubeCommand(
              el,
              "setPlaybackRate",
              [latestSlot.playbackRate ?? 1],
              slotId,
            );
          }
          if (lowPowerModeRef.current) {
            sendYouTubeCommand(el, "setPlaybackQuality", ["tiny"], slotId);
          } else if (isMobilePlaybackRef.current) {
            sendYouTubeCommand(el, "setPlaybackQuality", ["medium"], slotId);
          }
          if (
            playingIntentsRef.current.has(slotId) &&
            Date.now() > intentionalPauseUntilRef.current
          ) {
            sendYouTubeCommand(el, "playVideo", [], slotId);
          }
        }, delayMs),
      );
    },
    [applySlotAudio],
  );

  // Derived audio & playback summary for this tab
  const allIndividuallyMuted = useMemo(
    () =>
      activeSlots.length > 0 &&
      activeSlots.every((sl) => sl.muted || sl.volume === 0),
    [activeSlots],
  );

  const allActiveMuted = viewMuted || allIndividuallyMuted;

  const playingSlots = useMemo(
    () =>
      activeSlots.filter((sl) => {
        const st = playerStates[sl.slotId];
        return st === 1 || st === 3;
      }),
    [activeSlots, playerStates],
  );

  const playingCount = playingSlots.length;
  const isPlaying = playingCount > 0;
  const isAllPaused = allPaused && activeSlots.length > 0 && !isPlaying;
  const usesWebViewMedia = playingCount > 0;

  // Stamp lastListenedAt whenever a slot starts playing (queue-aware)
  const prevPlayingStreamRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const currentPlayingKeys = new Set<string>();
    const prev = prevPlayingStreamRef.current;
    const nowIso = new Date().toISOString();
    for (const sl of playingSlots) {
      if (playerStates[sl.slotId] !== 1) continue;
      const activeStreamId = isQueueSlot(sl)
        ? getSlotQueueStreamIds(sl)[clampQueueIndex(sl)] || sl.streamId
        : sl.streamId;
      const playKey = `${sl.slotId}:${activeStreamId}`;
      currentPlayingKeys.add(playKey);
      if (prev.has(playKey)) continue;
      onUpdateStreamRef.current?.(activeStreamId, { lastListenedAt: nowIso });
    }
    prevPlayingStreamRef.current = currentPlayingKeys;
  }, [playingSlots, playerStates]);

  const backgroundMediaMeta = useMemo(() => {
    if (playingSlots.length === 0) {
      const fallbackSlot =
        activeSlots.find((sl) => pausedSlotIdsRef.current.includes(sl.slotId)) ||
        activeSlots[0];
      const fallbackStream = fallbackSlot
        ? streamById.get(fallbackSlot.streamId)
        : undefined;
      const pausedTitle =
        (tabKey !== "scratch" ? tabLabel : "") ||
        fallbackStream?.customLabel ||
        fallbackStream?.title ||
        "Kanso Streamer";
      return { title: pausedTitle, subtitle: "Paused" };
    }

    const firstStream = streamById.get(playingSlots[0].streamId);
    const firstTitle =
      firstStream?.customLabel || firstStream?.title || "Kanso Streamer";

    if (playingSlots.length === 1) {
      return {
        title: firstTitle,
        subtitle: firstStream?.channel
          ? `${firstStream.channel} · Playing in background`
          : "Playing in background",
      };
    }

    return {
      title: (tabKey !== "scratch" ? tabLabel : "") || firstTitle,
      subtitle: `${playingSlots.length} streams playing in background`,
    };
  }, [playingSlots, activeSlots, streamById, tabKey, tabLabel]);

  useEffect(() => {
    onRuntimeChange(tabKey, {
      tabKey,
      tabLabel,
      activeCount: activeSlots.length,
      playingCount,
      isPlaying,
      isAllPaused,
      allActiveMuted,
      usesWebViewMedia,
      primaryTitle: backgroundMediaMeta.title,
      primarySubtitle: backgroundMediaMeta.subtitle,
    });
  }, [
    tabKey,
    tabLabel,
    activeSlots.length,
    playingCount,
    isPlaying,
    isAllPaused,
    allActiveMuted,
    usesWebViewMedia,
    backgroundMediaMeta.title,
    backgroundMediaMeta.subtitle,
    onRuntimeChange,
  ]);

  const muteAll = useCallback(() => {
    if (activeSlotsRef.current.length === 0) return;
    setViewMuted(true);
    for (const sl of activeSlotsRef.current) {
      controlSlotMute(sl.slotId);
    }
  }, [controlSlotMute]);

  const handleToggleViewMute = useCallback(
    (silentToast = false) => {
      if (activeSlots.length === 0) return;

      if (!allActiveMuted) {
        muteAll();
        if (!silentToast) onNotify("Muted all streams in tab");
        return;
      }

      if (viewMuted) {
        setViewMuted(false);
        if (allIndividuallyMuted) {
          onUpdateAllSlots((sl) => ({
            ...sl,
            muted: false,
            volume: sl.volume === 0 ? 50 : sl.volume,
          }));
        } else {
          for (const sl of activeSlots) {
            if (!sl.muted && sl.volume > 0) {
              applySlotAudio(
                sl,
                iframeRefs.current[sl.slotId] || null,
                sleepFadeRef.current,
              );
            }
          }
        }
        if (!silentToast) onNotify("Unmuted streams in tab");
        return;
      }

      onUpdateAllSlots((sl) => ({
        ...sl,
        muted: false,
        volume: sl.volume === 0 ? 50 : sl.volume,
      }));
      if (!silentToast) onNotify("Unmuted all streams in tab");
    },
    [
      activeSlots,
      allActiveMuted,
      viewMuted,
      allIndividuallyMuted,
      muteAll,
      onUpdateAllSlots,
      applySlotAudio,
      onNotify,
    ],
  );

  const pauseAllStreams = useCallback(
    (silentToast = false) => {
      const currentSlots = activeSlotsRef.current;
      if (currentSlots.length === 0) return;
      markIntentionalPause();
      preBackgroundPlayingRef.current.clear();
      const currentlyPlayingIds = currentSlots
        .filter((sl) => {
          const st = playerStatesRef.current[sl.slotId];
          return st === 1 || st === 3;
        })
        .map((sl) => sl.slotId);
      if (currentlyPlayingIds.length > 0) {
        pausedSlotIdsRef.current = currentlyPlayingIds;
      }
      for (const sl of currentSlots) {
        controlSlotPause(sl.slotId);
        flushSlotProgress(sl.slotId);
      }
      allPausedRef.current = true;
      setAllPaused(true);
      setPlayerStates((prev) => {
        const next = { ...prev };
        for (const sl of currentSlots) {
          if (next[sl.slotId] === 1 || next[sl.slotId] === 3) {
            next[sl.slotId] = 2;
          }
        }
        return next;
      });
      if (!silentToast) onNotify("Paused streams in tab");
    },
    [controlSlotPause, flushSlotProgress, markIntentionalPause, onNotify],
  );

  const resumeAllStreams = useCallback(
    (silentToast = false) => {
      const currentSlots = activeSlotsRef.current;
      if (currentSlots.length === 0) return;

      const slotIdsSet = new Set(currentSlots.map((sl) => sl.slotId));
      const savedTargets = pausedSlotIdsRef.current.filter((id) =>
        slotIdsSet.has(id),
      );
      const targets =
        savedTargets.length > 0
          ? savedTargets
          : currentSlots.map((sl) => sl.slotId);

      intentionalPauseUntilRef.current = 0;
      allPausedRef.current = false;
      const resetSlotIds: string[] = [];
      const nextStatesPatch: Record<string, number> = {};

      for (const slotId of targets) {
        playingIntentsRef.current.add(slotId);
        const slot = currentSlots.find((sl) => sl.slotId === slotId);
        const needsLoopReset = Boolean(
          slot &&
            slot.loopMode === "count" &&
            (completedLoopsRef.current[slotId] || 0) >= slot.loopCount,
        );
        if (needsLoopReset) {
          resetSlotIds.push(slotId);
          controlSlotSeek(slotId, 0);
        }
        if (slot) {
          controlSlotPlay(slot);
          nextStatesPatch[slotId] = 1;
        }
      }
      if (resetSlotIds.length > 0) {
        const nextLoops = { ...completedLoopsRef.current };
        for (const id of resetSlotIds) nextLoops[id] = 0;
        completedLoopsRef.current = nextLoops;
        setCompletedLoops(nextLoops);
        setLoopDoneMap((prev) => {
          const next = { ...prev };
          for (const id of resetSlotIds) next[id] = false;
          return next;
        });
        setPlaybackProgress((prev) => {
          const next = { ...prev };
          for (const id of resetSlotIds) {
            const cur = next[id] ?? { currentTime: 0, duration: 0 };
            next[id] = { ...cur, currentTime: 0 };
          }
          return next;
        });
      }
      setAllPaused(false);
      setPlayerStates((prev) => ({ ...prev, ...nextStatesPatch }));
      if (!silentToast) onNotify("Playing streams in tab");
    },
    [controlSlotPlay, controlSlotSeek, onNotify],
  );

  const handleTogglePauseAll = useCallback(
    (silentToast = false) => {
      if (activeSlots.length === 0) return;

      const currentlyPlayingIds = activeSlots
        .filter(
          (sl) =>
            playerStates[sl.slotId] === 1 || playerStates[sl.slotId] === 3,
        )
        .map((sl) => sl.slotId);

      if (currentlyPlayingIds.length > 0 && !isAllPaused) {
        pauseAllStreams(silentToast);
        return;
      }

      resumeAllStreams(silentToast);
    },
    [
      activeSlots,
      isAllPaused,
      playerStates,
      pauseAllStreams,
      resumeAllStreams,
    ],
  );

  const handleSyncAll = useCallback(() => {
    if (activeSlots.length === 0) return;
    intentionalPauseUntilRef.current = 0;
    const nextStatesPatch: Record<string, number> = {};
    for (const slot of activeSlots) {
      playingIntentsRef.current.add(slot.slotId);
      controlSlotSeek(slot.slotId, 0);
      controlSlotPlay(slot);
      nextStatesPatch[slot.slotId] = 1;
    }
    setAllPaused(false);
    completedLoopsRef.current = {};
    setCompletedLoops({});
    setLoopDoneMap({});
    setPlayerStates((prev) => ({ ...prev, ...nextStatesPatch }));
    setPlaybackProgress((prev) => {
      const next = { ...prev };
      for (const sl of activeSlots) {
        const cur = next[sl.slotId] ?? { currentTime: 0, duration: 0 };
        next[sl.slotId] = { ...cur, currentTime: 0 };
      }
      return next;
    });
    onNotify("Synced all streams to 0:00", "success");
  }, [activeSlots, controlSlotPlay, controlSlotSeek, onNotify]);

  const stopAllStreams = useCallback(
    (silentToast = false) => {
      const currentSlots = activeSlotsRef.current;
      markIntentionalPause();
      preBackgroundPlayingRef.current.clear();
      pausedSlotIdsRef.current = [];
      playingIntentsRef.current.clear();
      allPausedRef.current = false;
      setAllPaused(false);
      completedLoopsRef.current = {};
      setCompletedLoops({});
      setLoopDoneMap({});
      queueTrackTimesRef.current = {};

      setSimultaneousStopSignal((prev) => ({
        slotId: "all",
        nonce: (prev?.nonce ?? 0) + 1,
      }));

      setStopNonces((prev) => {
        const next = { ...prev };
        for (const sl of currentSlots) {
          next[sl.slotId] = (next[sl.slotId] || 0) + 1;
        }
        return next;
      });

      for (const sl of currentSlots) {
        clearSlotTimers(sl.slotId);
        controlSlotPause(sl.slotId);
        controlSlotSeek(sl.slotId, 0);
        const prevProg = latestProgressRef.current[sl.slotId];
        clearSlotResumeSeconds(sl.slotId, sl.streamId, prevProg?.duration ?? 0);
        latestProgressRef.current[sl.slotId] = {
          currentTime: 0,
          duration: prevProg?.duration ?? 0,
        };
        delete pendingProgressRef.current[sl.slotId];
      }

      setPlayerStates((prev) => {
        const next = { ...prev };
        for (const sl of currentSlots) {
          next[sl.slotId] = 0;
        }
        return next;
      });
      setPlaybackProgress((prev) => {
        const next = { ...prev };
        for (const sl of currentSlots) {
          const cur = next[sl.slotId] ?? { currentTime: 0, duration: 0 };
          next[sl.slotId] = { ...cur, currentTime: 0 };
        }
        return next;
      });

      if (!silentToast && currentSlots.length > 0) {
        onNotify("Stopped and reset streams");
      }
    },
    [
      clearSlotResumeSeconds,
      clearSlotTimers,
      controlSlotPause,
      controlSlotSeek,
      markIntentionalPause,
      onNotify,
    ],
  );

  // Queue advancement & auto-skip logic (mixed YouTube + local Audio)
  const advanceQueueSlotRef = useRef<
    (
      slot: StackSlot,
      nextIndex: number,
      options?: {
        autoplay?: boolean;
        isAutoSkip?: boolean;
        completedPrevious?: boolean;
      },
    ) => void
  >(() => {});
  const skipBrokenQueueTrackRef = useRef<
    (slot: StackSlot, reason: string) => void
  >(() => {});

  const advanceQueueSlot = useCallback(
    (
      slot: StackSlot,
      nextIndex: number,
      options?: {
        autoplay?: boolean;
        isAutoSkip?: boolean;
        completedPrevious?: boolean;
      },
    ) => {
      const ids = getSlotQueueStreamIds(slot);
      if (ids.length === 0) return;
      const safeIdx = Math.max(0, Math.min(ids.length - 1, nextIndex));
      const nextStreamId = ids[safeIdx];
      const nextStream = streamByIdRef.current.get(nextStreamId);
      const prevStream = streamByIdRef.current.get(slot.streamId);
      const shouldAutoplay = options?.autoplay ?? true;
      const completedPrevious = Boolean(options?.completedPrevious);

      if (!options?.isAutoSkip) {
        queueSkipAttemptsRef.current[slot.slotId] = 0;
      }

      // Preserve or reset the previous track's position depending on manual jump vs natural finish
      const prevTrackKey = `${slot.slotId}::${slot.streamId}`;
      const prevProg = latestProgressRef.current[slot.slotId];
      if (completedPrevious) {
        queueTrackTimesRef.current[prevTrackKey] = 0;
        clearSlotResumeSeconds(slot.slotId, slot.streamId, prevProg?.duration ?? 0);
      } else if (prevProg && prevStream) {
        const nearEnd =
          prevProg.duration > 0 && prevProg.duration - prevProg.currentTime <= 15;
        const savedPos = nearEnd ? 0 : Math.max(0, Math.floor(prevProg.currentTime));
        queueTrackTimesRef.current[prevTrackKey] = savedPos;
        if (prevProg.duration > 2700) {
          persistResumeIfLongVideo(slot, savedPos, prevProg.duration, true);
        }
      }

      if (!nextStream) {
        skipBrokenQueueTrackRef.current(slot, "track missing");
        return;
      }

      const nextIsAudio = isAudioStreamItem(nextStream);
      if (nextIsAudio && shouldAutoplay) {
        const matched = findMatchedAudioTrack(
          nextStream,
          audioTracksRef.current,
          audioTrackByIdRef.current,
        );
        const available = Boolean(
          matched && availableAudioTrackIdsRef.current?.has(matched.id),
        );
        if (!available) {
          skipBrokenQueueTrackRef.current(slot, "audio unavailable offline");
          return;
        }
      }

      const nextTrackKey = `${slot.slotId}::${nextStreamId}`;
      const cachedNextTime = queueTrackTimesRef.current[nextTrackKey];
      const startSec =
        typeof cachedNextTime === "number" && cachedNextTime >= 0
          ? Math.floor(cachedNextTime)
          : typeof nextStream.resumeSeconds === "number" &&
              nextStream.resumeSeconds > 0
            ? Math.floor(nextStream.resumeSeconds)
            : typeof nextStream.startSeconds === "number" &&
                nextStream.startSeconds > 0
              ? Math.floor(nextStream.startSeconds)
              : 0;

      if (startSec > 15) {
        ignoreZeroResumeUntilRef.current[slot.slotId] = Date.now() + 4500;
      } else {
        delete ignoreZeroResumeUntilRef.current[slot.slotId];
      }

      // Reset progress readout to the newly selected track's starting position
      const nextDuration =
        typeof nextStream.durationSeconds === "number" &&
        nextStream.durationSeconds > 0
          ? nextStream.durationSeconds
          : 0;
      latestProgressRef.current[slot.slotId] = {
        currentTime: startSec,
        duration: nextDuration,
      };
      delete pendingProgressRef.current[slot.slotId];
      setPlaybackProgress((prev) => ({
        ...prev,
        [slot.slotId]: { currentTime: startSec, duration: nextDuration },
      }));

      const nextSlot: StackSlot = {
        ...slot,
        activeQueueIndex: safeIdx,
        streamId: nextStreamId,
      };
      onUpdateSlotRef.current(slot.slotId, {
        activeQueueIndex: safeIdx,
        streamId: nextStreamId,
      });

      if (shouldAutoplay) {
        intentionalPauseUntilRef.current = 0;
        allPausedRef.current = false;
        setAllPaused(false);
        setLoopDoneMap((prev) =>
          prev[slot.slotId] ? { ...prev, [slot.slotId]: false } : prev,
        );
        playingIntentsRef.current.add(slot.slotId);
        pendingQueueAutoplayRef.current[slot.slotId] = nextIsAudio;
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 1 }));
      } else {
        pendingQueueAutoplayRef.current[slot.slotId] = false;
      }

      const prevIsAudio = prevStream ? isAudioStreamItem(prevStream) : false;
      // Seamless iframe reuse for YouTube -> YouTube queue switches (keeps 1 iframe alive)
      if (!prevIsAudio && !nextIsAudio && nextStream.videoId) {
        const iframe = iframeRefs.current[slot.slotId] || null;
        if (iframe) {
          if (shouldAutoplay) {
            sendYouTubeCommand(
              iframe,
              "loadVideoById",
              [nextStream.videoId, startSec],
              slot.slotId,
            );
          } else {
            sendYouTubeCommand(
              iframe,
              "pauseVideo",
              [],
              slot.slotId,
            );
            sendYouTubeCommand(
              iframe,
              "loadVideoById",
              [nextStream.videoId, startSec],
              slot.slotId,
            );
            window.setTimeout(() => {
              sendYouTubeCommand(iframe, "pauseVideo", [], slot.slotId);
            }, 180);
          }
          applySlotAudio(nextSlot, iframe, sleepFadeRef.current);
          if ((nextSlot.playbackRate ?? 1) !== 1) {
            sendYouTubeCommand(
              iframe,
              "setPlaybackRate",
              [nextSlot.playbackRate ?? 1],
              slot.slotId,
            );
          }
          if (lowPowerModeRef.current) {
            sendYouTubeCommand(iframe, "setPlaybackQuality", ["tiny"], slot.slotId);
          } else if (isMobilePlaybackRef.current) {
            sendYouTubeCommand(iframe, "setPlaybackQuality", ["medium"], slot.slotId);
          }
        }
      }
    },
    [applySlotAudio, clearSlotResumeSeconds, persistResumeIfLongVideo],
  );
  advanceQueueSlotRef.current = advanceQueueSlot;

  const skipBrokenQueueTrack = useCallback(
    (slot: StackSlot, reason: string) => {
      const ids = getSlotQueueStreamIds(slot);
      if (ids.length <= 1) {
        playingIntentsRef.current.delete(slot.slotId);
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 2 }));
        onNotifyRef.current?.(`Skipped track (${reason})`, "error");
        return;
      }
      const attempts = (queueSkipAttemptsRef.current[slot.slotId] || 0) + 1;
      queueSkipAttemptsRef.current[slot.slotId] = attempts;
      if (attempts >= ids.length) {
        queueSkipAttemptsRef.current[slot.slotId] = 0;
        playingIntentsRef.current.delete(slot.slotId);
        markIntentionalPause();
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 2 }));
        onNotifyRef.current?.(
          "No playable tracks found in queue",
          "error",
        );
        return;
      }

      const brokenStream = streamByIdRef.current.get(slot.streamId);
      const brokenTitle =
        brokenStream?.customLabel || brokenStream?.title || "Track";
      onNotifyRef.current?.(
        `Skipped "${brokenTitle}" (${reason})`,
        "error",
      );

      if (queueSkipTimerRef.current[slot.slotId]) {
        window.clearTimeout(queueSkipTimerRef.current[slot.slotId]);
      }
      const { nextIndex } = resolveNextQueueIndex(slot);
      queueSkipTimerRef.current[slot.slotId] = window.setTimeout(() => {
        delete queueSkipTimerRef.current[slot.slotId];
        const latestSlot =
          activeSlotByIdMapRef.current.get(slot.slotId) ?? slot;
        advanceQueueSlotRef.current(latestSlot, nextIndex, {
          autoplay: true,
          isAutoSkip: true,
        });
      }, 150);
    },
    [markIntentionalPause],
  );
  skipBrokenQueueTrackRef.current = skipBrokenQueueTrack;

  const handleQueuePrev = useCallback(
    (slot: StackSlot) => {
      onCanvasInteractRef.current?.();
      const ids = getSlotQueueStreamIds(slot);
      if (ids.length <= 1) return;
      const st = playerStatesRef.current[slot.slotId];
      const wasPlaying = st === 1 || st === 3 || playingIntentsRef.current.has(slot.slotId);
      const prevIdx = resolvePrevQueueIndex(slot);
      advanceQueueSlot(slot, prevIdx, { autoplay: wasPlaying, isAutoSkip: false });
    },
    [advanceQueueSlot],
  );

  const handleQueueNext = useCallback(
    (slot: StackSlot) => {
      onCanvasInteractRef.current?.();
      const ids = getSlotQueueStreamIds(slot);
      if (ids.length <= 1) return;
      const st = playerStatesRef.current[slot.slotId];
      const wasPlaying = st === 1 || st === 3 || playingIntentsRef.current.has(slot.slotId);
      const { nextIndex } = resolveNextQueueIndex(slot);
      advanceQueueSlot(slot, nextIndex, { autoplay: wasPlaying, isAutoSkip: false });
    },
    [advanceQueueSlot],
  );

  const handleQueueJumpTo = useCallback(
    (slotId: string, index: number) => {
      const slot = activeSlotByIdMapRef.current.get(slotId);
      if (!slot) return;
      onCanvasInteractRef.current?.();
      advanceQueueSlot(slot, index, { autoplay: true, isAutoSkip: false });
    },
    [advanceQueueSlot],
  );

  const toggleSlotPlayPauseRef = useRef<(slotId: string) => void>(() => {});
  const seekSlotRef = useRef<(slotId: string, seconds: number) => void>(() => {});

  // Register imperative controller for parent StreamerView
  useEffect(() => {
    onRegisterController(tabKey, {
      togglePauseAll: handleTogglePauseAll,
      pauseAll: pauseAllStreams,
      resumeAll: resumeAllStreams,
      toggleMuteAll: handleToggleViewMute,
      muteAll,
      syncAll: handleSyncAll,
      stopAll: stopAllStreams,
      queuePrev: (slotId: string) => {
        const slot = activeSlotByIdMapRef.current.get(slotId);
        if (slot) handleQueuePrev(slot);
      },
      queueNext: (slotId: string) => {
        const slot = activeSlotByIdMapRef.current.get(slotId);
        if (slot) handleQueueNext(slot);
      },
      queueJumpTo: handleQueueJumpTo,
      toggleSlotPlayPause: (slotId: string) => {
        toggleSlotPlayPauseRef.current(slotId);
      },
      seekSlot: (slotId: string, seconds: number) => {
        seekSlotRef.current(slotId, seconds);
      },
      getSlotPlaybackState: (slotId: string) => {
        const st = playerStatesRef.current[slotId];
        const prog = latestProgressRef.current[slotId];
        return {
          isPlaying: st === 1 || st === 3,
          completedLoops: completedLoopsRef.current[slotId] || 0,
          currentTime: prog?.currentTime ?? 0,
          duration: prog?.duration ?? 0,
        };
      },
    });
  }, [
    tabKey,
    onRegisterController,
    handleTogglePauseAll,
    pauseAllStreams,
    resumeAllStreams,
    handleToggleViewMute,
    muteAll,
    handleSyncAll,
    stopAllStreams,
    handleQueuePrev,
    handleQueueNext,
    handleQueueJumpTo,
  ]);

  useEffect(() => {
    return () => {
      onRegisterController(tabKey, null);
    };
  }, [tabKey, onRegisterController]);

  // Reset finite loop count to 0 and restart
  const handleResetSlotLoop = useCallback(
    (slot: StackSlot) => {
      onCanvasInteractRef.current?.();
      intentionalPauseUntilRef.current = 0;
      allPausedRef.current = false;
      setAllPaused(false);

      completedLoopsRef.current = {
        ...completedLoopsRef.current,
        [slot.slotId]: 0,
      };
      setCompletedLoops((prev) => ({ ...prev, [slot.slotId]: 0 }));
      setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: false }));
      const prevProg = latestProgressRef.current[slot.slotId];
      clearSlotResumeSeconds(slot.slotId, slot.streamId, prevProg?.duration ?? 0);
      latestProgressRef.current[slot.slotId] = {
        currentTime: 0,
        duration: prevProg?.duration ?? 0,
      };
      setPlaybackProgress((prev) => {
        const cur = prev[slot.slotId] ?? { currentTime: 0, duration: 0 };
        return {
          ...prev,
          [slot.slotId]: { ...cur, currentTime: 0 },
        };
      });

      playingIntentsRef.current.add(slot.slotId);
      controlSlotSeek(slot.slotId, 0);
      controlSlotPlay(slot);
      setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 1 }));
    },
    [clearSlotResumeSeconds, controlSlotPlay, controlSlotSeek],
  );

  // Restart single slot from 0:00 without resetting finite loop counter
  const handleRestartSlotFromStart = useCallback(
    (slot: StackSlot) => {
      onCanvasInteractRef.current?.();
      intentionalPauseUntilRef.current = 0;
      allPausedRef.current = false;
      setAllPaused(false);
      setLoopDoneMap((prev) =>
        prev[slot.slotId] ? { ...prev, [slot.slotId]: false } : prev,
      );
      const prevProg = latestProgressRef.current[slot.slotId];
      clearSlotResumeSeconds(slot.slotId, slot.streamId, prevProg?.duration ?? 0);
      latestProgressRef.current[slot.slotId] = {
        currentTime: 0,
        duration: prevProg?.duration ?? 0,
      };
      setPlaybackProgress((prev) => {
        const cur = prev[slot.slotId] ?? { currentTime: 0, duration: 0 };
        return {
          ...prev,
          [slot.slotId]: { ...cur, currentTime: 0 },
        };
      });
      playingIntentsRef.current.add(slot.slotId);
      controlSlotSeek(slot.slotId, 0);
      controlSlotPlay(slot);
      setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 1 }));
    },
    [clearSlotResumeSeconds, controlSlotPlay, controlSlotSeek],
  );

  // Per-card Play/Pause toggle (controls ALL layers when Queue Folder is in Simultaneous mode)
  const handleToggleCardPlayPause = useCallback(
    (slot: StackSlot) => {
      onCanvasInteractRef.current?.();
      if (isQueueSlot(slot) && slotPlayModes[slot.slotId] === "simultaneous") {
        const qIds = getSlotQueueStreamIds(slot);
        const anyPlaying = qIds.some(
          (id) => layerStates[makeQueueLayerKey(slot.slotId, id)]?.playing,
        );
        patchAllQueueLayersForSlot(slot.slotId, qIds, (cur) => ({
          ...cur,
          playing: !anyPlaying,
        }));
        return;
      }
      const st = playerStatesRef.current[slot.slotId];
      const currentlyPlaying = st === 1 || st === 3;
      if (currentlyPlaying) {
        intentionalPauseUntilRef.current = Date.now() + 1200;
        playingIntentsRef.current.delete(slot.slotId);
        preBackgroundPlayingRef.current.delete(slot.slotId);
        controlSlotPause(slot.slotId);
        flushSlotProgress(slot.slotId);
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 2 }));
      } else {
        intentionalPauseUntilRef.current = 0;
        const finishedFinite =
          Boolean(loopDoneMap[slot.slotId]) ||
          (slot.loopMode === "count" &&
            (completedLoopsRef.current[slot.slotId] || 0) >= slot.loopCount);
        if (finishedFinite) {
          handleResetSlotLoop(slot);
          return;
        }
        allPausedRef.current = false;
        setAllPaused(false);
        setLoopDoneMap((prev) =>
          prev[slot.slotId] ? { ...prev, [slot.slotId]: false } : prev,
        );
        const prog = latestProgressRef.current[slot.slotId];
        if (prog && prog.currentTime > 15) {
          ignoreZeroResumeUntilRef.current[slot.slotId] = Date.now() + 4500;
        }
        playingIntentsRef.current.add(slot.slotId);
        controlSlotPlay(slot);
        setPlayerStates((prev) => ({
          ...prev,
          [slot.slotId]: 1,
        }));
      }
    },
    [
      controlSlotPause,
      controlSlotPlay,
      flushSlotProgress,
      handleResetSlotLoop,
      loopDoneMap,
      slotPlayModes,
      layerStates,
    ],
  );

  // Stop & reset slot playback (unmounts Low-Power iframes, clears time, resumeSeconds, and loop counter)
  const handleStopQueue = useCallback(
    (slot: StackSlot) => {
      onCanvasInteractRef.current?.();
      if (isQueueSlot(slot) && slotPlayModes[slot.slotId] === "simultaneous") {
        const qIds = getSlotQueueStreamIds(slot);
        patchAllQueueLayersForSlot(slot.slotId, qIds, (cur) => ({
          ...cur,
          playing: false,
        }));
        setSimultaneousStopSignal((prev) => ({
          slotId: slot.slotId,
          nonce: (prev?.nonce ?? 0) + 1,
        }));
        completedLoopsRef.current = {
          ...completedLoopsRef.current,
          [slot.slotId]: 0,
        };
        setCompletedLoops((prev) => ({ ...prev, [slot.slotId]: 0 }));
        setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: false }));
        return;
      }
      intentionalPauseUntilRef.current = Date.now() + 1200;
      playingIntentsRef.current.delete(slot.slotId);
      preBackgroundPlayingRef.current.delete(slot.slotId);
      clearSlotTimers(slot.slotId);
      controlSlotPause(slot.slotId);
      controlSlotSeek(slot.slotId, 0);
      const prevProg = latestProgressRef.current[slot.slotId];
      clearSlotResumeSeconds(slot.slotId, slot.streamId, prevProg?.duration ?? 0);
      const prefix = `${slot.slotId}::`;
      for (const k of Object.keys(queueTrackTimesRef.current)) {
        if (k.startsWith(prefix)) {
          delete queueTrackTimesRef.current[k];
        }
      }
      completedLoopsRef.current = {
        ...completedLoopsRef.current,
        [slot.slotId]: 0,
      };
      setCompletedLoops((prev) => ({ ...prev, [slot.slotId]: 0 }));
      setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: false }));
      latestProgressRef.current[slot.slotId] = {
        currentTime: 0,
        duration: prevProg?.duration ?? 0,
      };
      delete pendingProgressRef.current[slot.slotId];
      setPlaybackProgress((prev) => {
        const cur = prev[slot.slotId] ?? { currentTime: 0, duration: 0 };
        return {
          ...prev,
          [slot.slotId]: { ...cur, currentTime: 0 },
        };
      });
      setStopNonces((prev) => ({
        ...prev,
        [slot.slotId]: (prev[slot.slotId] || 0) + 1,
      }));
      setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 0 }));
    },
    [
      clearSlotResumeSeconds,
      clearSlotTimers,
      controlSlotPause,
      controlSlotSeek,
      slotPlayModes,
    ],
  );

  // Pause single-slot active media whenever a Queue Folder switches into Simultaneous mode
  useEffect(() => {
    const prev = prevSlotPlayModesRef.current;
    for (const [slotId, mode] of Object.entries(slotPlayModes)) {
      if (mode === "simultaneous" && prev[slotId] !== "simultaneous") {
        playingIntentsRef.current.delete(slotId);
        preBackgroundPlayingRef.current.delete(slotId);
        controlSlotPause(slotId);
        setPlayerStates((curr) => (curr[slotId] === 2 ? curr : { ...curr, [slotId]: 2 }));
      }
    }
    prevSlotPlayModesRef.current = slotPlayModes;
  }, [slotPlayModes, controlSlotPause]);
  toggleSlotPlayPauseRef.current = (slotId: string) => {
    const slot = activeSlotByIdMapRef.current.get(slotId);
    if (slot) handleToggleCardPlayPause(slot);
  };
  const handleSeekSlot = useCallback(
    (slot: StackSlot, targetSeconds: number) => {
      onCanvasInteractRef.current?.();
      const safeSeconds = Math.max(0, targetSeconds);
      setLoopDoneMap((prev) =>
        prev[slot.slotId] ? { ...prev, [slot.slotId]: false } : prev,
      );
      const prevProg = latestProgressRef.current[slot.slotId];
      const clampedLatest =
        prevProg && prevProg.duration > 0
          ? Math.min(prevProg.duration, safeSeconds)
          : safeSeconds;
      latestProgressRef.current[slot.slotId] = {
        currentTime: clampedLatest,
        duration: prevProg?.duration ?? 0,
      };
      delete pendingProgressRef.current[slot.slotId];
      if (isQueueSlot(slot)) {
        queueTrackTimesRef.current[`${slot.slotId}::${slot.streamId}`] =
          clampedLatest;
      }
      if (clampedLatest <= 15) {
        clearSlotResumeSeconds(
          slot.slotId,
          slot.streamId,
          prevProg?.duration ?? 0,
        );
      } else if (prevProg && prevProg.duration > 2700) {
        persistResumeIfLongVideo(slot, clampedLatest, prevProg.duration, true);
      }
      setPlaybackProgress((prev) => {
        const cur = prev[slot.slotId] ?? { currentTime: 0, duration: 0 };
        const clamped =
          cur.duration > 0 ? Math.min(cur.duration, safeSeconds) : safeSeconds;
        return {
          ...prev,
          [slot.slotId]: { ...cur, currentTime: clamped },
        };
      });
      controlSlotSeek(slot.slotId, safeSeconds);
    },
    [clearSlotResumeSeconds, controlSlotSeek, persistResumeIfLongVideo],
  );
  seekSlotRef.current = (slotId: string, seconds: number) => {
    const slot = activeSlotByIdMapRef.current.get(slotId);
    if (slot) handleSeekSlot(slot, seconds);
  };

  const handleToggleCardMute = useCallback(
    (slot: StackSlot) => {
      onCanvasInteractRef.current?.();
      if (viewMuted) {
        setViewMuted(false);
        onUpdateAllSlots((sl) => ({
          ...sl,
          muted: sl.slotId !== slot.slotId,
        }));
        return;
      }
      const nextMuted = !slot.muted;
      onUpdateSlot(slot.slotId, { muted: nextMuted });
      if (
        !nextMuted &&
        isQueueSlot(slot) &&
        slotPlayModes[slot.slotId] === "simultaneous"
      ) {
        const qIds = getSlotQueueStreamIds(slot);
        const allLayersMuted =
          qIds.length > 0 &&
          qIds.every((id) => layerStates[makeQueueLayerKey(slot.slotId, id)]?.muted);
        if (allLayersMuted) {
          patchAllQueueLayersForSlot(slot.slotId, qIds, (cur) => ({
            ...cur,
            muted: false,
          }));
        }
      }
    },
    [viewMuted, onUpdateAllSlots, onUpdateSlot, slotPlayModes, layerStates],
  );

  const handleChangeCardVolume = useCallback(
    (slot: StackSlot, nextVol: number) => {
      onCanvasInteractRef.current?.();
      const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
      if (viewMuted && clamped > 0) {
        setViewMuted(false);
      }
      onUpdateSlot(slot.slotId, {
        volume: clamped,
        muted: clamped === 0 ? true : false,
      });
    },
    [viewMuted, onUpdateSlot],
  );

  const handleSoloSlotToggle = useCallback(
    (slot: StackSlot) => {
      onCanvasInteractRef.current?.();
      if (activeSlots.length <= 1) return;
      const alreadySoloed =
        !viewMuted &&
        !slot.muted &&
        slot.volume > 0 &&
        activeSlots.every(
          (sl) => sl.slotId === slot.slotId || sl.muted || sl.volume === 0,
        );

      if (viewMuted) {
        setViewMuted(false);
      }

      if (alreadySoloed) {
        onUpdateAllSlots((sl) => ({
          ...sl,
          muted: false,
          volume: sl.volume === 0 ? 50 : sl.volume,
        }));
        onNotify("Unmuted all cards in tab");
        return;
      }

      onUpdateAllSlots((sl) =>
        sl.slotId === slot.slotId
          ? {
              ...sl,
              muted: false,
              volume: sl.volume === 0 ? 50 : sl.volume,
            }
          : { ...sl, muted: true },
      );
      const targetStream = streamById.get(slot.streamId);
      const label = targetStream?.customLabel || targetStream?.title || "stream";
      onNotify(`Soloed "${label}"`, "success");
    },
    [activeSlots, viewMuted, onUpdateAllSlots, streamById, onNotify],
  );

  const handleCopyStreamUrl = useCallback(
    async (stream: StreamItem) => {
      const url = getYouTubeWatchUrl(stream);
      try {
        await navigator.clipboard.writeText(url);
        onNotify("YouTube URL copied", "success");
      } catch {
        onNotify("Could not copy URL", "error");
      }
    },
    [onNotify],
  );

  const handleChangePlaybackRate = useCallback(
    (slot: StackSlot, nextRate: number) => {
      onCanvasInteractRef.current?.();
      onUpdateSlot(slot.slotId, { playbackRate: nextRate });
      const audioEl = audioRefs.current[slot.slotId] || null;
      if (audioEl) {
        audioEl.playbackRate = nextRate;
      }
      const iframe = iframeRefs.current[slot.slotId] || null;
      if (iframe) {
        sendYouTubeCommand(iframe, "setPlaybackRate", [nextRate], slot.slotId);
      }
    },
    [onUpdateSlot],
  );

  const handleSaveSlotTimestamp = useCallback(
    (
      slot: StackSlot,
      stream: StreamItem,
      seconds: number,
      durationSeconds: number,
    ) => {
      onCanvasInteractRef.current?.();
      const safeSec = Math.max(0, Math.floor(seconds));
      lastSavedResumeRef.current[slot.slotId] = { atMs: Date.now(), sec: safeSec };
      onUpdateStream?.(stream.id, {
        startSeconds: safeSec,
        ...(durationSeconds > 2700
          ? { resumeSeconds: safeSec, durationSeconds: Math.floor(durationSeconds) }
          : {}),
      });
      onNotify(
        `Saved timestamp ${formatMediaTimestamp(safeSec)} for "${stream.customLabel || stream.title}"`,
        "success",
      );
    },
    [onUpdateStream, onNotify],
  );

  const handleSetLoopMode = useCallback(
    (slot: StackSlot, nextMode: "infinite" | "count") => {
      onCanvasInteractRef.current?.();
      if (slot.loopMode !== nextMode) {
        onUpdateSlot(slot.slotId, { loopMode: nextMode });
      }
      if (nextMode === "infinite") {
        setLoopDoneMap((prev) =>
          prev[slot.slotId] ? { ...prev, [slot.slotId]: false } : prev,
        );
      } else {
        const reached =
          (completedLoopsRef.current[slot.slotId] || 0) >= slot.loopCount;
        setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: reached }));
      }
    },
    [onUpdateSlot],
  );

  const handleChangeLoopCount = useCallback(
    (slot: StackSlot, nextCount: number) => {
      onCanvasInteractRef.current?.();
      const safeCount = Math.max(1, Math.min(999, Math.round(nextCount)));
      onUpdateSlot(slot.slotId, {
        loopMode: "count",
        loopCount: safeCount,
      });
      const currentCompleted = completedLoopsRef.current[slot.slotId] || 0;
      const reached = currentCompleted >= safeCount;
      setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: reached }));
    },
    [onUpdateSlot],
  );

  const isCompactGrid = viewMode === "grid" && gridDensity === "compact";

  // Grid columns & Fit/Canvas style calculation
  const desktopColumns = useMemo(() => {
    if (isCompactGrid && layoutMode === "auto") {
      return Math.min(6, Math.max(2, activeSlots.length || 2));
    }
    return resolveGridColumns(layoutMode, activeSlots.length, customCols);
  }, [isCompactGrid, layoutMode, customCols, activeSlots.length]);

  const gridContainerStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (viewMode === "mixer" || viewMode === "table" || viewMode === "audio") return undefined;
    if (!isDesktopGridViewport) {
      const clampedMobileCols = Math.min(3, Math.max(1, mobileGridCols));
      return {
        gridTemplateColumns: `repeat(${clampedMobileCols}, minmax(0, 1fr))`,
      };
    }
    if (sizingMode === "canvas") {
      const minWidth = isCompactGrid ? 200 : 280;
      return {
        gridTemplateColumns: `repeat(${desktopColumns}, minmax(${minWidth}px, 1fr))`,
      };
    }
    return {
      gridTemplateColumns: `repeat(${desktopColumns}, minmax(0, 1fr))`,
    };
  }, [viewMode, isCompactGrid, isDesktopGridViewport, mobileGridCols, sizingMode, desktopColumns]);

  const singleColDropAxis = useMemo(() => {
    if (viewMode === "mixer" || viewMode === "table" || viewMode === "audio") return true;
    if (!isDesktopGridViewport) return mobileGridCols <= 1;
    return desktopColumns <= 1;
  }, [viewMode, isDesktopGridViewport, mobileGridCols, desktopColumns]);

  const handleReorderSlot = useCallback(
    (
      draggedSlotId: string,
      targetSlotId: string,
      position: "before" | "after",
    ) => {
      if (!draggedSlotId || !targetSlotId || draggedSlotId === targetSlotId) {
        return;
      }
      const fromIndex = activeSlots.findIndex(
        (s) => s.slotId === draggedSlotId,
      );
      const targetIdx = activeSlots.findIndex(
        (s) => s.slotId === targetSlotId,
      );
      if (fromIndex === -1 || targetIdx === -1) return;
      const adjustedTarget = targetIdx > fromIndex ? targetIdx - 1 : targetIdx;
      const toIndex =
        position === "before" ? adjustedTarget : adjustedTarget + 1;
      if (fromIndex !== toIndex) {
        onCanvasInteractRef.current?.();
        onReorderSlots(fromIndex, toIndex);
      }
    },
    [activeSlots, onReorderSlots],
  );

  const handleMergeSlotsIntoQueue = useCallback(
    (sourceSlotId: string, targetSlotId: string) => {
      if (!onReplaceSlots || !sourceSlotId || !targetSlotId || sourceSlotId === targetSlotId) {
        return;
      }
      onCanvasInteractRef.current?.();
      let addedCount = 0;
      let targetCount = 0;
      let targetName = "Queue";
      onReplaceSlots((prev) => {
        const res = mergeSlotIntoTargetSlot(prev, sourceSlotId, targetSlotId);
        if (!res) return prev;
        addedCount = res.addedCount;
        targetCount = getSlotQueueStreamIds(res.targetSlot).length;
        const activeStream = streamByIdRef.current.get(res.targetSlot.streamId);
        targetName =
          res.targetSlot.queueLabel?.trim() ||
          activeStream?.customLabel ||
          activeStream?.title ||
          "Queue";
        return res.nextSlots;
      });
      if (targetCount > 0) {
        onNotify(
          addedCount > 0
            ? `Queued into "${targetName}" (${targetCount} tracks)`
            : `Already in "${targetName}"`,
          "success",
        );
      }
    },
    [onReplaceSlots, onNotify],
  );

  const handleAppendVaultStreamToCardQueue = useCallback(
    (streamId: string, targetSlotId: string) => {
      if (!onReplaceSlots || !streamId || !targetSlotId) return;
      onCanvasInteractRef.current?.();
      let added = false;
      let targetCount = 0;
      onReplaceSlots((prev) => {
        const res = appendStreamIdToTargetSlot(prev, streamId, targetSlotId);
        if (!res) return prev;
        added = res.added;
        targetCount = getSlotQueueStreamIds(res.targetSlot).length;
        return res.nextSlots;
      });
      const stream = streamByIdRef.current.get(streamId);
      const label = stream?.customLabel || stream?.title || "Stream";
      if (targetCount > 0) {
        onNotify(
          added
            ? `Added "${label}" to queue (${targetCount} tracks)`
            : `"${label}" is already in that queue`,
          "success",
        );
      }
    },
    [onReplaceSlots, onNotify],
  );

  const resolveSlotTouchDrop = useCallback(
    (
      clientX: number,
      clientY: number,
      activeSlotId: string,
    ): { slotId: string; position: "before" | "after" | "queue" } | null => {
      if (activeSlots.length <= 1) return null;
      for (const slot of activeSlots) {
        if (slot.slotId === activeSlotId) continue;
        const el = slotElRefs.current.get(slot.slotId);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          const position = resolveCardDropZone(
            clientX,
            clientY,
            rect,
            singleColDropAxis,
          );
          return { slotId: slot.slotId, position };
        }
      }
      return null;
    },
    [activeSlots, singleColDropAxis],
  );

  const resolveExternalTabTouchDrop = useCallback(
    (clientX: number, clientY: number): StreamSlotDropHover | null => {
      if (typeof document === "undefined") return null;
      const elements = document.elementsFromPoint(clientX, clientY);
      for (const el of elements) {
        if (!(el instanceof HTMLElement)) continue;
        const dropEl = el.closest<HTMLElement>("[data-stream-slot-drop-tab]");
        if (!dropEl) continue;
        const targetTabKey = dropEl.dataset.streamSlotDropTab || "";
        if (!targetTabKey || targetTabKey === tabKey) continue;
        return {
          targetTabKey,
          targetLabel: dropEl.dataset.streamSlotDropLabel || "Playlist",
        };
      }
      return null;
    },
    [tabKey],
  );

  const isDenseGrid =
    isDesktopGridViewport &&
    viewMode !== "mixer" &&
    viewMode !== "table" &&
    viewMode !== "audio" &&
    desktopColumns >= 3;

  // Smooth rAF edge auto-scroll when dragging a stream card by touch near top/bottom edge
  useEffect(() => {
    if (!draggingSlotId) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const pt = touchDragPointerRef.current;
      const scroller = canvasScrollRef.current;
      const activeId = activeDragSlotIdRef.current;
      if (pt && scroller && activeId && scroller.scrollHeight > scroller.clientHeight + 2) {
        const rect = scroller.getBoundingClientRect();
        const zonePx = 76;
        const maxSpeed = 680;
        let vy = 0;
        if (pt.y >= rect.top - 32 && pt.y < rect.top + zonePx) {
          const ratio = Math.min(zonePx, Math.max(0, rect.top + zonePx - pt.y)) / zonePx;
          vy = -Math.pow(ratio, 1.3) * maxSpeed;
        } else if (pt.y > rect.bottom - zonePx && pt.y <= rect.bottom + 32) {
          const ratio = Math.min(zonePx, Math.max(0, pt.y - (rect.bottom - zonePx))) / zonePx;
          vy = Math.pow(ratio, 1.3) * maxSpeed;
        }
        if (vy !== 0) {
          const prevTop = scroller.scrollTop;
          scroller.scrollTop += vy * dt;
          if (scroller.scrollTop !== prevTop) {
            const externalHover = resolveExternalTabTouchDrop(pt.x, pt.y);
            if (externalHover) {
              setSlotDropTarget(null);
            } else {
              setSlotDropTarget(resolveSlotTouchDrop(pt.x, pt.y, activeId));
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [draggingSlotId, resolveExternalTabTouchDrop, resolveSlotTouchDrop]);

  const handleSubmitEmptyQuickUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = emptyQuickUrl.trim();
    if (!raw || !onQuickAddUrl) return;
    onCanvasInteractRef.current?.();
    setEmptyQuickBusy(true);
    try {
      const ok = await onQuickAddUrl(raw);
      if (ok) setEmptyQuickUrl("");
    } finally {
      setEmptyQuickBusy(false);
    }
  };

  return (
    <div
      ref={canvasScrollRef}
      aria-hidden={!isVisible}
      onDragOver={(e) => {
        if (onDropPlaylistToTab && isPlaylistDragEvent(e)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          if (!isPlaylistDragOverCanvas) setIsPlaylistDragOverCanvas(true);
          if (isVaultDragOverCanvas) setIsVaultDragOverCanvas(false);
          return;
        }
        if (!onStackStreamToTab || !isVaultStreamDragEvent(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        if (!isVaultDragOverCanvas) setIsVaultDragOverCanvas(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsVaultDragOverCanvas(false);
          setIsPlaylistDragOverCanvas(false);
        }
      }}
      onDrop={(e) => {
        if (onDropPlaylistToTab && isPlaylistDragEvent(e)) {
          const presetId = readPlaylistDragId(e);
          setIsPlaylistDragOverCanvas(false);
          setIsVaultDragOverCanvas(false);
          if (!presetId) return;
          e.preventDefault();
          e.stopPropagation();
          onCanvasInteractRef.current?.();
          onDropPlaylistToTab(presetId);
          return;
        }
        if (!onStackStreamToTab || !isVaultStreamDragEvent(e)) return;
        const streamId = readVaultStreamDragId(e);
        setIsVaultDragOverCanvas(false);
        setIsPlaylistDragOverCanvas(false);
        if (!streamId) return;
        e.preventDefault();
        e.stopPropagation();
        onCanvasInteractRef.current?.();
        onStackStreamToTab(streamId);
      }}
      className={
        isVisible
          ? `relative flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-none ${
              sizingMode === "canvas" &&
              viewMode !== "mixer" &&
              viewMode !== "table" &&
              viewMode !== "audio"
                ? "overflow-x-auto"
                : "overflow-x-hidden"
            } p-3.5 sm:p-5 ${
              isVaultDragOverCanvas || isPlaylistDragOverCanvas
                ? "ring-2 ring-inset ring-[var(--accent)] bg-[var(--accent-soft)]/15"
                : ""
            }`
          : "fixed -left-[9999px] top-0 w-px h-px opacity-0 pointer-events-none select-none overflow-hidden"
      }
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {(isVaultDragOverCanvas || isPlaylistDragOverCanvas) && isVisible && (
        <div className="pointer-events-none sticky top-2 z-30 flex justify-center">
          <div
            className="px-3 py-1 rounded-full border text-xs font-semibold shadow-sm"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }}
          >
            {isPlaylistDragOverCanvas
              ? `Drop playlist as Queue Card in “${tabLabel}”`
              : `Drop to add stream to “${tabLabel}”`}
          </div>
        </div>
      )}

      {activeSlots.length === 0 ? (
        <div className="min-h-[340px] flex flex-col items-center justify-center py-6 max-w-2xl mx-auto space-y-6">
          <div className="text-center space-y-2 max-w-md">
            <div
              className="w-12 h-12 rounded-2xl border flex items-center justify-center mx-auto"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
            >
              <LayoutGrid className="w-5 h-5" />
            </div>
            <h2 className="font-display text-base font-bold">
              {tabKey === "scratch"
                ? "Scratch Mix is empty"
                : `“${tabLabel}” has no streams yet`}
            </h2>
            <p
              className="text-xs leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              Paste one or more YouTube links below, drag streams from the
              sidebar, or pick from your recent Vault and pinned playlists.
            </p>
          </div>

          {onQuickAddUrl && (
            <form
              onSubmit={handleSubmitEmptyQuickUrl}
              className="w-full max-w-lg flex items-center gap-2"
            >
              <div className="relative flex-1 min-w-0">
                <Link2
                  className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: "var(--text-muted)" }}
                />
                <input
                  type="text"
                  value={emptyQuickUrl}
                  onChange={(e) => setEmptyQuickUrl(e.target.value)}
                  onPaste={(e) => {
                    const pasted = e.clipboardData.getData("text");
                    if (/[\r\n]/.test(pasted)) {
                      e.preventDefault();
                      const normalized = pasted
                        .split(/[\r\n]+/)
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .join(" ");
                      setEmptyQuickUrl((prev) =>
                        prev.trim() ? `${prev.trim()} ${normalized}` : normalized,
                      );
                    }
                  }}
                  placeholder="Paste YouTube URL(s) (with optional ?t= timestamp)..."
                  className="w-full h-9 pl-8 pr-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={emptyQuickBusy || !emptyQuickUrl.trim()}
                className="h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-45 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{emptyQuickBusy ? "Adding..." : "Add to Tab"}</span>
              </button>
            </form>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2">
            {onOpenAddSourceModal && (
              <button
                type="button"
                onClick={() => {
                  onCanvasInteractRef.current?.();
                  onOpenAddSourceModal();
                }}
                className="h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Stream or Import Audio</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBrowseVault}
              className="h-9 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <FolderKanban
                className="w-3.5 h-3.5"
                style={{ color: "var(--accent)" }}
              />
              <span>Browse Vault</span>
            </button>
            {tabKey === "scratch" && firstSortedPlaylist && (
              <button
                type="button"
                onClick={() => onLoadFirstPlaylist(firstSortedPlaylist.id)}
                className="h-9 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Open {firstSortedPlaylist.name}</span>
              </button>
            )}
          </div>

          {pinnedPlaylists.length > 0 && (
            <div className="w-full space-y-2">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                style={{ color: "var(--text-muted)" }}
              >
                <Pin className="w-3 h-3" style={{ color: "var(--accent)" }} />
                <span>Pinned Playlists</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {pinnedPlaylists.slice(0, 4).map((preset) => {
                  const trackCount =
                    preset.slots && preset.slots.length > 0
                      ? preset.slots.length
                      : preset.streamIds.length;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onLoadFirstPlaylist(preset.id)}
                      className="rounded-xl border p-2.5 flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <ListMusic
                          className="w-4 h-4 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {preset.name}
                          </div>
                          <div
                            className="text-[10px] font-mono tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {trackCount} {trackCount === 1 ? "track" : "tracks"}
                          </div>
                        </div>
                      </div>
                      <span
                        className="text-[11px] font-medium shrink-0"
                        style={{ color: "var(--accent)" }}
                      >
                        Open
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {recentVaultStreams.length > 0 && onStackStreamToTab && (
            <div className="w-full space-y-2">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                style={{ color: "var(--text-muted)" }}
              >
                <Clock className="w-3 h-3" style={{ color: "var(--accent)" }} />
                <span>Recent in Vault</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {recentVaultStreams.slice(0, 6).map((item) => {
                  const label = item.customLabel || item.title;
                  const itemIsAudio = isAudioStreamItem(item);
                  const matchedTrack = itemIsAudio
                    ? findMatchedAudioTrack(item, audioTracks, audioTrackById)
                    : null;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onCanvasInteractRef.current?.();
                        onStackStreamToTab(item.id);
                      }}
                      className="group rounded-xl border p-2 flex items-center gap-2.5 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div
                        className="w-12 h-8 rounded overflow-hidden shrink-0 border flex items-center justify-center"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        {itemIsAudio ? (
                          <AudioArtwork
                            title={label}
                            artist={matchedTrack?.artist || item.channel || "Local Audio"}
                            format={matchedTrack?.format || item.audioFormat || "mp3"}
                            coverDataUrl={matchedTrack?.coverDataUrl ?? null}
                            paletteIndex={matchedTrack?.coverPaletteIndex ?? 0}
                            coverStyle={matchedTrack?.coverStyle}
                            size="sm"
                            aspect="video"
                            className="w-full h-full !rounded-none !border-0"
                          />
                        ) : item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <MonitorPlay
                            className="w-3.5 h-3.5"
                            style={{ color: "var(--text-muted)" }}
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">
                          {label}
                        </div>
                        <div
                          className="text-[10px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {item.channel || (itemIsAudio ? "Local Audio" : "YouTube")}
                        </div>
                      </div>
                      <Plus
                        className="w-3.5 h-3.5 shrink-0 opacity-60 group-hover:opacity-100"
                        style={{ color: "var(--accent)" }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div
          ref={slotsGridRef}
          className={
            viewMode === "table"
              ? "flex flex-col max-w-[1400px] mx-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              : viewMode === "mixer"
                ? "flex flex-col gap-2.5 max-w-[1400px] mx-auto"
                : viewMode === "audio"
                  ? "flex flex-col gap-2.5 max-w-[1160px] mx-auto"
                  : `grid ${isCompactGrid ? "gap-2.5" : "gap-3.5"} ${
                      sizingMode === "fit" && desktopColumns === 1
                        ? "max-w-4xl mx-auto"
                        : sizingMode === "fit"
                          ? "max-w-[1800px] mx-auto"
                          : ""
                    }`
          }
          style={gridContainerStyle}
        >
          {viewMode === "mixer" && !isDesktopGridViewport && (
            <div
              className="rounded-xl border p-3 space-y-2.5"
              style={{
                order: -1,
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              aria-label="Master Mix Controls"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Master Mix
                  </span>
                  <span
                    className="text-xs font-mono tabular-nums font-semibold"
                    style={{ color: allActiveMuted ? "var(--danger)" : "var(--accent)" }}
                  >
                    {allActiveMuted ? 0 : masterVolume}%
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onQuietLayer && (
                    <button
                      type="button"
                      onClick={onQuietLayer}
                      className="h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <Volume1
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <span>Quiet 20%</span>
                    </button>
                  )}
                  {onBalanceAll && (
                    <button
                      type="button"
                      onClick={onBalanceAll}
                      className="h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <Equal
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <span>Balance 50%</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleToggleViewMute(false)}
                  className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: allActiveMuted
                      ? "var(--accent-soft)"
                      : "var(--bg-surface-subtle)",
                    borderColor: allActiveMuted
                      ? "var(--danger)"
                      : "var(--border-subtle)",
                    color: allActiveMuted ? "var(--danger)" : "var(--text-secondary)",
                  }}
                  title={allActiveMuted ? "Unmute all channels" : "Mute all channels"}
                  aria-label={allActiveMuted ? "Unmute all channels" : "Mute all channels"}
                  aria-pressed={allActiveMuted}
                >
                  {allActiveMuted ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>

                <div
                  ref={masterSliderRef}
                  role="slider"
                  tabIndex={0}
                  aria-label="Master volume"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={allActiveMuted ? 0 : masterVolume}
                  onPointerDown={(e) => {
                    if (!onChangeMasterVolume) return;
                    if (e.pointerType === "mouse") {
                      e.stopPropagation();
                      activeMasterPointerIdRef.current = e.pointerId;
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                      onChangeMasterVolume(computeMasterVolFromClientX(e.clientX));
                    } else {
                      pendingMasterTouchRef.current = {
                        pointerId: e.pointerId,
                        startX: e.clientX,
                        startY: e.clientY,
                      };
                    }
                  }}
                  onPointerMove={(e) => {
                    if (!onChangeMasterVolume) return;
                    if (activeMasterPointerIdRef.current === e.pointerId) {
                      e.stopPropagation();
                      onChangeMasterVolume(computeMasterVolFromClientX(e.clientX));
                      return;
                    }
                    const pending = pendingMasterTouchRef.current;
                    if (pending && pending.pointerId === e.pointerId) {
                      const dx = Math.abs(e.clientX - pending.startX);
                      const dy = Math.abs(e.clientY - pending.startY);
                      if (dy > 6 && dy > dx) {
                        pendingMasterTouchRef.current = null;
                        return;
                      }
                      if (dx >= 6 && dx >= dy) {
                        e.stopPropagation();
                        pendingMasterTouchRef.current = null;
                        activeMasterPointerIdRef.current = e.pointerId;
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // ignore
                        }
                        onChangeMasterVolume(computeMasterVolFromClientX(e.clientX));
                      }
                    }
                  }}
                  onPointerUp={(e) => {
                    if (!onChangeMasterVolume) return;
                    if (activeMasterPointerIdRef.current === e.pointerId) {
                      e.stopPropagation();
                      onChangeMasterVolume(computeMasterVolFromClientX(e.clientX));
                      activeMasterPointerIdRef.current = null;
                      pendingMasterTouchRef.current = null;
                      return;
                    }
                    const pending = pendingMasterTouchRef.current;
                    if (pending && pending.pointerId === e.pointerId) {
                      const moved = Math.hypot(
                        e.clientX - pending.startX,
                        e.clientY - pending.startY,
                      );
                      pendingMasterTouchRef.current = null;
                      if (moved < 6) {
                        e.stopPropagation();
                        onChangeMasterVolume(computeMasterVolFromClientX(e.clientX));
                      }
                    }
                  }}
                  onPointerCancel={(e) => {
                    if (activeMasterPointerIdRef.current === e.pointerId) {
                      activeMasterPointerIdRef.current = null;
                    }
                    if (pendingMasterTouchRef.current?.pointerId === e.pointerId) {
                      pendingMasterTouchRef.current = null;
                    }
                  }}
                  onKeyDown={(e) => {
                    if (!onChangeMasterVolume) return;
                    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                      e.preventDefault();
                      onChangeMasterVolume(Math.max(0, masterVolume - 5));
                    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                      e.preventDefault();
                      onChangeMasterVolume(Math.min(100, masterVolume + 5));
                    }
                  }}
                  className="relative flex-1 min-w-0 h-8 flex items-center touch-pan-y select-none cursor-pointer"
                >
                  <div
                    className="relative w-full h-1.5 rounded-full overflow-hidden"
                    style={{ backgroundColor: "var(--border-strong)" }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${allActiveMuted ? 0 : masterVolume}%`,
                        backgroundColor: allActiveMuted
                          ? "var(--text-muted)"
                          : "var(--accent)",
                      }}
                    />
                  </div>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full shadow-xs"
                    style={{
                      left: `${allActiveMuted ? 0 : masterVolume}%`,
                      backgroundColor: allActiveMuted
                        ? "var(--text-muted)"
                        : "var(--accent)",
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {viewMode === "table" && (
            <div
              className="hidden md:grid md:grid-cols-[72px_minmax(0,1fr)_minmax(32px,auto)_32px_92px_98px_58px] items-center gap-x-2 sticky top-0 z-20 px-3 py-2 rounded-t-[11px] border-b text-[11px] font-semibold uppercase tracking-wider select-none"
              style={{
                order: -1,
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <div>Preview</div>
              <div className="min-w-0">Title</div>
              <div className="text-center">Play</div>
              <div className="text-center">Mute</div>
              <div>Volume</div>
              <div>Loop</div>
              <div className="text-right">Remove</div>
            </div>
          )}
          {domOrderedSlots.map((slot) => {
            const stream = streamById.get(slot.streamId);
            if (!stream) return null;
            const visualIndex = slotOrderIndexById.get(slot.slotId) ?? 0;
            const dropPosition =
              slotDropTarget?.slotId === slot.slotId
                ? slotDropTarget.position
                : null;

            const slotPlayback = playbackProgress[slot.slotId];
            const slotState = playerStates[slot.slotId];
            const isSlotPlaying = slotState === 1 || slotState === 3;
            const canSoloSlot = activeSlots.length > 1;
            const isSlotSoloed =
              canSoloSlot &&
              !viewMuted &&
              !slot.muted &&
              slot.volume > 0 &&
              activeSlots.every(
                (sl) => sl.slotId === slot.slotId || sl.muted || sl.volume === 0,
              );

            const isAudio = isAudioStreamItem(stream);
            const matchedTrack = isAudio
              ? findMatchedAudioTrack(stream, audioTracks, audioTrackById)
              : null;
            const audioAvailable = Boolean(
              isAudio && matchedTrack && availableAudioTrackIds?.has(matchedTrack.id),
            );
            const downloadKey = matchedTrack?.id || stream.audioTrackId || stream.id;
            const isPullingThisAudio = Boolean(
              downloadingAudioIds?.has(downloadKey) ||
                (stream.audioTrackId && downloadingAudioIds?.has(stream.audioTrackId)),
            );

            const isQueue = isQueueSlot(slot);
            const queueIds = isQueue ? getSlotQueueStreamIds(slot) : [];
            const isSlotSimultaneous =
              isQueue && slotPlayModes[slot.slotId] === "simultaneous";
            const simultaneousPlayingCount = isSlotSimultaneous
              ? queueIds.filter(
                  (id) =>
                    (layerStates[makeQueueLayerKey(slot.slotId, id)] ??
                      DEFAULT_QUEUE_LAYER_STATE).playing,
                ).length
              : 0;
            const effectiveSlotPlaying = isSlotSimultaneous
              ? simultaneousPlayingCount > 0
              : isSlotPlaying;
            const queueCoverIds =
              queueCoverLimit === "auto"
                ? queueIds
                : queueIds.slice(0, queueCoverLimit);
            const queueItems = isQueue
              ? queueCoverIds
                  .map((id) => {
                    const qStream = streamById.get(id);
                    if (!qStream) return null;
                    const qIsAudio = isAudioStreamItem(qStream);
                    const qMatchedTrack = qIsAudio
                      ? findMatchedAudioTrack(qStream, audioTracks, audioTrackById)
                      : null;
                    return {
                      stream: qStream,
                      matchedAudioTrack: qMatchedTrack,
                    };
                  })
                  .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
              : [];

            return (
              <StreamSlotCard
                key={slot.slotId}
                slot={slot}
                stream={stream}
                index={visualIndex}
                viewMode={viewMode}
                gridDensity={gridDensity}
                cleanPlayer={playerMode === "clean"}
                lowPowerMode={lowPowerMode}
                isDenseGrid={isDenseGrid}
                isDesktopGridViewport={isDesktopGridViewport}
                isFirstRow={visualIndex === 0}
                isLastRow={visualIndex === activeSlots.length - 1 && !onOpenAddSourceModal}
                isPlaying={effectiveSlotPlaying}
                currentTime={slotPlayback?.currentTime ?? 0}
                duration={slotPlayback?.duration ?? 0}
                isGloballyMuted={viewMuted}
                completedLoops={completedLoops[slot.slotId] || 0}
                loopTargetReached={Boolean(loopDoneMap[slot.slotId])}
                isDragging={draggingSlotId === slot.slotId}
                isAnyDragging={draggingSlotId !== null}
                dropPosition={dropPosition}
                singleColDropAxis={singleColDropAxis}
                canReorder={activeSlots.length > 1}
                canDrag={true}
                matchedAudioTrack={matchedTrack}
                audioPlaybackUrl={resolvedAudioUrlMap[slot.slotId] ?? null}
                isAudioFileAvailable={audioAvailable}
                canPullCloudAudio={canPullCloudAudio}
                isPullingAudio={isPullingThisAudio}
                audioRef={(el) => {
                  audioRefs.current[slot.slotId] = el;
                }}
                onAudioLoadedMetadata={(el) =>
                  handleAudioLoadedMetadata(slot, stream, el)
                }
                onAudioTimeUpdate={(el) => handleAudioTimeUpdate(slot, el)}
                onAudioPlay={() => handleAudioPlayEvent(slot)}
                onAudioPause={(el) => handleAudioPauseEvent(slot, el)}
                onAudioEnded={(el) => handleAudioEndedEvent(slot, el)}
                onAudioError={() => {
                  if (isQueue && queueIds.length > 1) {
                    skipBrokenQueueTrack(slot, "audio error");
                  }
                }}
                isQueue={isQueue}
                queueLabel={slot.queueLabel}
                queueIndex={clampQueueIndex(slot)}
                queueCount={queueIds.length}
                queueItems={queueItems}
                queueCoverLimit={queueCoverLimit}
                isSimultaneous={isSlotSimultaneous}
                simultaneousPlayingCount={simultaneousPlayingCount}
                onQueuePrev={() => handleQueuePrev(slot)}
                onQueueNext={() => handleQueueNext(slot)}
                onStopQueue={isQueue ? () => handleStopQueue(slot) : undefined}
                onStopSlot={() => handleStopQueue(slot)}
                stopNonce={stopNonces[slot.slotId] || 0}
                onOpenQueueDrawer={
                  onOpenQueueDrawer ? () => onOpenQueueDrawer(slot.slotId) : undefined
                }
                onPullAudio={
                  onPullAudioStream ? () => onPullAudioStream(stream) : undefined
                }
                onRelinkAudio={
                  onRelinkAudioStream ? () => onRelinkAudioStream(stream) : undefined
                }
                onOpenInAudio={
                  isAudio && (matchedTrack?.id || stream.audioTrackId)
                    ? () =>
                        emitDomainJump({
                          sourceKind: "audio",
                          sourceId: matchedTrack?.id || stream.audioTrackId || "",
                          viewId: "audio",
                        })
                    : undefined
                }
                cardRef={(el) => {
                  if (el) slotElRefs.current.set(slot.slotId, el);
                  else slotElRefs.current.delete(slot.slotId);
                }}
                iframeRef={(el) => {
                  iframeRefs.current[slot.slotId] = el;
                  if (el && el.contentWindow) {
                    iframeWindowToSlotRef.current.set(el.contentWindow, slot.slotId);
                  }
                }}
                onIframeLoad={(el) => handleIframeLoad(slot, el)}
                onDragStart={(e) => {
                  const slotIsQueue = isQueueSlot(slot);
                  const queueIds = getSlotQueueStreamIds(slot);
                  const streamTitle = slotIsQueue
                    ? slot.queueLabel?.trim() || `Queue (${queueIds.length})`
                    : stream.customLabel || stream.title;
                  const payload: ActiveStreamSlotDrag = {
                    sourceTabKey: tabKey,
                    slotId: slot.slotId,
                    streamId: slot.streamId,
                    title: streamTitle,
                    isQueue: slotIsQueue,
                    queueCount: queueIds.length,
                  };
                  e.dataTransfer.setData(STREAM_SLOT_DRAG_MIME, slot.slotId);
                  e.dataTransfer.setData(
                    STREAM_SLOT_PAYLOAD_MIME,
                    JSON.stringify(payload),
                  );
                  e.dataTransfer.effectAllowed = "copyMove";
                  activeDragSlotIdRef.current = slot.slotId;
                  setSlotDropTarget(null);
                  onSlotDragStart?.(
                    payload,
                    e.clientX,
                    e.clientY,
                    e.altKey || e.ctrlKey,
                  );
                  if (dragStartRafRef.current !== null) {
                    window.cancelAnimationFrame(dragStartRafRef.current);
                  }
                  dragStartRafRef.current = window.requestAnimationFrame(() => {
                    dragStartRafRef.current = null;
                    if (activeDragSlotIdRef.current === slot.slotId) {
                      setDraggingSlotId(slot.slotId);
                    }
                  });
                }}
                onDragOver={(e) => {
                  if (onReplaceSlots && isVaultStreamDragEvent(e)) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const zone = resolveCardDropZone(
                      e.clientX,
                      e.clientY,
                      rect,
                      singleColDropAxis,
                    );
                    if (zone === "queue") {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = "copy";
                      if (isVaultDragOverCanvas) setIsVaultDragOverCanvas(false);
                      setSlotDropTarget((prev) =>
                        prev?.slotId === slot.slotId && prev.position === "queue"
                          ? prev
                          : { slotId: slot.slotId, position: "queue" },
                      );
                    } else {
                      setSlotDropTarget((prev) =>
                        prev?.slotId === slot.slotId ? null : prev,
                      );
                    }
                    return;
                  }
                  if (activeSlots.length <= 1) return;
                  const hasSlotType =
                    Array.from(e.dataTransfer.types).includes(
                      STREAM_SLOT_DRAG_MIME,
                    ) || Boolean(activeDragSlotIdRef.current);
                  if (!hasSlotType) return;
                  const activeId = activeDragSlotIdRef.current;
                  if (!activeId || activeId === slot.slotId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  const rect = e.currentTarget.getBoundingClientRect();
                  const position = resolveCardDropZone(
                    e.clientX,
                    e.clientY,
                    rect,
                    singleColDropAxis,
                  );
                  setSlotDropTarget((prev) =>
                    prev?.slotId === slot.slotId && prev.position === position
                      ? prev
                      : { slotId: slot.slotId, position },
                  );
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setSlotDropTarget((prev) =>
                      prev?.slotId === slot.slotId ? null : prev,
                    );
                  }
                }}
                onDrop={(e) => {
                  if (onReplaceSlots && isVaultStreamDragEvent(e)) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const zone = resolveCardDropZone(
                      e.clientX,
                      e.clientY,
                      rect,
                      singleColDropAxis,
                    );
                    if (zone === "queue") {
                      const streamId = readVaultStreamDragId(e);
                      clearSlotDragState();
                      setIsVaultDragOverCanvas(false);
                      if (!streamId) return;
                      e.preventDefault();
                      e.stopPropagation();
                      handleAppendVaultStreamToCardQueue(streamId, slot.slotId);
                    }
                    return;
                  }
                  if (activeSlots.length <= 1) return;
                  const hasSlotType =
                    Array.from(e.dataTransfer.types).includes(
                      STREAM_SLOT_DRAG_MIME,
                    ) || Boolean(activeDragSlotIdRef.current);
                  if (!hasSlotType) return;
                  const draggedId =
                    e.dataTransfer.getData(STREAM_SLOT_DRAG_MIME) ||
                    activeDragSlotIdRef.current;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const position = resolveCardDropZone(
                    e.clientX,
                    e.clientY,
                    rect,
                    singleColDropAxis,
                  );
                  clearSlotDragState();
                  if (!draggedId || draggedId === slot.slotId) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (position === "queue" && onReplaceSlots) {
                    handleMergeSlotsIntoQueue(draggedId, slot.slotId);
                  } else {
                    handleReorderSlot(
                      draggedId,
                      slot.slotId,
                      position === "queue" ? "after" : position,
                    );
                  }
                }}
                onDragEnd={clearSlotDragState}
                onHeaderTouchDragStart={(clientX, clientY) => {
                  const slotIsQueue = isQueueSlot(slot);
                  const queueIds = getSlotQueueStreamIds(slot);
                  const streamTitle = slotIsQueue
                    ? slot.queueLabel?.trim() || `Queue (${queueIds.length})`
                    : stream.customLabel || stream.title;
                  activeDragSlotIdRef.current = slot.slotId;
                  touchDragPointerRef.current = { x: clientX, y: clientY };
                  setDraggingSlotId(slot.slotId);
                  setSlotDropTarget(null);
                  onSlotDragStart?.(
                    {
                      sourceTabKey: tabKey,
                      slotId: slot.slotId,
                      streamId: slot.streamId,
                      title: streamTitle,
                      isQueue: slotIsQueue,
                      queueCount: queueIds.length,
                    },
                    clientX,
                    clientY,
                    false,
                  );
                }}
                onHeaderTouchDragMove={(clientX, clientY) => {
                  if (activeDragSlotIdRef.current !== slot.slotId) return;
                  touchDragPointerRef.current = { x: clientX, y: clientY };
                  const externalHover = resolveExternalTabTouchDrop(
                    clientX,
                    clientY,
                  );
                  onTouchSlotDragMove?.(clientX, clientY, externalHover);
                  if (externalHover) {
                    setSlotDropTarget(null);
                  } else {
                    setSlotDropTarget(
                      resolveSlotTouchDrop(clientX, clientY, slot.slotId),
                    );
                  }
                }}
                onHeaderTouchDragEnd={(clientX, clientY) => {
                  if (activeDragSlotIdRef.current === slot.slotId) {
                    const externalHover = resolveExternalTabTouchDrop(
                      clientX,
                      clientY,
                    );
                    if (externalHover) {
                      const slotIsQueue = isQueueSlot(slot);
                      const queueIds = getSlotQueueStreamIds(slot);
                      const payload: ActiveStreamSlotDrag = {
                        sourceTabKey: tabKey,
                        slotId: slot.slotId,
                        streamId: slot.streamId,
                        title: slotIsQueue
                          ? slot.queueLabel?.trim() || `Queue (${queueIds.length})`
                          : stream.customLabel || stream.title,
                        isQueue: slotIsQueue,
                        queueCount: queueIds.length,
                      };
                      clearSlotDragState();
                      onTouchDropSlotToTab?.(
                        payload,
                        externalHover.targetTabKey,
                      );
                      return;
                    }
                    const target =
                      resolveSlotTouchDrop(clientX, clientY, slot.slotId) ??
                      slotDropTarget;
                    clearSlotDragState();
                    if (target && target.slotId !== slot.slotId) {
                      if (target.position === "queue" && onReplaceSlots) {
                        handleMergeSlotsIntoQueue(slot.slotId, target.slotId);
                      } else {
                        handleReorderSlot(
                          slot.slotId,
                          target.slotId,
                          target.position === "queue" ? "after" : target.position,
                        );
                      }
                    }
                  } else {
                    clearSlotDragState();
                  }
                }}
                onHeaderTouchDragCancel={clearSlotDragState}
                onTogglePlayPause={() => handleToggleCardPlayPause(slot)}
                onSeek={(secs) => handleSeekSlot(slot, secs)}
                onSaveTimestamp={
                  onUpdateStream
                    ? (secs, dur) =>
                        handleSaveSlotTimestamp(slot, stream, secs, dur)
                    : undefined
                }
                onToggleMute={() => handleToggleCardMute(slot)}
                onChangeVolume={(vol) => handleChangeCardVolume(slot, vol)}
                onChangePlaybackRate={(rate) =>
                  handleChangePlaybackRate(slot, rate)
                }
                onSetLoopMode={(mode) => handleSetLoopMode(slot, mode)}
                onChangeLoopCount={(count) =>
                  handleChangeLoopCount(slot, count)
                }
                onResetLoop={() => handleResetSlotLoop(slot)}
                onRemove={() => {
                  onCanvasInteractRef.current?.();
                  onRemoveSlot(slot.slotId);
                }}
                canSolo={canSoloSlot}
                isSoloed={isSlotSoloed}
                onSoloToggle={() => handleSoloSlotToggle(slot)}
                onOpenContextMenu={
                  isDesktopGridViewport
                    ? (x, y) =>
                        setCardContextMenu({ slotId: slot.slotId, x, y })
                    : undefined
                }
              />
            );
          })}

          {/* Interactive Ghost Add Card / Row across all layout modes */}
          {onOpenAddSourceModal && (
            viewMode === "table" ? (
              <button
                type="button"
                onClick={() => {
                  onCanvasInteractRef.current?.();
                  onOpenAddSourceModal();
                }}
                style={{ order: activeSlots.length + 1 }}
                className="px-3 py-2.5 rounded-b-[11px] border-t border-dashed border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-surface-hover)]/45 flex items-center justify-center md:justify-start gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span>Add YouTube URL, Vault stream, or Import from Audio View</span>
              </button>
            ) : viewMode === "mixer" || viewMode === "audio" ? (
              <button
                type="button"
                onClick={() => {
                  onCanvasInteractRef.current?.();
                  onOpenAddSourceModal();
                }}
                style={{ order: activeSlots.length + 1 }}
                className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/45 hover:bg-[var(--bg-surface-hover)]/50 hover:border-[var(--accent)] p-3.5 flex items-center justify-center gap-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span>Add channel · YouTube URL · Vault · Audio View</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onCanvasInteractRef.current?.();
                  onOpenAddSourceModal();
                }}
                style={{ order: activeSlots.length + 1 }}
                className={`rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/40 hover:bg-[var(--bg-surface-hover)]/45 hover:border-[var(--accent)] flex flex-col items-center justify-center text-center gap-2 p-4 transition-colors cursor-pointer group ${
                  isCompactGrid || isDenseGrid
                    ? "min-h-[148px]"
                    : "min-h-[200px]"
                }`}
              >
                <div className="w-9 h-9 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] group-hover:border-[var(--accent)] flex items-center justify-center text-[var(--accent)] transition-colors">
                  <Plus className="w-4 h-4" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                    Add Stream
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    YouTube URL · Vault · Audio View
                  </div>
                </div>
              </button>
            )
          )}
        </div>
      )}

      {isDesktopGridViewport &&
        isVisible &&
        cardContextMenu &&
        (() => {
          const targetSlot = activeSlots.find(
            (sl) => sl.slotId === cardContextMenu.slotId,
          );
          const targetStream = targetSlot
            ? streamById.get(targetSlot.streamId)
            : undefined;
          if (!targetSlot || !targetStream) return null;

          const targetState = playerStates[targetSlot.slotId];
          const targetIsPlaying = targetState === 1 || targetState === 3;
          const targetEffectiveMuted =
            viewMuted || targetSlot.muted || targetSlot.volume === 0;
          const canSolo = activeSlots.length > 1;
          const isAlreadySoloed =
            canSolo &&
            !viewMuted &&
            !targetSlot.muted &&
            targetSlot.volume > 0 &&
            activeSlots.every(
              (sl) =>
                sl.slotId === targetSlot.slotId || sl.muted || sl.volume === 0,
            );
          const targetIsAudio = isAudioStreamItem(targetStream);
          const targetMatchedTrack = targetIsAudio
            ? findMatchedAudioTrack(targetStream, audioTracks, audioTrackById)
            : null;
          const targetAudioMissing =
            targetIsAudio &&
            (!targetMatchedTrack || !availableAudioTrackIds?.has(targetMatchedTrack.id));

          return (
            <StreamCardContextMenu
              x={cardContextMenu.x}
              y={cardContextMenu.y}
              slot={targetSlot}
              stream={targetStream}
              isPlaying={targetIsPlaying}
              effectiveMuted={targetEffectiveMuted}
              canSolo={canSolo}
              isAlreadySoloed={isAlreadySoloed}
              completedLoops={completedLoops[targetSlot.slotId] || 0}
              loopTargetReached={Boolean(loopDoneMap[targetSlot.slotId])}
              isAudioMissing={targetAudioMissing}
              canPullCloudAudio={canPullCloudAudio}
              onPullAudio={
                onPullAudioStream ? () => onPullAudioStream(targetStream) : undefined
              }
              onRelinkAudio={
                onRelinkAudioStream
                  ? () => onRelinkAudioStream(targetStream)
                  : undefined
              }
              onOpenInAudio={
                targetIsAudio && (targetMatchedTrack?.id || targetStream.audioTrackId)
                  ? () =>
                      emitDomainJump({
                        sourceKind: "audio",
                        sourceId:
                          targetMatchedTrack?.id || targetStream.audioTrackId || "",
                        viewId: "audio",
                      })
                  : undefined
              }
              onClose={() => setCardContextMenu(null)}
              onTogglePlayPause={() => handleToggleCardPlayPause(targetSlot)}
              onToggleMute={() => handleToggleCardMute(targetSlot)}
              onSoloToggle={() => handleSoloSlotToggle(targetSlot)}
              onRestartFromStart={() => handleRestartSlotFromStart(targetSlot)}
              onResetLoops={() => handleResetSlotLoop(targetSlot)}
              onSetLoopInfinite={() =>
                handleSetLoopMode(targetSlot, "infinite")
              }
              onSetLoopCount={(count) =>
                handleChangeLoopCount(targetSlot, count)
              }
              onSetPlaybackRate={(rate) =>
                handleChangePlaybackRate(targetSlot, rate)
              }
              onEditDetails={() => {
                onCanvasInteractRef.current?.();
                onQuickEditStream(targetStream.id);
              }}
              onToggleFavorite={() => {
                onCanvasInteractRef.current?.();
                onToggleFavoriteStream(targetStream.id);
              }}
              onCopyUrl={() => {
                void handleCopyStreamUrl(targetStream);
              }}
              onRemoveFromTab={() => {
                onCanvasInteractRef.current?.();
                onRemoveSlot(targetSlot.slotId);
              }}
              isQueue={isQueueSlot(targetSlot)}
              queueIndex={clampQueueIndex(targetSlot)}
              queueCount={getSlotQueueStreamIds(targetSlot).length}
              queueLabel={targetSlot.queueLabel}
              onOpenQueueDrawer={
                onOpenQueueDrawer
                  ? () => onOpenQueueDrawer(targetSlot.slotId)
                  : undefined
              }
              onQueuePrev={() => handleQueuePrev(targetSlot)}
              onQueueNext={() => handleQueueNext(targetSlot)}
              onSaveQueueAsPlaylist={
                onSaveQueueAsPlaylist
                  ? () => onSaveQueueAsPlaylist(targetSlot.slotId)
                  : undefined
              }
              onUnwrapQueue={
                onUnwrapQueue ? () => onUnwrapQueue(targetSlot.slotId) : undefined
              }
              onConvertToQueue={
                onConvertSlotToQueue
                  ? () => onConvertSlotToQueue(targetSlot.slotId)
                  : undefined
              }
            />
          );
        })()}
      {/* Persistent headless host for Queue Folders in Simultaneous mode */}
      <SimultaneousLayerHost
        slots={activeSlots}
        slotPlayModes={slotPlayModes}
        layerStates={layerStates}
        streamById={streamById}
        audioTracks={audioTracks}
        audioTrackById={audioTrackById}
        availableAudioTrackIds={availableAudioTrackIds}
        viewMuted={viewMuted}
        masterVolume={masterVolume}
        sleepFadeMultiplier={sleepFadeMultiplier}
        lowPowerMode={lowPowerMode}
        stopSignal={simultaneousStopSignal}
      />
    </div>
  );
};
