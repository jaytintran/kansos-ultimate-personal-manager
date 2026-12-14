import {
  AlertTriangle,
  Check,
  CloudDownload,
  GripVertical,
  Link2,
  ListPlus,
  Loader2,
  MoreHorizontal,
  Star,
} from "lucide-react";
import React, { useRef, useState } from "react";
import { formatAudioDuration } from "../../lib/audioFormatters";
import type { AudioCardDetailOptions, AudioTrackRecord } from "../../types/audio";
import { AudioArtwork } from "./AudioArtwork";
import {
  AudioSoundboardControls,
  type TrackMixControlState,
} from "./AudioSoundboardControls";

interface MobileAudioListProps {
  tracks: AudioTrackRecord[];
  cardDetails: AudioCardDetailOptions;
  selectedIds: Set<string>;
  isSelectionMode: boolean;
  getTrackMixControl: (track: AudioTrackRecord) => TrackMixControlState;
  isCustomSort?: boolean;
  onReorderTracks?: (
    draggedIds: string[],
    targetTrackId: string,
    position: "before" | "after",
  ) => void;
  onPlayTrack: (track: AudioTrackRecord) => void;
  onTogglePlayMixTrack: (track: AudioTrackRecord) => void;
  onToggleMuteMixTrack: (track: AudioTrackRecord) => void;
  onChangeVolumeMixTrack: (track: AudioTrackRecord, volume: number) => void;
  onToggleLoopMixTrack: (track: AudioTrackRecord) => void;
  onAddToQueue: (track: AudioTrackRecord) => void;
  onQuickAction: (track: AudioTrackRecord) => void;
  onToggleSelect: (trackId: string, shiftKey: boolean) => void;
  missingTrackIds?: Set<string>;
  canDownloadCloudAudio?: boolean;
  downloadingTrackIds?: Set<string>;
  onDownloadTrack?: (track: AudioTrackRecord) => void;
  onRelinkTrack?: (track: AudioTrackRecord) => void;
}

export const MobileAudioList: React.FC<MobileAudioListProps> = ({
  tracks,
  cardDetails,
  selectedIds,
  isSelectionMode,
  getTrackMixControl,
  isCustomSort = false,
  onReorderTracks,
  onPlayTrack,
  onTogglePlayMixTrack,
  onToggleMuteMixTrack,
  onChangeVolumeMixTrack,
  onToggleLoopMixTrack,
  onAddToQueue,
  onQuickAction,
  onToggleSelect,
  missingTrackIds,
  canDownloadCloudAudio = false,
  downloadingTrackIds,
  onDownloadTrack,
  onRelinkTrack,
}) => {
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    trackId: string;
    position: "before" | "after";
  } | null>(null);

  const resolveDropTargetAtY = (
    clientY: number,
    activeId: string,
  ): { trackId: string; position: "before" | "after" } | null => {
    for (const track of tracks) {
      if (track.id === activeId) continue;
      const el = rowRefs.current.get(track.id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientY >= rect.top && clientY <= rect.bottom) {
        return {
          trackId: track.id,
          position: clientY < rect.top + rect.height / 2 ? "before" : "after",
        };
      }
    }
    return null;
  };

  const resetPointerDrag = () => {
    setDraggingId(null);
    setDropTarget(null);
  };

  return (
    <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)] bg-[var(--bg-surface)] -mx-4 sm:mx-0 sm:rounded-lg sm:border">
      {tracks.map((track) => {
        const isSelected = selectedIds.has(track.id);
        const isDragging = draggingId === track.id;
        const isDropTarget = dropTarget?.trackId === track.id;
        const isMissing = Boolean(missingTrackIds?.has(track.id));
        const mixControl = getTrackMixControl(track);
        const resumePct =
          track.durationSeconds > 0 && track.currentPositionSeconds > 1
            ? Math.min(
                100,
                Math.max(
                  4,
                  (track.currentPositionSeconds / track.durationSeconds) * 100,
                ),
              )
            : 0;

        return (
          <div
            key={track.id}
            ref={(el) => {
              if (el) rowRefs.current.set(track.id, el);
              else rowRefs.current.delete(track.id);
            }}
            onClick={() => {
              if (draggingId) return;
              if (isSelectionMode) {
                onToggleSelect(track.id, false);
              } else {
                onPlayTrack(track);
              }
            }}
            style={
              isDropTarget
                ? {
                    boxShadow:
                      dropTarget.position === "before"
                        ? "inset 0 2px 0 var(--accent)"
                        : "inset 0 -2px 0 var(--accent)",
                  }
                : undefined
            }
            className={`px-4 py-3 transition-colors cursor-pointer ${
              isDragging
                ? "opacity-65 bg-[var(--accent-soft)]"
                : isSelected
                  ? "bg-[var(--bg-accent-subtle)]/60"
                  : ""
            }`}
          >
            {/* Row 1: Artwork + Track Metadata + Queue/Actions */}
            <div className="flex items-center gap-3">
              {isCustomSort && !isSelectionMode && onReorderTracks && (
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={`Reorder ${track.title}`}
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDraggingId(track.id);
                    setDropTarget(null);
                  }}
                  onPointerMove={(e) => {
                    if (draggingId !== track.id) return;
                    setDropTarget(resolveDropTargetAtY(e.clientY, track.id));
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    if (draggingId === track.id) {
                      const finalTarget =
                        resolveDropTargetAtY(e.clientY, track.id) ?? dropTarget;
                      if (finalTarget && finalTarget.trackId !== track.id) {
                        onReorderTracks(
                          [track.id],
                          finalTarget.trackId,
                          finalTarget.position,
                        );
                      }
                    }
                    resetPointerDrag();
                  }}
                  onPointerCancel={resetPointerDrag}
                  className="touch-none select-none min-w-[36px] min-h-[44px] -ml-2 flex items-center justify-center rounded-lg text-[var(--text-muted)] active:text-[var(--accent)] cursor-grab active:cursor-grabbing shrink-0"
                >
                  <GripVertical className="w-4 h-4" />
                </div>
              )}

              {isSelectionMode && (
                <button
                  type="button"
                  aria-label={
                    isSelected
                      ? `Deselect ${track.title}`
                      : `Select ${track.title}`
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSelect(track.id, false);
                  }}
                  className={`w-6 h-6 rounded flex items-center justify-center border shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]"
                      : "bg-[var(--bg-elevated)] border-[var(--border-strong)] text-transparent"
                  }`}
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              )}

              <div className="w-11 shrink-0 relative">
                <AudioArtwork
                  title={track.title}
                  artist={track.artist}
                  format={track.format}
                  coverDataUrl={track.coverDataUrl}
                  paletteIndex={track.coverPaletteIndex}
                  coverStyle={track.coverStyle}
                  size="sm"
                  isPlaying={false}
                />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start gap-1.5">
                  <h3 className="font-sans text-sm font-medium leading-snug line-clamp-1 flex-1 text-[var(--text-primary)]">
                    {track.title}
                  </h3>
                  {track.isFavorite && (
                    <Star className="w-3.5 h-3.5 fill-[var(--accent)] text-[var(--accent)] shrink-0 mt-0.5" />
                  )}
                </div>

                <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                  {track.artist}
                  {track.album ? ` · ${track.album}` : ""}
                </p>

                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] truncate">
                  <span className="font-mono tabular-nums uppercase shrink-0">
                    {track.format}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums shrink-0">
                    {formatAudioDuration(track.durationSeconds)}
                  </span>
                </div>

                {cardDetails.resumeBar && resumePct > 0 && (
                  <div className="mt-1.5 h-1 w-full max-w-[140px] rounded-full bg-[var(--border-subtle)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)]"
                      style={{ width: `${resumePct}%` }}
                    />
                  </div>
                )}

                {isMissing && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] font-medium">
                    <span className="inline-flex items-center gap-1 text-[var(--warning)]">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>Missing</span>
                    </span>
                    {canDownloadCloudAudio && onDownloadTrack && (
                      <button
                        type="button"
                        disabled={Boolean(downloadingTrackIds?.has(track.id))}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDownloadTrack(track);
                        }}
                        className="inline-flex items-center gap-1 min-h-[28px] text-[var(--accent)] hover:underline cursor-pointer disabled:opacity-55"
                      >
                        {downloadingTrackIds?.has(track.id) ? (
                          <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                        ) : (
                          <CloudDownload className="w-3 h-3 shrink-0" />
                        )}
                        <span>
                          {downloadingTrackIds?.has(track.id)
                            ? "Pulling…"
                            : "Pull R2"}
                        </span>
                      </button>
                    )}
                    {onRelinkTrack && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRelinkTrack(track);
                        }}
                        className="inline-flex items-center gap-1 min-h-[28px] text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        <Link2 className="w-3 h-3 shrink-0" />
                        <span>Relink</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {!isSelectionMode && (
                <div className="flex items-center gap-0.5 -mr-2 shrink-0">
                  <button
                    type="button"
                    aria-label={`Add ${track.title} to Queuer`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddToQueue(track);
                    }}
                    className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] active:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <ListPlus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Actions for ${track.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickAction(track);
                    }}
                    className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] active:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <MoreHorizontal className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>

            {/* Row 2: Streamer-Style Mobile Soundboard Console Strip */}
            {!isSelectionMode && (
              <div className="mt-2.5 pt-2 border-t border-[var(--border-subtle)]/70">
                <AudioSoundboardControls
                  trackTitle={track.title}
                  control={mixControl}
                  isMissing={isMissing}
                  variant="mobile"
                  onTogglePlay={() => onTogglePlayMixTrack(track)}
                  onToggleMute={() => onToggleMuteMixTrack(track)}
                  onChangeVolume={(vol) => onChangeVolumeMixTrack(track, vol)}
                  onToggleLoop={() => onToggleLoopMixTrack(track)}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
