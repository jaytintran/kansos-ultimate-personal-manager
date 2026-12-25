import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronRight,
  CloudDownload,
  Copy,
  ExternalLink,
  FastForward,
  FolderOpen,
  Headphones,
  Infinity as InfinityIcon,
  Layers,
  Link2,
  Pause,
  Pencil,
  Play,
  Repeat,
  RotateCcw,
  Save,
  SkipBack,
  SkipForward,
  Star,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { StackSlot, StreamItem } from "../../types";
import { isAudioStreamItem } from "../../utils/streamerAudio";
import { getYouTubeWatchUrl } from "../../utils/youtube";

interface StreamCardContextMenuProps {
  x: number;
  y: number;
  slot: StackSlot;
  stream: StreamItem;
  isPlaying: boolean;
  effectiveMuted: boolean;
  canSolo: boolean;
  isAlreadySoloed: boolean;
  completedLoops: number;
  loopTargetReached: boolean;
  onClose: () => void;
  onTogglePlayPause: () => void;
  onToggleMute: () => void;
  onSoloToggle: () => void;
  onRestartFromStart: () => void;
  onResetLoops: () => void;
  onSetLoopInfinite: () => void;
  onSetLoopCount: (count: number) => void;
  onSetPlaybackRate: (rate: number) => void;
  onEditDetails: () => void;
  onToggleFavorite: () => void;
  onCopyUrl: () => void;
  onRemoveFromTab: () => void;
  isAudioMissing?: boolean;
  canPullCloudAudio?: boolean;
  onPullAudio?: () => void;
  onRelinkAudio?: () => void;
  onOpenInAudio?: () => void;
  isQueue?: boolean;
  queueIndex?: number;
  queueCount?: number;
  queueLabel?: string;
  onOpenQueueDrawer?: () => void;
  onQueuePrev?: () => void;
  onQueueNext?: () => void;
  onSaveQueueAsPlaylist?: () => void;
  onUnwrapQueue?: () => void;
  onConvertToQueue?: () => void;
}

const LOOP_PRESETS = [3, 5, 10] as const;
const SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export const StreamCardContextMenu: React.FC<StreamCardContextMenuProps> = ({
  x,
  y,
  slot,
  stream,
  isPlaying,
  effectiveMuted,
  canSolo,
  isAlreadySoloed,
  completedLoops,
  loopTargetReached,
  onClose,
  onTogglePlayPause,
  onToggleMute,
  onSoloToggle,
  onRestartFromStart,
  onResetLoops,
  onSetLoopInfinite,
  onSetLoopCount,
  onSetPlaybackRate,
  onEditDetails,
  onToggleFavorite,
  onCopyUrl,
  onRemoveFromTab,
  isAudioMissing = false,
  canPullCloudAudio = false,
  onPullAudio,
  onRelinkAudio,
  onOpenInAudio,
  isQueue = false,
  queueIndex = 0,
  queueCount = 0,
  queueLabel,
  onOpenQueueDrawer,
  onQueuePrev,
  onQueueNext,
  onSaveQueueAsPlaylist,
  onUnwrapQueue,
  onConvertToQueue,
}) => {
  const isAudioStream = isAudioStreamItem(stream);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const submenuRef = useRef<HTMLDivElement | null>(null);
  const speedSubmenuRef = useRef<HTMLDivElement | null>(null);
  const loopRowRef = useRef<HTMLButtonElement | null>(null);
  const speedRowRef = useRef<HTMLButtonElement | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);

  const [loopSubmenuOpen, setLoopSubmenuOpen] = useState(false);
  const [speedSubmenuOpen, setSpeedSubmenuOpen] = useState(false);

  const displayTitle = stream.customLabel || stream.title;
  const watchUrl = getYouTubeWatchUrl(stream);
  const isInfinite = slot.loopMode === "infinite";
  const playbackRate = slot.playbackRate ?? 1;

  // Clamp main menu within viewport
  const menuWidth = 238;
  const approxMenuHeight = 428;
  const safeX =
    typeof window !== "undefined"
      ? Math.min(Math.max(8, x), Math.max(8, window.innerWidth - menuWidth - 8))
      : x;
  const safeY =
    typeof window !== "undefined"
      ? Math.min(
          Math.max(8, y),
          Math.max(8, window.innerHeight - approxMenuHeight - 8),
        )
      : y;

  // Compute submenu position dynamically relative to trigger row
  const submenuWidth = 164;
  const getSubmenuPos = (
    rowEl: HTMLButtonElement | null,
    approxHeight: number,
  ) => {
    const rowRect = rowEl?.getBoundingClientRect();
    const menuRect = menuRef.current?.getBoundingClientRect();
    if (!rowRect || !menuRect || typeof window === "undefined") {
      return { left: safeX + menuWidth + 4, top: safeY + 140 };
    }
    const openLeft = menuRect.right + submenuWidth + 12 > window.innerWidth;
    const left = openLeft
      ? Math.max(8, menuRect.left - submenuWidth - 4)
      : Math.min(window.innerWidth - submenuWidth - 8, menuRect.right + 4);
    const top = Math.min(
      Math.max(8, rowRect.top - 4),
      Math.max(8, window.innerHeight - approxHeight - 8),
    );
    return { left, top };
  };

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        menuRef.current?.contains(target) ||
        submenuRef.current?.contains(target) ||
        speedSubmenuRef.current?.contains(target)
      ) {
        return;
      }
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    const handleScrollOrResize = (e: Event) => {
      if (
        e.type === "scroll" &&
        e.target instanceof Node &&
        (menuRef.current?.contains(e.target) ||
          submenuRef.current?.contains(e.target) ||
          speedSubmenuRef.current?.contains(e.target))
      ) {
        return;
      }
      onClose();
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
      if (hoverCloseTimerRef.current !== null) {
        window.clearTimeout(hoverCloseTimerRef.current);
      }
    };
  }, [onClose]);

  const cancelHoverClose = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  const scheduleHoverClose = () => {
    cancelHoverClose();
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setLoopSubmenuOpen(false);
      setSpeedSubmenuOpen(false);
      hoverCloseTimerRef.current = null;
    }, 120);
  };

  const itemCls =
    "w-full h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-2 text-left transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]";

  const submenuPos = loopSubmenuOpen
    ? getSubmenuPos(loopRowRef.current, 168)
    : null;
  const speedSubmenuPos = speedSubmenuOpen
    ? getSubmenuPos(speedRowRef.current, 210)
    : null;

  if (typeof document === "undefined") return null;

  return createPortal(
    <>
      <div
        ref={menuRef}
        role="menu"
        aria-label={`Actions for ${displayTitle}`}
        onContextMenu={(e) => e.preventDefault()}
        className="fixed z-[80] rounded-xl border p-1.5 space-y-0.5 select-none"
        style={{
          width: menuWidth,
          left: safeX,
          top: safeY,
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Header */}
        <div
          className="px-2.5 py-1.5 border-b mb-1"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="text-xs font-semibold truncate"
            style={{ color: "var(--text-primary)" }}
            title={displayTitle}
          >
            {displayTitle}
          </div>
          <div
            className="text-[10px] truncate font-mono tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            {stream.channel || "YouTube"} ·{" "}
            {isInfinite ? `${completedLoops}/∞` : `${completedLoops}/${slot.loopCount}`}
          </div>
        </div>

        {/* Play / Pause */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onTogglePlayPause();
            onClose();
          }}
          className={itemCls}
          style={{ color: "var(--text-primary)" }}
        >
          {isPlaying ? (
            <Pause
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
          ) : (
            <Play
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
          )}
          <span>{isPlaying ? "Pause Stream" : "Play Stream"}</span>
        </button>

        {/* Mute / Unmute */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onToggleMute();
            onClose();
          }}
          className={itemCls}
          style={{ color: "var(--text-primary)" }}
        >
          {effectiveMuted ? (
            <Volume2
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-secondary)" }}
            />
          ) : (
            <VolumeX
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-secondary)" }}
            />
          )}
          <span>{effectiveMuted ? "Unmute Card" : "Mute Card"}</span>
        </button>

        {/* Solo Card */}
        <button
          type="button"
          role="menuitem"
          disabled={!canSolo}
          onClick={() => {
            onSoloToggle();
            onClose();
          }}
          className={`${itemCls} disabled:opacity-40 disabled:cursor-not-allowed`}
          style={{
            color: isAlreadySoloed ? "var(--accent)" : "var(--text-primary)",
            backgroundColor: isAlreadySoloed ? "var(--accent-soft)" : undefined,
          }}
        >
          <Headphones
            className="w-3.5 h-3.5 shrink-0"
            style={{
              color: isAlreadySoloed ? "var(--accent)" : "var(--text-secondary)",
            }}
          />
          <span>
            {isAlreadySoloed ? "Unmute Other Cards" : "Solo Card"}
          </span>
        </button>

        {/* Restart from 0:00 */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onRestartFromStart();
            onClose();
          }}
          className={itemCls}
          style={{ color: "var(--text-primary)" }}
        >
          <RotateCcw
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: "var(--text-secondary)" }}
          />
          <span>Restart from 0:00</span>
        </button>

        {/* Reset Loops */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onResetLoops();
            onClose();
          }}
          className={itemCls}
          style={{
            color: loopTargetReached ? "var(--accent)" : "var(--text-primary)",
          }}
        >
          <Repeat
            className="w-3.5 h-3.5 shrink-0"
            style={{
              color: loopTargetReached
                ? "var(--accent)"
                : "var(--text-secondary)",
            }}
          />
          <span>{loopTargetReached ? "Reset Loops & Replay" : "Reset Loops"}</span>
        </button>

        {/* Loop Mode Submenu Trigger */}
        <button
          ref={loopRowRef}
          type="button"
          role="menuitem"
          aria-haspopup="menu"
          aria-expanded={loopSubmenuOpen}
          onMouseEnter={() => {
            cancelHoverClose();
            setSpeedSubmenuOpen(false);
            setLoopSubmenuOpen(true);
          }}
          onMouseLeave={scheduleHoverClose}
          onClick={() => {
            setSpeedSubmenuOpen(false);
            setLoopSubmenuOpen((prev) => !prev);
          }}
          className={itemCls}
          style={{
            color: "var(--text-primary)",
            backgroundColor: loopSubmenuOpen
              ? "var(--bg-surface-hover)"
              : undefined,
          }}
        >
          {isInfinite ? (
            <InfinityIcon
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-secondary)" }}
            />
          ) : (
            <Repeat
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
          )}
          <span className="flex-1">Loop Mode</span>
          <span
            className="text-[10px] font-mono tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            {isInfinite ? "∞" : `${slot.loopCount}×`}
          </span>
          <ChevronRight
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
        </button>

        {/* Playback Speed Submenu Trigger */}
        <button
          ref={speedRowRef}
          type="button"
          role="menuitem"
          aria-haspopup="menu"
          aria-expanded={speedSubmenuOpen}
          onMouseEnter={() => {
            cancelHoverClose();
            setLoopSubmenuOpen(false);
            setSpeedSubmenuOpen(true);
          }}
          onMouseLeave={scheduleHoverClose}
          onClick={() => {
            setLoopSubmenuOpen(false);
            setSpeedSubmenuOpen((prev) => !prev);
          }}
          className={itemCls}
          style={{
            color: "var(--text-primary)",
            backgroundColor: speedSubmenuOpen
              ? "var(--bg-surface-hover)"
              : undefined,
          }}
        >
          <FastForward
            className="w-3.5 h-3.5 shrink-0"
            style={{
              color:
                playbackRate !== 1
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          />
          <span className="flex-1">Playback Speed</span>
          <span
            className="text-[10px] font-mono tabular-nums"
            style={{
              color:
                playbackRate !== 1 ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            {playbackRate}×
          </span>
          <ChevronRight
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
        </button>

        <div
          className="my-1 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        />

        {/* Queue Folder Actions */}
        {isQueue ? (
          <>
            {onOpenQueueDrawer && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  onOpenQueueDrawer();
                }}
                className={itemCls}
                style={{ color: "var(--accent)" }}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span className="flex-1 truncate">
                  Open Queue ({queueIndex + 1}/{queueCount})
                </span>
              </button>
            )}
            {(onQueuePrev || onQueueNext) && queueCount > 1 && (
              <div className="flex items-center gap-1 px-1">
                {onQueuePrev && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onQueuePrev();
                      onClose();
                    }}
                    className="flex-1 h-7 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <SkipBack className="w-3 h-3" />
                    <span>Prev</span>
                  </button>
                )}
                {onQueueNext && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onQueueNext();
                      onClose();
                    }}
                    className="flex-1 h-7 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <SkipForward className="w-3 h-3" />
                    <span>Next</span>
                  </button>
                )}
              </div>
            )}
            {onSaveQueueAsPlaylist && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  onSaveQueueAsPlaylist();
                }}
                className={itemCls}
                style={{ color: "var(--text-primary)" }}
              >
                <Save
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                />
                <span>
                  Save {queueLabel ? `"${queueLabel}"` : "Queue"} as Playlist…
                </span>
              </button>
            )}
            {onUnwrapQueue && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onUnwrapQueue();
                  onClose();
                }}
                className={itemCls}
                style={{ color: "var(--text-primary)" }}
              >
                <FolderOpen
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                />
                <span>Unwrap Queue Folder</span>
              </button>
            )}
            <div
              className="my-1 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            />
          </>
        ) : (
          onConvertToQueue && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onConvertToQueue();
                  onClose();
                }}
                className={itemCls}
                style={{ color: "var(--text-primary)" }}
              >
                <Layers
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
                <span>Make Queue Folder</span>
              </button>
              <div
                className="my-1 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              />
            </>
          )
        )}

        {/* Edit Stream Details */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onEditDetails();
          }}
          className={itemCls}
          style={{ color: "var(--text-primary)" }}
        >
          <Pencil
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <span>Edit Stream Details…</span>
        </button>

        {/* Favorite Toggle */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onToggleFavorite();
            onClose();
          }}
          className={itemCls}
          style={{ color: "var(--text-primary)" }}
        >
          <Star
            className={`w-3.5 h-3.5 shrink-0 ${
              stream.favorite ? "fill-amber-400 text-amber-400" : ""
            }`}
            style={{
              color: stream.favorite ? undefined : "var(--text-secondary)",
            }}
          />
          <span>{stream.favorite ? "Remove Favorite" : "Mark as Favorite"}</span>
        </button>

        {isAudioStream ? (
          <>
            {isAudioMissing && onPullAudio && (
              <button
                type="button"
                role="menuitem"
                disabled={!canPullCloudAudio}
                onClick={() => {
                  onPullAudio();
                  onClose();
                }}
                className={`${itemCls} disabled:opacity-45 disabled:cursor-not-allowed`}
                style={{ color: "var(--accent)" }}
              >
                <CloudDownload className="w-3.5 h-3.5 shrink-0" />
                <span>Pull Audio from R2</span>
              </button>
            )}
            {isAudioMissing && onRelinkAudio && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onRelinkAudio();
                  onClose();
                }}
                className={itemCls}
                style={{ color: "var(--text-primary)" }}
              >
                <Link2
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                />
                <span>Relink Audio File…</span>
              </button>
            )}
            {onOpenInAudio && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenInAudio();
                  onClose();
                }}
                className={itemCls}
                style={{ color: "var(--text-primary)" }}
              >
                <Headphones
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                />
                <span>Open in Audio Studio</span>
              </button>
            )}
          </>
        ) : (
          <>
            {/* Copy URL */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCopyUrl();
                onClose();
              }}
              className={itemCls}
              style={{ color: "var(--text-primary)" }}
            >
              <Copy
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--text-secondary)" }}
              />
              <span>Copy YouTube URL</span>
            </button>

            {/* Open external */}
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              role="menuitem"
              onClick={onClose}
              className={itemCls}
              style={{ color: "var(--text-primary)" }}
            >
              <ExternalLink
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--text-secondary)" }}
              />
              <span>Open on YouTube</span>
            </a>
          </>
        )}

        <div
          className="my-1 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        />

        {/* Remove from Tab */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onRemoveFromTab();
            onClose();
          }}
          className={itemCls}
          style={{ color: "var(--danger)" }}
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" />
          <span>Remove from Tab</span>
        </button>
      </div>

      {/* Loop Submenu Flyout */}
      {loopSubmenuOpen && submenuPos && (
        <div
          ref={submenuRef}
          role="menu"
          aria-label="Quick loop presets"
          onMouseEnter={cancelHoverClose}
          onMouseLeave={scheduleHoverClose}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed z-[81] rounded-xl border p-1.5 space-y-0.5 select-none"
          style={{
            width: submenuWidth,
            left: submenuPos.left,
            top: submenuPos.top,
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <button
            type="button"
            role="menuitemradio"
            aria-checked={isInfinite}
            onClick={() => {
              onSetLoopInfinite();
              onClose();
            }}
            className={itemCls}
            style={{
              backgroundColor: isInfinite ? "var(--accent-soft)" : undefined,
              color: isInfinite ? "var(--accent)" : "var(--text-primary)",
            }}
          >
            <InfinityIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="flex-1">Infinite</span>
            {isInfinite && <Check className="w-3.5 h-3.5 shrink-0" />}
          </button>

          <div
            className="my-1 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />

          {LOOP_PRESETS.map((preset) => {
            const active = !isInfinite && slot.loopCount === preset;
            return (
              <button
                key={preset}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  onSetLoopCount(preset);
                  onClose();
                }}
                className={itemCls}
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : undefined,
                  color: active ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                <Repeat className="w-3.5 h-3.5 shrink-0" />
                <span className="flex-1 font-mono tabular-nums">{preset}×</span>
                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}

      {/* Playback Speed Submenu Flyout */}
      {speedSubmenuOpen && speedSubmenuPos && (
        <div
          ref={speedSubmenuRef}
          role="menu"
          aria-label="Playback speed presets"
          onMouseEnter={cancelHoverClose}
          onMouseLeave={scheduleHoverClose}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed z-[81] rounded-xl border p-1.5 space-y-0.5 select-none"
          style={{
            width: submenuWidth,
            left: speedSubmenuPos.left,
            top: speedSubmenuPos.top,
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          {SPEED_PRESETS.map((rate) => {
            const active = playbackRate === rate;
            return (
              <button
                key={rate}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  onSetPlaybackRate(rate);
                  onClose();
                }}
                className={itemCls}
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : undefined,
                  color: active ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                <FastForward className="w-3.5 h-3.5 shrink-0" />
                <span className="flex-1 font-mono tabular-nums">
                  {rate === 1 ? "1× (Normal)" : `${rate}×`}
                </span>
                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </>,
    document.body,
  );
};
