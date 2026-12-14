import {
  Activity,
  ArrowDown,
  ArrowUp,
  AudioWaveform,
  Clock,
  GripVertical,
  ListMusic,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import type { SlotRuntimeInfo } from "../../hooks/useAudioMixerEngine";
import {
  AUDIO_EQ_PRESETS,
  formatAudioDuration,
} from "../../lib/audioFormatters";
import type {
  AudioEqPreset,
  AudioMixSlot,
  AudioPlaylistRecord,
  AudioRepeatMode,
  AudioScrubberStyle,
  AudioTrackRecord,
} from "../../types/audio";
import { AudioArtwork } from "./AudioArtwork";
import {
  AudioScrubber,
  SCRUBBER_STYLE_OPTIONS,
  ScrubberStylePreviewSvg,
} from "./AudioScrubber";
import { extractDraggedAudioIds, hasDraggedAudioPayload } from "./AudioSidebar";

interface AudioQueuerViewProps {
  tracks: AudioTrackRecord[];
  playlists: AudioPlaylistRecord[];
  queueTrackIds: string[];
  queueIndex: number | null;
  queuerSlot: AudioMixSlot | null;
  queuerTrack: AudioTrackRecord | null;
  queuerPlaying: boolean;
  slotRuntime: Record<string, SlotRuntimeInfo>;
  shuffle: boolean;
  repeatMode: AudioRepeatMode;
  masterVolume: number;
  viewMuted: boolean;
  eqPreset: AudioEqPreset;
  sleepRemainingSeconds: number | null;
  visualizerMode: "spectrum" | "waveform";
  scrubberStyle: AudioScrubberStyle;
  analyserNode: AnalyserNode | null;
  useStaticWaveformOnly: boolean;
  onTogglePlayQueuer: () => void;
  onStopQueuer: () => void;
  onPlayQueueIndex: (index: number) => void;
  onNext: () => void;
  onPrev: () => void;
  onSeekQueuer: (seconds: number) => void;
  onSkipQueuer: (deltaSeconds: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleViewMute: () => void;
  onChangeMasterVolume: (volume: number) => void;
  onChangeVisualizerMode: (mode: "spectrum" | "waveform") => void;
  onChangeScrubberStyle: (style: AudioScrubberStyle) => void;
  onUpdateQueuerSlot: (patch: Partial<AudioMixSlot>) => void;
  onSetEqPreset: (preset: AudioEqPreset) => void;
  onStartSleepTimer: (minutes: number) => void;
  onCancelSleepTimer: () => void;
  onReorderQueue: (fromIndex: number, toIndex: number) => void;
  onRemoveQueueIndex: (index: number) => void;
  onClearQueue: () => void;
  onAddTracksToQueue: (trackIds: string[]) => void;
}

const SLEEP_PRESETS = [15, 30, 45, 60, 90];
const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

function formatCountdown(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const AudioQueuerView: React.FC<AudioQueuerViewProps> = ({
  tracks,
  playlists,
  queueTrackIds,
  queueIndex,
  queuerSlot,
  queuerTrack,
  queuerPlaying,
  slotRuntime,
  shuffle,
  repeatMode,
  masterVolume,
  viewMuted,
  eqPreset,
  sleepRemainingSeconds,
  visualizerMode,
  scrubberStyle,
  analyserNode,
  useStaticWaveformOnly,
  onTogglePlayQueuer,
  onStopQueuer,
  onPlayQueueIndex,
  onNext,
  onPrev,
  onSeekQueuer,
  onSkipQueuer,
  onToggleShuffle,
  onCycleRepeat,
  onToggleViewMute,
  onChangeMasterVolume,
  onChangeVisualizerMode,
  onChangeScrubberStyle,
  onUpdateQueuerSlot,
  onSetEqPreset,
  onStartSleepTimer,
  onCancelSleepTimer,
  onReorderQueue,
  onRemoveQueueIndex,
  onClearQueue,
  onAddTracksToQueue,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);
  const [isDroppingExternal, setIsDroppingExternal] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [customSleepMins, setCustomSleepMins] = useState("25");

  const toolsContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!toolsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (
        toolsContainerRef.current &&
        !toolsContainerRef.current.contains(e.target as Node)
      ) {
        setToolsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setToolsOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [toolsOpen]);

  const trackMap = useMemo(
    () => new Map(tracks.map((t) => [t.id, t])),
    [tracks],
  );

  const queueItems = useMemo(
    () =>
      queueTrackIds
        .map((id, idx) => ({ id, idx, track: trackMap.get(id) ?? null }))
        .filter((item) => item.track !== null) as Array<{
        id: string;
        idx: number;
        track: AudioTrackRecord;
      }>,
    [queueTrackIds, trackMap],
  );

  const totalQueueSeconds = useMemo(
    () =>
      queueItems.reduce(
        (sum, item) => sum + (item.track.durationSeconds || 0),
        0,
      ),
    [queueItems],
  );

  const activeRt = queuerSlot ? slotRuntime[queuerSlot.slotId] : undefined;
  const currentTime =
    activeRt?.currentTime ?? queuerTrack?.currentPositionSeconds ?? 0;
  const duration = activeRt?.duration ?? queuerTrack?.durationSeconds ?? 0;

  const queuerRate = queuerSlot?.playbackRate ?? 1;
  const hasAbLoop =
    queuerSlot?.abLoopStart != null || queuerSlot?.abLoopEnd != null;
  const toolsActive =
    eqPreset !== "flat" ||
    Math.abs(queuerRate - 1) > 0.01 ||
    sleepRemainingSeconds !== null ||
    hasAbLoop;
  const effectiveMuted = viewMuted || masterVolume === 0;

  const pickerResults = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const list = q
      ? tracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            (t.album || "").toLowerCase().includes(q) ||
            t.tags.some((tag) => tag.toLowerCase().includes(q)),
        )
      : tracks;
    return list.slice(0, 40);
  }, [pickerQuery, tracks]);

  const repeatLabel =
    repeatMode === "one"
      ? "Repeat One"
      : repeatMode === "all"
        ? "Repeat All"
        : "Stop at End";

  const handleSetA = () => {
    if (!queuerSlot) return;
    onUpdateQueuerSlot({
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
    onUpdateQueuerSlot({
      abLoopStart: start,
      abLoopEnd: Math.round(currentTime * 10) / 10,
    });
  };

  const handleClearAB = () => {
    if (!queuerSlot) return;
    onUpdateQueuerSlot({ abLoopStart: null, abLoopEnd: null });
  };

  return (
    <div className="space-y-6">
      {/* Fused Now Playing Queuer Deck (Header Controller + Master Volume + Playback Tools) */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-16 sm:w-20 shrink-0">
            {queuerTrack ? (
              <AudioArtwork
                title={queuerTrack.title}
                artist={queuerTrack.artist}
                format={queuerTrack.format}
                coverDataUrl={queuerTrack.coverDataUrl}
                paletteIndex={queuerTrack.coverPaletteIndex}
                coverStyle={queuerTrack.coverStyle}
                size="md"
                aspect="square"
                isPlaying={queuerPlaying}
              />
            ) : (
              <div className="aspect-square rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-center text-[var(--text-muted)]">
                <ListMusic className="w-6 h-6" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <span className="block text-xs font-medium text-[var(--text-muted)] font-mono tabular-nums">
              {queueItems.length > 0 && queueIndex !== null
                ? `Track ${queueIndex + 1} of ${queueItems.length}`
                : queueItems.length > 0
                  ? `${queueItems.length} tracks queued`
                  : "Queuer idle"}
            </span>

            <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--text-primary)] truncate">
              {queuerTrack
                ? queuerTrack.title
                : queueItems.length > 0
                  ? queueItems[0].track.title
                  : "No active track in Queuer"}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] truncate">
              {queuerTrack
                ? `${queuerTrack.artist}${queuerTrack.album ? ` · ${queuerTrack.album}` : ""}`
                : queueItems.length > 0
                  ? "Press Play or tap any track in the sequence below"
                  : "Add tracks below to build a sequential playback list"}
            </p>
          </div>
        </div>

        {/* Full Scrubber Row */}
        <div className="flex items-center gap-2.5">
          <span className="font-mono tabular-nums text-[11px] text-[var(--text-muted)] w-10 text-right shrink-0">
            {formatAudioDuration(currentTime)}
          </span>
          <AudioScrubber
            scrubberStyle={scrubberStyle}
            currentTime={currentTime}
            duration={duration}
            peaks={queuerTrack?.waveformPeaks}
            isPlaying={queuerPlaying}
            disabled={!queuerSlot}
            abLoopStart={queuerSlot?.abLoopStart ?? null}
            abLoopEnd={queuerSlot?.abLoopEnd ?? null}
            analyserNode={analyserNode}
            useStaticWaveformOnly={useStaticWaveformOnly}
            trackId={queuerTrack?.id}
            onSeek={onSeekQueuer}
          />
          <span className="font-mono tabular-nums text-[11px] text-[var(--text-muted)] w-10 shrink-0">
            {formatAudioDuration(duration)}
          </span>
        </div>

        {/* Fused Queuer Transport, Master Volume & Playback Tools Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Shuffle & Repeat */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleShuffle}
              title={shuffle ? "Shuffle on" : "Shuffle off"}
              className={`h-9 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                shuffle
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Shuffle</span>
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              title={`End of queue behavior: ${repeatLabel}`}
              className={`h-9 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                repeatMode !== "off"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {repeatMode === "one" ? (
                <Repeat1 className="w-3.5 h-3.5" />
              ) : (
                <Repeat className="w-3.5 h-3.5" />
              )}
              <span>{repeatLabel}</span>
            </button>
          </div>

          {/* Center: Transport Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!queuerSlot}
              onClick={() => onSkipQueuer(-15)}
              title="Rewind 15 seconds"
              className="hidden sm:inline-flex h-9 px-2 items-center gap-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] font-mono tabular-nums text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>15</span>
            </button>
            <button
              type="button"
              disabled={queueItems.length === 0}
              onClick={onPrev}
              aria-label="Previous in queue"
              className="h-9 w-9 inline-flex items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={queueItems.length === 0 && !queuerSlot}
              onClick={onTogglePlayQueuer}
              aria-label={queuerPlaying ? "Pause Queuer" : "Play Queuer"}
              className="h-9 px-4 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-40 cursor-pointer"
            >
              {queuerPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
              <span>{queuerPlaying ? "Pause" : "Play"}</span>
            </button>
            <button
              type="button"
              disabled={queueItems.length === 0}
              onClick={onNext}
              aria-label="Next in queue"
              className="h-9 w-9 inline-flex items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!queuerSlot}
              onClick={() => onSkipQueuer(30)}
              title="Forward 30 seconds"
              className="hidden sm:inline-flex h-9 px-2 items-center gap-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] font-mono tabular-nums text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>30</span>
            </button>
            {queuerSlot && (
              <button
                type="button"
                onClick={onStopQueuer}
                title="Stop Queuer playback (keeps queue intact)"
                aria-label="Stop Queuer"
                className="h-9 w-9 inline-flex items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right: Master Volume & Mute + Compact Playback Tools Popover */}
          <div
            ref={toolsContainerRef}
            className="relative w-full sm:w-auto flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]/70 sm:pt-0 sm:border-t-0"
          >
            <div className="flex-1 sm:flex-initial flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleViewMute}
                title={viewMuted ? "Unmute Audio" : "Mute Audio"}
                aria-label={viewMuted ? "Unmute" : "Mute"}
                className={`h-9 w-9 inline-flex items-center justify-center rounded-md border cursor-pointer shrink-0 ${
                  viewMuted
                    ? "border-rose-500/40 bg-rose-500/10 text-rose-500"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {effectiveMuted ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>

              <input
                type="range"
                min={0}
                max={100}
                value={viewMuted ? 0 : masterVolume}
                onChange={(e) => onChangeMasterVolume(Number(e.target.value))}
                aria-label="Master Volume"
                className="flex-1 sm:w-20 lg:w-24 accent-[var(--accent)] cursor-pointer"
              />

              <span className="font-mono tabular-nums text-[11px] text-[var(--text-muted)] w-8 text-right shrink-0">
                {viewMuted ? 0 : masterVolume}%
              </span>
            </div>

            <button
              type="button"
              onClick={() => setToolsOpen((v) => !v)}
              aria-expanded={toolsOpen}
              title="Playback Tools: Speed, A-B Loop, EQ, Sleep Timer & Scrubber"
              aria-label="Playback Tools"
              className={`h-9 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                toolsOpen || toolsActive
                  ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">Tools</span>
              {sleepRemainingSeconds !== null && (
                <span className="font-mono tabular-nums text-[10px]">
                  {formatCountdown(sleepRemainingSeconds)}
                </span>
              )}
            </button>

            {toolsOpen && (
              <div
                role="dialog"
                aria-label="Playback Tools"
                className="absolute right-0 top-full mt-2 w-[min(360px,calc(100vw-2rem))] max-h-[68dvh] overflow-y-auto overscroll-contain rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl p-3.5 space-y-3.5 z-50"
              >
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Playback Tools
                  </span>
                  <button
                    type="button"
                    onClick={() => setToolsOpen(false)}
                    aria-label="Close Playback Tools"
                    className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Speed & A-B Loop */}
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
                          onUpdateQueuerSlot({ playbackRate: rate })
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
                      {AUDIO_EQ_PRESETS.find((p) => p.id === eqPreset)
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
                          eqPreset === preset.id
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

                {/* Scrubber & Visualizer Style */}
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
                          <ScrubberStylePreviewSvg
                            styleId={opt.id}
                            active={active}
                          />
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
        </div>
      </section>

      {/* Queue Sequence List */}
      <section
        onDragOver={(e) => {
          if (hasDraggedAudioPayload(e.dataTransfer)) {
            e.preventDefault();
            setIsDroppingExternal(true);
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsDroppingExternal(false);
          }
        }}
        onDrop={(e) => {
          const ids = extractDraggedAudioIds(e.dataTransfer);
          setIsDroppingExternal(false);
          if (ids.length > 0 && draggedIdx === null) {
            e.preventDefault();
            onAddTracksToQueue(ids);
          }
        }}
        className={`rounded-lg border transition-colors ${
          isDroppingExternal
            ? "border-[var(--accent)] ring-1 ring-[var(--accent)] bg-[var(--bg-accent-subtle)]"
            : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
        }`}
      >
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Sequence
            </h3>
            <span className="font-mono tabular-nums text-xs text-[var(--text-muted)]">
              {queueItems.length} track{queueItems.length === 1 ? "" : "s"}
              {totalQueueSeconds > 0
                ? ` · ${formatAudioDuration(totalQueueSeconds)} total`
                : ""}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              className="h-8 px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{pickerOpen ? "Done Adding" : "Add Tracks"}</span>
            </button>
            {queueItems.length > 0 && (
              <button
                type="button"
                onClick={onClearQueue}
                className="h-8 px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--danger)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Queue</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Track / Playlist Adder */}
        {pickerOpen && (
          <div className="p-3 sm:p-4 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Search tracks to append to sequence..."
                  className="w-full h-8 pl-8 pr-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              {playlists.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {playlists.slice(0, 6).map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => onAddTracksToQueue(pl.trackIds)}
                      disabled={pl.trackIds.length === 0}
                      className="h-8 px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      + {pl.name} ({pl.trackIds.length})
                    </button>
                  ))}
                </div>
              )}
            </div>

            {pickerResults.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-2">
                No tracks match &ldquo;{pickerQuery}&rdquo;.
              </p>
            ) : (
              <div className="max-h-60 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                {pickerResults.map((track) => (
                  <div
                    key={track.id}
                    className="px-3 py-2 flex items-center justify-between gap-3 text-xs hover:bg-[var(--bg-surface-hover)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-[var(--text-primary)] truncate">
                        {track.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {track.artist} ·{" "}
                        <span className="font-mono tabular-nums">
                          {formatAudioDuration(track.durationSeconds)}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddTracksToQueue([track.id])}
                      className="h-7 px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Queue</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Sequence Rows */}
        {queueItems.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <ListMusic className="w-6 h-6 text-[var(--text-muted)] mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Your Queuer sequence is empty
              </p>
              <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                Tap &ldquo;Add Tracks&rdquo; above, or click the Queue button on
                any track card or row to build an ordered playback sequence.
                Tracks stay in your list when jumping around.
              </p>
            </div>
            {!pickerOpen && tracks.length > 0 && (
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="h-8 px-3.5 rounded-md bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Tracks to Sequence</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {queueItems.map(({ track, idx }) => {
              const isActive = queueIndex === idx;
              const isItemPlaying = isActive && queuerPlaying;
              const isDropOver = dropIdx === idx && draggedIdx !== idx;

              return (
                <div
                  key={`${track.id}_${idx}`}
                  draggable
                  onDragStart={() => setDraggedIdx(idx)}
                  onDragOver={(e) => {
                    if (draggedIdx !== null) {
                      e.preventDefault();
                      setDropIdx(idx);
                    }
                  }}
                  onDrop={(e) => {
                    if (draggedIdx !== null && draggedIdx !== idx) {
                      e.preventDefault();
                      e.stopPropagation();
                      onReorderQueue(draggedIdx, idx);
                    }
                    setDraggedIdx(null);
                    setDropIdx(null);
                  }}
                  onDragEnd={() => {
                    setDraggedIdx(null);
                    setDropIdx(null);
                  }}
                  className={`px-3 sm:px-4 py-2.5 flex items-center gap-2.5 transition-colors ${
                    isDropOver
                      ? "bg-[var(--bg-accent-subtle)] ring-1 ring-inset ring-[var(--accent)]"
                      : isActive
                        ? "bg-[var(--bg-accent-subtle)]"
                        : "hover:bg-[var(--bg-surface-hover)]"
                  }`}
                >
                  <GripVertical className="hidden sm:block w-3.5 h-3.5 text-[var(--text-muted)] cursor-grab shrink-0" />

                  <button
                    type="button"
                    onClick={() =>
                      isActive ? onTogglePlayQueuer() : onPlayQueueIndex(idx)
                    }
                    className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <span
                      className={`w-6 text-right font-mono tabular-nums text-xs shrink-0 ${
                        isActive
                          ? "text-[var(--accent)] font-semibold"
                          : "text-[var(--text-muted)]"
                      }`}
                    >
                      {idx + 1}.
                    </span>

                    <div className="w-9 shrink-0">
                      <AudioArtwork
                        title={track.title}
                        artist={track.artist}
                        format={track.format}
                        coverDataUrl={track.coverDataUrl}
                        paletteIndex={track.coverPaletteIndex}
                        coverStyle={track.coverStyle}
                        size="sm"
                        isPlaying={isItemPlaying}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-sm font-medium truncate ${
                          isActive
                            ? "text-[var(--accent)]"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        {track.title}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] truncate">
                        {track.artist}
                        {track.album ? ` · ${track.album}` : ""}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-xs font-mono tabular-nums text-[var(--text-muted)]">
                      {isActive && (
                        <span className="font-sans font-medium text-[var(--accent)]">
                          {isItemPlaying ? "Playing" : "Active"}
                        </span>
                      )}
                      <span>{formatAudioDuration(track.durationSeconds)}</span>
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onReorderQueue(idx, idx - 1)}
                      aria-label={`Move ${track.title} up`}
                      className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === queueItems.length - 1}
                      onClick={() => onReorderQueue(idx, idx + 1)}
                      aria-label={`Move ${track.title} down`}
                      className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveQueueIndex(idx)}
                      aria-label={`Remove ${track.title} from queue`}
                      className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
