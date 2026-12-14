import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Layers,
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
  Square,
  Trash2,
  X,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import type { SlotRuntimeInfo } from "../../hooks/useAudioMixerEngine";
import { formatAudioDuration } from "../../lib/audioFormatters";
import type {
  AudioMixSlot,
  AudioPlaylistRecord,
  AudioRepeatMode,
  AudioScrubberStyle,
  AudioTrackRecord,
} from "../../types/audio";
import { AudioArtwork } from "./AudioArtwork";
import { AudioScrubber } from "./AudioScrubber";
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
  activeMixCount: number;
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
  onReorderQueue: (fromIndex: number, toIndex: number) => void;
  onRemoveQueueIndex: (index: number) => void;
  onClearQueue: () => void;
  onAddTracksToQueue: (trackIds: string[]) => void;
  onOpenMultiMixer: () => void;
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
  activeMixCount,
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
  onReorderQueue,
  onRemoveQueueIndex,
  onClearQueue,
  onAddTracksToQueue,
  onOpenMultiMixer,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);
  const [isDroppingExternal, setIsDroppingExternal] = useState(false);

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

  return (
    <div className="space-y-6">
      {/* Now Playing Queuer Deck */}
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-muted)] font-mono tabular-nums">
                {queueItems.length > 0 && queueIndex !== null
                  ? `Track ${queueIndex + 1} of ${queueItems.length}`
                  : queueItems.length > 0
                    ? `${queueItems.length} tracks queued`
                    : "Queuer idle"}
              </span>

              {activeMixCount > 0 && (
                <button
                  type="button"
                  onClick={onOpenMultiMixer}
                  className="text-xs text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>
                    {activeMixCount} layer{activeMixCount === 1 ? "" : "s"} in
                    Mixer
                  </span>
                </button>
              )}
            </div>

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

        {/* Queuer Transport Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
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
