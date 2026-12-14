import {
  Infinity as InfinityIcon,
  Pause,
  Play,
  Repeat,
  Volume2,
  VolumeX,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";

export interface TrackMixControlState {
  volume: number;
  muted: boolean;
  loop: boolean;
  loopCount?: number | null;
  playbackRate: number;
  isPlaying: boolean;
}

interface AudioSoundboardControlsProps {
  trackTitle: string;
  control: TrackMixControlState;
  isMissing?: boolean;
  variant?: "card" | "table" | "mobile";
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onChangeVolume: (volume: number) => void;
  onToggleLoop: () => void;
}

export const AudioSoundboardControls: React.FC<AudioSoundboardControlsProps> = ({
  trackTitle,
  control,
  isMissing = false,
  variant = "card",
  onTogglePlay,
  onToggleMute,
  onChangeVolume,
  onToggleLoop,
}) => {
  const volumeTrackRef = useRef<HTMLDivElement | null>(null);
  const activeVolumePointerIdRef = useRef<number | null>(null);
  const pendingVolumeTouchRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
  } | null>(null);
  const volumeToastTimerRef = useRef<number | null>(null);
  const [isAdjustingVolume, setIsAdjustingVolume] = useState(false);

  useEffect(() => {
    return () => {
      if (volumeToastTimerRef.current !== null) {
        window.clearTimeout(volumeToastTimerRef.current);
      }
    };
  }, []);

  const displayedVolume = control.muted ? 0 : control.volume;
  const effectiveMuted = control.muted || control.volume === 0;

  const computeVolumeFromClientX = (clientX: number): number => {
    const el = volumeTrackRef.current;
    if (!el) return control.volume;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return control.volume;
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(frac * 100);
  };

  const flashVolumeTooltip = () => {
    setIsAdjustingVolume(true);
    if (volumeToastTimerRef.current !== null) {
      window.clearTimeout(volumeToastTimerRef.current);
    }
    volumeToastTimerRef.current = window.setTimeout(() => {
      volumeToastTimerRef.current = null;
      if (activeVolumePointerIdRef.current === null) {
        setIsAdjustingVolume(false);
      }
    }, 850);
  };

  const isMobile = variant === "mobile";
  const isTable = variant === "table";

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className={`flex items-center ${
        isMobile ? "gap-2 w-full" : isTable ? "gap-1.5 w-[200px]" : "gap-1 w-full"
      }`}
    >
      {/* Play / Pause Track in Multi Mixer */}
      <button
        type="button"
        disabled={isMissing}
        onClick={(e) => {
          e.stopPropagation();
          onTogglePlay();
        }}
        title={
          isMissing
            ? "Missing audio file"
            : control.isPlaying
              ? `Pause ${trackTitle}`
              : `Play ${trackTitle}`
        }
        aria-label={
          control.isPlaying ? `Pause ${trackTitle}` : `Play ${trackTitle}`
        }
        aria-pressed={control.isPlaying}
        className={`${
          isMobile
            ? "h-9 w-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]"
            : "h-7 w-7 rounded-md hover:bg-[var(--bg-surface-hover)]"
        } flex items-center justify-center shrink-0 transition-colors cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 disabled:cursor-not-allowed`}
      >
        {control.isPlaying ? (
          <Pause className="w-3.5 h-3.5 fill-current" />
        ) : (
          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
        )}
      </button>

      {/* Mute / Unmute */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleMute();
        }}
        title={effectiveMuted ? `Unmute ${trackTitle}` : `Mute ${trackTitle}`}
        aria-label={
          effectiveMuted ? `Unmute ${trackTitle}` : `Mute ${trackTitle}`
        }
        aria-pressed={effectiveMuted}
        className={`${
          isMobile
            ? "h-9 w-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]"
            : "h-7 w-7 rounded-md hover:bg-[var(--bg-surface-hover)]"
        } flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
          effectiveMuted
            ? "text-[var(--danger)]"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        }`}
      >
        {effectiveMuted ? (
          <VolumeX className="w-3.5 h-3.5" />
        ) : (
          <Volume2 className="w-3.5 h-3.5" />
        )}
      </button>

      {/* Inline StreamSlotCard-style Touch Volume Slider */}
      <div
        ref={volumeTrackRef}
        role="slider"
        tabIndex={0}
        aria-label={`Volume for ${trackTitle}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={displayedVolume}
        onPointerDown={(e) => {
          if (volumeToastTimerRef.current !== null) {
            window.clearTimeout(volumeToastTimerRef.current);
            volumeToastTimerRef.current = null;
          }
          if (e.pointerType === "mouse") {
            e.stopPropagation();
            activeVolumePointerIdRef.current = e.pointerId;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            setIsAdjustingVolume(true);
            onChangeVolume(computeVolumeFromClientX(e.clientX));
          } else {
            pendingVolumeTouchRef.current = {
              pointerId: e.pointerId,
              startX: e.clientX,
              startY: e.clientY,
            };
          }
        }}
        onPointerMove={(e) => {
          if (activeVolumePointerIdRef.current === e.pointerId) {
            e.stopPropagation();
            onChangeVolume(computeVolumeFromClientX(e.clientX));
            return;
          }
          const pending = pendingVolumeTouchRef.current;
          if (pending && pending.pointerId === e.pointerId) {
            const dx = Math.abs(e.clientX - pending.startX);
            const dy = Math.abs(e.clientY - pending.startY);
            if (dy > 6 && dy > dx) {
              pendingVolumeTouchRef.current = null;
              return;
            }
            if (dx >= 6 && dx >= dy) {
              e.stopPropagation();
              pendingVolumeTouchRef.current = null;
              activeVolumePointerIdRef.current = e.pointerId;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              setIsAdjustingVolume(true);
              onChangeVolume(computeVolumeFromClientX(e.clientX));
            }
          }
        }}
        onPointerUp={(e) => {
          if (activeVolumePointerIdRef.current === e.pointerId) {
            e.stopPropagation();
            onChangeVolume(computeVolumeFromClientX(e.clientX));
            activeVolumePointerIdRef.current = null;
            pendingVolumeTouchRef.current = null;
            setIsAdjustingVolume(false);
            return;
          }
          const pending = pendingVolumeTouchRef.current;
          if (pending && pending.pointerId === e.pointerId) {
            const moved = Math.hypot(
              e.clientX - pending.startX,
              e.clientY - pending.startY,
            );
            pendingVolumeTouchRef.current = null;
            if (moved < 6) {
              e.stopPropagation();
              onChangeVolume(computeVolumeFromClientX(e.clientX));
              flashVolumeTooltip();
            }
          }
        }}
        onPointerCancel={(e) => {
          if (activeVolumePointerIdRef.current === e.pointerId) {
            activeVolumePointerIdRef.current = null;
            setIsAdjustingVolume(false);
          }
          if (pendingVolumeTouchRef.current?.pointerId === e.pointerId) {
            pendingVolumeTouchRef.current = null;
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
            e.preventDefault();
            flashVolumeTooltip();
            onChangeVolume(Math.max(0, displayedVolume - 5));
          } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
            e.preventDefault();
            flashVolumeTooltip();
            onChangeVolume(Math.min(100, displayedVolume + 5));
          }
        }}
        className={`relative flex-1 min-w-[48px] ${
          isMobile ? "h-8" : "h-6"
        } flex items-center touch-pan-y select-none cursor-pointer group/vol`}
      >
        {/* Numeric volume % tooltip shown strictly while adjusting */}
        {isAdjustingVolume && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-7 -translate-x-1/2 px-1.5 py-0.5 rounded-md border text-[10px] font-mono tabular-nums whitespace-nowrap z-30"
            style={{
              left: `${Math.min(90, Math.max(10, displayedVolume))}%`,
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {displayedVolume}%
          </div>
        )}

        {/* Track */}
        <div
          className={`relative w-full ${
            isMobile ? "h-1.5" : "h-1 group-hover/vol:h-1.5"
          } rounded-full overflow-hidden transition-[height]`}
          style={{ backgroundColor: "var(--border-strong)" }}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${displayedVolume}%`,
              backgroundColor: effectiveMuted
                ? "var(--text-muted)"
                : "var(--accent)",
            }}
          />
        </div>

        {/* Thumb */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full transition-transform ${
            isMobile
              ? isAdjustingVolume
                ? "w-4 h-4 scale-110 shadow-sm"
                : "w-3.5 h-3.5 shadow-xs"
              : isAdjustingVolume
                ? "w-3 h-3 scale-110"
                : "w-2.5 h-2.5 group-hover/vol:scale-110"
          }`}
          style={{
            left: `${displayedVolume}%`,
            backgroundColor: effectiveMuted
              ? "var(--text-muted)"
              : "var(--accent)",
          }}
        />
      </div>

      {/* Mobile % readout for instant console feel */}
      {isMobile && (
        <span
          className="w-9 text-right text-[11px] font-mono tabular-nums shrink-0"
          style={{
            color: effectiveMuted
              ? "var(--text-muted)"
              : "var(--text-secondary)",
          }}
        >
          {displayedVolume}%
        </span>
      )}

      {/* Loop Toggle (Infinite, N×, or Play Once) */}
      {(() => {
        const isInfinite = control.loop && control.loopCount == null;
        const displayCount =
          !control.loop || control.loopCount === 1
            ? 1
            : control.loopCount ?? null;
        return (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLoop();
            }}
            title={
              isInfinite
                ? "Infinite loop on (click for play once)"
                : displayCount === 1
                  ? "Play once (click to loop infinitely)"
                  : `Loop ${displayCount} times (click to toggle)`
            }
            aria-label={
              isInfinite
                ? `Looping ${trackTitle} continuously`
                : displayCount === 1
                  ? `Play ${trackTitle} once`
                  : `Loop ${trackTitle} ${displayCount} times`
            }
            aria-pressed={control.loop}
            className={`${
              isMobile
                ? "h-9 px-2.5 rounded-lg text-[11px] gap-1"
                : "h-6.5 px-1.5 rounded-md text-[10px] gap-1"
            } border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-hover)] font-medium inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)]`}
          >
            {isInfinite ? (
              <InfinityIcon className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <>
                <Repeat className="w-3 h-3 shrink-0" />
                <span className="font-mono tabular-nums">{displayCount}×</span>
              </>
            )}
          </button>
        );
      })()}
    </div>
  );
};
