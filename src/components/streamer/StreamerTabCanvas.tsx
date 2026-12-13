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
  StreamItem,
  StreamLayoutMode,
  StreamPreset,
  StreamSizingMode,
  StreamViewMode,
} from "../../types";
import type { AudioTrackRecord } from "../../types/audio";
import {
  getNativeYoutubeStates,
  isAndroidCapacitor,
  pauseNativeYoutubeSlot,
  playNativeYoutubeSlot,
  resetNativeYoutubeSlotLoops,
  seekNativeYoutubeSlot,
  setNativeYoutubeSlotAudio,
  stopNativeYoutubeSlot,
  subscribeNativeYoutubeEvents,
} from "../../utils/androidSaf";
import {
  findMatchedAudioTrack,
  isAudioStreamItem,
} from "../../utils/streamerAudio";
import {
  formatMediaTimestamp,
  getYouTubeWatchUrl,
  parseYouTubeMessage,
  registerYouTubeListener,
  sendYouTubeCommand,
} from "../../utils/youtube";
import {
  ActiveStreamSlotDrag,
  isVaultStreamDragEvent,
  readVaultStreamDragId,
  STREAM_SLOT_DRAG_MIME,
  STREAM_SLOT_PAYLOAD_MIME,
  StreamSlotDropHover,
} from "../../utils/streamerSlotDrag";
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
}

interface StreamerTabCanvasProps {
  tabKey: string;
  tabLabel: string;
  slots: StackSlot[];
  viewMode: StreamViewMode;
  layoutMode: StreamLayoutMode;
  customCols: number;
  sizingMode: StreamSizingMode;
  playerMode: "clean" | "native";
  lowPowerMode?: boolean;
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
  layoutMode,
  customCols,
  sizingMode,
  playerMode,
  lowPowerMode = false,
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

  const activeSlots = useMemo(
    () => slots.filter((sl) => streamById.has(sl.streamId)),
    [slots, streamById],
  );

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
  const [playbackProgress, setPlaybackProgress] = useState<
    Record<string, { currentTime: number; duration: number }>
  >({});
  const [completedLoops, setCompletedLoops] = useState<Record<string, number>>(
    {},
  );
  const [loopDoneMap, setLoopDoneMap] = useState<Record<string, boolean>>({});
  const [cardContextMenu, setCardContextMenu] = useState<{
    slotId: string;
    x: number;
    y: number;
  } | null>(null);

  const [emptyQuickUrl, setEmptyQuickUrl] = useState("");
  const [emptyQuickBusy, setEmptyQuickBusy] = useState(false);
  const [isVaultDragOverCanvas, setIsVaultDragOverCanvas] = useState(false);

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
  const idleReclaimTimersRef = useRef<Record<string, number>>({});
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

  // Native Android ExoPlayer state & iframe fallback tracking
  const [nativeFallbackSlotIds, setNativeFallbackSlotIds] = useState<
    Set<string>
  >(() => new Set());
  const nativeFallbackSlotIdsRef = useRef(nativeFallbackSlotIds);
  nativeFallbackSlotIdsRef.current = nativeFallbackSlotIds;
  const activeNativeSlotIdsRef = useRef<Set<string>>(new Set());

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

  const [activatedSlotIds, setActivatedSlotIds] = useState<Set<string>>(
    () => new Set(),
  );
  const activatedSlotIdsRef = useRef(activatedSlotIds);
  activatedSlotIdsRef.current = activatedSlotIds;
  const autoPlayOnMountRef = useRef<Set<string>>(new Set());
  const pendingSeekOnMountRef = useRef<Record<string, number>>({});

  const cancelIdleIframeReclaim = useCallback((slotId: string) => {
    const existing = idleReclaimTimersRef.current[slotId];
    if (existing) {
      window.clearTimeout(existing);
      delete idleReclaimTimersRef.current[slotId];
    }
  }, []);

  const activateSlots = useCallback(
    (slotIds: string[], opts?: { autoPlay?: boolean }) => {
      if (slotIds.length === 0) return;
      for (const id of slotIds) {
        cancelIdleIframeReclaim(id);
        if (opts?.autoPlay) {
          autoPlayOnMountRef.current.add(id);
        }
      }
      setActivatedSlotIds((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const id of slotIds) {
          if (!next.has(id)) {
            next.add(id);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    },
    [cancelIdleIframeReclaim],
  );
  const sleepTimerActiveRef = useRef(Boolean(sleepTimerActive));
  sleepTimerActiveRef.current = Boolean(sleepTimerActive);
  const streamByIdRef = useRef(streamById);
  streamByIdRef.current = streamById;
  const onUpdateStreamRef = useRef(onUpdateStream);
  onUpdateStreamRef.current = onUpdateStream;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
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

  const shouldUseNativeYoutube = useCallback(
    (slotId: string, stream?: StreamItem) =>
      Boolean(
        isAndroidCapacitor() &&
          stream &&
          !isAudioStreamItem(stream) &&
          lowPowerModeRef.current &&
          !nativeFallbackSlotIdsRef.current.has(slotId),
      ),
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
      } else if (currentTime > 15) {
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

  const scheduleIdleIframeReclaim = useCallback(
    (slotId: string) => {
      if (!isMobilePlaybackRef.current) return;
      const slot = activeSlotByIdMapRef.current.get(slotId);
      const stream = slot ? streamByIdRef.current.get(slot.streamId) : undefined;
      if (!slot || !stream || isAudioStreamItem(stream)) return;
      if (activeNativeSlotIdsRef.current.has(slotId)) return;

      cancelIdleIframeReclaim(slotId);
      idleReclaimTimersRef.current[slotId] = window.setTimeout(() => {
        delete idleReclaimTimersRef.current[slotId];
        const st = playerStatesRef.current[slotId];
        if (
          st === 1 ||
          st === 3 ||
          playingIntentsRef.current.has(slotId) ||
          autoPlayOnMountRef.current.has(slotId)
        ) {
          return;
        }
        const prog = latestProgressRef.current[slotId];
        if (prog && prog.currentTime > 0) {
          pendingSeekOnMountRef.current[slotId] = prog.currentTime;
          const latestSlot = activeSlotByIdMapRef.current.get(slotId);
          if (latestSlot) {
            persistResumeIfLongVideo(
              latestSlot,
              prog.currentTime,
              prog.duration,
              true,
            );
          }
        }
        setActivatedSlotIds((prev) => {
          if (!prev.has(slotId)) return prev;
          const next = new Set(prev);
          next.delete(slotId);
          return next;
        });
      }, 15_000);
    },
    [cancelIdleIframeReclaim, persistResumeIfLongVideo],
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
  const [draggingSlotId, setDraggingSlotId] = useState<string | null>(null);
  const [slotDropTarget, setSlotDropTarget] = useState<{
    slotId: string;
    position: "before" | "after";
  } | null>(null);

  const clearSlotDragState = useCallback(() => {
    if (dragStartRafRef.current !== null) {
      window.cancelAnimationFrame(dragStartRafRef.current);
      dragStartRafRef.current = null;
    }
    activeDragSlotIdRef.current = null;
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

      if (activeNativeSlotIdsRef.current.has(slot.slotId)) {
        void setNativeYoutubeSlotAudio({
          slotId: slot.slotId,
          volume: baseVol / 100,
          muted: shouldMute,
          playbackRate: slot.playbackRate ?? 1,
          loopMode: slot.loopMode,
          loopCount: slot.loopCount,
        });
      }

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

  const startNativeSlotPlayback = useCallback(
    (slot: StackSlot, stream: StreamItem, startSecondsOverride?: number) => {
      cancelIdleIframeReclaim(slot.slotId);
      activeNativeSlotIdsRef.current.add(slot.slotId);
      const prog = latestProgressRef.current[slot.slotId];
      const pendingSeek = pendingSeekOnMountRef.current[slot.slotId];
      delete pendingSeekOnMountRef.current[slot.slotId];

      const startSec = Math.max(
        0,
        startSecondsOverride ??
          pendingSeek ??
          (prog && prog.currentTime > 0 ? prog.currentTime : 0) ??
          stream.resumeSeconds ??
          stream.startSeconds ??
          0,
      );
      const fallbackStartSec =
        startSec > 0
          ? startSec
          : typeof stream.resumeSeconds === "number" && stream.resumeSeconds > 0
            ? stream.resumeSeconds
            : typeof stream.startSeconds === "number" && stream.startSeconds > 0
              ? stream.startSeconds
              : 0;

      const baseVol = Math.max(
        0,
        Math.min(100, Math.round(slot.volume * (masterVolumeRef.current / 100))),
      );
      const shouldMute = viewMutedRef.current || slot.muted || baseVol === 0;

      void playNativeYoutubeSlot({
        slotId: slot.slotId,
        videoId: stream.videoId,
        title: stream.customLabel || stream.title,
        channel: stream.channel,
        startSeconds: fallbackStartSec,
        volume: baseVol / 100,
        muted: shouldMute,
        playbackRate: slot.playbackRate ?? 1,
        loopMode: slot.loopMode,
        loopCount: slot.loopCount,
      }).then((res) => {
        if (!res.ok) {
          activeNativeSlotIdsRef.current.delete(slot.slotId);
          if (!playingIntentsRef.current.has(slot.slotId)) return;
          setNativeFallbackSlotIds((prev) => {
            if (prev.has(slot.slotId)) return prev;
            const next = new Set(prev);
            next.add(slot.slotId);
            return next;
          });
          pendingSeekOnMountRef.current[slot.slotId] = fallbackStartSec;
          activateSlots([slot.slotId], { autoPlay: true });
          setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 3 }));
          onNotifyRef.current(
            `Native audio unavailable for "${stream.customLabel || stream.title}" — using YouTube fallback`,
          );
          return;
        }
        if (
          typeof res.durationSeconds === "number" &&
          res.durationSeconds > 0
        ) {
          const prevProg = latestProgressRef.current[slot.slotId];
          latestProgressRef.current[slot.slotId] = {
            currentTime: prevProg?.currentTime ?? fallbackStartSec,
            duration: res.durationSeconds,
          };
        }
      });
    },
    [activateSlots, cancelIdleIframeReclaim],
  );

  const controlSlotPlay = useCallback(
    (slot: StackSlot) => {
      cancelIdleIframeReclaim(slot.slotId);
      const audioEl = audioRefs.current[slot.slotId] || null;
      if (audioEl) {
        applySlotAudio(slot, null, sleepFadeRef.current);
        audioEl.playbackRate = slot.playbackRate ?? 1;
        void audioEl.play().catch(() => {});
        return;
      }
      const stream = streamByIdRef.current.get(slot.streamId);
      if (shouldUseNativeYoutube(slot.slotId, stream) && stream) {
        startNativeSlotPlayback(slot, stream);
        return;
      }
      const iframe = iframeRefs.current[slot.slotId] || null;
      sendYouTubeCommand(iframe, "playVideo", [], slot.slotId);
    },
    [
      applySlotAudio,
      cancelIdleIframeReclaim,
      shouldUseNativeYoutube,
      startNativeSlotPlayback,
    ],
  );

  const controlSlotPause = useCallback(
    (slotId: string) => {
      if (activeNativeSlotIdsRef.current.has(slotId)) {
        void pauseNativeYoutubeSlot(slotId);
        return;
      }
      const audioEl = audioRefs.current[slotId] || null;
      if (audioEl) {
        audioEl.pause();
        return;
      }
      const iframe = iframeRefs.current[slotId] || null;
      sendYouTubeCommand(iframe, "pauseVideo", [], slotId);
      scheduleIdleIframeReclaim(slotId);
    },
    [scheduleIdleIframeReclaim],
  );

  const controlSlotSeek = useCallback((slotId: string, seconds: number) => {
    const safeSeconds = Math.max(0, seconds);
    if (activeNativeSlotIdsRef.current.has(slotId)) {
      void seekNativeYoutubeSlot(slotId, safeSeconds);
      return;
    }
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
    if (activeNativeSlotIdsRef.current.has(slotId)) {
      const slot = activeSlotByIdMapRef.current.get(slotId);
      void setNativeYoutubeSlotAudio({
        slotId,
        muted: true,
        volume: slot ? (slot.volume * (masterVolumeRef.current / 100)) / 100 : 1,
      });
      return;
    }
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
      if (iframe || audioEl || activeNativeSlotIdsRef.current.has(slot.slotId)) {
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
      if (activeNativeSlotIdsRef.current.has(slot.slotId)) {
        const baseVol = Math.max(
          0,
          Math.min(100, Math.round(slot.volume * (masterVolumeRef.current / 100))),
        );
        void setNativeYoutubeSlotAudio({
          slotId: slot.slotId,
          volume: baseVol / 100,
          muted: viewMutedRef.current || slot.muted || baseVol === 0,
          playbackRate: slot.playbackRate ?? 1,
          loopMode: slot.loopMode,
          loopCount: slot.loopCount,
        });
      }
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

  // Seamless handover between WebView YouTube iframes and native ExoPlayer on lowPowerMode transitions
  const prevLowPowerForHandoverRef = useRef(lowPowerMode);
  useEffect(() => {
    const wasLowPower = prevLowPowerForHandoverRef.current;
    prevLowPowerForHandoverRef.current = lowPowerMode;
    if (!isAndroidCapacitor() || wasLowPower === lowPowerMode) return;

    if (lowPowerMode) {
      // Handover playing iframes -> native ExoPlayer & unload iframes
      const unmountIds: string[] = [];
      for (const slot of activeSlotsRef.current) {
        const stream = streamByIdRef.current.get(slot.streamId);
        if (!stream || isAudioStreamItem(stream)) continue;
        if (nativeFallbackSlotIdsRef.current.has(slot.slotId)) continue;
        const st = playerStatesRef.current[slot.slotId];
        const isPlayingNow =
          st === 1 || st === 3 || playingIntentsRef.current.has(slot.slotId);
        const iframe = iframeRefs.current[slot.slotId] || null;
        if (iframe) {
          sendYouTubeCommand(iframe, "pauseVideo", [], slot.slotId);
        }
        cancelIdleIframeReclaim(slot.slotId);
        unmountIds.push(slot.slotId);
        if (isPlayingNow) {
          const curTime = latestProgressRef.current[slot.slotId]?.currentTime ?? 0;
          startNativeSlotPlayback(slot, stream, curTime);
        }
      }
      if (unmountIds.length > 0) {
        setActivatedSlotIds((prev) => {
          let changed = false;
          const next = new Set(prev);
          for (const id of unmountIds) {
            if (next.delete(id)) changed = true;
          }
          return changed ? next : prev;
        });
      }
    } else {
      // Handover active native ExoPlayer slots -> Video iframes at exact timestamp
      const resumeIds: string[] = [];
      for (const slotId of Array.from(activeNativeSlotIdsRef.current)) {
        activeNativeSlotIdsRef.current.delete(slotId);
        const st = playerStatesRef.current[slotId];
        const wasPlaying =
          st === 1 || st === 3 || playingIntentsRef.current.has(slotId);
        const curTime = latestProgressRef.current[slotId]?.currentTime ?? 0;
        void stopNativeYoutubeSlot(slotId);
        if (wasPlaying) {
          pendingSeekOnMountRef.current[slotId] = curTime;
          resumeIds.push(slotId);
        }
      }
      if (resumeIds.length > 0) {
        activateSlots(resumeIds, { autoPlay: true });
      }
    }
  }, [
    lowPowerMode,
    activateSlots,
    cancelIdleIframeReclaim,
    startNativeSlotPlayback,
  ]);

  // Subscribe to native Android ExoPlayer events
  useEffect(() => {
    if (!isAndroidCapacitor()) return;
    return subscribeNativeYoutubeEvents((ev) => {
      const slot = activeSlotByIdMapRef.current.get(ev.slotId);
      if (!slot) return;
      const stream = streamByIdRef.current.get(slot.streamId);

      if (ev.type === "progress") {
        const cur = Number(ev.currentTime) || 0;
        const dur = Number(ev.duration) || 0;
        latestProgressRef.current[ev.slotId] = { currentTime: cur, duration: dur };
        pendingProgressRef.current[ev.slotId] = { currentTime: cur, duration: dur };
        if (shouldThrottleProgressRef.current) return;
        if (dur > 2700) {
          persistResumeIfLongVideo(slot, cur, dur, false);
        }
        setPlaybackProgress((prev) => {
          const existing = prev[ev.slotId];
          if (existing && existing.currentTime === cur && existing.duration === dur) {
            return prev;
          }
          return { ...prev, [ev.slotId]: { currentTime: cur, duration: dur } };
        });
        return;
      }

      // State event
      const nextState = typeof ev.playerState === "number" ? ev.playerState : 2;
      const cur = Number(ev.currentTime) || 0;
      const dur = Number(ev.duration) || 0;
      if (cur > 0 || dur > 0) {
        latestProgressRef.current[ev.slotId] = { currentTime: cur, duration: dur };
        pendingProgressRef.current[ev.slotId] = { currentTime: cur, duration: dur };
        if (!shouldThrottleProgressRef.current) {
          setPlaybackProgress((prev) => ({
            ...prev,
            [ev.slotId]: { currentTime: cur, duration: dur },
          }));
        }
      }

      if (ev.error && stream && playingIntentsRef.current.has(ev.slotId)) {
        activeNativeSlotIdsRef.current.delete(ev.slotId);
        void stopNativeYoutubeSlot(ev.slotId);
        setNativeFallbackSlotIds((prev) => {
          if (prev.has(ev.slotId)) return prev;
          const next = new Set(prev);
          next.add(ev.slotId);
          return next;
        });
        pendingSeekOnMountRef.current[ev.slotId] = cur;
        activateSlots([ev.slotId], { autoPlay: true });
        setPlayerStates((prev) => ({ ...prev, [ev.slotId]: 3 }));
        onNotifyRef.current(
          `Native audio unavailable for "${stream.customLabel || stream.title}" — using YouTube fallback`,
        );
        return;
      }

      if (typeof ev.completedLoops === "number") {
        completedLoopsRef.current = {
          ...completedLoopsRef.current,
          [ev.slotId]: ev.completedLoops,
        };
        setCompletedLoops((prev) => ({
          ...prev,
          [ev.slotId]: ev.completedLoops!,
        }));
      }
      if (typeof ev.loopDone === "boolean") {
        setLoopDoneMap((prev) => ({ ...prev, [ev.slotId]: ev.loopDone! }));
      }

      if (nextState === 1 || nextState === 3) {
        playingIntentsRef.current.add(ev.slotId);
        setAllPaused(false);
      } else {
        playingIntentsRef.current.delete(ev.slotId);
        if (nextState === 0 && ev.loopDone) {
          persistResumeIfLongVideo(slot, 0, dur, true);
        } else if (nextState === 2) {
          persistResumeIfLongVideo(slot, cur, dur, true);
        }
      }

      setPlayerStates((prev) =>
        prev[ev.slotId] === nextState ? prev : { ...prev, [ev.slotId]: nextState },
      );
    });
  }, [activateSlots, persistResumeIfLongVideo]);

  // On mobile, pause idle offscreen slots and unload ALL paused iframes immediately when switching tabs/views
  useEffect(() => {
    if (isVisible || !isMobilePlayback) return;
    const playingIds = new Set<string>();
    for (const sl of activeSlotsRef.current) {
      const st = playerStatesRef.current[sl.slotId];
      const isPlayingNow =
        st === 1 ||
        st === 3 ||
        playingIntentsRef.current.has(sl.slotId) ||
        autoPlayOnMountRef.current.has(sl.slotId);
      if (isPlayingNow) {
        playingIds.add(sl.slotId);
      } else {
        cancelIdleIframeReclaim(sl.slotId);
        const iframe = iframeRefs.current[sl.slotId] || null;
        if (iframe) {
          sendYouTubeCommand(iframe, "pauseVideo", [], sl.slotId);
        }
        const prog = latestProgressRef.current[sl.slotId];
        if (prog && prog.currentTime > 0) {
          pendingSeekOnMountRef.current[sl.slotId] = prog.currentTime;
        }
      }
    }
    setActivatedSlotIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (playingIds.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [isVisible, isMobilePlayback, cancelIdleIframeReclaim]);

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

    for (const key of Array.from(activeNativeSlotIdsRef.current)) {
      if (!activeSlotIdSet.has(key)) {
        activeNativeSlotIdsRef.current.delete(key);
        void stopNativeYoutubeSlot(key);
      }
    }

    for (const key of Object.keys(idleReclaimTimersRef.current)) {
      if (!activeSlotIdSet.has(key)) {
        window.clearTimeout(idleReclaimTimersRef.current[key]);
        delete idleReclaimTimersRef.current[key];
      }
    }

    if (activeSlots.length === 0) {
      setViewMuted(false);
      setAllPaused(false);
      pausedSlotIdsRef.current = [];
      playingIntentsRef.current.clear();
      autoPlayOnMountRef.current.clear();
      pendingSeekOnMountRef.current = {};
    }

    setActivatedSlotIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (activeSlotIdSet.has(id)) next.add(id);
        else {
          changed = true;
          autoPlayOnMountRef.current.delete(id);
          delete pendingSeekOnMountRef.current[id];
        }
      }
      return changed ? next : prev;
    });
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

  // Clean up handshake, idle reclaim, recovery timers & native slots on unmount
  useEffect(() => {
    const activeNativeSet = activeNativeSlotIdsRef.current;
    return () => {
      for (const timers of Object.values(handshakeTimersRef.current)) {
        for (const timer of timers) {
          window.clearTimeout(timer);
        }
      }
      handshakeTimersRef.current = {};
      for (const timer of Object.values(idleReclaimTimersRef.current)) {
        window.clearTimeout(timer);
      }
      idleReclaimTimersRef.current = {};
      for (const timer of Object.values(backgroundRecoveryTimersRef.current)) {
        window.clearTimeout(timer);
      }
      backgroundRecoveryTimersRef.current = {};
      for (const slotId of Array.from(activeNativeSet)) {
        void stopNativeYoutubeSlot(slotId);
      }
      activeNativeSet.clear();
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

    if (isAndroidCapacitor() && activeNativeSlotIdsRef.current.size > 0) {
      void getNativeYoutubeStates().then((states) => {
        const stateUpdates: Record<string, number> = {};
        const progUpdates: Record<string, { currentTime: number; duration: number }> = {};
        const loopUpdates: Record<string, number> = {};
        const doneUpdates: Record<string, boolean> = {};
        let anyNativePlaying = false;

        for (const [slotId, st] of Object.entries(states)) {
          if (!activeSlotByIdMapRef.current.has(slotId)) continue;
          stateUpdates[slotId] = st.playerState;
          progUpdates[slotId] = {
            currentTime: st.currentTime,
            duration: st.duration,
          };
          latestProgressRef.current[slotId] = progUpdates[slotId];
          loopUpdates[slotId] = st.completedLoops;
          doneUpdates[slotId] = st.loopDone;
          if (st.playerState === 1 || st.playerState === 3) {
            playingIntentsRef.current.add(slotId);
            anyNativePlaying = true;
          } else {
            playingIntentsRef.current.delete(slotId);
          }
          const slot = activeSlotByIdMapRef.current.get(slotId);
          if (slot && st.duration > 2700) {
            persistResumeIfLongVideo(slot, st.currentTime, st.duration, true);
          }
        }

        if (Object.keys(stateUpdates).length > 0) {
          if (anyNativePlaying) setAllPaused(false);
          setPlayerStates((prev) => ({ ...prev, ...stateUpdates }));
          setPlaybackProgress((prev) => ({ ...prev, ...progUpdates }));
          completedLoopsRef.current = { ...completedLoopsRef.current, ...loopUpdates };
          setCompletedLoops((prev) => ({ ...prev, ...loopUpdates }));
          setLoopDoneMap((prev) => ({ ...prev, ...doneUpdates }));
        }
      });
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
        if (activeNativeSlotIdsRef.current.has(sl.slotId)) continue;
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

      const pendingSeek = pendingSeekOnMountRef.current[matchedSlotId];
      if (pendingSeek !== undefined) {
        delete pendingSeekOnMountRef.current[matchedSlotId];
        const targetIframe = iframeRefs.current[matchedSlotId] || null;
        if (targetIframe) {
          sendYouTubeCommand(
            targetIframe,
            "seekTo",
            [pendingSeek, true],
            matchedSlotId,
          );
        }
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
          cancelIdleIframeReclaim(matchedSlotId);
          autoPlayOnMountRef.current.delete(matchedSlotId);
          playingIntentsRef.current.add(matchedSlotId);
          setAllPaused(false);
          if (slot && iframe) {
            applySlotAudio(slot, iframe, sleepFadeRef.current);
          }
        } else if (
          (nextState === -1 || nextState === 5) &&
          autoPlayOnMountRef.current.has(matchedSlotId) &&
          Date.now() > intentionalPauseUntilRef.current &&
          iframe
        ) {
          sendYouTubeCommand(iframe, "playVideo", [], matchedSlotId);
          if (slot) {
            applySlotAudio(slot, iframe, sleepFadeRef.current);
          }
        } else if (nextState === 2) {
          playingIntentsRef.current.delete(matchedSlotId);
          if (slot) {
            const prog = latestProgressRef.current[matchedSlotId];
            if (prog) {
              persistResumeIfLongVideo(slot, prog.currentTime, prog.duration, true);
            }
          }
          scheduleIdleIframeReclaim(matchedSlotId);
        } else if (nextState === 0 && slot) {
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
            cancelIdleIframeReclaim(matchedSlotId);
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
            scheduleIdleIframeReclaim(matchedSlotId);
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

      if (parsed.currentTime !== undefined || parsed.duration !== undefined) {
        const prevBuffered =
          pendingProgressRef.current[matchedSlotId] ??
          latestProgressRef.current[matchedSlotId] ?? {
            currentTime: 0,
            duration: 0,
          };
        const nextBufferedTime =
          parsed.currentTime !== undefined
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
        if (matchedSlot && nextBufferedDur > 2700) {
          persistResumeIfLongVideo(
            matchedSlot,
            nextBufferedTime,
            nextBufferedDur,
            false,
          );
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
    cancelIdleIframeReclaim,
    markIntentionalPause,
    persistResumeIfLongVideo,
    scheduleIdleIframeReclaim,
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
    },
    [applySlotAudio],
  );

  const handleAudioTimeUpdate = useCallback(
    (slot: StackSlot, el: HTMLAudioElement) => {
      const cur = Number.isFinite(el.currentTime) ? el.currentTime : 0;
      const dur = Number.isFinite(el.duration) ? el.duration : 0;
      pendingProgressRef.current[slot.slotId] = { currentTime: cur, duration: dur };
      latestProgressRef.current[slot.slotId] = { currentTime: cur, duration: dur };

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
      playingIntentsRef.current.add(slot.slotId);
      setAllPaused(false);
      applySlotAudio(slot, null, sleepFadeRef.current);
      setPlayerStates((prev) =>
        prev[slot.slotId] === 1 ? prev : { ...prev, [slot.slotId]: 1 },
      );
    },
    [applySlotAudio],
  );

  const handleAudioPauseEvent = useCallback((slot: StackSlot, el: HTMLAudioElement) => {
    if (el.ended) return;
    playingIntentsRef.current.delete(slot.slotId);
    const prog = latestProgressRef.current[slot.slotId];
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
  }, []);

  const handleAudioEndedEvent = useCallback(
    (slot: StackSlot, el: HTMLAudioElement) => {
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
      if (
        autoPlayOnMountRef.current.has(slotId) &&
        Date.now() > intentionalPauseUntilRef.current
      ) {
        sendYouTubeCommand(iframe, "playVideo", [], slotId);
      }

      const wantsPlay =
        playingIntentsRef.current.has(slotId) ||
        autoPlayOnMountRef.current.has(slotId);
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
            autoPlayOnMountRef.current.has(slotId) &&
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
  const usesWebViewMedia = useMemo(
    () =>
      playingSlots.some((sl) => {
        const stream = streamById.get(sl.streamId);
        if (!stream) return false;
        if (isAudioStreamItem(stream)) return true;
        return !shouldUseNativeYoutube(sl.slotId, stream);
      }),
    [playingSlots, streamById, shouldUseNativeYoutube],
  );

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
        autoPlayOnMountRef.current.delete(sl.slotId);
        delete pendingSeekOnMountRef.current[sl.slotId];
        controlSlotPause(sl.slotId);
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
    [controlSlotPause, markIntentionalPause, onNotify],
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

      allPausedRef.current = false;
      const resetSlotIds: string[] = [];
      const deferredActivateIds: string[] = [];
      const nextStatesPatch: Record<string, number> = {};

      for (const slotId of targets) {
        playingIntentsRef.current.add(slotId);
        const slot = currentSlots.find((sl) => sl.slotId === slotId);
        const stream = slot ? streamByIdRef.current.get(slot.streamId) : undefined;
        const useNative = Boolean(slot && shouldUseNativeYoutube(slotId, stream));
        const isDeferredYt = Boolean(
          slot &&
            stream &&
            !useNative &&
            !isAudioStreamItem(stream) &&
            isMobilePlaybackRef.current &&
            !activatedSlotIdsRef.current.has(slotId),
        );
        const needsLoopReset = Boolean(
          slot &&
            slot.loopMode === "count" &&
            (completedLoopsRef.current[slotId] || 0) >= slot.loopCount,
        );
        if (needsLoopReset) {
          resetSlotIds.push(slotId);
          if (isDeferredYt) {
            pendingSeekOnMountRef.current[slotId] = 0;
          } else if (useNative) {
            void resetNativeYoutubeSlotLoops(slotId, false);
          } else {
            controlSlotSeek(slotId, 0);
          }
        }
        if (isDeferredYt) {
          deferredActivateIds.push(slotId);
          nextStatesPatch[slotId] = 3;
        } else if (slot) {
          controlSlotPlay(slot);
          nextStatesPatch[slotId] = useNative ? 3 : 1;
        }
      }
      if (deferredActivateIds.length > 0) {
        activateSlots(deferredActivateIds, { autoPlay: true });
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
    [activateSlots, controlSlotPlay, controlSlotSeek, shouldUseNativeYoutube, onNotify],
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
    const deferredActivateIds: string[] = [];
    const nextStatesPatch: Record<string, number> = {};
    for (const slot of activeSlots) {
      playingIntentsRef.current.add(slot.slotId);
      const stream = streamByIdRef.current.get(slot.streamId);
      const useNative = shouldUseNativeYoutube(slot.slotId, stream);
      const isDeferredYt = Boolean(
        stream &&
          !useNative &&
          !isAudioStreamItem(stream) &&
          isMobilePlaybackRef.current &&
          !activatedSlotIdsRef.current.has(slot.slotId),
      );
      if (isDeferredYt) {
        pendingSeekOnMountRef.current[slot.slotId] = 0;
        deferredActivateIds.push(slot.slotId);
        nextStatesPatch[slot.slotId] = 3;
      } else if (useNative && stream) {
        void resetNativeYoutubeSlotLoops(slot.slotId, false);
        startNativeSlotPlayback(slot, stream, 0);
        nextStatesPatch[slot.slotId] = 3;
      } else {
        controlSlotSeek(slot.slotId, 0);
        controlSlotPlay(slot);
        nextStatesPatch[slot.slotId] = 1;
      }
    }
    if (deferredActivateIds.length > 0) {
      activateSlots(deferredActivateIds, { autoPlay: true });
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
  }, [activeSlots, activateSlots, controlSlotPlay, controlSlotSeek, shouldUseNativeYoutube, startNativeSlotPlayback, onNotify]);

  const stopAllStreams = useCallback(
    (silentToast = false) => {
      const currentSlots = activeSlotsRef.current;
      markIntentionalPause();
      preBackgroundPlayingRef.current.clear();
      pausedSlotIdsRef.current = [];
      playingIntentsRef.current.clear();
      autoPlayOnMountRef.current.clear();
      pendingSeekOnMountRef.current = {};
      allPausedRef.current = false;
      setAllPaused(false);
      completedLoopsRef.current = {};
      setCompletedLoops({});
      setLoopDoneMap({});

      for (const sl of currentSlots) {
        cancelIdleIframeReclaim(sl.slotId);
        if (activeNativeSlotIdsRef.current.has(sl.slotId)) {
          activeNativeSlotIdsRef.current.delete(sl.slotId);
          void stopNativeYoutubeSlot(sl.slotId);
        } else {
          controlSlotPause(sl.slotId);
          controlSlotSeek(sl.slotId, 0);
        }
      }

      if (isMobilePlaybackRef.current) {
        setActivatedSlotIds((prev) => (prev.size === 0 ? prev : new Set()));
      }

      setPlayerStates((prev) => {
        const next = { ...prev };
        for (const sl of currentSlots) {
          next[sl.slotId] = 2;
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
    [cancelIdleIframeReclaim, controlSlotPause, controlSlotSeek, markIntentionalPause, onNotify],
  );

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
      allPausedRef.current = false;
      setAllPaused(false);

      completedLoopsRef.current = {
        ...completedLoopsRef.current,
        [slot.slotId]: 0,
      };
      setCompletedLoops((prev) => ({ ...prev, [slot.slotId]: 0 }));
      setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: false }));
      setPlaybackProgress((prev) => {
        const cur = prev[slot.slotId] ?? { currentTime: 0, duration: 0 };
        return {
          ...prev,
          [slot.slotId]: { ...cur, currentTime: 0 },
        };
      });

      playingIntentsRef.current.add(slot.slotId);
      const stream = streamByIdRef.current.get(slot.streamId);
      const useNative = shouldUseNativeYoutube(slot.slotId, stream);
      const isDeferredYt = Boolean(
        stream &&
          !useNative &&
          !isAudioStreamItem(stream) &&
          isMobilePlaybackRef.current &&
          !activatedSlotIdsRef.current.has(slot.slotId),
      );
      if (isDeferredYt) {
        pendingSeekOnMountRef.current[slot.slotId] = 0;
        activateSlots([slot.slotId], { autoPlay: true });
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 3 }));
      } else if (useNative && stream) {
        void resetNativeYoutubeSlotLoops(slot.slotId, false);
        startNativeSlotPlayback(slot, stream, 0);
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 3 }));
      } else {
        controlSlotSeek(slot.slotId, 0);
        controlSlotPlay(slot);
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 1 }));
      }
    },
    [
      activateSlots,
      controlSlotPlay,
      controlSlotSeek,
      shouldUseNativeYoutube,
      startNativeSlotPlayback,
    ],
  );

  // Restart single slot from 0:00 without resetting finite loop counter
  const handleRestartSlotFromStart = useCallback(
    (slot: StackSlot) => {
      onCanvasInteractRef.current?.();
      allPausedRef.current = false;
      setAllPaused(false);
      setLoopDoneMap((prev) =>
        prev[slot.slotId] ? { ...prev, [slot.slotId]: false } : prev,
      );
      setPlaybackProgress((prev) => {
        const cur = prev[slot.slotId] ?? { currentTime: 0, duration: 0 };
        return {
          ...prev,
          [slot.slotId]: { ...cur, currentTime: 0 },
        };
      });
      playingIntentsRef.current.add(slot.slotId);
      const stream = streamByIdRef.current.get(slot.streamId);
      const useNative = shouldUseNativeYoutube(slot.slotId, stream);
      const isDeferredYt = Boolean(
        stream &&
          !useNative &&
          !isAudioStreamItem(stream) &&
          isMobilePlaybackRef.current &&
          !activatedSlotIdsRef.current.has(slot.slotId),
      );
      if (isDeferredYt) {
        pendingSeekOnMountRef.current[slot.slotId] = 0;
        activateSlots([slot.slotId], { autoPlay: true });
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 3 }));
      } else if (useNative && stream) {
        startNativeSlotPlayback(slot, stream, 0);
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 3 }));
      } else {
        controlSlotSeek(slot.slotId, 0);
        controlSlotPlay(slot);
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 1 }));
      }
    },
    [
      activateSlots,
      controlSlotPlay,
      controlSlotSeek,
      shouldUseNativeYoutube,
      startNativeSlotPlayback,
    ],
  );

  // Per-card Play/Pause toggle
  const handleToggleCardPlayPause = useCallback(
    (slot: StackSlot) => {
      onCanvasInteractRef.current?.();
      const st = playerStatesRef.current[slot.slotId];
      const currentlyPlaying = st === 1 || st === 3;
      if (currentlyPlaying) {
        intentionalPauseUntilRef.current = Date.now() + 1200;
        playingIntentsRef.current.delete(slot.slotId);
        preBackgroundPlayingRef.current.delete(slot.slotId);
        autoPlayOnMountRef.current.delete(slot.slotId);
        delete pendingSeekOnMountRef.current[slot.slotId];
        controlSlotPause(slot.slotId);
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 2 }));
      } else {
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
        playingIntentsRef.current.add(slot.slotId);
        const stream = streamByIdRef.current.get(slot.streamId);
        const useNative = shouldUseNativeYoutube(slot.slotId, stream);
        const isDeferredYt = Boolean(
          stream &&
            !useNative &&
            !isAudioStreamItem(stream) &&
            isMobilePlaybackRef.current &&
            !activatedSlotIdsRef.current.has(slot.slotId),
        );
        if (isDeferredYt) {
          activateSlots([slot.slotId], { autoPlay: true });
          setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 3 }));
        } else {
          controlSlotPlay(slot);
          setPlayerStates((prev) => ({
            ...prev,
            [slot.slotId]: useNative ? 3 : 1,
          }));
        }
      }
    },
    [
      activateSlots,
      controlSlotPause,
      controlSlotPlay,
      handleResetSlotLoop,
      loopDoneMap,
      shouldUseNativeYoutube,
    ],
  );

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
      setPlaybackProgress((prev) => {
        const cur = prev[slot.slotId] ?? { currentTime: 0, duration: 0 };
        const clamped =
          cur.duration > 0 ? Math.min(cur.duration, safeSeconds) : safeSeconds;
        return {
          ...prev,
          [slot.slotId]: { ...cur, currentTime: clamped },
        };
      });
      const stream = streamByIdRef.current.get(slot.streamId);
      const useNative = shouldUseNativeYoutube(slot.slotId, stream);
      if (useNative) {
        if (activeNativeSlotIdsRef.current.has(slot.slotId)) {
          controlSlotSeek(slot.slotId, safeSeconds);
        } else {
          pendingSeekOnMountRef.current[slot.slotId] = safeSeconds;
        }
        return;
      }
      const isDeferredYt = Boolean(
        stream &&
          !isAudioStreamItem(stream) &&
          isMobilePlaybackRef.current &&
          !activatedSlotIdsRef.current.has(slot.slotId),
      );
      if (isDeferredYt) {
        pendingSeekOnMountRef.current[slot.slotId] = safeSeconds;
        activateSlots([slot.slotId]);
      } else {
        controlSlotSeek(slot.slotId, safeSeconds);
      }
    },
    [activateSlots, controlSlotSeek, shouldUseNativeYoutube],
  );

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
      onUpdateSlot(slot.slotId, { muted: !slot.muted });
    },
    [viewMuted, onUpdateAllSlots, onUpdateSlot],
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

  // Grid columns & Fit/Canvas style calculation
  const desktopColumns = useMemo(() => {
    if (viewMode === "tiles" && layoutMode === "auto") {
      return Math.min(6, Math.max(2, activeSlots.length || 2));
    }
    return resolveGridColumns(layoutMode, activeSlots.length, customCols);
  }, [viewMode, layoutMode, customCols, activeSlots.length]);

  const gridContainerStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (viewMode === "mixer" || viewMode === "table") return undefined;
    if (!isDesktopGridViewport) {
      return {
        gridTemplateColumns:
          viewMode === "tiles"
            ? "repeat(2, minmax(0, 1fr))"
            : "repeat(1, minmax(0, 1fr))",
      };
    }
    if (sizingMode === "canvas") {
      const minWidth = viewMode === "tiles" ? 200 : 280;
      return {
        gridTemplateColumns: `repeat(${desktopColumns}, minmax(${minWidth}px, 1fr))`,
      };
    }
    return {
      gridTemplateColumns: `repeat(${desktopColumns}, minmax(0, 1fr))`,
    };
  }, [viewMode, isDesktopGridViewport, sizingMode, desktopColumns]);

  const singleColDropAxis = useMemo(() => {
    if (viewMode === "mixer" || viewMode === "table") return true;
    if (!isDesktopGridViewport) return viewMode !== "tiles";
    return desktopColumns <= 1;
  }, [viewMode, isDesktopGridViewport, desktopColumns]);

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

  const resolveSlotTouchDrop = useCallback(
    (
      clientX: number,
      clientY: number,
      activeSlotId: string,
    ): { slotId: string; position: "before" | "after" } | null => {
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
          const position: "before" | "after" = singleColDropAxis
            ? clientY < rect.top + rect.height / 2
              ? "before"
              : "after"
            : clientX < rect.left + rect.width / 2
              ? "before"
              : "after";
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
    desktopColumns >= 3;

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
      aria-hidden={!isVisible}
      onDragOver={(e) => {
        if (!onStackStreamToTab || !isVaultStreamDragEvent(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        if (!isVaultDragOverCanvas) setIsVaultDragOverCanvas(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsVaultDragOverCanvas(false);
        }
      }}
      onDrop={(e) => {
        if (!onStackStreamToTab || !isVaultStreamDragEvent(e)) return;
        const streamId = readVaultStreamDragId(e);
        setIsVaultDragOverCanvas(false);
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
              viewMode !== "table"
                ? "overflow-x-auto"
                : "overflow-x-hidden"
            } p-3.5 sm:p-5 ${
              isVaultDragOverCanvas
                ? "ring-2 ring-inset ring-[var(--accent)] bg-[var(--accent-soft)]/15"
                : ""
            }`
          : "fixed -left-[9999px] top-0 w-px h-px opacity-0 pointer-events-none select-none overflow-hidden"
      }
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {isVaultDragOverCanvas && isVisible && (
        <div className="pointer-events-none sticky top-2 z-30 flex justify-center">
          <div
            className="px-3 py-1 rounded-full border text-xs font-semibold shadow-sm"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }}
          >
            Drop to add stream to “{tabLabel}”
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
                : `grid ${viewMode === "tiles" ? "gap-2.5" : "gap-3.5"} ${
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
              className="hidden md:grid md:grid-cols-[72px_minmax(0,1fr)_32px_32px_92px_98px_58px] items-center gap-x-2 sticky top-0 z-20 px-3 py-2 rounded-t-[11px] border-b text-[11px] font-semibold uppercase tracking-wider select-none"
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

            return (
              <StreamSlotCard
                key={slot.slotId}
                slot={slot}
                stream={stream}
                index={visualIndex}
                viewMode={viewMode}
                cleanPlayer={playerMode === "clean"}
                lowPowerMode={lowPowerMode}
                usingNativeAudio={shouldUseNativeYoutube(slot.slotId, stream)}
                deferIframeMount={
                  !isAudio &&
                  !shouldUseNativeYoutube(slot.slotId, stream) &&
                  isMobilePlayback &&
                  !activatedSlotIds.has(slot.slotId) &&
                  !isSlotPlaying
                }
                autoPlayIframe={autoPlayOnMountRef.current.has(slot.slotId)}
                isDenseGrid={isDenseGrid}
                isDesktopGridViewport={isDesktopGridViewport}
                isFirstRow={visualIndex === 0}
                isLastRow={visualIndex === activeSlots.length - 1 && !onOpenAddSourceModal}
                isPlaying={isSlotPlaying}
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
                  const streamTitle = stream.customLabel || stream.title;
                  const payload: ActiveStreamSlotDrag = {
                    sourceTabKey: tabKey,
                    slotId: slot.slotId,
                    streamId: slot.streamId,
                    title: streamTitle,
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
                  const position: "before" | "after" = singleColDropAxis
                    ? e.clientY < rect.top + rect.height / 2
                      ? "before"
                      : "after"
                    : e.clientX < rect.left + rect.width / 2
                      ? "before"
                      : "after";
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
                  const position: "before" | "after" = singleColDropAxis
                    ? e.clientY < rect.top + rect.height / 2
                      ? "before"
                      : "after"
                    : e.clientX < rect.left + rect.width / 2
                      ? "before"
                      : "after";
                  clearSlotDragState();
                  if (!draggedId || draggedId === slot.slotId) return;
                  e.preventDefault();
                  handleReorderSlot(draggedId, slot.slotId, position);
                }}
                onDragEnd={clearSlotDragState}
                onHeaderTouchDragStart={(clientX, clientY) => {
                  const streamTitle = stream.customLabel || stream.title;
                  activeDragSlotIdRef.current = slot.slotId;
                  setDraggingSlotId(slot.slotId);
                  setSlotDropTarget(null);
                  onSlotDragStart?.(
                    {
                      sourceTabKey: tabKey,
                      slotId: slot.slotId,
                      streamId: slot.streamId,
                      title: streamTitle,
                    },
                    clientX,
                    clientY,
                    false,
                  );
                }}
                onHeaderTouchDragMove={(clientX, clientY) => {
                  if (activeDragSlotIdRef.current !== slot.slotId) return;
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
                      const payload: ActiveStreamSlotDrag = {
                        sourceTabKey: tabKey,
                        slotId: slot.slotId,
                        streamId: slot.streamId,
                        title: stream.customLabel || stream.title,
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
                      handleReorderSlot(
                        slot.slotId,
                        target.slotId,
                        target.position,
                      );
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
            ) : viewMode === "mixer" ? (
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
                  viewMode === "tiles" || isDenseGrid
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
            />
          );
        })()}
    </div>
  );
};
