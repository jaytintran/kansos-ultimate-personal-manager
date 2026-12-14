import {
  AudioLines,
  BookmarkPlus,
  Check,
  ChevronDown,
  Clock,
  Infinity as InfinityIcon,
  Pause,
  Repeat,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { AUDIO_EQ_PRESETS } from "../../lib/audioFormatters";
import type { AudioEqPreset } from "../../types/audio";

interface AudioMixerMasterBarProps {
  isPlaying: boolean;
  hasAnyActiveAudio: boolean;
  playingMixCount: number;
  masterVolume: number;
  viewMuted: boolean;
  globalLoopCount: number | null;
  eqPreset: AudioEqPreset;
  sleepRemainingSeconds: number | null;
  onPauseAll: () => void;
  onStopAll: () => void;
  onSaveCurrentPlayingMix: (name: string) => void;
  onToggleViewMute: () => void;
  onChangeMasterVolume: (volume: number) => void;
  onChangeGlobalLoop: (loopCount: number | null) => void;
  onSetEqPreset: (preset: AudioEqPreset) => void;
  onStartSleepTimer: (minutes: number) => void;
  onCancelSleepTimer: () => void;
}

const SLEEP_PRESETS = [15, 30, 45, 60, 90];
const LOOP_PRESETS: Array<{ value: number | null; label: string }> = [
  { value: null, label: "∞" },
  { value: 1, label: "1×" },
  { value: 2, label: "2×" },
  { value: 3, label: "3×" },
  { value: 5, label: "5×" },
  { value: 10, label: "10×" },
];

function formatCountdown(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const AudioMixerMasterBar: React.FC<AudioMixerMasterBarProps> = ({
  isPlaying,
  hasAnyActiveAudio,
  playingMixCount,
  masterVolume,
  viewMuted,
  globalLoopCount,
  eqPreset,
  sleepRemainingSeconds,
  onPauseAll,
  onStopAll,
  onSaveCurrentPlayingMix,
  onToggleViewMute,
  onChangeMasterVolume,
  onChangeGlobalLoop,
  onSetEqPreset,
  onStartSleepTimer,
  onCancelSleepTimer,
}) => {
  const [saveOpen, setSaveOpen] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [loopOpen, setLoopOpen] = useState(false);
  const [customLoopInput, setCustomLoopInput] = useState(
    globalLoopCount && globalLoopCount >= 1 ? String(globalLoopCount) : "3",
  );
  const [eqSleepOpen, setEqSleepOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [customSleepMins, setCustomSleepMins] = useState("25");

  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (globalLoopCount && globalLoopCount >= 1) {
      setCustomLoopInput(String(globalLoopCount));
    }
  }, [globalLoopCount]);

  useEffect(() => {
    if (!saveOpen && !loopOpen && !eqSleepOpen) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setSaveOpen(false);
        setLoopOpen(false);
        setEqSleepOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSaveOpen(false);
        setLoopOpen(false);
        setEqSleepOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [saveOpen, loopOpen, eqSleepOpen]);

  const effectiveMuted = viewMuted || masterVolume === 0;
  const eqOrSleepActive =
    eqPreset !== "flat" || sleepRemainingSeconds !== null;

  const submitCustomLoop = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.floor(Number(customLoopInput));
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const clamped = Math.min(999, parsed);
    onChangeGlobalLoop(clamped);
    setLoopOpen(false);
  };

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label="Mixer master controls"
      className="pt-2 lg:pt-2.5 border-t border-[var(--border-subtle)]/75 select-none"
    >
      {/* Single Compact Bar Row */}
      <div className="flex items-center justify-between gap-1.5 md:gap-2">
        {/* Left: Transport Controls (Pause All, Stop, Save Playing) */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!isPlaying}
            onClick={onPauseAll}
            title="Pause all playing tracks"
            aria-label="Pause All"
            className="h-8 px-2 sm:px-2.5 rounded-lg md:rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 md:bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Pause className="w-3.5 h-3.5 fill-current shrink-0" />
            <span className="hidden sm:inline">Pause All</span>
            <span className="sm:hidden">Pause</span>
          </button>

          <button
            type="button"
            disabled={!hasAnyActiveAudio}
            onClick={onStopAll}
            title="Stop all playing tracks and clear active mix"
            aria-label="Stop all"
            className="h-8 px-2 sm:px-2.5 rounded-lg md:rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 md:bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-rose-500 hover:border-rose-500/40 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Square className="w-3 h-3 fill-current shrink-0" />
            <span>Stop</span>
          </button>

          <div className="relative">
            <button
              type="button"
              disabled={playingMixCount === 0}
              onClick={() => {
                setLoopOpen(false);
                setEqSleepOpen(false);
                setMobileDrawerOpen(false);
                setSaveOpen((v) => !v);
              }}
              title="Save Current Playing Items as Mix Preset"
              aria-label="Save Current Playing Items"
              aria-expanded={saveOpen}
              className={`h-8 w-8 sm:w-auto sm:px-2.5 rounded-lg md:rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-35 disabled:cursor-not-allowed ${
                saveOpen
                  ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 md:bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]"
              }`}
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span className="hidden sm:inline">Save Playing</span>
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
                className="absolute -left-24 sm:left-0 top-full mt-2 w-[min(16rem,calc(100vw-2rem))] p-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl space-y-2.5 z-50"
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

        {/* Right Controls: Global Loop + Mobile Volume/EQ Drawer Toggle + Desktop EQ/Volume */}
        <div className="md:ml-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Global Infinite Loop / Loop Number Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setSaveOpen(false);
                setEqSleepOpen(false);
                setMobileDrawerOpen(false);
                setLoopOpen((v) => !v);
              }}
              aria-expanded={loopOpen}
              title="Global loop mode (syncs all tracks)"
              aria-label={
                globalLoopCount == null
                  ? "Global loop: Infinite"
                  : `Global loop: ${globalLoopCount} times`
              }
              className={`h-8 px-2 sm:px-2.5 rounded-lg md:rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                loopOpen || globalLoopCount !== null
                  ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 md:bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {globalLoopCount == null ? (
                <>
                  <InfinityIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden lg:inline">Loop</span>
                </>
              ) : (
                <>
                  <Repeat className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono tabular-nums">
                    {globalLoopCount}×
                  </span>
                </>
              )}
            </button>

            {loopOpen && (
              <div
                role="dialog"
                aria-label="Global loop settings"
                className="absolute -right-12 md:right-0 top-full mt-2 w-[min(15rem,calc(100vw-2rem))] p-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl space-y-2.5 z-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Global Loop Count
                  </span>
                  <span className="font-mono tabular-nums text-[10px] text-[var(--accent)]">
                    {globalLoopCount == null ? "Infinite" : `${globalLoopCount}×`}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {LOOP_PRESETS.map((opt) => {
                    const active = globalLoopCount === opt.value;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => {
                          onChangeGlobalLoop(opt.value);
                          setLoopOpen(false);
                        }}
                        className={`h-7 rounded-md border text-xs font-mono tabular-nums inline-flex items-center justify-center gap-1 cursor-pointer ${
                          active
                            ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)] font-semibold"
                            : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {opt.value === null ? (
                          <InfinityIcon className="w-3.5 h-3.5" />
                        ) : (
                          <span>{opt.label}</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <form
                  onSubmit={submitCustomLoop}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={customLoopInput}
                    onChange={(e) => setCustomLoopInput(e.target.value)}
                    aria-label="Custom loop count"
                    placeholder="Count..."
                    className="w-20 h-7 px-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-input)] text-xs font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    className="flex-1 h-7 rounded-md bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                    <span>Set Count</span>
                  </button>
                </form>

                <p className="text-[10px] text-[var(--text-muted)] leading-snug">
                  Syncs all track cards and newly started plays.
                </p>
              </div>
            )}
          </div>

          {/* Mobile: Expandable Volume, EQ & Sleep Drawer Toggle */}
          <button
            type="button"
            onClick={() => {
              setSaveOpen(false);
              setLoopOpen(false);
              setEqSleepOpen(false);
              setMobileDrawerOpen((v) => !v);
            }}
            aria-expanded={mobileDrawerOpen}
            aria-label="Master Volume, EQ, and Sleep Timer"
            title="Master Volume, EQ Presets & Sleep Timer"
            className={`md:hidden h-8 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              mobileDrawerOpen || eqOrSleepActive
                ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                : viewMuted
                  ? "border-rose-500/40 bg-rose-500/10 text-rose-500"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 text-[var(--text-primary)]"
            }`}
          >
            {effectiveMuted ? (
              <VolumeX className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="font-mono tabular-nums text-[11px]">
              {viewMuted ? 0 : masterVolume}%
            </span>
            {sleepRemainingSeconds !== null ? (
              <span className="font-mono tabular-nums text-[10px]">
                {formatCountdown(sleepRemainingSeconds)}
              </span>
            ) : (
              <AudioLines className="w-3.5 h-3.5 opacity-80 shrink-0" />
            )}
            <ChevronDown
              className={`w-3 h-3 opacity-75 transition-transform duration-150 shrink-0 ${
                mobileDrawerOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {/* Desktop: Compact EQ Presets & Sleep Timer Popover Button */}
          <div className="relative hidden md:block">
            <button
              type="button"
              onClick={() => {
                setSaveOpen(false);
                setLoopOpen(false);
                setEqSleepOpen((v) => !v);
              }}
              aria-expanded={eqSleepOpen}
              title="EQ Presets & Sleep Timer"
              aria-label="EQ Presets and Sleep Timer"
              className={`h-8 px-2 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                eqSleepOpen || eqOrSleepActive
                  ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <AudioLines className="w-3.5 h-3.5 shrink-0" />
              {sleepRemainingSeconds !== null && (
                <span className="font-mono tabular-nums text-[10px]">
                  {formatCountdown(sleepRemainingSeconds)}
                </span>
              )}
            </button>

            {eqSleepOpen && (
              <div
                role="dialog"
                aria-label="EQ Presets and Sleep Timer"
                className="absolute right-0 top-full mt-2 w-[min(320px,calc(100vw-2rem))] max-h-[70dvh] overflow-y-auto overscroll-contain rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl p-3.5 space-y-3.5 z-50"
              >
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    EQ &amp; Sleep Timer
                  </span>
                  <button
                    type="button"
                    onClick={() => setEqSleepOpen(false)}
                    aria-label="Close EQ and Sleep Timer"
                    className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* EQ Presets */}
                <div className="space-y-2 border-b border-[var(--border-subtle)] pb-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      EQ Preset
                    </span>
                    <span className="text-[11px] font-medium text-[var(--accent)]">
                      {AUDIO_EQ_PRESETS.find((p) => p.id === eqPreset)?.label ||
                        "Flat"}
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
                <div className="space-y-2">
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
                      Start Timer
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>

          {/* Desktop: Inline Global Master Volume & Mute */}
          <div className="hidden md:flex items-center gap-1.5 pl-1.5 border-l border-[var(--border-subtle)]/60">
            <button
              type="button"
              onClick={onToggleViewMute}
              title={viewMuted ? "Unmute Audio Studio" : "Mute Audio Studio"}
              aria-label={viewMuted ? "Unmute" : "Mute"}
              className={`h-8 w-8 inline-flex items-center justify-center rounded-md cursor-pointer shrink-0 ${
                viewMuted
                  ? "text-rose-500 bg-rose-500/10"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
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
              aria-label="Global Master Volume"
              className="w-20 lg:w-24 accent-[var(--accent)] cursor-pointer"
            />

            <span className="font-mono tabular-nums text-[10px] text-[var(--text-muted)] w-8 text-right shrink-0">
              {viewMuted ? 0 : masterVolume}%
            </span>
          </div>
        </div>
      </div>

      {/* Mobile Expandable Volume, EQ & Sleep Timer Drawer */}
      {mobileDrawerOpen && (
        <div
          role="region"
          aria-label="Master Volume, EQ, and Sleep Timer drawer"
          className="md:hidden mt-2 p-2.5 rounded-lg border border-[var(--border-subtle)]/80 bg-[var(--bg-canvas)]/75 space-y-3"
        >
          {/* Master Volume Slider */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleViewMute}
              title={viewMuted ? "Unmute Audio Studio" : "Mute Audio Studio"}
              aria-label={viewMuted ? "Unmute" : "Mute"}
              className={`h-8 w-8 inline-flex items-center justify-center rounded-md border cursor-pointer shrink-0 ${
                viewMuted
                  ? "border-rose-500/40 text-rose-500 bg-rose-500/10"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
              aria-label="Global Master Volume"
              className="flex-1 accent-[var(--accent)] cursor-pointer"
            />

            <span className="font-mono tabular-nums text-xs text-[var(--text-secondary)] w-9 text-right shrink-0">
              {viewMuted ? 0 : masterVolume}%
            </span>
          </div>

          {/* EQ Presets */}
          <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]/60">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                EQ Preset
              </span>
              <span className="text-[11px] font-medium text-[var(--accent)]">
                {AUDIO_EQ_PRESETS.find((p) => p.id === eqPreset)?.label ||
                  "Flat"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {AUDIO_EQ_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSetEqPreset(preset.id)}
                  className={`h-7 px-2 rounded-md border text-[11px] font-medium truncate cursor-pointer ${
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
          <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]/60">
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
                  className="h-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-mono tabular-nums text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] cursor-pointer"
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
                className="w-20 h-7 px-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono tabular-nums text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="flex-1 h-7 rounded-md bg-[var(--accent)] text-[var(--accent-contrast)] text-[11px] font-medium cursor-pointer"
              >
                Start Timer
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
