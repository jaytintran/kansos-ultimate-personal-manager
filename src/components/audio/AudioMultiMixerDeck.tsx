import {
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Layers,
  Pause,
  Play,
  Repeat1,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import React, { useState } from "react";
import type { SlotRuntimeInfo } from "../../hooks/useAudioMixerEngine";
import { formatAudioDuration } from "../../lib/audioFormatters";
import type { AudioMixSlot, AudioTrackRecord } from "../../types/audio";
import { extractDraggedAudioIds, hasDraggedAudioPayload } from "./AudioSidebar";

interface AudioMultiMixerDeckProps {
  tracks: AudioTrackRecord[];
  activeSlots: AudioMixSlot[];
  primaryTrackId: string | null;
  activePresetName: string | null;
  slotRuntime: Record<string, SlotRuntimeInfo>;
  masterVolume: number;
  viewMuted: boolean;
  onTogglePlaySlot: (slotId: string) => void;
  onTogglePlayAllMix: () => void;
  onSeekSlot: (slotId: string, seconds: number) => void;
  onUpdateSlot: (slotId: string, patch: Partial<AudioMixSlot>) => void;
  onRemoveSlot: (slotId: string) => void;
  onReorderSlots: (fromIndex: number, toIndex: number) => void;
  onClearSlots: () => void;
  onFocusSlot: (trackId: string) => void;
  onSaveMixPreset: (name: string) => void;
  onDropTracksToMix: (trackIds: string[]) => void;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

export const AudioMultiMixerDeck: React.FC<AudioMultiMixerDeckProps> = ({
  tracks,
  activeSlots,
  primaryTrackId,
  activePresetName,
  slotRuntime,
  masterVolume,
  viewMuted,
  onTogglePlaySlot,
  onTogglePlayAllMix,
  onSeekSlot,
  onUpdateSlot,
  onRemoveSlot,
  onReorderSlots,
  onClearSlots,
  onFocusSlot,
  onSaveMixPreset,
  onDropTracksToMix,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [draggedSlotIndex, setDraggedSlotIndex] = useState<number | null>(null);
  const [isDragOverDeck, setIsDragOverDeck] = useState(false);

  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const playingLayerCount = activeSlots.filter(
    (sl) => slotRuntime[sl.slotId]?.playing,
  ).length;
  const anyPlaying = playingLayerCount > 0;

  return (
    <section
      aria-label="Multi Mixer Active Layers"
      onDragOver={(e) => {
        if (hasDraggedAudioPayload(e.dataTransfer)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setIsDragOverDeck(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragOverDeck(false);
        }
      }}
      onDrop={(e) => {
        const ids = extractDraggedAudioIds(e.dataTransfer);
        setIsDragOverDeck(false);
        if (ids.length > 0) {
          e.preventDefault();
          onDropTracksToMix(ids);
        }
      }}
      className={`rounded-lg border transition-colors ${
        isDragOverDeck
          ? "border-[var(--accent)] ring-1 ring-[var(--accent)] bg-[var(--bg-accent-subtle)]"
          : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      }`}
    >
      {/* Fader Deck Header */}
      <div className="px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <Layers className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <div className="flex items-baseline gap-2 min-w-0">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)] whitespace-nowrap">
              Active Mix
            </h2>
            <span className="font-mono tabular-nums text-xs text-[var(--text-muted)] whitespace-nowrap">
              {activeSlots.length === 0
                ? "0 layers"
                : `${playingLayerCount}/${activeSlots.length} playing`}
              {activePresetName ? ` · ${activePresetName}` : ""}
              {viewMuted ? " · Muted" : masterVolume < 100 ? ` · ${masterVolume}%` : ""}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeSlots.length > 0 && (
            <>
              <button
                type="button"
                onClick={onTogglePlayAllMix}
                className="h-8 px-2.5 rounded-md bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {anyPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
                <span>{anyPlaying ? "Pause Mix" : "Play Mix"}</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSaveOpen((v) => !v)}
                  className="h-8 px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span className="hidden sm:inline">Save Preset</span>
                </button>
                {saveOpen && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!presetName.trim()) return;
                      onSaveMixPreset(presetName.trim());
                      setPresetName("");
                      setSaveOpen(false);
                    }}
                    className="absolute right-0 top-full mt-1.5 w-64 p-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-xl space-y-2 z-40"
                  >
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      Save Multi-Track Mix Preset
                    </div>
                    <input
                      type="text"
                      autoFocus
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      placeholder="e.g. Rain + Lofi Focus..."
                      className="w-full h-8 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-input)] text-xs text-[var(--text-primary)]"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSaveOpen(false)}
                        className="px-2.5 py-1 text-xs text-[var(--text-muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!presetName.trim()}
                        className="px-3 py-1 rounded-md text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-45 cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <button
                type="button"
                onClick={onClearSlots}
                title="Clear all active mix layers"
                className="h-8 px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--danger)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>

              <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                aria-label={collapsed ? "Expand active mix deck" : "Collapse active mix deck"}
                className="h-8 w-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center cursor-pointer"
              >
                {collapsed ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronUp className="w-4 h-4" />
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Layer Grid or Empty Prompt */}
      {!collapsed && (
        <div className="p-3 sm:p-3.5">
          {activeSlots.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Tap any track below to toggle it into the active mix, drag tracks
              here to layer soundscapes simultaneously, or load a Mix Preset
              from the sidebar.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {activeSlots.map((slot, idx) => {
                const track = trackMap.get(slot.trackId);
                if (!track) return null;
                const rt = slotRuntime[slot.slotId];
                const slotPos =
                  rt?.currentTime ?? track.currentPositionSeconds ?? 0;
                const slotDur = rt?.duration ?? track.durationSeconds ?? 0;
                const slotPlaying = Boolean(rt?.playing);
                const isFocused = primaryTrackId === track.id;

                return (
                  <div
                    key={slot.slotId}
                    draggable
                    onDragStart={() => setDraggedSlotIndex(idx)}
                    onDragOver={(e) => {
                      if (draggedSlotIndex !== null) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      if (
                        draggedSlotIndex !== null &&
                        draggedSlotIndex !== idx
                      ) {
                        e.preventDefault();
                        e.stopPropagation();
                        onReorderSlots(draggedSlotIndex, idx);
                      }
                      setDraggedSlotIndex(null);
                    }}
                    onDragEnd={() => setDraggedSlotIndex(null)}
                    className={`p-2.5 rounded-md border flex flex-col gap-2 bg-[var(--bg-canvas)] transition-colors ${
                      isFocused
                        ? "border-[var(--accent)]"
                        : "border-[var(--border-subtle)]"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <GripVertical className="w-3.5 h-3.5 text-[var(--text-muted)] cursor-grab shrink-0" />
                      <button
                        type="button"
                        onClick={() => onTogglePlaySlot(slot.slotId)}
                        className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--accent)] text-[var(--accent-contrast)] shrink-0 cursor-pointer"
                        aria-label={
                          slotPlaying
                            ? `Pause ${track.title}`
                            : `Play ${track.title}`
                        }
                      >
                        {slotPlaying ? (
                          <Pause className="w-3 h-3 fill-current" />
                        ) : (
                          <Play className="w-3 h-3 fill-current ml-0.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onFocusSlot(track.id)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {track.title}
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] truncate">
                          {formatAudioDuration(slotPos)} /{" "}
                          {formatAudioDuration(slotDur)} · {slot.playbackRate}x
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveSlot(slot.slotId)}
                        title="Remove layer from mix"
                        aria-label={`Remove ${track.title} from mix`}
                        className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Layer Seek Slider */}
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, slotDur)}
                      step={0.5}
                      value={Math.min(slotPos, Math.max(1, slotDur))}
                      onChange={(e) =>
                        onSeekSlot(slot.slotId, Number(e.target.value))
                      }
                      aria-label={`Seek ${track.title}`}
                      className="w-full h-1 accent-[var(--accent)] cursor-pointer"
                    />

                    {/* Per-Layer Fader, Mute, Solo, Loop, Speed */}
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSlot(slot.slotId, {
                              muted: !slot.muted,
                            })
                          }
                          title={slot.muted ? "Unmute layer" : "Mute layer"}
                          className={`p-1 rounded border cursor-pointer ${
                            slot.muted
                              ? "border-[var(--danger)] text-[var(--danger)]"
                              : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {slot.muted ? (
                            <VolumeX className="w-3 h-3" />
                          ) : (
                            <Volume2 className="w-3 h-3" />
                          )}
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={slot.volume}
                          onChange={(e) =>
                            onUpdateSlot(slot.slotId, {
                              volume: Number(e.target.value),
                              muted: false,
                            })
                          }
                          aria-label={`Volume for ${track.title}`}
                          className="w-full max-w-[110px] accent-[var(--accent)] cursor-pointer"
                        />
                        <span className="font-mono tabular-nums text-[10px] text-[var(--text-muted)] w-7 shrink-0">
                          {slot.volume}%
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSlot(slot.slotId, {
                              solo: !slot.solo,
                            })
                          }
                          title="Solo this layer"
                          className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold cursor-pointer ${
                            slot.solo
                              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                              : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                          }`}
                        >
                          S
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSlot(slot.slotId, {
                              loop: !slot.loop,
                            })
                          }
                          title="Loop this layer"
                          className={`p-1 rounded border cursor-pointer ${
                            slot.loop
                              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                              : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                          }`}
                        >
                          <Repeat1 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextRate =
                              SPEED_OPTIONS[
                                (SPEED_OPTIONS.indexOf(slot.playbackRate) + 1) %
                                  SPEED_OPTIONS.length
                              ];
                            onUpdateSlot(slot.slotId, {
                              playbackRate: nextRate,
                            });
                          }}
                          title="Cycle layer playback speed"
                          className="px-1.5 py-0.5 rounded border border-[var(--border-subtle)] font-mono tabular-nums text-[10px] text-[var(--text-secondary)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          {slot.playbackRate}x
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
