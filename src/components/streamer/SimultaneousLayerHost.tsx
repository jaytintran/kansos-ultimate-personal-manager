import React, { useEffect, useMemo, useRef, useState } from "react";
import type { StackSlot, StreamItem } from "../../types";
import type { AudioTrackRecord } from "../../types/audio";
import { resolveAudioPlaybackUrl } from "../../lib/audioFileLoader";
import { findMatchedAudioTrack, isAudioStreamItem } from "../../utils/streamerAudio";
import { getSlotQueueStreamIds, isQueueSlot } from "../../utils/streamerQueue";
import {
  DEFAULT_QUEUE_LAYER_STATE,
  makeQueueLayerKey,
  patchQueueLayerState,
  type QueueLayerState,
  type QueuePlayMode,
} from "../../utils/streamerQueueLayers";
import { buildYouTubeEmbedUrl } from "../../utils/youtube";

const EMPTY_AUDIO_TRACKS: AudioTrackRecord[] = [];
const EMPTY_AUDIO_TRACK_MAP = new Map<string, AudioTrackRecord>();

interface SimultaneousLayerHostProps {
  slots: StackSlot[];
  slotPlayModes: Record<string, QueuePlayMode>;
  layerStates: Record<string, QueueLayerState>;
  streamById: Map<string, StreamItem>;
  audioTracks?: AudioTrackRecord[];
  audioTrackById?: Map<string, AudioTrackRecord>;
  availableAudioTrackIds?: Set<string>;
  viewMuted: boolean;
  masterVolume: number;
  sleepFadeMultiplier: number;
  lowPowerMode?: boolean;
  stopSignal?: { slotId: string | "all"; nonce: number } | null;
}

interface LayerEntry {
  key: string;
  slot: StackSlot;
  stream: StreamItem;
  isAudio: boolean;
  matchedTrack: AudioTrackRecord | null;
  state: QueueLayerState;
  effectiveVolume: number; // 0..100
  effectiveMuted: boolean;
}

function sendYtCmd(
  iframe: HTMLIFrameElement | null,
  func: string,
  args: unknown[] = [],
  id?: string,
) {
  if (!iframe?.contentWindow) return;
  try {
    iframe.contentWindow.postMessage(
      JSON.stringify({ event: "command", func, args, ...(id ? { id } : {}) }),
      "*",
    );
  } catch {
    // ignore cross-origin or detached iframe errors
  }
}

function sendYtListening(iframe: HTMLIFrameElement | null, id: string) {
  if (!iframe?.contentWindow) return;
  try {
    iframe.contentWindow.postMessage(
      JSON.stringify({ event: "listening", id, channel: "widget" }),
      "*",
    );
  } catch {
    // ignore
  }
}

export const SimultaneousLayerHost: React.FC<SimultaneousLayerHostProps> = ({
  slots,
  slotPlayModes,
  layerStates,
  streamById,
  audioTracks = EMPTY_AUDIO_TRACKS,
  audioTrackById = EMPTY_AUDIO_TRACK_MAP,
  availableAudioTrackIds,
  viewMuted,
  masterVolume,
  sleepFadeMultiplier,
  lowPowerMode = false,
  stopSignal = null,
}) => {
  const iframeRefs = useRef<Record<string, HTMLIFrameElement | null>>({});
  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const iframeReadyRef = useRef<Set<string>>(new Set());
  const activatedKeysRef = useRef<Set<string>>(new Set());
  const windowToKeyRef = useRef<WeakMap<Window, string>>(new WeakMap());
  const mountEmbedUrlRef = useRef<Record<string, string>>({});
  const layerTimesRef = useRef<Record<string, number>>({});
  const latestEntriesRef = useRef<Map<string, LayerEntry>>(new Map());
  const resolvedAudioCacheRef = useRef<
    Record<string, { key: string; url: string; revoke: () => void }>
  >({});
  const [resolvedAudioUrls, setResolvedAudioUrls] = useState<Record<string, string>>({});

  const entries = useMemo<LayerEntry[]>(() => {
    const out: LayerEntry[] = [];
    for (const slot of slots) {
      if (!isQueueSlot(slot)) continue;
      if (slotPlayModes[slot.slotId] !== "simultaneous") continue;
      const queueIds = getSlotQueueStreamIds(slot);
      for (const streamId of queueIds) {
        const stream = streamById.get(streamId);
        if (!stream) continue;
        const key = makeQueueLayerKey(slot.slotId, streamId);
        const state = layerStates[key] ?? DEFAULT_QUEUE_LAYER_STATE;
        const isAudio = isAudioStreamItem(stream);
        const matchedTrack = isAudio
          ? findMatchedAudioTrack(stream, audioTracks, audioTrackById)
          : null;
        const effectiveMuted = viewMuted || slot.muted || state.muted;
        const scaled =
          (state.volume / 100) *
          (slot.volume / 100) *
          (masterVolume / 100) *
          sleepFadeMultiplier *
          100;
        const effectiveVolume = effectiveMuted
          ? 0
          : Math.max(0, Math.min(100, Math.round(scaled)));
        out.push({
          key,
          slot,
          stream,
          isAudio,
          matchedTrack,
          state,
          effectiveVolume,
          effectiveMuted,
        });
      }
    }
    return out;
  }, [
    slots,
    slotPlayModes,
    layerStates,
    streamById,
    audioTracks,
    audioTrackById,
    viewMuted,
    masterVolume,
    sleepFadeMultiplier,
  ]);

  useEffect(() => {
    const map = new Map<string, LayerEntry>();
    for (const entry of entries) {
      map.set(entry.key, entry);
      if (entry.state.playing) {
        activatedKeysRef.current.add(entry.key);
      }
    }
    latestEntriesRef.current = map;

    // Clean up frozen embed URLs & ready flags for removed layers only (Pause keeps iframe mounted)
    for (const key of Object.keys(mountEmbedUrlRef.current)) {
      const entry = map.get(key);
      if (!entry) {
        delete mountEmbedUrlRef.current[key];
        iframeReadyRef.current.delete(key);
        activatedKeysRef.current.delete(key);
        delete iframeRefs.current[key];
        delete audioRefs.current[key];
        delete layerTimesRef.current[key];
      }
    }
  }, [entries, lowPowerMode]);

  // Explicit Stop signal: unmount matching layer iframes and reset timestamps to 0:00
  useEffect(() => {
    if (!stopSignal) return;
    const prefix = `${stopSignal.slotId}::`;
    const shouldStopKey = (key: string) =>
      stopSignal.slotId === "all" || key.startsWith(prefix);

    for (const key of Object.keys(mountEmbedUrlRef.current)) {
      if (!shouldStopKey(key)) continue;
      delete mountEmbedUrlRef.current[key];
      iframeReadyRef.current.delete(key);
      delete iframeRefs.current[key];
      activatedKeysRef.current.delete(key);
      layerTimesRef.current[key] = 0;
    }
    for (const key of Array.from(activatedKeysRef.current)) {
      if (!shouldStopKey(key)) continue;
      activatedKeysRef.current.delete(key);
      layerTimesRef.current[key] = 0;
    }
    for (const key of Object.keys(audioRefs.current)) {
      if (!shouldStopKey(key)) continue;
      const el = audioRefs.current[key];
      if (el) {
        el.pause();
        try {
          el.currentTime = 0;
        } catch {
          // ignore
        }
      }
      layerTimesRef.current[key] = 0;
    }
  }, [stopSignal]);

  // Resolve local audio blob URLs for active simultaneous audio layers
  useEffect(() => {
    let cancelled = false;
    const desired = new Map<string, { trackKey: string; track: AudioTrackRecord }>();
    for (const entry of entries) {
      if (!entry.isAudio || !entry.matchedTrack) continue;
      if (!availableAudioTrackIds?.has(entry.matchedTrack.id)) continue;
      const trackKey = `${entry.matchedTrack.id}::${entry.matchedTrack.externalUri || entry.matchedTrack.fileHash || ""}`;
      desired.set(entry.key, { trackKey, track: entry.matchedTrack });
    }

    let changed = false;
    for (const key of Object.keys(resolvedAudioCacheRef.current)) {
      const target = desired.get(key);
      if (!target || resolvedAudioCacheRef.current[key].key !== target.trackKey) {
        try {
          resolvedAudioCacheRef.current[key].revoke();
        } catch {
          // ignore
        }
        delete resolvedAudioCacheRef.current[key];
        changed = true;
      }
    }

    const syncUrls = () => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(resolvedAudioCacheRef.current)) {
        next[k] = v.url;
      }
      setResolvedAudioUrls(next);
    };

    if (changed) syncUrls();

    for (const [key, target] of desired.entries()) {
      const existing = resolvedAudioCacheRef.current[key];
      if (existing && existing.key === target.trackKey) continue;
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
          const prev = resolvedAudioCacheRef.current[key];
          if (prev) {
            try {
              prev.revoke();
            } catch {
              // ignore
            }
          }
          resolvedAudioCacheRef.current[key] = {
            key: target.trackKey,
            url: res.url,
            revoke: res.revoke,
          };
          syncUrls();
        })
        .catch(() => {
          // ignore missing file
        });
    }

    return () => {
      cancelled = true;
    };
  }, [entries, availableAudioTrackIds]);

  // Revoke all blob URLs on unmount
  useEffect(() => {
    return () => {
      for (const entry of Object.values(resolvedAudioCacheRef.current)) {
        try {
          entry.revoke();
        } catch {
          // ignore
        }
      }
      resolvedAudioCacheRef.current = {};
    };
  }, []);

  // Sync audio & YouTube layer commands whenever entries change
  useEffect(() => {
    for (const entry of entries) {
      if (entry.isAudio) {
        const el = audioRefs.current[entry.key];
        if (!el) continue;
        el.loop = true;
        el.playbackRate = entry.state.playbackRate;
        el.muted = entry.effectiveMuted;
        el.volume = Math.max(0, Math.min(1, entry.effectiveVolume / 100));
        if (entry.state.playing) {
          if (el.paused && el.src) {
            void el.play().catch(() => {
              // autoplay blocked until user gesture
            });
          }
        } else if (!el.paused) {
          el.pause();
        }
      } else {
        const iframe = iframeRefs.current[entry.key];
        if (!iframe || !iframeReadyRef.current.has(entry.key)) continue;
        if (entry.effectiveMuted) {
          sendYtCmd(iframe, "mute", [], entry.key);
        } else {
          sendYtCmd(iframe, "unMute", [], entry.key);
          sendYtCmd(iframe, "setVolume", [entry.effectiveVolume], entry.key);
        }
        sendYtCmd(iframe, "setPlaybackRate", [entry.state.playbackRate], entry.key);
        if (entry.state.playing) {
          sendYtCmd(iframe, "playVideo", [], entry.key);
        } else {
          sendYtCmd(iframe, "pauseVideo", [], entry.key);
        }
      }
    }
  }, [entries, resolvedAudioUrls]);

  // Listen to YouTube postMessage events for infinite auto-looping
  useEffect(() => {
    if (entries.length === 0) return;
    const onMessage = (event: MessageEvent) => {
      if (
        typeof event.origin === "string" &&
        !event.origin.includes("youtube.com") &&
        !event.origin.includes("youtube-nocookie.com")
      ) {
        return;
      }
      let data: unknown = event.data;
      if (typeof data === "string") {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      if (!data || typeof data !== "object") return;
      const msg = data as {
        event?: string;
        id?: string;
        info?: number | { playerState?: number; currentTime?: number };
      };

      let matchedKey: string | undefined;
      if (typeof msg.id === "string" && latestEntriesRef.current.has(msg.id)) {
        matchedKey = msg.id;
      } else if (event.source && "window" in event.source) {
        matchedKey = windowToKeyRef.current.get(event.source as Window);
      }
      if (!matchedKey) return;

      const entry = latestEntriesRef.current.get(matchedKey);
      const iframe = iframeRefs.current[matchedKey];
      if (!entry || !iframe) return;

      if (msg.event === "onReady" || msg.event === "initialDelivery") {
        iframeReadyRef.current.add(matchedKey);
        if (entry.effectiveMuted) {
          sendYtCmd(iframe, "mute", [], matchedKey);
        } else {
          sendYtCmd(iframe, "unMute", [], matchedKey);
          sendYtCmd(iframe, "setVolume", [entry.effectiveVolume], matchedKey);
        }
        sendYtCmd(iframe, "setPlaybackRate", [entry.state.playbackRate], matchedKey);
        if (entry.state.playing) {
          sendYtCmd(iframe, "playVideo", [], matchedKey);
        } else {
          sendYtCmd(iframe, "pauseVideo", [], matchedKey);
        }
      }

      let playerState: number | undefined;
      if (msg.event === "onStateChange" && typeof msg.info === "number") {
        playerState = msg.info;
      } else if (
        msg.event === "infoDelivery" &&
        msg.info &&
        typeof msg.info === "object" &&
        typeof msg.info.playerState === "number"
      ) {
        playerState = msg.info.playerState;
      }

      if (
        msg.event === "infoDelivery" &&
        msg.info &&
        typeof msg.info === "object" &&
        typeof msg.info.currentTime === "number" &&
        Number.isFinite(msg.info.currentTime) &&
        msg.info.currentTime >= 0
      ) {
        layerTimesRef.current[matchedKey] = msg.info.currentTime;
      }

      // Infinite loop every simultaneous layer automatically
      if (playerState === 0 && entry.state.playing) {
        layerTimesRef.current[matchedKey] = 0;
        sendYtCmd(iframe, "seekTo", [0, true], matchedKey);
        sendYtCmd(iframe, "playVideo", [], matchedKey);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [entries.length > 0]);

  if (entries.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed -left-[9999px] top-0 w-px h-px opacity-0 pointer-events-none select-none overflow-hidden"
    >
      {entries.map((entry) => {
        if (entry.isAudio) {
          const url = resolvedAudioUrls[entry.key];
          if (!url) return null;
          return (
            <audio
              key={entry.key}
              ref={(el) => {
                audioRefs.current[entry.key] = el;
              }}
              src={url}
              loop
              preload="auto"
              onCanPlay={(e) => {
                const el = e.currentTarget;
                el.loop = true;
                el.playbackRate = entry.state.playbackRate;
                el.muted = entry.effectiveMuted;
                el.volume = Math.max(0, Math.min(1, entry.effectiveVolume / 100));
                if (entry.state.playing && el.paused) {
                  void el.play().catch(() => {});
                }
              }}
              onError={() => {
                if (entry.state.playing) {
                  patchQueueLayerState(entry.slot.slotId, entry.stream.id, {
                    playing: false,
                  });
                }
              }}
            />
          );
        }

        if (!entry.stream.videoId) return null;
        if (entry.state.playing) {
          activatedKeysRef.current.add(entry.key);
        }
        // In Low-Power Mode, defer initial mount until first Play, keep mounted on Pause, unmount only on Stop
        if (lowPowerMode && !activatedKeysRef.current.has(entry.key)) {
          delete mountEmbedUrlRef.current[entry.key];
          iframeReadyRef.current.delete(entry.key);
          delete iframeRefs.current[entry.key];
          return null;
        }
        if (!mountEmbedUrlRef.current[entry.key]) {
          const savedSec = Math.floor(layerTimesRef.current[entry.key] || 0);
          mountEmbedUrlRef.current[entry.key] = buildYouTubeEmbedUrl(
            entry.stream.videoId,
            true,
            savedSec > 0 ? savedSec : undefined,
            {
              lowPower: true,
              autoplay: entry.state.playing,
            },
          );
        }
        return (
          <iframe
            key={entry.key}
            ref={(el) => {
              iframeRefs.current[entry.key] = el;
              if (el?.contentWindow) {
                windowToKeyRef.current.set(el.contentWindow, entry.key);
              }
            }}
            src={mountEmbedUrlRef.current[entry.key]}
            title={entry.stream.customLabel || entry.stream.title}
            allow="autoplay; encrypted-media"
            onLoad={(e) => {
              const iframe = e.currentTarget;
              if (iframe.contentWindow) {
                windowToKeyRef.current.set(iframe.contentWindow, entry.key);
              }
              iframeReadyRef.current.add(entry.key);
              sendYtListening(iframe, entry.key);
              window.setTimeout(() => {
                sendYtListening(iframe, entry.key);
                const latest = latestEntriesRef.current.get(entry.key);
                if (!latest) return;
                if (latest.effectiveMuted) {
                  sendYtCmd(iframe, "mute", [], entry.key);
                } else {
                  sendYtCmd(iframe, "unMute", [], entry.key);
                  sendYtCmd(iframe, "setVolume", [latest.effectiveVolume], entry.key);
                }
                sendYtCmd(iframe, "setPlaybackRate", [latest.state.playbackRate], entry.key);
                if (latest.state.playing) {
                  sendYtCmd(iframe, "playVideo", [], entry.key);
                } else {
                  sendYtCmd(iframe, "pauseVideo", [], entry.key);
                }
              }, 350);
            }}
          />
        );
      })}
    </div>
  );
};
