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

    const anySolo = state.activeSlots.some((sl) => Boolean(sl.solo));

    for (const slot of state.activeSlots) {
      const entry = slotsRef.current.get(slot.slotId);
      if (!entry) continue;
      const audible = !slot.muted && (!anySolo || Boolean(slot.solo));
      const slotLinear = audible
        ? Math.max(0, Math.min(1, (slot.volume ?? 100) / 100))
        : 0;

      if (entry.gainNode) {
        entry.gainNode.gain.value = slotLinear;
        entry.audio.volume = 1;
      } else {
        entry.audio.volume = slotLinear * masterLinear;
      }

      if (entry.audio.loop !== Boolean(slot.loop)) {
        entry.audio.loop = Boolean(slot.loop);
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

  const getNextTrackId = useCallback(
    (currentTrackId: string | null, forceWrap = false): string | null => {
      const state = audioStateRef.current;
      const allTracks = tracksRef.current;
      if (allTracks.length === 0) return null;

      // 1. Check explicit queue first
      if (state.queueTrackIds.length > 0) {
        const nextQueued = state.queueTrackIds.find((id) =>
          trackMapRef.current.has(id),
        );
        if (nextQueued) {
          onUpdateAudioStateRef.current((prev) => ({
            ...prev,
            queueTrackIds: prev.queueTrackIds.filter((id) => id !== nextQueued),
          }));
          return nextQueued;
        }
      }

      if (state.shuffle && allTracks.length > 1) {
        const candidates = allTracks.filter((t) => t.id !== currentTrackId);
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        return pick?.id ?? null;
      }

      if (!currentTrackId) return allTracks[0]?.id ?? null;
      const idx = allTracks.findIndex((t) => t.id === currentTrackId);
      if (idx === -1) return allTracks[0]?.id ?? null;
      if (idx + 1 < allTracks.length) {
        return allTracks[idx + 1].id;
      }
      if (state.repeatMode === "all" || forceWrap) {
        return allTracks[0].id;
      }
      return null;
    },
    [],
  );

  const switchPrimaryTrack = useCallback(
    (nextTrackId: string) => {
      const state = audioStateRef.current;
      const currentPrimaryId =
        state.primaryTrackId ?? state.activeSlots[0]?.trackId ?? null;
      const targetSlot =
        state.activeSlots.find((sl) => sl.trackId === currentPrimaryId) ??
        state.activeSlots[0];

      if (targetSlot) {
        const existingNode = slotsRef.current.get(targetSlot.slotId);
        if (existingNode) {
          persistSlotPosition(existingNode);
        }
        onRecordPlayRef.current(nextTrackId);
        setAllPausedSync(false);
        onUpdateAudioStateRef.current((prev) => ({
          ...prev,
          primaryTrackId: nextTrackId,
          activeSlots: prev.activeSlots.map((sl) =>
            sl.slotId === targetSlot.slotId
              ? {
                  ...sl,
                  trackId: nextTrackId,
                  abLoopStart: null,
                  abLoopEnd: null,
                }
              : sl,
          ),
        }));
      } else {
        onRecordPlayRef.current(nextTrackId);
        setAllPausedSync(false);
        onUpdateAudioStateRef.current((prev) => ({
          ...prev,
          primaryTrackId: nextTrackId,
          activeSlots: [
            {
              slotId: `aslot_${Date.now().toString(36)}`,
              trackId: nextTrackId,
              volume: 90,
              muted: false,
              solo: false,
              loop: false,
              playbackRate: 1,
              abLoopStart: null,
              abLoopEnd: null,
            },
          ],
        }));
      }
    },
    [persistSlotPosition, setAllPausedSync],
  );

  const playNext = useCallback(
    (forceWrap = true) => {
      const state = audioStateRef.current;
      const currentId =
        state.primaryTrackId ?? state.activeSlots[0]?.trackId ?? null;
      const nextId = getNextTrackId(currentId, forceWrap);
      if (nextId) {
        switchPrimaryTrack(nextId);
      }
    },
    [getNextTrackId, switchPrimaryTrack],
  );

  const playPrev = useCallback(() => {
    const state = audioStateRef.current;
    const allTracks = tracksRef.current;
    if (allTracks.length === 0) return;

    const currentId =
      state.primaryTrackId ?? state.activeSlots[0]?.trackId ?? null;
    const primarySlot =
      state.activeSlots.find((sl) => sl.trackId === currentId) ??
      state.activeSlots[0];
    if (primarySlot) {
      const node = slotsRef.current.get(primarySlot.slotId);
      if (node && node.audio.currentTime > 3) {
        node.audio.currentTime = 0;
        return;
      }
    }

    if (!currentId) {
      switchPrimaryTrack(allTracks[0].id);
      return;
    }
    const idx = allTracks.findIndex((t) => t.id === currentId);
    const prevIdx = idx <= 0 ? allTracks.length - 1 : idx - 1;
    const prevTrack = allTracks[prevIdx];
    if (prevTrack) {
      switchPrimaryTrack(prevTrack.id);
    }
  }, [switchPrimaryTrack]);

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
          if (!isAllPausedRef.current) {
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

  // Synchronize HTMLAudioElements with audioState.activeSlots
  useEffect(() => {
    const activeSlots = audioState.activeSlots;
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
        audio.loop = Boolean(slot.loop);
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
          const liveSlot = audioStateRef.current.activeSlots.find(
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
          const isPrimary =
            state.primaryTrackId === slot.trackId ||
            state.activeSlots.length === 1;
          if (!isPrimary) {
            syncNodeRuntime(node);
            return;
          }

          if (state.repeatMode === "one") {
            audio.currentTime = 0;
            void audio.play().catch(() => undefined);
            syncNodeRuntime(node);
            return;
          }

          const nextId = getNextTrackId(slot.trackId, false);
          if (nextId) {
            switchPrimaryTrack(nextId);
          } else {
            setAllPausedSync(true);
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
    attachWebAudioToNode,
    getNextTrackId,
    loadSlotSource,
    persistSlotPosition,
    setAllPausedSync,
    suspendWebAudioIfIdle,
    switchPrimaryTrack,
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

  // Keep gain & EQ settings synced whenever mix sliders or EQ change
  useEffect(() => {
    syncAudioGains();
  }, [
    audioState.activeSlots,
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
    const slots = audioStateRef.current.activeSlots;
    if (slots.length === 0) return;

    const anyPlaying = Array.from(slotsRef.current.values()).some(
      (n) => !n.audio.paused && !n.audio.ended,
    );

    if (anyPlaying && !isAllPausedRef.current) {
      setAllPausedSync(true);
      for (const node of slotsRef.current.values()) {
        node.audio.pause();
        persistSlotPosition(node);
      }
      suspendWebAudioIfIdle();
    } else {
      setAllPausedSync(false);
      for (const node of slotsRef.current.values()) {
        playNodeAudio(node, true);
      }
    }
  }, [persistSlotPosition, playNodeAudio, setAllPausedSync, suspendWebAudioIfIdle]);

  const ensurePlaying = useCallback(
    (options?: { rewindIfEndedTrackId?: string }) => {
      setAllPausedSync(false);
      for (const node of slotsRef.current.values()) {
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
        setAllPausedSync(false);
        playNodeAudio(node, true);
      } else {
        node.audio.pause();
        persistSlotPosition(node);
        suspendWebAudioIfIdle();
      }
    },
    [persistSlotPosition, playNodeAudio, setAllPausedSync, suspendWebAudioIfIdle],
  );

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
      const targetSlot =
        state.activeSlots.find((sl) => sl.trackId === state.primaryTrackId) ??
        state.activeSlots[0];
      if (!targetSlot) return;
      const node = slotsRef.current.get(targetSlot.slotId);
      if (!node) return;
      seekSlot(targetSlot.slotId, (node.audio.currentTime || 0) + deltaSeconds);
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

  const playingCount = useMemo(() => {
    let count = 0;
    for (const slot of audioState.activeSlots) {
      if (slotRuntime[slot.slotId]?.playing) count++;
    }
    return count;
  }, [audioState.activeSlots, slotRuntime]);

  const isPlaying =
    audioState.activeSlots.length > 0 && !isAllPaused && playingCount > 0;

  const primaryRt = primarySlot ? slotRuntime[primarySlot.slotId] : undefined;

  const summaryCurrentTime = Math.floor(
    primaryRt?.currentTime ?? primaryTrack?.currentPositionSeconds ?? 0,
  );
  const summaryDuration = Math.floor(
    primaryRt?.duration ?? primaryTrack?.durationSeconds ?? 0,
  );

  const summary: AudioPlaybackSummary = useMemo(
    () => ({
      activeCount: audioState.activeSlots.length,
      playingCount,
      isPlaying,
      isViewMuted: viewMuted,
      isAllPaused: isAllPaused && audioState.activeSlots.length > 0,
      primaryTrackId: primaryTrack?.id ?? null,
      primaryTitle: primaryTrack?.title ?? null,
      primaryArtist: primaryTrack?.artist ?? null,
      primaryCoverDataUrl: primaryTrack?.coverDataUrl ?? null,
      currentTime: summaryCurrentTime,
      duration: summaryDuration,
    }),
    [
      audioState.activeSlots.length,
      playingCount,
      isPlaying,
      viewMuted,
      isAllPaused,
      primaryTrack?.id,
      primaryTrack?.title,
      primaryTrack?.artist,
      primaryTrack?.coverDataUrl,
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
    if (!primaryTrack || audioState.activeSlots.length === 0) {
      ms.playbackState = "none";
      return;
    }

    let cancelled = false;
    const applyMetadata = (resolvedArtwork: string | null) => {
      if (cancelled) return;
      try {
        if (typeof MediaMetadata !== "undefined") {
          ms.metadata = new MediaMetadata({
            title:
              audioState.activeSlots.length > 1
                ? `${primaryTrack.title} (+${audioState.activeSlots.length - 1} mix)`
                : primaryTrack.title,
            artist: primaryTrack.artist || "Unknown Artist",
            album: primaryTrack.album || "Kanso Audio",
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

    if (!primaryTrack.coverDataUrl) {
      applyMetadata(null);
    } else if (!primaryTrack.coverDataUrl.startsWith("kanso-idb-cover://")) {
      applyMetadata(primaryTrack.coverDataUrl);
    } else {
      applyMetadata(null);
      void resolveAudioCoverDataUrl(primaryTrack.coverDataUrl).then(
        (resolved) => {
          if (resolved) applyMetadata(resolved);
        },
      );
    }

    return () => {
      cancelled = true;
    };
  }, [
    primaryTrack,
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
    if (audioState.activeSlots.length === 0) {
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
      const title =
        audioState.activeSlots.length > 1 && primaryTrack
          ? `${primaryTrack.title} (+${audioState.activeSlots.length - 1} mix)`
          : primaryTrack?.title || "Kanso Audio";
      const subtitle = isPlaying
        ? primaryTrack?.artist || "Offline Audio Studio"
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
  }, [audioState.activeSlots.length, isPlaying, primaryTrack]);

  useEffect(() => {
    if (!isAndroidCapacitor()) return;
    return subscribeAndroidMediaControls((action, source) => {
      if (source && source !== "audio") return;
      if (audioStateRef.current.activeSlots.length === 0) return;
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
    ensurePlaying,
    togglePlayPauseAll,
    togglePlaySlot,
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
