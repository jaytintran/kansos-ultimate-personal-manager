import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AUDIO_EQ_PRESETS } from "../lib/audioFormatters";
import { resolveAudioPlaybackUrl } from "../lib/audioFileLoader";
import { resolveAudioCoverDataUrl } from "../lib/coverStore";
import type {
  AudioMixSlot,
  AudioStudioState,
  AudioTrackRecord,
} from "../types/audio";
import {
  cancelNativeSleepTimer,
  isAndroidCapacitor,
  setNativeSleepTimer,
  subscribeAndroidMediaControls,
  subscribeNativeSleepTimer,
  syncAndroidBackgroundAudio,
  useAndroidBackgroundState,
  useAndroidPowerPrefs,
} from "../utils/androidSaf";

export interface AudioPlaybackSummary {
  activeCount: number;
  playingCount: number;
  isPlaying: boolean;
  isViewMuted: boolean;
  isAllPaused: boolean;
  primaryTrackId: string | null;
  primaryTitle: string | null;
  primaryArtist: string | null;
  primaryCoverDataUrl: string | null;
  currentTime: number;
  duration: number;
}

export interface AudioControllerHandle {
  togglePauseAll: () => void;
  toggleViewMute: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  stopAll: () => void;
}

export interface SlotRuntimeInfo {
  currentTime: number;
  duration: number;
  playing: boolean;
  loading: boolean;
  error: boolean;
}

interface InternalSlotNode {
  slotId: string;
  trackId: string;
  audio: HTMLAudioElement;
  blobUrl: string | null;
  revokeUrl: (() => void) | null;
  sourceNode: MediaElementAudioSourceNode | null;
  gainNode: GainNode | null;
  initialSeekApplied: boolean;
  lastSavedAt: number;
  loading: boolean;
  error: boolean;
}

interface UseAudioMixerEngineArgs {
  tracks: AudioTrackRecord[];
  audioState: AudioStudioState;
  onUpdateTrack: (id: string, patch: Partial<AudioTrackRecord>) => void;
  onUpdateAudioState: (
    patch:
      | Partial<AudioStudioState>
      | ((prev: AudioStudioState) => AudioStudioState),
  ) => void;
  onRecordPlay: (trackId: string) => void;
  onMissingTrackFile?: (track: AudioTrackRecord) => void;
  onPlaybackStateChange?: (summary: AudioPlaybackSummary) => void;
  requiresSpectrumVisualizer?: boolean;
}

export function useAudioMixerEngine({
  tracks,
  audioState,
  onUpdateTrack,
  onUpdateAudioState,
  onRecordPlay,
  onMissingTrackFile,
  onPlaybackStateChange,
  requiresSpectrumVisualizer = false,
}: UseAudioMixerEngineArgs) {
  const [viewMuted, setViewMuted] = useState(false);
  const [isAllPaused, setIsAllPaused] = useState(true);
  const [sleepRemainingSeconds, setSleepRemainingSeconds] = useState<
    number | null
  >(null);
  const [slotRuntime, setSlotRuntime] = useState<
    Record<string, SlotRuntimeInfo>
  >({});
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);

  const slotsRef = useRef<Map<string, InternalSlotNode>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const lowFilterRef = useRef<BiquadFilterNode | null>(null);
  const midFilterRef = useRef<BiquadFilterNode | null>(null);
  const highFilterRef = useRef<BiquadFilterNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const sleepFadeRef = useRef(1);
  const isAndroidApp = isAndroidCapacitor();
  const isAndroidBackgrounded = useAndroidBackgroundState();
  const [powerPrefs] = useAndroidPowerPrefs();
  const shouldThrottleBackgroundUi = Boolean(
    isAndroidApp && isAndroidBackgrounded && powerPrefs.throttleBackgroundUi,
  );
  const shouldThrottleBackgroundUiRef = useRef(shouldThrottleBackgroundUi);
  shouldThrottleBackgroundUiRef.current = shouldThrottleBackgroundUi;
  const isFlatEq = (audioState.eqPreset ?? "flat") === "flat";
  const needsWebAudioGraph =
    !isFlatEq ||
    (Boolean(requiresSpectrumVisualizer) && !shouldThrottleBackgroundUi);
  const needsWebAudioGraphRef = useRef(needsWebAudioGraph);
  needsWebAudioGraphRef.current = needsWebAudioGraph;
  const lastRuntimeSyncAtRef = useRef<Record<string, number>>({});
  const sleepDeadlineMsRef = useRef<number | null>(null);
  const pausedSlotIdsRef = useRef<Set<string>>(new Set());
  const shuffledPlayedQueueIndicesRef = useRef<Set<number>>(new Set());
  const finiteLoopRemainingRef = useRef<
    Map<string, { configKey: string; remaining: number }>
  >(new Map());

  const setAllPausedSync = useCallback((paused: boolean) => {
    isAllPausedRef.current = paused;
    setIsAllPaused(paused);
  }, []);

  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;
  const audioStateRef = useRef(audioState);
  audioStateRef.current = audioState;
  const viewMutedRef = useRef(viewMuted);
  viewMutedRef.current = viewMuted;
  const isAllPausedRef = useRef(isAllPaused);

  const trackMap = useMemo(
    () => new Map(tracks.map((t) => [t.id, t])),
    [tracks],
  );
  const trackMapRef = useRef(trackMap);
  trackMapRef.current = trackMap;

  const onUpdateTrackRef = useRef(onUpdateTrack);
  onUpdateTrackRef.current = onUpdateTrack;
  const onUpdateAudioStateRef = useRef(onUpdateAudioState);
  onUpdateAudioStateRef.current = onUpdateAudioState;
  const onRecordPlayRef = useRef(onRecordPlay);
  onRecordPlayRef.current = onRecordPlay;
  const onMissingTrackFileRef = useRef(onMissingTrackFile);
  onMissingTrackFileRef.current = onMissingTrackFile;

  const ensureWebAudioGraph = useCallback(() => {
    if (typeof window === "undefined") return null;
    if (audioCtxRef.current) {
      if (audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume().catch(() => undefined);
      }
      return {
        ctx: audioCtxRef.current,
        low: lowFilterRef.current!,
        master: masterGainRef.current!,
      };
    }

    const AudioCtx =
      window.AudioContext ||
      (
        window as unknown as {
          webkitAudioContext?: typeof AudioContext;
        }
      ).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const low = ctx.createBiquadFilter();
      low.type = "lowshelf";
      low.frequency.value = 120;

      const mid = ctx.createBiquadFilter();
      mid.type = "peaking";
      mid.frequency.value = 1000;
      mid.Q.value = 0.9;

      const high = ctx.createBiquadFilter();
      high.type = "highshelf";
      high.frequency.value = 6000;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;

      const master = ctx.createGain();
      master.gain.value = (audioStateRef.current.masterVolume ?? 100) / 100;

      low.connect(mid);
      mid.connect(high);
      high.connect(analyser);
      analyser.connect(master);
      master.connect(ctx.destination);

      audioCtxRef.current = ctx;
      lowFilterRef.current = low;
      midFilterRef.current = mid;
      highFilterRef.current = high;
      analyserRef.current = analyser;
      masterGainRef.current = master;
      setAnalyserNode(analyser);

      return { ctx, low, master };
    } catch {
      return null;
    }
  }, []);

  const attachWebAudioToNode = useCallback(
    (node: InternalSlotNode) => {
      if (node.sourceNode) return;
      const graph = ensureWebAudioGraph();
      if (!graph) return;
      try {
        const source = graph.ctx.createMediaElementSource(node.audio);
        const gain = graph.ctx.createGain();
        source.connect(gain);
        gain.connect(graph.low);
        node.sourceNode = source;
        node.gainNode = gain;
      } catch {
        // Fallback to native HTMLAudioElement volume
      }
    },
    [ensureWebAudioGraph],
  );

  const suspendWebAudioIfIdle = useCallback(() => {
    const ctx = audioCtxRef.current;
    if (!ctx || ctx.state !== "running") return;
    let hasPlayingAttachedNode = false;
    for (const node of slotsRef.current.values()) {
      if (node.sourceNode && !node.audio.paused && !node.audio.ended) {
        hasPlayingAttachedNode = true;
        break;
      }
    }
    if (!hasPlayingAttachedNode) {
      void ctx.suspend().catch(() => undefined);
    }
  }, []);

  // Apply EQ preset + master gain + per-slot volume/solo/mute
  const syncAudioGains = useCallback(() => {
    const state = audioStateRef.current;
    const eq =
      AUDIO_EQ_PRESETS.find((p) => p.id === state.eqPreset) ??
      AUDIO_EQ_PRESETS[0];

    if (lowFilterRef.current && midFilterRef.current && highFilterRef.current) {
      lowFilterRef.current.gain.value = eq.lowDb;
      midFilterRef.current.gain.value = eq.midDb;
      highFilterRef.current.gain.value = eq.highDb;
    }

    const masterLinear = viewMutedRef.current
      ? 0
      : Math.max(0, Math.min(1, (state.masterVolume ?? 100) / 100)) *
        sleepFadeRef.current;

    if (masterGainRef.current) {
      masterGainRef.current.gain.value = masterLinear;
    }

    const playbackSlots: AudioMixSlot[] = [
      ...state.activeSlots,
      ...(state.queueSlot ? [state.queueSlot] : []),
    ];
    const anyMixerSolo = state.activeSlots.some((sl) => Boolean(sl.solo));

    for (const slot of playbackSlots) {
      const entry = slotsRef.current.get(slot.slotId);
      if (!entry) continue;
      const isQueuer = slot.slotId === "__queuer__";
      const audible =
        !slot.muted && (isQueuer || !anyMixerSolo || Boolean(slot.solo));
      const slotLinear = audible
        ? Math.max(0, Math.min(1, (slot.volume ?? 100) / 100))
        : 0;

      if (entry.gainNode) {
        entry.gainNode.gain.value = slotLinear;
        entry.audio.volume = 1;
      } else {
        entry.audio.volume = slotLinear * masterLinear;
      }

      const targetLoop = isQueuer
        ? false
        : Boolean(slot.loop && slot.loopCount == null);
      if (entry.audio.loop !== targetLoop) {
        entry.audio.loop = targetLoop;
      }
      if (!isQueuer) {
        if (!slot.loop || !slot.loopCount || slot.loopCount < 2) {
          finiteLoopRemainingRef.current.delete(slot.slotId);
        } else {
          const configKey = `${slot.trackId}:${slot.loopCount}`;
          const prev = finiteLoopRemainingRef.current.get(slot.slotId);
          if (prev && prev.configKey !== configKey) {
            finiteLoopRemainingRef.current.set(slot.slotId, {
              configKey,
              remaining: slot.loopCount - 1,
            });
          }
        }
      }
      const targetRate = Math.max(0.5, Math.min(3, slot.playbackRate || 1));
      if (Math.abs(entry.audio.playbackRate - targetRate) > 0.01) {
        entry.audio.playbackRate = targetRate;
      }
    }
  }, []);

  const persistSlotPosition = useCallback(
    (entry: InternalSlotNode, forceZero = false) => {
      const track = trackMapRef.current.get(entry.trackId);
      if (!track) return;
      const dur = Number.isFinite(entry.audio.duration)
        ? entry.audio.duration
        : track.durationSeconds;
      const nextPos = forceZero
        ? 0
        : dur > 0 && entry.audio.currentTime >= dur - 1.2
          ? 0
          : Math.max(0, Math.round(entry.audio.currentTime * 10) / 10);
      if (Math.abs((track.currentPositionSeconds || 0) - nextPos) >= 0.4 || forceZero) {
        entry.lastSavedAt = Date.now();
        onUpdateTrackRef.current(track.id, {
          currentPositionSeconds: nextPos,
          ...(dur > 0 && track.durationSeconds <= 0
            ? { durationSeconds: dur }
            : {}),
        });
      }
    },
    [],
  );

  const resolveCurrentQueueIndex = useCallback((): number => {
    const state = audioStateRef.current;
    const queue = state.queueTrackIds;
    if (queue.length === 0) return -1;
    if (
      typeof state.queueIndex === "number" &&
      state.queueIndex >= 0 &&
      state.queueIndex < queue.length
    ) {
      return state.queueIndex;
    }
    if (state.queueSlot) {
      const idx = queue.indexOf(state.queueSlot.trackId);
      if (idx >= 0) return idx;
    }
    return 0;
  }, []);

  const resolveNextQueueIndex = useCallback(
    (forceWrap = false): number | null => {
      const state = audioStateRef.current;
      const queue = state.queueTrackIds;
      if (queue.length === 0) return null;

      const currentIdx = resolveCurrentQueueIndex();
      const validIndices = queue
        .map((id, idx) => (trackMapRef.current.has(id) ? idx : -1))
        .filter((idx) => idx >= 0);
      if (validIndices.length === 0) return null;

      if (state.shuffle && validIndices.length > 1) {
        if (currentIdx >= 0) {
          shuffledPlayedQueueIndicesRef.current.add(currentIdx);
        }
        const unplayed = validIndices.filter(
          (idx) => !shuffledPlayedQueueIndicesRef.current.has(idx),
        );
        if (unplayed.length > 0) {
          return unplayed[Math.floor(Math.random() * unplayed.length)];
        }
        if (state.repeatMode === "all" || forceWrap) {
          shuffledPlayedQueueIndicesRef.current.clear();
          const pool = validIndices.filter((idx) => idx !== currentIdx);
          const pick = pool[Math.floor(Math.random() * pool.length)] ?? validIndices[0];
          return pick;
        }
        return null;
      }

      const startAfter = currentIdx >= 0 ? currentIdx + 1 : 0;
      const forward = validIndices.find((idx) => idx >= startAfter);
      if (forward !== undefined) return forward;

      if (state.repeatMode === "all" || forceWrap) {
        return validIndices[0];
      }
      return null;
    },
    [resolveCurrentQueueIndex],
  );

  const playQueueIndex = useCallback(
    (targetIndex: number, autoplay = true) => {
      const state = audioStateRef.current;
      const queue = state.queueTrackIds;
      if (targetIndex < 0 || targetIndex >= queue.length) return;
      const nextTrackId = queue[targetIndex];
      if (!trackMapRef.current.has(nextTrackId)) return;

      const existingQueuerNode = slotsRef.current.get("__queuer__");
      if (existingQueuerNode) {
        persistSlotPosition(existingQueuerNode);
      }

      if (autoplay) {
        pausedSlotIdsRef.current.delete("__queuer__");
        setAllPausedSync(false);
        onRecordPlayRef.current(nextTrackId);
      } else {
        pausedSlotIdsRef.current.add("__queuer__");
      }

      onUpdateAudioStateRef.current((prev) => ({
        ...prev,
        queueIndex: targetIndex,
        queueSlot: {
          slotId: "__queuer__",
          trackId: nextTrackId,
          volume: prev.queueSlot?.volume ?? 100,
          muted: prev.queueSlot?.muted ?? false,
          solo: false,
          loop: false,
          playbackRate: prev.queueSlot?.playbackRate ?? 1,
          abLoopStart: null,
          abLoopEnd: null,
        },
      }));
    },
    [persistSlotPosition, setAllPausedSync],
  );

  const playNext = useCallback(
    (forceWrap = true) => {
      const state = audioStateRef.current;
      if (state.queueTrackIds.length > 0) {
        if (!state.queueSlot) {
          const startIdx = state.queueIndex ?? 0;
          playQueueIndex(
            Math.max(0, Math.min(state.queueTrackIds.length - 1, startIdx)),
            true,
          );
          return;
        }
        const nextIdx = resolveNextQueueIndex(forceWrap);
        if (nextIdx !== null) {
          playQueueIndex(nextIdx, true);
        }
        return;
      }

      if (state.activeSlots.length > 1) {
        const idx = state.activeSlots.findIndex(
          (sl) => sl.trackId === state.primaryTrackId,
        );
        const nextSlot =
          state.activeSlots[(idx + 1) % state.activeSlots.length] ??
          state.activeSlots[0];
        if (nextSlot) {
          onUpdateAudioStateRef.current({ primaryTrackId: nextSlot.trackId });
        }
      }
    },
    [playQueueIndex, resolveNextQueueIndex],
  );

  const playPrev = useCallback(() => {
    const state = audioStateRef.current;
    if (state.queueTrackIds.length > 0) {
      const queuerNode = slotsRef.current.get("__queuer__");
      if (queuerNode && queuerNode.audio.currentTime > 3) {
        queuerNode.audio.currentTime = 0;
        return;
      }
      const currentIdx = resolveCurrentQueueIndex();
      if (currentIdx <= 0) {
        if (state.repeatMode === "all" && state.queueTrackIds.length > 1) {
          playQueueIndex(state.queueTrackIds.length - 1, true);
        } else if (queuerNode) {
          queuerNode.audio.currentTime = 0;
        } else {
          playQueueIndex(0, true);
        }
        return;
      }
      playQueueIndex(currentIdx - 1, true);
      return;
    }

    if (state.activeSlots.length > 1) {
      const idx = state.activeSlots.findIndex(
        (sl) => sl.trackId === state.primaryTrackId,
      );
      const prevIdx = idx <= 0 ? state.activeSlots.length - 1 : idx - 1;
      const prevSlot = state.activeSlots[prevIdx];
      if (prevSlot) {
        onUpdateAudioStateRef.current({ primaryTrackId: prevSlot.trackId });
      }
    }
  }, [playQueueIndex, resolveCurrentQueueIndex]);

  const syncNodeRuntime = useCallback((node: InternalSlotNode) => {
    const track = trackMapRef.current.get(node.trackId);
    const dur =
      Number.isFinite(node.audio.duration) && node.audio.duration > 0
        ? node.audio.duration
        : track?.durationSeconds ?? 0;
    const nextCur = Number.isFinite(node.audio.currentTime)
      ? node.audio.currentTime
      : 0;
    const nextPlaying = !node.audio.paused && !node.audio.ended;
    setSlotRuntime((prev) => {
      const curRt = prev[node.slotId];
      if (
        curRt &&
        Math.abs(curRt.currentTime - nextCur) < 0.08 &&
        Math.abs(curRt.duration - dur) < 0.08 &&
        curRt.playing === nextPlaying &&
        curRt.loading === node.loading &&
        curRt.error === node.error
      ) {
        return prev;
      }
      return {
        ...prev,
        [node.slotId]: {
          currentTime: nextCur,
          duration: dur,
          playing: nextPlaying,
          loading: node.loading,
          error: node.error,
        },
      };
    });
  }, []);

  const loadSlotSource = useCallback(
    (node: InternalSlotNode, track: AudioTrackRecord) => {
      node.loading = true;
      node.error = false;
      syncNodeRuntime(node);

      void resolveAudioPlaybackUrl(track)
        .then(({ url, revoke }) => {
          if (slotsRef.current.get(node.slotId) !== node) {
            revoke();
            return;
          }
          if (node.revokeUrl && node.blobUrl !== url) {
            node.revokeUrl();
          }
          node.blobUrl = url;
          node.revokeUrl = revoke;
          node.loading = false;
          node.error = false;

          // Only apply crossOrigin="anonymous" for remote cross-origin HTTP(S) URLs.
          // Setting crossOrigin on blob:/same-origin _capacitor_file_ URLs can break Android WebView playback.
          const isRemoteCrossOrigin =
            typeof window !== "undefined" &&
            (url.startsWith("http://") || url.startsWith("https://")) &&
            !url.startsWith(window.location.origin);
          if (isRemoteCrossOrigin) {
            node.audio.crossOrigin = "anonymous";
          } else {
            node.audio.removeAttribute("crossOrigin");
          }

          node.audio.src = url;
          node.audio.load();
          syncAudioGains();
          if (
            !isAllPausedRef.current &&
            !pausedSlotIdsRef.current.has(node.slotId)
          ) {
            if (
              (node.sourceNode !== null || needsWebAudioGraphRef.current) &&
              audioCtxRef.current?.state === "suspended"
            ) {
              void audioCtxRef.current.resume().catch(() => undefined);
            }
            void node.audio.play().catch(() => undefined);
          }
          syncNodeRuntime(node);
        })
        .catch(() => {
          if (slotsRef.current.get(node.slotId) !== node) return;
          node.loading = false;
          node.error = true;
          syncNodeRuntime(node);
          onMissingTrackFileRef.current?.(track);
        });
    },
    [syncAudioGains, syncNodeRuntime],
  );

  const playNodeAudio = useCallback(
    (node: InternalSlotNode, rewindIfEnded = true) => {
      if (needsWebAudioGraphRef.current && !node.sourceNode) {
        attachWebAudioToNode(node);
      }
      if (
        (node.sourceNode !== null || needsWebAudioGraphRef.current) &&
        audioCtxRef.current?.state === "suspended"
      ) {
        void audioCtxRef.current.resume().catch(() => undefined);
      }

      const track = trackMapRef.current.get(node.trackId);
      if (node.error || node.audio.error || !node.blobUrl) {
        if (track && !node.loading) {
          loadSlotSource(node, track);
        }
        return;
      }

      const dur =
        Number.isFinite(node.audio.duration) && node.audio.duration > 0
          ? node.audio.duration
          : track?.durationSeconds ?? 0;
      const isAtOrNearEnd =
        node.audio.ended ||
        (dur > 0 && node.audio.currentTime >= dur - 0.5);

      if (rewindIfEnded && isAtOrNearEnd) {
        try {
          node.audio.currentTime = 0;
        } catch {
          // Ignore seek error before ready
        }
        if (track && (track.currentPositionSeconds || 0) > 0) {
          onUpdateTrackRef.current(track.id, { currentPositionSeconds: 0 });
        }
        syncNodeRuntime(node);
      }

      if (node.audio.paused || node.audio.ended) {
        void node.audio.play().catch(() => {
          if (slotsRef.current.get(node.slotId) !== node) return;
          if (node.audio.readyState === 0 && node.blobUrl) {
            try {
              node.audio.load();
              if (rewindIfEnded && isAtOrNearEnd) {
                node.audio.currentTime = 0;
              }
              void node.audio.play().catch(() => undefined);
            } catch {
              // Ignore retry failure
            }
          }
        });
      }
    },
    [attachWebAudioToNode, loadSlotSource, syncNodeRuntime],
  );

  // Synchronize HTMLAudioElements with audioState.activeSlots + audioState.queueSlot
  useEffect(() => {
    const activeSlots = [
      ...audioState.activeSlots,
      ...(audioState.queueSlot ? [audioState.queueSlot] : []),
    ];
    const activeSlotIds = new Set(activeSlots.map((sl) => sl.slotId));

    // Remove stale slots
    for (const [slotId, node] of slotsRef.current.entries()) {
      if (!activeSlotIds.has(slotId)) {
        persistSlotPosition(node);
        try {
          node.audio.pause();
          node.audio.removeAttribute("src");
          node.audio.load();
        } catch {
          // Ignore cleanup errors
        }
        node.revokeUrl?.();
        try {
          node.sourceNode?.disconnect();
          node.gainNode?.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        slotsRef.current.delete(slotId);
        pausedSlotIdsRef.current.delete(slotId);
        setSlotRuntime((prev) => {
          const next = { ...prev };
          delete next[slotId];
          return next;
        });
      }
    }

    if (activeSlots.length === 0) {
      setAllPausedSync(true);
      return;
    }

    // Create or update slots
    for (const slot of activeSlots) {
      const existing = slotsRef.current.get(slot.slotId);
      const needsNewTrackLoad = !existing || existing.trackId !== slot.trackId;

      if (needsNewTrackLoad) {
        if (existing) {
          persistSlotPosition(existing);
          try {
            existing.audio.pause();
            existing.audio.removeAttribute("src");
            existing.audio.load();
          } catch {
            // Ignore
          }
          existing.revokeUrl?.();
          try {
            existing.sourceNode?.disconnect();
            existing.gainNode?.disconnect();
          } catch {
            // Ignore
          }
          slotsRef.current.delete(slot.slotId);
        }

        const track = trackMapRef.current.get(slot.trackId);
        if (!track) continue;

        const audio = new Audio();
        audio.preload = "auto";
        audio.loop = Boolean(slot.loop && slot.loopCount == null);
        audio.playbackRate = Math.max(0.5, Math.min(3, slot.playbackRate || 1));

        const node: InternalSlotNode = {
          slotId: slot.slotId,
          trackId: slot.trackId,
          audio,
          blobUrl: null,
          revokeUrl: null,
          sourceNode: null,
          gainNode: null,
          initialSeekApplied: false,
          lastSavedAt: Date.now(),
          loading: true,
          error: false,
        };
        slotsRef.current.set(slot.slotId, node);

        if (needsWebAudioGraphRef.current) {
          attachWebAudioToNode(node);
        }

        setSlotRuntime((prev) => ({
          ...prev,
          [slot.slotId]: {
            currentTime: track.currentPositionSeconds || 0,
            duration: track.durationSeconds || 0,
            playing: false,
            loading: true,
            error: false,
          },
        }));

        audio.addEventListener("loadedmetadata", () => {
          if (slotsRef.current.get(slot.slotId) !== node) return;
          node.loading = false;
          const liveTrack = trackMapRef.current.get(slot.trackId);
          const dur =
            Number.isFinite(audio.duration) && audio.duration > 0
              ? audio.duration
              : liveTrack?.durationSeconds ?? 0;

          if (liveTrack && dur > 0 && liveTrack.durationSeconds <= 0) {
            onUpdateTrackRef.current(liveTrack.id, { durationSeconds: dur });
          }

          if (!node.initialSeekApplied && liveTrack) {
            node.initialSeekApplied = true;
            const saved = liveTrack.currentPositionSeconds || 0;
            if (saved > 0.5 && (dur <= 0 || saved < dur - 1.5)) {
              try {
                audio.currentTime = saved;
              } catch {
                // Ignore early seek failure
              }
            }
          }
          syncNodeRuntime(node);
        });

        audio.addEventListener("timeupdate", () => {
          if (slotsRef.current.get(slot.slotId) !== node) return;
          const liveSlot =
            slot.slotId === "__queuer__"
              ? audioStateRef.current.queueSlot
              : audioStateRef.current.activeSlots.find(
                  (s) => s.slotId === slot.slotId,
                );
          if (
            liveSlot &&
            liveSlot.abLoopStart != null &&
            liveSlot.abLoopEnd != null &&
            liveSlot.abLoopEnd > liveSlot.abLoopStart + 0.25 &&
            audio.currentTime >= liveSlot.abLoopEnd
          ) {
            audio.currentTime = Math.max(0, liveSlot.abLoopStart);
          }

          const now = Date.now();
          const saveIntervalMs = shouldThrottleBackgroundUiRef.current
            ? 30_000
            : 4_000;
          if (!audio.paused && now - node.lastSavedAt >= saveIntervalMs) {
            persistSlotPosition(node);
          }
          const lastSyncAt = lastRuntimeSyncAtRef.current[node.slotId] || 0;
          if (
            !shouldThrottleBackgroundUiRef.current ||
            now - lastSyncAt >= 30_000
          ) {
            lastRuntimeSyncAtRef.current[node.slotId] = now;
            syncNodeRuntime(node);
          }
        });

        audio.addEventListener("play", () => {
          if (slotsRef.current.get(slot.slotId) !== node) return;
          pausedSlotIdsRef.current.delete(slot.slotId);
          if (node.sourceNode && audioCtxRef.current?.state === "suspended") {
            void audioCtxRef.current.resume().catch(() => undefined);
          }
          syncNodeRuntime(node);
        });
        audio.addEventListener("pause", () => {
          if (slotsRef.current.get(slot.slotId) !== node) return;
          persistSlotPosition(node);
          syncNodeRuntime(node);
          suspendWebAudioIfIdle();
        });

        audio.addEventListener("ended", () => {
          if (slotsRef.current.get(slot.slotId) !== node) return;
          persistSlotPosition(node, true);
          const state = audioStateRef.current;

          if (slot.slotId !== "__queuer__") {
            const liveSlot = state.activeSlots.find(
              (s) => s.slotId === slot.slotId,
            );
            const targetCount =
              liveSlot &&
              liveSlot.loop &&
              typeof liveSlot.loopCount === "number" &&
              liveSlot.loopCount >= 2
                ? Math.floor(liveSlot.loopCount)
                : null;
            if (liveSlot && targetCount !== null) {
              const configKey = `${liveSlot.trackId}:${targetCount}`;
              const existingCounter = finiteLoopRemainingRef.current.get(
                slot.slotId,
              );
              const remainingBeforeThisEnd =
                existingCounter && existingCounter.configKey === configKey
                  ? existingCounter.remaining
                  : targetCount - 1;
              if (remainingBeforeThisEnd > 0) {
                finiteLoopRemainingRef.current.set(slot.slotId, {
                  configKey,
                  remaining: remainingBeforeThisEnd - 1,
                });
                pausedSlotIdsRef.current.delete(slot.slotId);
                try {
                  audio.currentTime = 0;
                } catch {
                  // Ignore seek error
                }
                void audio.play().catch(() => undefined);
                syncNodeRuntime(node);
                return;
              }
              finiteLoopRemainingRef.current.delete(slot.slotId);
            }
            pausedSlotIdsRef.current.add(slot.slotId);
            syncNodeRuntime(node);
            suspendWebAudioIfIdle();
            return;
          }

          if (state.repeatMode === "one") {
            audio.currentTime = 0;
            void audio.play().catch(() => undefined);
            syncNodeRuntime(node);
            return;
          }

          const nextIdx = resolveNextQueueIndex(false);
          if (nextIdx !== null) {
            playQueueIndex(nextIdx, true);
          } else {
            // Finished the Queuer sequence: stop Queuer cleanly while keeping queue & Mixer intact
            pausedSlotIdsRef.current.add("__queuer__");
            try {
              audio.currentTime = 0;
            } catch {
              // Ignore seek reset error
            }
            const anyMixerPlaying = Array.from(slotsRef.current.entries()).some(
              ([id, n]) =>
                id !== "__queuer__" && !n.audio.paused && !n.audio.ended,
            );
            if (!anyMixerPlaying) {
              setAllPausedSync(true);
            }
            syncNodeRuntime(node);
          }
        });

        audio.addEventListener("error", () => {
          if (slotsRef.current.get(slot.slotId) !== node) return;
          // Ignore blank src teardown error
          if (!audio.getAttribute("src")) return;
          node.loading = false;
          node.error = true;
          syncNodeRuntime(node);
        });

        loadSlotSource(node, track);
      }
    }

    syncAudioGains();
    suspendWebAudioIfIdle();
  }, [
    audioState.activeSlots,
    audioState.queueSlot,
    attachWebAudioToNode,
    loadSlotSource,
    persistSlotPosition,
    playQueueIndex,
    resolveNextQueueIndex,
    setAllPausedSync,
    suspendWebAudioIfIdle,
    syncAudioGains,
    syncNodeRuntime,
  ]);

  // Lazily attach Web Audio graph if EQ becomes non-flat or foreground spectrum turns on
  useEffect(() => {
    if (!needsWebAudioGraph) {
      suspendWebAudioIfIdle();
      return;
    }
    let attachedAny = false;
    for (const node of slotsRef.current.values()) {
      if (!node.sourceNode) {
        attachWebAudioToNode(node);
        attachedAny = true;
      }
    }
    if (attachedAny) {
      syncAudioGains();
    }
    const anyAttachedPlaying = Array.from(slotsRef.current.values()).some(
      (n) => Boolean(n.sourceNode) && !n.audio.paused && !n.audio.ended,
    );
    if (anyAttachedPlaying && audioCtxRef.current?.state === "suspended") {
      void audioCtxRef.current.resume().catch(() => undefined);
    }
  }, [
    needsWebAudioGraph,
    attachWebAudioToNode,
    suspendWebAudioIfIdle,
    syncAudioGains,
  ]);

  // Keep gain & EQ settings synced whenever mix sliders, queuer slot, or EQ change
  useEffect(() => {
    syncAudioGains();
  }, [
    audioState.activeSlots,
    audioState.queueSlot,
    audioState.masterVolume,
    audioState.eqPreset,
    viewMuted,
    syncAudioGains,
  ]);

  // Immediately reconcile exact playback timestamps & durations when returning to Android foreground
  useEffect(() => {
    if (shouldThrottleBackgroundUi) return;
    const now = Date.now();
    for (const node of slotsRef.current.values()) {
      lastRuntimeSyncAtRef.current[node.slotId] = now;
      syncNodeRuntime(node);
    }
  }, [shouldThrottleBackgroundUi, syncNodeRuntime]);

  // Flush track positions cleanly before tab close / unmount
  useEffect(() => {
    const flushAll = () => {
      for (const node of slotsRef.current.values()) {
        persistSlotPosition(node);
      }
    };
    window.addEventListener("pagehide", flushAll);
    window.addEventListener("beforeunload", flushAll);
    return () => {
      window.removeEventListener("pagehide", flushAll);
      window.removeEventListener("beforeunload", flushAll);
      flushAll();
      for (const node of slotsRef.current.values()) {
        try {
          node.audio.pause();
          node.audio.removeAttribute("src");
          node.audio.load();
        } catch {
          // Ignore
        }
        node.revokeUrl?.();
      }
      slotsRef.current.clear();
      try {
        void audioCtxRef.current?.close();
      } catch {
        // Ignore
      }
    };
  }, [persistSlotPosition]);

  const togglePlayPauseAll = useCallback(() => {
    const state = audioStateRef.current;
    const hasAnySlot =
      state.activeSlots.length > 0 || Boolean(state.queueSlot);

    if (!hasAnySlot) {
      if (state.queueTrackIds.length > 0) {
        playQueueIndex(state.queueIndex ?? 0, true);
      }
      return;
    }

    const anyPlaying = Array.from(slotsRef.current.values()).some(
      (n) => !n.audio.paused && !n.audio.ended,
    );

    if (anyPlaying && !isAllPausedRef.current) {
      setAllPausedSync(true);
      for (const node of slotsRef.current.values()) {
        if (node.audio.paused) {
          pausedSlotIdsRef.current.add(node.slotId);
        } else {
          node.audio.pause();
          persistSlotPosition(node);
        }
      }
      suspendWebAudioIfIdle();
    } else {
      setAllPausedSync(false);
      // Resume all non-explicitly-paused slots; if every slot was marked paused, resume all loaded
      const allMarkedPaused = Array.from(slotsRef.current.keys()).every((id) =>
        pausedSlotIdsRef.current.has(id),
      );
      if (allMarkedPaused) {
        pausedSlotIdsRef.current.clear();
      }
      for (const node of slotsRef.current.values()) {
        if (!pausedSlotIdsRef.current.has(node.slotId)) {
          playNodeAudio(node, true);
        }
      }
    }
  }, [
    persistSlotPosition,
    playNodeAudio,
    playQueueIndex,
    setAllPausedSync,
    suspendWebAudioIfIdle,
  ]);

  const ensurePlaying = useCallback(
    (options?: {
      scope?: "all" | "mixer" | "queuer";
      rewindIfEndedTrackId?: string;
    }) => {
      const scope = options?.scope ?? "all";
      setAllPausedSync(false);
      for (const node of slotsRef.current.values()) {
        const isQueuer = node.slotId === "__queuer__";
        if (scope === "mixer" && isQueuer) continue;
        if (scope === "queuer" && !isQueuer) continue;
        pausedSlotIdsRef.current.delete(node.slotId);
        const shouldRewindTrack =
          !options?.rewindIfEndedTrackId ||
          node.trackId === options.rewindIfEndedTrackId;
        if (
          shouldRewindTrack ||
          node.audio.paused ||
          node.audio.ended ||
          node.error ||
          !node.blobUrl
        ) {
          playNodeAudio(node, true);
        }
      }
    },
    [playNodeAudio, setAllPausedSync],
  );

  const togglePlaySlot = useCallback(
    (slotId: string) => {
      const node = slotsRef.current.get(slotId);
      if (!node) return;
      if (node.audio.paused || node.audio.ended || node.error || !node.blobUrl) {
        pausedSlotIdsRef.current.delete(slotId);
        setAllPausedSync(false);
        playNodeAudio(node, true);
      } else {
        pausedSlotIdsRef.current.add(slotId);
        node.audio.pause();
        persistSlotPosition(node);
        syncNodeRuntime(node);
        suspendWebAudioIfIdle();
      }
    },
    [
      persistSlotPosition,
      playNodeAudio,
      setAllPausedSync,
      suspendWebAudioIfIdle,
      syncNodeRuntime,
    ],
  );

  const togglePlayQueuer = useCallback(() => {
    const state = audioStateRef.current;
    if (!state.queueSlot) {
      if (state.queueTrackIds.length > 0) {
        const idx = state.queueIndex ?? 0;
        playQueueIndex(
          Math.max(0, Math.min(state.queueTrackIds.length - 1, idx)),
          true,
        );
      }
      return;
    }
    togglePlaySlot("__queuer__");
  }, [playQueueIndex, togglePlaySlot]);

  const playTrackInQueuer = useCallback(
    (trackId: string) => {
      if (!trackMapRef.current.has(trackId)) return;
      const existingQueuerNode = slotsRef.current.get("__queuer__");
      if (existingQueuerNode && existingQueuerNode.trackId !== trackId) {
        persistSlotPosition(existingQueuerNode);
      }
      pausedSlotIdsRef.current.delete("__queuer__");
      setAllPausedSync(false);
      onRecordPlayRef.current(trackId);

      onUpdateAudioStateRef.current((prev) => {
        const existingIdx = prev.queueTrackIds.indexOf(trackId);
        const nextQueue =
          existingIdx >= 0 ? prev.queueTrackIds : [...prev.queueTrackIds, trackId];
        const targetIdx =
          existingIdx >= 0 ? existingIdx : prev.queueTrackIds.length;
        return {
          ...prev,
          queueTrackIds: nextQueue,
          queueIndex: targetIdx,
          queueSlot: {
            slotId: "__queuer__",
            trackId,
            volume: prev.queueSlot?.volume ?? 100,
            muted: prev.queueSlot?.muted ?? false,
            solo: false,
            loop: false,
            playbackRate: prev.queueSlot?.playbackRate ?? 1,
            abLoopStart: null,
            abLoopEnd: null,
          },
        };
      });

      if (existingQueuerNode && existingQueuerNode.trackId === trackId) {
        playNodeAudio(existingQueuerNode, true);
      }
    },
    [persistSlotPosition, playNodeAudio, setAllPausedSync],
  );

  const togglePlayAllMix = useCallback(() => {
    const mixerNodes = Array.from(slotsRef.current.entries())
      .filter(([slotId]) => slotId !== "__queuer__")
      .map(([, node]) => node);

    if (mixerNodes.length === 0) return;

    const anyMixerPlaying = mixerNodes.some(
      (n) => !n.audio.paused && !n.audio.ended,
    );
    if (anyMixerPlaying) {
      for (const node of mixerNodes) {
        pausedSlotIdsRef.current.add(node.slotId);
        if (!node.audio.paused) {
          node.audio.pause();
          persistSlotPosition(node);
          syncNodeRuntime(node);
        }
      }
      const queuerNode = slotsRef.current.get("__queuer__");
      const queuerStillPlaying =
        Boolean(queuerNode) && !queuerNode!.audio.paused && !queuerNode!.audio.ended;
      if (!queuerStillPlaying) {
        setAllPausedSync(true);
      }
      suspendWebAudioIfIdle();
    } else {
      ensurePlaying({ scope: "mixer" });
    }
  }, [
    ensurePlaying,
    persistSlotPosition,
    setAllPausedSync,
    suspendWebAudioIfIdle,
    syncNodeRuntime,
  ]);

  const pauseAll = useCallback(() => {
    setAllPausedSync(true);
    for (const node of slotsRef.current.values()) {
      pausedSlotIdsRef.current.add(node.slotId);
      if (!node.audio.paused) {
        node.audio.pause();
        persistSlotPosition(node);
        syncNodeRuntime(node);
      }
    }
    suspendWebAudioIfIdle();
  }, [
    persistSlotPosition,
    setAllPausedSync,
    suspendWebAudioIfIdle,
    syncNodeRuntime,
  ]);

  const prepareForSingleSlotStart = useCallback(() => {
    setAllPausedSync(false);
  }, [setAllPausedSync]);

  const stopQueuer = useCallback(() => {
    const node = slotsRef.current.get("__queuer__");
    if (node) {
      try {
        node.audio.pause();
        node.audio.currentTime = 0;
        onUpdateTrackRef.current(node.trackId, { currentPositionSeconds: 0 });
      } catch {
        // Ignore
      }
      pausedSlotIdsRef.current.add("__queuer__");
      syncNodeRuntime(node);
    }
    onUpdateAudioStateRef.current({
      queueSlot: null,
      queueIndex: null,
    });
    suspendWebAudioIfIdle();
  }, [suspendWebAudioIfIdle, syncNodeRuntime]);

  const seekSlot = useCallback(
    (slotId: string, seconds: number) => {
      const node = slotsRef.current.get(slotId);
      if (!node) return;
      const track = trackMapRef.current.get(node.trackId);
      const dur =
        Number.isFinite(node.audio.duration) && node.audio.duration > 0
          ? node.audio.duration
          : track?.durationSeconds ?? 0;
      const clamped = Math.max(0, dur > 0 ? Math.min(dur, seconds) : seconds);
      try {
        node.audio.currentTime = clamped;
      } catch {
        // Ignore early seek failure
      }
      setSlotRuntime((prev) => ({
        ...prev,
        [slotId]: {
          ...(prev[slotId] ?? {
            duration: dur,
            playing: !node.audio.paused,
            loading: node.loading,
            error: node.error,
          }),
          currentTime: clamped,
        },
      }));
      persistSlotPosition(node);
    },
    [persistSlotPosition],
  );

  const skipPrimary = useCallback(
    (deltaSeconds: number) => {
      const state = audioStateRef.current;
      const queuerNode = slotsRef.current.get("__queuer__");
      const queuerActive =
        Boolean(state.queueSlot) &&
        Boolean(queuerNode) &&
        (!queuerNode!.audio.paused || state.activeSlots.length === 0);
      const targetSlotId = queuerActive
        ? "__queuer__"
        : (
            state.activeSlots.find((sl) => sl.trackId === state.primaryTrackId) ??
            state.activeSlots[0]
          )?.slotId;
      if (!targetSlotId) return;
      const node = slotsRef.current.get(targetSlotId);
      if (!node) return;
      seekSlot(targetSlotId, (node.audio.currentTime || 0) + deltaSeconds);
    },
    [seekSlot],
  );

  const toggleViewMute = useCallback(() => {
    setViewMuted((v) => !v);
  }, []);

  const hasSyncedAndroidRef = useRef(false);
  const bannerDismissedRef = useRef(false);

  const stopAll = useCallback(() => {
    setAllPausedSync(true);
    pausedSlotIdsRef.current.clear();
    shuffledPlayedQueueIndicesRef.current.clear();
    finiteLoopRemainingRef.current.clear();
    sleepDeadlineMsRef.current = null;
    setSleepRemainingSeconds(null);
    sleepFadeRef.current = 1;
    bannerDismissedRef.current = true;
    hasSyncedAndroidRef.current = false;
    for (const node of slotsRef.current.values()) {
      try {
        node.audio.pause();
        node.audio.currentTime = 0;
        onUpdateTrackRef.current(node.trackId, { currentPositionSeconds: 0 });
      } catch {
        // Ignore
      }
    }
    setSlotRuntime({});
    onUpdateAudioStateRef.current({
      activeSlots: [],
      primaryTrackId: null,
      queueSlot: null,
      queueIndex: null,
    });
    suspendWebAudioIfIdle();
    if (isAndroidCapacitor()) {
      void cancelNativeSleepTimer();
      void syncAndroidBackgroundAudio({
        source: "audio",
        playing: false,
        keepServiceAlive: false,
        showTrackControls: true,
      });
    }
  }, [setAllPausedSync, suspendWebAudioIfIdle]);

  // Sync Sleep Timer with native Android foreground service so overnight timer fires while locked
  useEffect(() => {
    if (!isAndroidApp) return;
    return subscribeNativeSleepTimer((ev) => {
      if (ev.source !== "audio") return;
      if (ev.ended) {
        sleepDeadlineMsRef.current = null;
        sleepFadeRef.current = 1;
        setSleepRemainingSeconds(null);
        setAllPausedSync(true);
        for (const node of slotsRef.current.values()) {
          node.audio.pause();
          persistSlotPosition(node);
        }
        syncAudioGains();
      } else if (ev.active) {
        sleepDeadlineMsRef.current = Date.now() + ev.remainingSeconds * 1000;
        setSleepRemainingSeconds(ev.remainingSeconds);
      } else {
        sleepDeadlineMsRef.current = null;
        setSleepRemainingSeconds(null);
      }
    });
  }, [isAndroidApp, persistSlotPosition, setAllPausedSync, syncAudioGains]);

  // Reconcile Sleep Timer display immediately when returning to Android foreground
  useEffect(() => {
    if (!isAndroidApp || isAndroidBackgrounded) return;
    if (sleepDeadlineMsRef.current !== null) {
      const rem = Math.max(
        0,
        Math.ceil((sleepDeadlineMsRef.current - Date.now()) / 1000),
      );
      setSleepRemainingSeconds(rem);
    }
  }, [isAndroidApp, isAndroidBackgrounded]);

  // Sleep Timer with smooth 8-second fade-out (native service drives ticks while Android screen-off)
  useEffect(() => {
    if (sleepRemainingSeconds === null) {
      sleepFadeRef.current = 1;
      syncAudioGains();
      return;
    }

    if (sleepRemainingSeconds <= 0) {
      sleepDeadlineMsRef.current = null;
      sleepFadeRef.current = 1;
      setSleepRemainingSeconds(null);
      setAllPausedSync(true);
      for (const node of slotsRef.current.values()) {
        node.audio.pause();
        persistSlotPosition(node);
      }
      syncAudioGains();
      if (isAndroidApp) {
        void cancelNativeSleepTimer();
      }
      return;
    }

    if (sleepRemainingSeconds <= 8) {
      sleepFadeRef.current = Math.max(0.03, sleepRemainingSeconds / 8);
      syncAudioGains();
    } else if (sleepFadeRef.current !== 1) {
      sleepFadeRef.current = 1;
      syncAudioGains();
    }

    if (isAndroidApp && isAndroidBackgrounded) {
      return;
    }

    const timer = window.setTimeout(() => {
      setSleepRemainingSeconds((prev) => (prev === null ? null : prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [
    sleepRemainingSeconds,
    isAndroidApp,
    isAndroidBackgrounded,
    persistSlotPosition,
    setAllPausedSync,
    syncAudioGains,
  ]);

  const startSleepTimer = useCallback(
    (minutes: number) => {
      sleepFadeRef.current = 1;
      const totalSeconds = Math.max(1, Math.round(minutes * 60));
      sleepDeadlineMsRef.current = Date.now() + totalSeconds * 1000;
      setSleepRemainingSeconds(totalSeconds);
      if (isAndroidApp) {
        const state = audioStateRef.current;
        const pSlot =
          state.activeSlots.find((sl) => sl.trackId === state.primaryTrackId) ??
          state.activeSlots[0];
        const pTrack = pSlot ? trackMapRef.current.get(pSlot.trackId) : null;
        void setNativeSleepTimer({
          durationSeconds: totalSeconds,
          source: "audio",
          title: pTrack?.title || "Kanso Audio",
        });
      }
    },
    [isAndroidApp],
  );

  const cancelSleepTimer = useCallback(() => {
    sleepDeadlineMsRef.current = null;
    sleepFadeRef.current = 1;
    setSleepRemainingSeconds(null);
    syncAudioGains();
    if (isAndroidApp) {
      void cancelNativeSleepTimer();
    }
  }, [isAndroidApp, syncAudioGains]);

  // Compute summary for App.tsx sidebar/mini-player, Web MediaSession, & Android Notification
  const primarySlot: AudioMixSlot | null = useMemo(() => {
    if (audioState.activeSlots.length === 0) return null;
    return (
      audioState.activeSlots.find(
        (sl) => sl.trackId === audioState.primaryTrackId,
      ) ?? audioState.activeSlots[0]
    );
  }, [audioState.activeSlots, audioState.primaryTrackId]);

  const primaryTrack = primarySlot
    ? trackMap.get(primarySlot.trackId) ?? null
    : null;

  const queuerSlot: AudioMixSlot | null = audioState.queueSlot ?? null;
  const queuerTrack = queuerSlot
    ? trackMap.get(queuerSlot.trackId) ?? null
    : null;
  const queuerPlaying = Boolean(queuerSlot && slotRuntime["__queuer__"]?.playing);

  const focusedSlot: AudioMixSlot | null = useMemo(() => {
    if (queuerSlot && (queuerPlaying || audioState.activeSlots.length === 0)) {
      return queuerSlot;
    }
    return primarySlot ?? queuerSlot;
  }, [audioState.activeSlots.length, primarySlot, queuerPlaying, queuerSlot]);

  const focusedTrack = focusedSlot
    ? trackMap.get(focusedSlot.trackId) ?? null
    : null;

  const activePlaybackCount =
    audioState.activeSlots.length + (queuerSlot ? 1 : 0);

  const playingCount = useMemo(() => {
    let count = 0;
    for (const slot of audioState.activeSlots) {
      if (slotRuntime[slot.slotId]?.playing) count++;
    }
    if (queuerSlot && slotRuntime["__queuer__"]?.playing) {
      count++;
    }
    return count;
  }, [audioState.activeSlots, queuerSlot, slotRuntime]);

  const isPlaying =
    activePlaybackCount > 0 && !isAllPaused && playingCount > 0;

  const focusedRt = focusedSlot ? slotRuntime[focusedSlot.slotId] : undefined;

  const summaryCurrentTime = Math.floor(
    focusedRt?.currentTime ?? focusedTrack?.currentPositionSeconds ?? 0,
  );
  const summaryDuration = Math.floor(
    focusedRt?.duration ?? focusedTrack?.durationSeconds ?? 0,
  );

  const summary: AudioPlaybackSummary = useMemo(
    () => ({
      activeCount: activePlaybackCount,
      playingCount,
      isPlaying,
      isViewMuted: viewMuted,
      isAllPaused: isAllPaused && activePlaybackCount > 0,
      primaryTrackId: focusedTrack?.id ?? null,
      primaryTitle: focusedTrack?.title ?? null,
      primaryArtist: focusedTrack?.artist ?? null,
      primaryCoverDataUrl: focusedTrack?.coverDataUrl ?? null,
      currentTime: summaryCurrentTime,
      duration: summaryDuration,
    }),
    [
      activePlaybackCount,
      playingCount,
      isPlaying,
      viewMuted,
      isAllPaused,
      focusedTrack?.id,
      focusedTrack?.title,
      focusedTrack?.artist,
      focusedTrack?.coverDataUrl,
      summaryCurrentTime,
      summaryDuration,
    ],
  );

  const lastEmittedSummaryRef = useRef<AudioPlaybackSummary | null>(null);
  useEffect(() => {
    if (!onPlaybackStateChange) return;
    const prev = lastEmittedSummaryRef.current;
    if (
      prev &&
      prev.activeCount === summary.activeCount &&
      prev.playingCount === summary.playingCount &&
      prev.isPlaying === summary.isPlaying &&
      prev.isViewMuted === summary.isViewMuted &&
      prev.isAllPaused === summary.isAllPaused &&
      prev.primaryTrackId === summary.primaryTrackId &&
      prev.primaryTitle === summary.primaryTitle &&
      prev.primaryArtist === summary.primaryArtist &&
      prev.primaryCoverDataUrl === summary.primaryCoverDataUrl &&
      prev.currentTime === summary.currentTime &&
      prev.duration === summary.duration
    ) {
      return;
    }
    lastEmittedSummaryRef.current = summary;
    onPlaybackStateChange(summary);
  }, [summary, onPlaybackStateChange]);

  // Web MediaSession metadata & transport actions (desktop & browser lock screen)
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
    if (!focusedTrack || activePlaybackCount === 0) {
      ms.playbackState = "none";
      return;
    }

    let cancelled = false;
    const extraMixCount =
      focusedSlot?.slotId === "__queuer__"
        ? audioState.activeSlots.length
        : Math.max(0, audioState.activeSlots.length - 1);

    const applyMetadata = (resolvedArtwork: string | null) => {
      if (cancelled) return;
      try {
        if (typeof MediaMetadata !== "undefined") {
          ms.metadata = new MediaMetadata({
            title:
              extraMixCount > 0
                ? `${focusedTrack.title} (+${extraMixCount} mix)`
                : focusedTrack.title,
            artist: focusedTrack.artist || "Unknown Artist",
            album: focusedTrack.album || "Kanso Audio",
            artwork: resolvedArtwork ? [{ src: resolvedArtwork }] : undefined,
          });
        }
        ms.playbackState = isPlaying ? "playing" : "paused";
        ms.setActionHandler("play", () => {
          if (isAllPausedRef.current) togglePlayPauseAll();
        });
        ms.setActionHandler("pause", () => {
          if (!isAllPausedRef.current) togglePlayPauseAll();
        });
        ms.setActionHandler("nexttrack", () => playNext(true));
        ms.setActionHandler("previoustrack", () => playPrev());
        ms.setActionHandler("seekbackward", () => skipPrimary(-15));
        ms.setActionHandler("seekforward", () => skipPrimary(30));
        ms.setActionHandler("stop", () => stopAll());
      } catch {
        // Ignore MediaSession errors on unsupported platforms
      }
    };

    if (!focusedTrack.coverDataUrl) {
      applyMetadata(null);
    } else if (!focusedTrack.coverDataUrl.startsWith("kanso-idb-cover://")) {
      applyMetadata(focusedTrack.coverDataUrl);
    } else {
      applyMetadata(null);
      void resolveAudioCoverDataUrl(focusedTrack.coverDataUrl).then(
        (resolved) => {
          if (resolved) applyMetadata(resolved);
        },
      );
    }

    return () => {
      cancelled = true;
    };
  }, [
    focusedTrack,
    focusedSlot?.slotId,
    activePlaybackCount,
    audioState.activeSlots.length,
    isPlaying,
    togglePlayPauseAll,
    playNext,
    playPrev,
    skipPrimary,
    stopAll,
  ]);

  // Native Android Foreground Media Service sync & notification transport buttons
  useEffect(() => {
    if (!isAndroidCapacitor()) return;
    if (activePlaybackCount === 0) {
      bannerDismissedRef.current = false;
      if (hasSyncedAndroidRef.current) {
        hasSyncedAndroidRef.current = false;
        void syncAndroidBackgroundAudio({
          source: "audio",
          playing: false,
          keepServiceAlive: false,
          showTrackControls: true,
        });
      }
      return;
    }

    if (isPlaying) {
      bannerDismissedRef.current = false;
      hasSyncedAndroidRef.current = true;
    }

    if (isPlaying || (hasSyncedAndroidRef.current && !bannerDismissedRef.current)) {
      const extraMixCount =
        focusedSlot?.slotId === "__queuer__"
          ? audioState.activeSlots.length
          : Math.max(0, audioState.activeSlots.length - 1);
      const title =
        extraMixCount > 0 && focusedTrack
          ? `${focusedTrack.title} (+${extraMixCount} mix)`
          : focusedTrack?.title || "Kanso Audio";
      const subtitle = isPlaying
        ? focusedTrack?.artist || "Offline Audio Studio"
        : "Paused";

      void syncAndroidBackgroundAudio({
        source: "audio",
        playing: isPlaying,
        title,
        subtitle,
        keepServiceAlive: true,
        showTrackControls: true,
      });
    }
  }, [
    activePlaybackCount,
    audioState.activeSlots.length,
    focusedSlot?.slotId,
    focusedTrack,
    isPlaying,
  ]);

  useEffect(() => {
    if (!isAndroidCapacitor()) return;
    return subscribeAndroidMediaControls((action, source) => {
      if (source && source !== "audio") return;
      const s = audioStateRef.current;
      if (s.activeSlots.length === 0 && !s.queueSlot) return;
      if (action === "play") {
        bannerDismissedRef.current = false;
        ensurePlaying();
      } else if (action === "pause") {
        bannerDismissedRef.current = false;
        const anyPlaying = Array.from(slotsRef.current.values()).some(
          (n) => !n.audio.paused && !n.audio.ended,
        );
        if (anyPlaying || !isAllPausedRef.current) {
          setAllPausedSync(true);
          for (const node of slotsRef.current.values()) {
            node.audio.pause();
            persistSlotPosition(node);
          }
        }
      } else if (action === "next") {
        bannerDismissedRef.current = false;
        playNext(true);
      } else if (action === "previous") {
        bannerDismissedRef.current = false;
        playPrev();
      } else if (action === "stop" || action === "dismiss") {
        stopAll();
      }
    });
  }, [ensurePlaying, persistSlotPosition, playNext, playPrev, setAllPausedSync, stopAll]);

  return {
    viewMuted,
    isAllPaused,
    isPlaying,
    slotRuntime,
    sleepRemainingSeconds,
    analyserNode: needsWebAudioGraph ? analyserNode : null,
    summary,
    primarySlot,
    primaryTrack,
    queuerSlot,
    queuerTrack,
    queuerPlaying,
    focusedSlot,
    focusedTrack,
    ensurePlaying,
    prepareForSingleSlotStart,
    togglePlayPauseAll,
    pauseAll,
    togglePlaySlot,
    togglePlayQueuer,
    togglePlayAllMix,
    playTrackInQueuer,
    playQueueIndex,
    stopQueuer,
    toggleViewMute,
    seekSlot,
    skipPrimary,
    playNext,
    playPrev,
    stopAll,
    startSleepTimer,
    cancelSleepTimer,
  };
}
