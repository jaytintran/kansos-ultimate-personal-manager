import {
  Activity,
  AudioWaveform,
  BookmarkPlus,
  Clock,
  Layers,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import type { SlotRuntimeInfo } from "../../hooks/useAudioMixerEngine";
import {
  AUDIO_EQ_PRESETS,
  formatAudioDuration,
} from "../../lib/audioFormatters";
import type {
  AudioEqPreset,
  AudioMixSlot,
  AudioRepeatMode,
  AudioScrubberStyle,
  AudioStudioState,
  AudioTrackRecord,
} from "../../types/audio";
import { AudioArtwork } from "./AudioArtwork";
import {
  SCRUBBER_STYLE_OPTIONS,
  ScrubberStylePreviewSvg,
} from "./AudioScrubber";
import { extractDraggedAudioIds, hasDraggedAudioPayload } from "./AudioSidebar";

interface AudioPlayerDeckProps {
  audioState: AudioStudioState;
  queuerSlot: AudioMixSlot | null;
  queuerTrack: AudioTrackRecord | null;
  queuerPlaying: boolean;
  playingMixCount: number;
  slotRuntime: Record<string, SlotRuntimeInfo>;
  isPlaying: boolean;
  viewMuted: boolean;
  sleepRemainingSeconds: number | null;
  visualizerMode: "spectrum" | "waveform";
  onChangeVisualizerMode: (mode: "spectrum" | "waveform") => void;
  scrubberStyle: AudioScrubberStyle;
  onChangeScrubberStyle: (style: AudioScrubberStyle) => void;
  onTogglePlayQueuer: () => void;
  onPauseAll: () => void;
  onStopAll: () => void;
  onSaveCurrentPlayingMix: (name: string) => void;
  onToggleViewMute: () => void;
  onSeekSlot: (slotId: string, seconds: number) => void;
  onSkipPrimary: (deltaSeconds: number) => void;
  onNext: () => void;
  onPrev: () => void;
  onUpdateAudioState: (
    patch:
      | Partial<AudioStudioState>
      | ((prev: AudioStudioState) => AudioStudioState),
  ) => void;
  onUpdateSlot: (slotId: string, patch: Partial<AudioMixSlot>) => void;
  onSetEqPreset: (preset: AudioEqPreset) => void;
  onStartSleepTimer: (minutes: number) => void;
  onCancelSleepTimer: () => void;
  onDropTracksToMix: (trackIds: string[]) => void;
  onDropTracksToQueue: (trackIds: string[]) => void;
  onOpenMultiMixer: () => void;
  onOpenQueuer: () => void;
}

const SLEEP_PRESETS = [15, 30, 45, 60, 90];
const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

function formatCountdown(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const AudioPlayerDeck: React.FC<AudioPlayerDeckProps> = ({
  audioState,
  queuerSlot,
  queuerTrack,
  queuerPlaying,
  playingMixCount,
  slotRuntime,
  isPlaying,
  viewMuted,
  sleepRemainingSeconds,
  visualizerMode,
  onChangeVisualizerMode,
  scrubberStyle,
  onChangeScrubberStyle,
  onTogglePlayQueuer,
  onPauseAll,
  onStopAll,
  onSaveCurrentPlayingMix,
  onToggleViewMute,
  onSeekSlot,
  onSkipPrimary,
  onNext,
  onPrev,
  onUpdateAudioState,
  onUpdateSlot,
  onSetEqPreset,
  onStartSleepTimer,
  onCancelSleepTimer,
  onDropTracksToMix,
  onDropTracksToQueue,
  onOpenMultiMixer,
  onOpenQueuer,
}) => {
  const [toolsOpen, setToolsOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [customSleepMins, setCustomSleepMins] = useState("25");
  const [dropZoneOver, setDropZoneOver] = useState<"mix" | "queue" | null>(
    null,
  );
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [hoverPercent, setHoverPercent] = useState<number | null>(null);
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const progressRailRef = useRef<HTMLDivElement | null>(null);

  const isQueuerActive = Boolean(queuerSlot && queuerTrack);
  const showQueuerContext = Boolean(
    isQueuerActive && (queuerPlaying || playingMixCount === 0),
  );

  const queuerRt = queuerSlot ? slotRuntime[queuerSlot.slotId] : undefined;
  const currentTime =
    queuerRt?.currentTime ?? queuerTrack?.currentPositionSeconds ?? 0;
  const duration = queuerRt?.duration ?? queuerTrack?.durationSeconds ?? 0;
  const displayTime = scrubSeconds !== null ? scrubSeconds : currentTime;
  const progressPct =
    duration > 0 ? Math.max(0, Math.min(100, (displayTime / duration) * 100)) : 0;

  const queuerRate = queuerSlot?.playbackRate ?? 1;
  const hasAbLoop =
    queuerSlot?.abLoopStart != null || queuerSlot?.abLoopEnd != null;

  const mixCount = audioState.activeSlots.length;
  const queueCount = audioState.queueTrackIds.length;
  const hasAnyActiveAudio = mixCount > 0 || Boolean(queuerSlot);

  const toolsActive =
    audioState.eqPreset !== "flat" ||
    Math.abs(queuerRate - 1) > 0.01 ||
    sleepRemainingSeconds !== null ||
    hasAbLoop;

  useEffect(() => {
    if (!toolsOpen && !saveOpen) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
        setSaveOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setToolsOpen(false);
        setSaveOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [toolsOpen, saveOpen]);

  const computeTimeFromClientX = useCallback(
    (clientX: number): { pct: number; seconds: number } | null => {
      const rail = progressRailRef.current;
      if (!rail || duration <= 0) return null;
      const rect = rail.getBoundingClientRect();
      if (rect.width <= 0) return null;
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return { pct: pct * 100, seconds: pct * duration };
    },
    [duration],
  );

  const handleRailPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!queuerSlot || !showQueuerContext || duration <= 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const res = computeTimeFromClientX(e.clientX);
    if (!res) return;
    setIsScrubbing(true);
    setHoverPercent(res.pct);
    setScrubSeconds(res.seconds);
  };

  const handleRailPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const res = computeTimeFromClientX(e.clientX);
    if (!res) return;
    setHoverPercent(res.pct);
    if (isScrubbing) {
      setScrubSeconds(res.seconds);
    }
  };

  const handleRailPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    const res = computeTimeFromClientX(e.clientX);
    const finalSeconds = res ? res.seconds : scrubSeconds;
    setIsScrubbing(false);
    setScrubSeconds(null);
    if (queuerSlot && finalSeconds !== null) {
      onSeekSlot(queuerSlot.slotId, finalSeconds);
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleMasterVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
    onUpdateAudioState({ masterVolume: clamped });
    if (clamped > 0 && viewMuted) {
      onToggleViewMute();
    }
  };

  const cycleRepeat = () => {
    const order: AudioRepeatMode[] = ["off", "all", "one"];
    const next =
      order[(order.indexOf(audioState.repeatMode) + 1) % order.length];
    onUpdateAudioState({ repeatMode: next });
  };

  const handleSetA = () => {
    if (!queuerSlot) return;
    onUpdateSlot(queuerSlot.slotId, {
      abLoopStart: Math.round(currentTime * 10) / 10,
      abLoopEnd:
        queuerSlot.abLoopEnd != null &&
        queuerSlot.abLoopEnd > currentTime + 0.3
          ? queuerSlot.abLoopEnd
          : null,
    });
  };

  const handleSetB = () => {
    if (!queuerSlot) return;
    const start = queuerSlot.abLoopStart ?? 0;
    if (currentTime <= start + 0.3) return;
    onUpdateSlot(queuerSlot.slotId, {
      abLoopStart: start,
      abLoopEnd: Math.round(currentTime * 10) / 10,
    });
  };

  const handleClearAB = () => {
    if (!queuerSlot) return;
    onUpdateSlot(queuerSlot.slotId, { abLoopStart: null, abLoopEnd: null });
  };

  const abStartPct =
    duration > 0 && queuerSlot?.abLoopStart != null
      ? Math.max(0, Math.min(100, (queuerSlot.abLoopStart / duration) * 100))
      : null;
  const abEndPct =
    duration > 0 && queuerSlot?.abLoopEnd != null
      ? Math.max(0, Math.min(100, (queuerSlot.abLoopEnd / duration) * 100))
      : null;

  const mixStatusText =
    playingMixCount > 0
      ? `${playingMixCount} playing`
      : mixCount > 0
        ? `${mixCount} paused`
        : "Master";

  return (
    <div
      ref={rootRef}
      onDragOver={(e) => {
        if (hasDraggedAudioPayload(e.dataTransfer)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          if (!dropZoneOver) setDropZoneOver("mix");
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setDropZoneOver(null);
        }
      }}
      onDrop={(e) => {
        if (dropZoneOver === "queue") return;
        const ids = extractDraggedAudioIds(e.dataTransfer);
        setDropZoneOver(null);
        if (ids.length > 0) {
          e.preventDefault();
          onDropTracksToMix(ids);
        }
      }}
      className={`relative z-30 shrink-0 border-t bg-[var(--bg-elevated)] select-none transition-colors ${
        dropZoneOver === "mix"
          ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)]"
          : "border-[var(--border-subtle)]"
      }`}
    >
      {/* Interactive Thin Top-Edge Progress Bar (ONLY shown when Queuer is active) */}
      {showQueuerContext && queuerSlot && (
        <div
          ref={progressRailRef}
          role="slider"
          tabIndex={duration > 0 ? 0 : -1}
          aria-label="Queuer playback position"
          aria-valuemin={0}
          aria-valuemax={Math.max(0, Math.round(duration))}
          aria-valuenow={Math.round(displayTime)}
          onPointerDown={handleRailPointerDown}
          onPointerMove={handleRailPointerMove}
          onPointerUp={handleRailPointerUp}
          onPointerCancel={handleRailPointerUp}
          onPointerLeave={() => {
            if (!isScrubbing) setHoverPercent(null);
          }}
          onKeyDown={(e) => {
            if (duration <= 0) return;
            if (e.key === "ArrowRight") {
              e.preventDefault();
              onSeekSlot(queuerSlot.slotId, Math.min(duration, currentTime + 5));
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              onSeekSlot(queuerSlot.slotId, Math.max(0, currentTime - 5));
            }
          }}
          className={`group absolute -top-[5px] left-0 right-0 h-[10px] z-20 flex items-center ${
            duration > 0 ? "cursor-pointer" : "pointer-events-none"
          }`}
        >
          <div
            className={`relative w-full bg-[var(--border-subtle)]/75 transition-all ${
              isScrubbing ? "h-[4px]" : "h-[2px] group-hover:h-[4px]"
            }`}
          >
            {abStartPct !== null && abEndPct !== null && abEndPct > abStartPct && (
              <div
                className="absolute inset-y-0 bg-amber-400/75"
                style={{
                  left: `${abStartPct}%`,
                  width: `${abEndPct - abStartPct}%`,
                }}
              />
            )}

            <div
              className="absolute inset-y-0 left-0 bg-[var(--accent)]"
              style={{ width: `${progressPct}%` }}
            />

            {duration > 0 && (isScrubbing || hoverPercent !== null) && (
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[var(--accent)] ring-2 ring-[var(--bg-elevated)] shadow-sm pointer-events-none"
                style={{ left: `${progressPct}%` }}
              />
            )}
          </div>

          {duration > 0 && (isScrubbing || hoverPercent !== null) && (
            <div
              className="absolute bottom-3 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[10px] font-mono tabular-nums text-[var(--text-primary)] shadow-md pointer-events-none"
              style={{
                left: `${Math.max(4, Math.min(96, isScrubbing ? progressPct : hoverPercent ?? progressPct))}%`,
              }}
            >
              {formatAudioDuration(
                isScrubbing
                  ? displayTime
                  : ((hoverPercent ?? 0) / 100) * duration,
              )}
            </div>
          )}
        </div>
      )}

      {/* Ultra-Slim Single-Row Master Control Bar */}
      <div className="h-[54px] sm:h-[58px] px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Queuer Track Identity ONLY when Queuer is active/playing; otherwise neutral Multi Mixer Master label */}
        {showQueuerContext && queuerTrack ? (
          <button
            type="button"
            onClick={onOpenQueuer}
            title="Open Queuer view"
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0">
              <AudioArtwork
                title={queuerTrack.title}
                artist={queuerTrack.artist}
                format={queuerTrack.format}
                coverDataUrl={queuerTrack.coverDataUrl}
                paletteIndex={queuerTrack.coverPaletteIndex}
                coverStyle={queuerTrack.coverStyle}
                size="sm"
                isPlaying={false}
              />
            </div>

            <div className="min-w-0">
              <div className="text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)] truncate transition-colors">
                {queuerTrack.title}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] truncate">
                Queuer · {formatAudioDuration(displayTime)} /{" "}
                {formatAudioDuration(duration)}
              </div>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenMultiMixer}
            title="Open Multi Mixer view"
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
          >
            <div className="w-8 h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0 flex items-center justify-center text-[var(--text-secondary)] group-hover:text-[var(--accent)]">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] truncate">
                Multi Mixer
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] truncate">
                {mixStatusText}
                {viewMuted ? " · Muted" : ""}
              </div>
            </div>
          </button>
        )}

        {/* Center: Compact Master Controls (Pause All + Stop + Save Current Playing Items; plus Queuer transport when Queuer is active) */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {showQueuerContext && (
            <>
              <button
                type="button"
                onClick={onPrev}
                title="Previous track in Queuer"
                aria-label="Previous track"
                className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onTogglePlayQueuer}
                title={queuerPlaying ? "Pause Queuer" : "Play Queuer"}
                aria-label={queuerPlaying ? "Pause Queuer" : "Play Queuer"}
                className="h-8 w-8 inline-flex items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-95 cursor-pointer shrink-0"
              >
                {queuerPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                title="Next track in Queuer"
                aria-label="Next track"
                className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {/* Pause All (no Play All) */}
          <button
            type="button"
            disabled={!isPlaying}
            onClick={onPauseAll}
            title="Pause all playing tracks"
            aria-label="Pause All"
            className="h-8 px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Pause className="w-3.5 h-3.5 fill-current shrink-0" />
            <span className="hidden sm:inline">Pause All</span>
          </button>

          {/* Stop (stops all playing cards/rows and clears stack) */}
          <button
            type="button"
            disabled={!hasAnyActiveAudio}
            onClick={onStopAll}
            title="Stop all playing tracks and clear active mix"
            aria-label="Stop all"
            className="h-8 px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-rose-500 hover:border-rose-500/40 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Square className="w-3 h-3 fill-current shrink-0" />
            <span className="hidden sm:inline">Stop</span>
          </button>

          {/* Save Current Playing Items */}
          <div className="relative">
            <button
              type="button"
              disabled={playingMixCount === 0}
              onClick={() => {
                setToolsOpen(false);
                setSaveOpen((v) => !v);
              }}
              title="Save Current Playing Items as Mix Preset"
              aria-label="Save Current Playing Items"
              aria-expanded={saveOpen}
              className={`h-8 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-35 disabled:cursor-not-allowed ${
                saveOpen
                  ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]"
              }`}
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span className="hidden lg:inline">Save Playing</span>
            </button>

            {saveOpen && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!presetName.trim() || playingMixCount === 0) return;
                  onSaveCurrentPlayingMix(presetName.trim());
                  setPresetName("");
                  setSaveOpen(false);
                }}
                className="absolute right-0 bottom-full mb-2 w-64 p-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl space-y-2.5 z-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Save Current Playing Items
                  </span>
                  <span className="font-mono tabular-nums text-[10px] text-[var(--text-muted)]">
                    {playingMixCount} playing
                  </span>
                </div>
                <input
                  type="text"
                  autoFocus
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Preset name (e.g. Rain + Lofi)..."
                  className="w-full h-8 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-input)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSaveOpen(false)}
                    className="h-7 px-2.5 rounded text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!presetName.trim()}
                    className="h-7 px-3 rounded-md text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-45 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Right: Queue Jump/Drop Zone, Desktop Master Volume, & Compact Tools */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenQueuer}
            onDragOver={(e) => {
              if (hasDraggedAudioPayload(e.dataTransfer)) {
                e.preventDefault();
                e.stopPropagation();
                setDropZoneOver("queue");
              }
            }}
            onDragLeave={() => setDropZoneOver(null)}
            onDrop={(e) => {
              const ids = extractDraggedAudioIds(e.dataTransfer);
              setDropZoneOver(null);
              if (ids.length > 0) {
                e.preventDefault();
                e.stopPropagation();
                onDropTracksToQueue(ids);
              }
            }}
            title="Open Queuer (or drop tracks to add)"
            aria-label={`Open Queuer (${queueCount} tracks)`}
            className={`h-8 px-2 rounded-md border text-xs font-mono tabular-nums inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              dropZoneOver === "queue"
                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]"
                : queuerPlaying || queueCount > 0
                  ? "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <ListMusic className="w-3.5 h-3.5 shrink-0" />
            <span>{queueCount}</span>
          </button>

          {/* Desktop Inline Master Volume */}
          <div className="hidden md:flex items-center gap-1.5 pl-1 border-l border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={onToggleViewMute}
              title={viewMuted ? "Unmute Audio Studio" : "Mute Audio Studio"}
              aria-label={viewMuted ? "Unmute" : "Mute"}
              className={`h-8 w-8 inline-flex items-center justify-center rounded-md cursor-pointer ${
                viewMuted
                  ? "text-rose-500 bg-rose-500/10"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
              }`}
            >
              {viewMuted || audioState.masterVolume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>

            <input
              type="range"
              min={0}
              max={100}
              value={viewMuted ? 0 : audioState.masterVolume}
              onChange={(e) =>
                handleMasterVolumeChange(Number(e.target.value))
              }
              aria-label="Master Volume"
              className="w-16 lg:w-20 accent-[var(--accent)] cursor-pointer"
            />
            <span className="font-mono tabular-nums text-[10px] text-[var(--text-muted)] w-7 text-right">
              {viewMuted ? 0 : audioState.masterVolume}%
            </span>
          </div>

          {/* Compact Tools Popover Button */}
          <button
            type="button"
            onClick={() => {
              setSaveOpen(false);
              setToolsOpen((v) => !v);
            }}
            aria-expanded={toolsOpen}
            title="Playback tools: EQ, Sleep Timer & Queuer Controls"
            aria-label="Audio playback tools"
            className={`h-8 px-2 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              toolsOpen || toolsActive
                ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            {sleepRemainingSeconds !== null && (
              <span className="font-mono tabular-nums text-[10px]">
                {formatCountdown(sleepRemainingSeconds)}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Compact Tools Popover */}
      {toolsOpen && (
        <div
          role="dialog"
          aria-label="Audio playback tools"
          className="absolute right-2 sm:right-4 bottom-full mb-2 w-[min(360px,calc(100vw-1rem))] max-h-[72dvh] overflow-y-auto overscroll-contain rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl p-3.5 space-y-3.5 z-50"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Playback Tools
            </span>
            <button
              type="button"
              onClick={() => setToolsOpen(false)}
              aria-label="Close playback tools"
              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mobile Master Volume */}
          <div className="md:hidden space-y-2 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Master Volume
              </span>
              <span className="font-mono tabular-nums text-[11px] text-[var(--text-secondary)]">
                {viewMuted ? "Muted" : `${audioState.masterVolume}%`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleViewMute}
                aria-label={viewMuted ? "Unmute" : "Mute"}
                className={`h-8 w-8 inline-flex items-center justify-center rounded-md border cursor-pointer shrink-0 ${
                  viewMuted
                    ? "border-rose-500/40 bg-rose-500/10 text-rose-500"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                {viewMuted || audioState.masterVolume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={viewMuted ? 0 : audioState.masterVolume}
                onChange={(e) =>
                  handleMasterVolumeChange(Number(e.target.value))
                }
                aria-label="Master Volume"
                className="flex-1 accent-[var(--accent)] cursor-pointer"
              />
            </div>
          </div>

          {/* Queuer Skip, Shuffle, Repeat, Speed & A-B Loop (when Queuer is active) */}
          <div className="space-y-2 border-b border-[var(--border-subtle)] pb-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Queuer Controls
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                disabled={!queuerSlot}
                onClick={() => onSkipPrimary(-15)}
                className="h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-medium inline-flex items-center justify-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>15s</span>
              </button>
              <button
                type="button"
                disabled={!queuerSlot}
                onClick={() => onSkipPrimary(30)}
                className="h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-medium inline-flex items-center justify-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
              >
                <RotateCw className="w-3 h-3" />
                <span>30s</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateAudioState({ shuffle: !audioState.shuffle })
                }
                className={`h-8 rounded-md border text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer ${
                  audioState.shuffle
                    ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                <Shuffle className="w-3 h-3" />
                <span>Shuffle</span>
              </button>
              <button
                type="button"
                onClick={cycleRepeat}
                className={`h-8 rounded-md border text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer ${
                  audioState.repeatMode !== "off"
                    ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                {audioState.repeatMode === "one" ? (
                  <Repeat1 className="w-3 h-3" />
                ) : (
                  <Repeat className="w-3 h-3" />
                )}
                <span className="capitalize">
                  {audioState.repeatMode === "off"
                    ? "Once"
                    : audioState.repeatMode}
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] truncate">
                Queuer Speed &amp; A–B Loop
              </span>
              <span className="font-mono tabular-nums text-[11px] text-[var(--accent)] shrink-0">
                {queuerRate}x
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {SPEED_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  disabled={!queuerSlot}
                  onClick={() =>
                    queuerSlot &&
                    onUpdateSlot(queuerSlot.slotId, { playbackRate: rate })
                  }
                  className={`h-7 rounded text-[11px] font-mono tabular-nums border cursor-pointer disabled:opacity-40 ${
                    Math.abs(queuerRate - rate) < 0.01
                      ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)] font-semibold"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!queuerSlot}
                onClick={handleSetA}
                className={`flex-1 h-7 px-2 rounded border text-[11px] font-mono tabular-nums cursor-pointer disabled:opacity-40 ${
                  queuerSlot?.abLoopStart != null
                    ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                {queuerSlot?.abLoopStart != null
                  ? `A: ${formatAudioDuration(queuerSlot.abLoopStart)}`
                  : "Set A"}
              </button>
              <button
                type="button"
                disabled={!queuerSlot}
                onClick={handleSetB}
                className={`flex-1 h-7 px-2 rounded border text-[11px] font-mono tabular-nums cursor-pointer disabled:opacity-40 ${
                  queuerSlot?.abLoopEnd != null
                    ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                {queuerSlot?.abLoopEnd != null
                  ? `B: ${formatAudioDuration(queuerSlot.abLoopEnd)}`
                  : "Set B"}
              </button>
              {hasAbLoop && (
                <button
                  type="button"
                  onClick={handleClearAB}
                  className="h-7 px-2 rounded border border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Equalizer Presets */}
          <div className="space-y-2 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                EQ Preset
              </span>
              <span className="text-[11px] font-medium text-[var(--accent)]">
                {AUDIO_EQ_PRESETS.find((p) => p.id === audioState.eqPreset)
                  ?.label || "Flat"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {AUDIO_EQ_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSetEqPreset(preset.id)}
                  className={`h-7 px-2 rounded border text-[11px] font-medium truncate cursor-pointer ${
                    audioState.eqPreset === preset.id
                      ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sleep Timer */}
          <div className="space-y-2 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>Sleep Timer</span>
              </span>
              {sleepRemainingSeconds !== null && (
                <button
                  type="button"
                  onClick={onCancelSleepTimer}
                  className="text-[11px] font-medium text-rose-500 hover:underline cursor-pointer"
                >
                  Off ({formatCountdown(sleepRemainingSeconds)})
                </button>
              )}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {SLEEP_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onStartSleepTimer(mins)}
                  className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-mono tabular-nums text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {mins}m
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const mins = Number(customSleepMins);
                if (Number.isFinite(mins) && mins > 0) {
                  onStartSleepTimer(mins);
                }
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="number"
                min={1}
                max={480}
                value={customSleepMins}
                onChange={(e) => setCustomSleepMins(e.target.value)}
                aria-label="Custom sleep timer minutes"
                className="w-20 h-7 px-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono tabular-nums text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="flex-1 h-7 rounded bg-[var(--accent)] text-[var(--accent-contrast)] text-[11px] font-medium cursor-pointer"
              >
                Start Custom Timer
              </button>
            </form>
          </div>

          {/* Queuer Scrubber & Visualizer Style */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Queuer Scrubber Style
              </span>
              <div className="hidden lg:inline-flex items-center p-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <button
                  type="button"
                  onClick={() => onChangeVisualizerMode("waveform")}
                  title="Waveform"
                  className={`h-6 px-1.5 rounded text-[10px] inline-flex items-center gap-1 cursor-pointer ${
                    visualizerMode === "waveform"
                      ? "bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  <AudioWaveform className="w-3 h-3" />
                  <span>Wave</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeVisualizerMode("spectrum")}
                  title="Live spectrum"
                  className={`h-6 px-1.5 rounded text-[10px] inline-flex items-center gap-1 cursor-pointer ${
                    visualizerMode === "spectrum"
                      ? "bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  <Activity className="w-3 h-3" />
                  <span>Live</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {SCRUBBER_STYLE_OPTIONS.map((opt) => {
                const active = scrubberStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeScrubberStyle(opt.id)}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded border text-left cursor-pointer ${
                      active
                        ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <ScrubberStylePreviewSvg styleId={opt.id} active={active} />
                    <span className="text-[11px] font-medium truncate">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
