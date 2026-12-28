import React, { useEffect, useRef, useState } from "react";
import {
  BookmarkPlus,
  ChevronDown,
  Clock,
  Equal,
  Grid2x2,
  Headphones,
  LayoutGrid,
  Maximize2,
  Minimize2,
  MonitorPlay,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Table2,
  Trash2,
  Tv,
  Volume1,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import {
  StreamGridDensity,
  StreamItem,
  StreamLayoutMode,
  StreamMobileGridCols,
  StreamPlaylistFolder,
  StreamSizingMode,
  StreamViewMode,
} from "../../types";
import type {
  QueueCoverLimit,
  StreamSortMode,
} from "../../utils/streamerLocalLayout";
import {
  DEFAULT_QUEUE_COVER_LIMIT,
  MAX_MAX_MOUNTED_TABS_MOBILE,
  MIN_MAX_MOUNTED_TABS_MOBILE,
  QUEUE_COVER_LIMIT_OPTIONS,
} from "../../utils/streamerLocalLayout";
import { BottomSheet } from "../ui/BottomSheet";
import { ThumbnailCacheManager } from "./ThumbnailCacheManager";

interface StreamerTransportBarProps {
  stackedCount: number;
  hasActiveTab: boolean;
  isPlaylistTab: boolean;
  isPlaying: boolean;
  isAllPaused: boolean;
  allActiveMuted: boolean;
  masterVolume: number;
  sleepRemainingSeconds: number | null;
  viewMode: StreamViewMode;
  onChangeViewMode: (mode: StreamViewMode) => void;
  gridDensity?: StreamGridDensity;
  onChangeGridDensity?: (density: StreamGridDensity) => void;
  mobileGridCols?: StreamMobileGridCols;
  onChangeMobileGridCols?: (cols: StreamMobileGridCols) => void;
  playerMode: "clean" | "native";
  onChangePlayerMode: (mode: "clean" | "native") => void;
  layoutMode: StreamLayoutMode;
  onChangeLayoutMode: (mode: StreamLayoutMode) => void;
  sizingMode: StreamSizingMode;
  onChangeSizingMode: (mode: StreamSizingMode) => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onTogglePlayPauseAll: () => void;
  onToggleMuteAll: () => void;
  onSyncAll: () => void;
  onChangeMasterVolume: (vol: number) => void;
  onQuietLayer: () => void;
  onBalanceAll: () => void;
  onStartSleepTimer: (minutes: number) => void;
  onCancelSleepTimer: () => void;
  playlistFolders: StreamPlaylistFolder[];
  defaultFolderId?: string | null;
  onSaveStack: (name: string, folderId: string | null) => void;
  onClearStack: () => void;
  lowPowerActive?: boolean;
  autoLowPowerActive?: boolean;
  onToggleLowPower?: () => void;
  onAddStream?: () => void;
  sortMode?: StreamSortMode;
  onChangeSortMode?: (mode: StreamSortMode) => void;
  maxMountedTabsMobile?: number;
  onChangeMaxMountedTabsMobile?: (limit: number) => void;
  mountedTabCount?: number;
  queueCoverLimit?: QueueCoverLimit;
  onChangeQueueCoverLimit?: (limit: QueueCoverLimit) => void;
  streams?: StreamItem[];
}

const LAYOUT_PRESETS: { id: StreamLayoutMode; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "1", label: "1" },
  { id: "2", label: "2" },
  { id: "2x2", label: "2×2" },
  { id: "3x2", label: "3×2" },
  { id: "3x3", label: "3×3" },
  { id: "4x4", label: "4×4" },
  { id: "5x5", label: "5×5" },
  { id: "6x6", label: "6×6" },
  { id: "7x7", label: "7×7" },
  { id: "8x8", label: "8×8" },
];

const SLEEP_PRESETS = [15, 30, 45, 60, 90];

function buildFolderOptions(
  folders: StreamPlaylistFolder[],
): { id: string; label: string }[] {
  const byParent = new Map<string | null, StreamPlaylistFolder[]>();
  const idSet = new Set(folders.map((f) => f.id));
  for (const f of folders) {
    const parentKey = f.parentId && idSet.has(f.parentId) ? f.parentId : null;
    const arr = byParent.get(parentKey) ?? [];
    arr.push(f);
    byParent.set(parentKey, arr);
  }
  const result: { id: string; label: string }[] = [];
  const visited = new Set<string>();
  const visit = (parentId: string | null, depth: number) => {
    const children = [...(byParent.get(parentId) ?? [])].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const child of children) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      const indent = depth === 0 ? "" : `${"\u00A0\u00A0".repeat(depth)}└ `;
      result.push({ id: child.id, label: `${indent}${child.name}` });
      visit(child.id, depth + 1);
    }
  };
  visit(null, 0);
  return result;
}

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export const StreamerTransportBar: React.FC<StreamerTransportBarProps> = ({
  stackedCount,
  hasActiveTab,
  isPlaylistTab,
  isPlaying,
  isAllPaused,
  allActiveMuted,
  masterVolume,
  sleepRemainingSeconds,
  viewMode,
  onChangeViewMode,
  gridDensity = "comfortable",
  onChangeGridDensity,
  mobileGridCols = 1,
  onChangeMobileGridCols,
  playerMode,
  onChangePlayerMode,
  layoutMode,
  onChangeLayoutMode,
  sizingMode,
  onChangeSizingMode,
  sidebarOpen,
  onToggleSidebar,
  onTogglePlayPauseAll,
  onToggleMuteAll,
  onSyncAll,
  onChangeMasterVolume,
  onQuietLayer,
  onBalanceAll,
  onStartSleepTimer,
  onCancelSleepTimer,
  playlistFolders,
  defaultFolderId = null,
  onSaveStack,
  onClearStack,
  lowPowerActive = false,
  autoLowPowerActive = false,
  onToggleLowPower,
  onAddStream,
  sortMode = "custom",
  onChangeSortMode,
  maxMountedTabsMobile = 3,
  onChangeMaxMountedTabsMobile,
  mountedTabCount,
  queueCoverLimit = DEFAULT_QUEUE_COVER_LIMIT,
  onChangeQueueCoverLimit,
  streams = [],
}) => {
  const [openPopover, setOpenPopover] = useState<
    "display" | "layout" | "audio" | "view" | "sleep" | "save" | "clear" | "volume" | null
  >(null);
  const [controlsSheetOpen, setControlsSheetOpen] = useState(false);
  const [confirmClearMobile, setConfirmClearMobile] = useState(false);
  const [customSleepMins, setCustomSleepMins] = useState("25");
  const [presetName, setPresetName] = useState("");
  const [selectedFolderId, setSelectedFolderId] = useState<string>(
    defaultFolderId || "",
  );

  useEffect(() => {
    setSelectedFolderId(defaultFolderId || "");
  }, [defaultFolderId]);

  const folderOptions = React.useMemo(
    () => buildFolderOptions(playlistFolders),
    [playlistFolders],
  );

  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openPopover) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("touchstart", handlePointerDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("touchstart", handlePointerDown);
    };
  }, [openPopover]);

  useEffect(() => {
    if (!controlsSheetOpen || stackedCount === 0) {
      setConfirmClearMobile(false);
    }
  }, [controlsSheetOpen, stackedCount]);

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSaveStack(trimmed, selectedFolderId || null);
    setPresetName("");
    setOpenPopover(null);
    setControlsSheetOpen(false);
  };

  const handleCustomSleepSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(customSleepMins, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    onStartSleepTimer(Math.min(480, parsed));
    setOpenPopover(null);
  };

  const showPauseLabel = isPlaying && !isAllPaused;
  const hasStreams = hasActiveTab && stackedCount > 0;
  const activeLayoutLabel =
    LAYOUT_PRESETS.find(
      (p) => p.id === layoutMode || (p.id === "1" && layoutMode === "1x1"),
    )?.label || "Auto";

  const VolumeIcon =
    allActiveMuted || masterVolume === 0
      ? VolumeX
      : masterVolume < 50
        ? Volume1
        : Volume2;

  return (
    <div
      ref={barRef}
      className="relative px-3 py-2.5 md:px-6 md:py-4 border-b shrink-0"
      style={{
        backgroundColor: "var(--bg-sidebar)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* ================================================================
          MOBILE PRIMARY BAR (< md): Single ultra-compact row + popovers + Controls BottomSheet
          ================================================================ */}
      <div className="md:hidden flex items-center justify-between gap-1.5">
        {/* Primary Playback & Audio Controls */}
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            disabled={!hasStreams}
            onClick={onTogglePlayPauseAll}
            className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
            title={
              showPauseLabel
                ? "Pause all stacked streams"
                : "Play all stacked streams"
            }
            aria-label={showPauseLabel ? "Pause all streams" : "Play all streams"}
          >
            {showPauseLabel ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play</span>
              </>
            )}
          </button>

          {/* Segmented Mute All + Sync */}
          <div
            className="inline-flex items-center h-8 rounded-lg border overflow-hidden shrink-0"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              disabled={!hasStreams}
              onClick={onToggleMuteAll}
              className="w-8 h-full inline-flex items-center justify-center transition-colors disabled:opacity-45 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: allActiveMuted
                  ? "var(--accent-soft)"
                  : "transparent",
                color: allActiveMuted ? "var(--danger)" : "var(--text-secondary)",
              }}
              title={allActiveMuted ? "Unmute all streams" : "Mute all streams"}
              aria-label={allActiveMuted ? "Unmute all streams" : "Mute all streams"}
            >
              {allActiveMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              disabled={!hasStreams}
              onClick={onSyncAll}
              className="w-8 h-full border-l inline-flex items-center justify-center transition-colors disabled:opacity-45 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title="Restart all stacked streams together from 0:00"
              aria-label="Sync all streams"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Master Volume Compact Popover Trigger */}
          <button
            type="button"
            onClick={() =>
              setOpenPopover((p) => (p === "volume" ? null : "volume"))
            }
            className="h-8 px-2 rounded-lg border text-[11px] font-mono tabular-nums inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor:
                openPopover === "volume"
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
              borderColor:
                openPopover === "volume"
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              color:
                openPopover === "volume"
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
            title="Master volume"
            aria-label={`Master volume ${masterVolume}%`}
            aria-expanded={openPopover === "volume"}
          >
            <VolumeIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{masterVolume}%</span>
          </button>
        </div>

        {/* Right Group: Low-Power + Sleep Timer + Manager + Controls Bottom Sheet */}
        <div className="flex items-center gap-1 shrink-0">
          {onToggleLowPower && (
            <button
              type="button"
              onClick={() => {
                setOpenPopover(null);
                onToggleLowPower();
              }}
              aria-pressed={lowPowerActive}
              className="w-8 h-8 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              style={{
                backgroundColor: lowPowerActive
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: lowPowerActive
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: lowPowerActive
                  ? "var(--accent)"
                  : "var(--text-secondary)",
              }}
              title={
                lowPowerActive
                  ? "Audio-Only Mode ON (tap for Live Video)"
                  : "Audio-Only Mode (hide video to save battery & stop heat)"
              }
              aria-label={
                lowPowerActive
                  ? "Switch to Live Video mode"
                  : "Switch to Audio-Only battery saver mode"
              }
            >
              <Zap className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setOpenPopover((p) => (p === "sleep" ? null : "sleep"))
            }
            className={`h-8 ${
              sleepRemainingSeconds !== null ? "px-2" : "w-8"
            } rounded-lg border text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer`}
            style={{
              backgroundColor:
                sleepRemainingSeconds !== null || openPopover === "sleep"
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
              borderColor:
                sleepRemainingSeconds !== null || openPopover === "sleep"
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              color:
                sleepRemainingSeconds !== null || openPopover === "sleep"
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
            title="Sleep Timer"
            aria-label="Sleep Timer"
            aria-expanded={openPopover === "sleep"}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            {sleepRemainingSeconds !== null && (
              <span className="font-mono tabular-nums">
                {formatTimer(sleepRemainingSeconds)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenPopover(null);
              setControlsSheetOpen(true);
            }}
            className="h-8 px-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1 shrink-0 transition-colors cursor-pointer"
            style={{
              backgroundColor: controlsSheetOpen
                ? "var(--accent-soft)"
                : "var(--bg-surface)",
              borderColor: controlsSheetOpen
                ? "var(--accent)"
                : "var(--border-subtle)",
              color: controlsSheetOpen
                ? "var(--accent)"
                : "var(--text-secondary)",
            }}
            title="View mode, layout, mix, save & clear"
            aria-label="Open stream controls sheet"
          >
            <Settings2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden min-[400px]:inline">Controls</span>
          </button>

          {onAddStream && (
            <button
              type="button"
              onClick={() => {
                setOpenPopover(null);
                onAddStream();
              }}
              className="w-8 h-8 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
              title="Add stream to current tab"
              aria-label="Add stream to current tab"
            >
              <Plus className="w-4 h-4 shrink-0" />
            </button>
          )}
        </div>
      </div>

      {/* Mobile Anchored Volume Popover */}
      {openPopover === "volume" && (
        <div
          className="md:hidden absolute left-3 right-3 top-full mt-1.5 rounded-xl border p-3 space-y-2.5 z-40"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold">Master Volume</span>
            <div className="flex items-center gap-2">
              <span
                className="text-xs font-mono tabular-nums font-semibold"
                style={{ color: "var(--accent)" }}
              >
                {masterVolume}%
              </span>
              <button
                type="button"
                onClick={() => setOpenPopover(null)}
                className="h-6 w-6 flex items-center justify-center rounded-md"
                style={{ color: "var(--text-muted)" }}
                aria-label="Close volume popover"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={!hasStreams}
              onClick={onToggleMuteAll}
              className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 disabled:opacity-45"
              style={{
                backgroundColor: allActiveMuted
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: allActiveMuted
                  ? "var(--danger)"
                  : "var(--border-subtle)",
                color: allActiveMuted
                  ? "var(--danger)"
                  : "var(--text-secondary)",
              }}
              aria-label={allActiveMuted ? "Unmute all" : "Mute all"}
            >
              {allActiveMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={masterVolume}
              onChange={(e) => onChangeMasterVolume(Number(e.target.value))}
              className="flex-1 min-w-0 h-6 cursor-pointer"
              style={{ accentColor: "var(--accent)" }}
              aria-label="Master volume slider"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {[25, 50, 75, 100].map((val) => {
              const active = masterVolume === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChangeMasterVolume(val)}
                  className="flex-1 h-7 rounded-lg border text-[11px] font-mono tabular-nums font-medium transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {val}%
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mobile Anchored Sleep Timer Popover */}
      {openPopover === "sleep" && (
        <div
          className="md:hidden absolute left-3 right-3 top-full mt-1.5 rounded-xl border p-3 space-y-2.5 z-40"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">
              Sleep Timer (Fade-Out)
            </span>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              className="h-6 w-6 flex items-center justify-center rounded-md"
              style={{ color: "var(--text-muted)" }}
              aria-label="Close sleep timer menu"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p
            className="text-[11px] leading-snug"
            style={{ color: "var(--text-muted)" }}
          >
            Gradually fades audio out over the final 15s, then pauses all
            streams.
          </p>

          <div className="grid grid-cols-3 gap-1.5">
            {SLEEP_PRESETS.map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => {
                  onStartSleepTimer(mins);
                  setOpenPopover(null);
                }}
                className="h-8 rounded-lg border text-xs font-mono tabular-nums font-medium transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {mins}m
              </button>
            ))}
            {sleepRemainingSeconds !== null && (
              <button
                type="button"
                onClick={() => {
                  onCancelSleepTimer();
                  setOpenPopover(null);
                }}
                className="h-8 rounded-lg border text-xs font-medium transition-colors"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--danger)",
                  color: "var(--danger)",
                }}
              >
                Off
              </button>
            )}
          </div>

          <form
            onSubmit={handleCustomSleepSubmit}
            className="flex items-center gap-1.5"
          >
            <input
              type="number"
              min={1}
              max={480}
              value={customSleepMins}
              onChange={(e) => setCustomSleepMins(e.target.value)}
              className="w-20 h-8 px-2 rounded-lg border text-xs font-mono tabular-nums outline-none"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              aria-label="Custom sleep timer minutes"
            />
            <span
              className="text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              min
            </span>
            <button
              type="submit"
              className="ml-auto h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Start
            </button>
          </form>
        </div>
      )}

      {/* ================================================================
          MOBILE CONTROLS BOTTOM SHEET (< md)
          ================================================================ */}
      <BottomSheet
        isOpen={controlsSheetOpen}
        onClose={() => setControlsSheetOpen(false)}
        title="Streamer Controls"
        subtitle={`${stackedCount} ${stackedCount === 1 ? "stream" : "streams"} stacked`}
        ariaLabel="Streamer Controls"
      >
        <div className="p-4 space-y-5">
          {/* 1. View Mode & Player Mode Segmented Pills */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                View Mode
              </div>
              <div
                className="grid grid-cols-4 gap-1 p-1 rounded-xl border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
                role="group"
                aria-label="Live stack view mode"
              >
                {(
                  [
                    { id: "grid", icon: LayoutGrid, label: "Grid" },
                    { id: "mixer", icon: SlidersHorizontal, label: "Mixer" },
                    { id: "audio", icon: Headphones, label: "Audio" },
                    { id: "table", icon: Table2, label: "Table" },
                  ] as {
                    id: StreamViewMode;
                    icon: React.ComponentType<{ className?: string }>;
                    label: string;
                  }[]
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = viewMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeViewMode(opt.id)}
                      className="h-12 rounded-lg text-[11px] font-semibold inline-flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                        boxShadow: active
                          ? "0 1px 2px rgba(0,0,0,0.08)"
                          : "none",
                      }}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                YouTube Player Mode
              </div>
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-xl border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
                role="group"
                aria-label="YouTube player mode"
              >
                {(
                  [
                    { id: "clean", icon: MonitorPlay, label: "Clean Player" },
                    { id: "native", icon: Tv, label: "Native YouTube" },
                  ] as {
                    id: "clean" | "native";
                    icon: React.ComponentType<{ className?: string }>;
                    label: string;
                  }[]
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = playerMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangePlayerMode(opt.id)}
                      aria-pressed={active}
                      className="h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                        boxShadow: active
                          ? "0 1px 2px rgba(0,0,0,0.08)"
                          : "none",
                      }}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sort Order (Per-tab) */}
            {onChangeSortMode && (
              <div className="space-y-1.5">
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Sort Order (This Tab)
                </div>
                <div
                  className="grid grid-cols-2 gap-1 p-1 rounded-xl border"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                  role="group"
                  aria-label="Sort streams"
                >
                  {(
                    [
                      { id: "custom", label: "Custom Order" },
                      { id: "lastPlayed", label: "Last Played" },
                    ] as const
                  ).map((opt) => {
                    const active = sortMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeSortMode(opt.id)}
                        aria-pressed={active}
                        className="h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                          boxShadow: active
                            ? "0 1px 2px rgba(0,0,0,0.08)"
                            : "none",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Max Mounted Tabs Stepper (Mobile) */}
            {onChangeMaxMountedTabsMobile && (
              <div
                className="rounded-xl border p-3 space-y-2"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div
                      className="text-xs font-semibold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Max Mounted Tabs
                    </div>
                    <div
                      className="text-[11px] leading-snug mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {mountedTabCount !== undefined
                        ? `${mountedTabCount} mounted · Playing tabs stay alive past limit`
                        : "Playing tabs stay mounted past limit"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={maxMountedTabsMobile <= MIN_MAX_MOUNTED_TABS_MOBILE}
                      onClick={() =>
                        onChangeMaxMountedTabsMobile(
                          Math.max(MIN_MAX_MOUNTED_TABS_MOBILE, maxMountedTabsMobile - 1),
                        )
                      }
                      className="w-8 h-8 rounded-lg border text-sm font-semibold flex items-center justify-center disabled:opacity-40 cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      aria-label="Decrease max mounted tabs"
                    >
                      −
                    </button>
                    <span
                      className="w-6 text-center text-sm font-semibold font-mono tabular-nums"
                      style={{ color: "var(--accent)" }}
                    >
                      {maxMountedTabsMobile}
                    </span>
                    <button
                      type="button"
                      disabled={maxMountedTabsMobile >= MAX_MAX_MOUNTED_TABS_MOBILE}
                      onClick={() =>
                        onChangeMaxMountedTabsMobile(
                          Math.min(MAX_MAX_MOUNTED_TABS_MOBILE, maxMountedTabsMobile + 1),
                        )
                      }
                      className="w-8 h-8 rounded-lg border text-sm font-semibold flex items-center justify-center disabled:opacity-40 cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      aria-label="Increase max mounted tabs"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            )}

            {onToggleLowPower && (
              <button
                type="button"
                onClick={onToggleLowPower}
                aria-pressed={lowPowerActive}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                style={{
                  backgroundColor: lowPowerActive
                    ? "var(--accent-soft)"
                    : "var(--bg-surface-subtle)",
                  borderColor: lowPowerActive
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                }}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Zap
                    className="w-4 h-4 mt-0.5 shrink-0"
                    style={{
                      color: lowPowerActive
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  />
                  <div className="min-w-0">
                    <div
                      className="text-xs font-semibold"
                      style={{
                        color: lowPowerActive
                          ? "var(--accent)"
                          : "var(--text-primary)",
                      }}
                    >
                      Low-Power Audio Mode
                    </div>
                    <div
                      className="text-[11px] leading-snug"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {autoLowPowerActive
                        ? "Auto-enabled on screen lock · video frames hidden"
                        : "Hide YouTube video frames and show static thumbnails"}
                    </div>
                  </div>
                </div>
                <span
                  className="text-[11px] font-semibold uppercase tracking-wider shrink-0"
                  style={{
                    color: lowPowerActive
                      ? "var(--accent)"
                      : "var(--text-muted)",
                  }}
                >
                  {lowPowerActive ? "On" : "Off"}
                </span>
              </button>
            )}

            {onChangeQueueCoverLimit && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Queue Folder Covers
                  </span>
                  <span
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {queueCoverLimit === "auto"
                      ? "Fit all"
                      : `Up to ${queueCoverLimit}`}
                  </span>
                </div>
                <div
                  className="grid grid-cols-6 gap-1 p-1 rounded-xl border"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                  role="group"
                  aria-label="Queue folder cover count"
                >
                  {QUEUE_COVER_LIMIT_OPTIONS.map((opt) => {
                    const active = queueCoverLimit === opt.id;
                    return (
                      <button
                        key={String(opt.id)}
                        type="button"
                        onClick={() => onChangeQueueCoverLimit(opt.id)}
                        aria-pressed={active}
                        className="h-8 rounded-lg text-[11px] font-semibold font-mono tabular-nums transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                          boxShadow: active
                            ? "0 1px 2px rgba(0,0,0,0.08)"
                            : "none",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div
              className="pt-2.5 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <ThumbnailCacheManager streams={streams} />
            </div>
          </div>

          {/* 2. Layout & Viewport Sizing (hidden in Mixer, Audio & Table modes) */}
          {viewMode !== "mixer" && viewMode !== "audio" && viewMode !== "table" && (
            <div
              className="pt-4 border-t space-y-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {/* Mobile Grid Controls: Density + 1/2/3 cols max */}
              {onChangeGridDensity && (
                <div className="space-y-1.5">
                  <div
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Card Density
                  </div>
                  <div
                    className="grid grid-cols-2 gap-1 p-1 rounded-xl border"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                    role="group"
                    aria-label="Grid card density"
                  >
                    {(
                      [
                        { id: "comfortable", label: "Comfortable" },
                        { id: "compact", label: "Compact" },
                      ] as const
                    ).map((opt) => {
                      const active = gridDensity === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeGridDensity(opt.id)}
                          aria-pressed={active}
                          className="h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? "var(--bg-surface)"
                              : "transparent",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                            boxShadow: active
                              ? "0 1px 2px rgba(0,0,0,0.08)"
                              : "none",
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Columns (Mobile)
                </div>
                <div
                  className="grid grid-cols-3 gap-1 p-1 rounded-xl border"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                  role="group"
                  aria-label="Mobile grid columns"
                >
                  {([1, 2, 3] as StreamMobileGridCols[]).map((col) => {
                    const active = mobileGridCols === col;
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() => onChangeMobileGridCols?.(col)}
                        aria-pressed={active}
                        className="h-9 rounded-lg text-xs font-mono tabular-nums font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                          boxShadow: active
                            ? "0 1px 2px rgba(0,0,0,0.08)"
                            : "none",
                        }}
                      >
                        {col} {col === 1 ? "Col" : "Cols"}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Viewport Sizing
                </div>
                <div
                  className="grid grid-cols-2 gap-1 p-1 rounded-xl border"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onChangeSizingMode("fit")}
                    className="h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    style={{
                      backgroundColor:
                        sizingMode === "fit"
                          ? "var(--bg-surface)"
                          : "transparent",
                      color:
                        sizingMode === "fit"
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      boxShadow:
                        sizingMode === "fit"
                          ? "0 1px 2px rgba(0,0,0,0.08)"
                          : "none",
                    }}
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Fit Width</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSizingMode("canvas")}
                    className="h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    style={{
                      backgroundColor:
                        sizingMode === "canvas"
                          ? "var(--bg-surface)"
                          : "transparent",
                      color:
                        sizingMode === "canvas"
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      boxShadow:
                        sizingMode === "canvas"
                          ? "0 1px 2px rgba(0,0,0,0.08)"
                          : "none",
                    }}
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Canvas</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 3. Master Volume & Quick Mix Presets */}
          <div
            className="pt-4 border-t space-y-3"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Master Volume & Mix
              </span>
              <span
                className="text-xs font-mono tabular-nums font-semibold"
                style={{ color: "var(--accent)" }}
              >
                {masterVolume}%
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={!hasStreams}
                onClick={onToggleMuteAll}
                className="h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 disabled:opacity-45"
                style={{
                  backgroundColor: allActiveMuted
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: allActiveMuted
                    ? "var(--danger)"
                    : "var(--border-subtle)",
                  color: allActiveMuted
                    ? "var(--danger)"
                    : "var(--text-secondary)",
                }}
                aria-label={allActiveMuted ? "Unmute all" : "Mute all"}
              >
                {allActiveMuted ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={masterVolume}
                onChange={(e) => onChangeMasterVolume(Number(e.target.value))}
                className="flex-1 min-w-0 h-6 cursor-pointer"
                style={{ accentColor: "var(--accent)" }}
                aria-label="Master volume"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!hasStreams}
                onClick={() => {
                  onQuietLayer();
                  setControlsSheetOpen(false);
                }}
                className="p-2.5 rounded-xl border text-left transition-colors disabled:opacity-45 hover:bg-[var(--bg-surface-hover)] flex items-start gap-2 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Volume1
                  className="w-3.5 h-3.5 mt-0.5 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
                <div className="min-w-0">
                  <div
                    className="text-xs font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Quiet Layer
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    All layers to 20%
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={!hasStreams}
                onClick={() => {
                  onBalanceAll();
                  setControlsSheetOpen(false);
                }}
                className="p-2.5 rounded-xl border text-left transition-colors disabled:opacity-45 hover:bg-[var(--bg-surface-hover)] flex items-start gap-2 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Equal
                  className="w-3.5 h-3.5 mt-0.5 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
                <div className="min-w-0">
                  <div
                    className="text-xs font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Balance All
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    All streams to 50%
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* 4. Sleep Timer */}
          <div
            className="pt-4 border-t space-y-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Sleep Timer (Fade-Out)
              </span>
              {sleepRemainingSeconds !== null && (
                <span
                  className="text-xs font-mono tabular-nums font-semibold"
                  style={{ color: "var(--accent)" }}
                >
                  {formatTimer(sleepRemainingSeconds)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {SLEEP_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    onStartSleepTimer(mins);
                    setControlsSheetOpen(false);
                  }}
                  className="h-8 rounded-lg border text-xs font-mono tabular-nums font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  {mins}m
                </button>
              ))}
              {sleepRemainingSeconds !== null && (
                <button
                  type="button"
                  onClick={onCancelSleepTimer}
                  className="h-8 rounded-lg border text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--danger)",
                    color: "var(--danger)",
                  }}
                >
                  Turn Off
                </button>
              )}
            </div>
          </div>

          {/* 5. Save Stack as Playlist & Clear Stack (with confirmation) */}
          <div
            className="pt-4 border-t space-y-3"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Stack Actions
            </div>

            <form onSubmit={handleSaveSubmit} className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={presetName}
                  disabled={!hasStreams}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder={
                    isPlaylistTab
                      ? "Save copy as new playlist..."
                      : "Save mix as playlist..."
                  }
                  className="flex-1 min-w-0 h-9 px-3 rounded-lg border text-xs outline-none disabled:opacity-45"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="submit"
                  disabled={!hasStreams || !presetName.trim()}
                  className="h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>{isPlaylistTab ? "Save Copy" : "Save"}</span>
                </button>
              </div>

              {hasStreams && (
                <select
                  value={selectedFolderId}
                  onChange={(e) => setSelectedFolderId(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                  aria-label="Playlist folder"
                >
                  <option value="">Unfiled (No folder)</option>
                  {folderOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}
            </form>

            {/* Clear Stack with 2-step confirmation */}
            {!confirmClearMobile ? (
              <button
                type="button"
                disabled={!hasStreams}
                onClick={() => setConfirmClearMobile(true)}
                className="w-full h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--danger)",
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Stack</span>
              </button>
            ) : (
              <div
                className="p-3 rounded-xl border space-y-2"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--danger)",
                }}
              >
                <div
                  className="text-xs font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  Clear all {stackedCount}{" "}
                  {stackedCount === 1 ? "stream" : "streams"} from the live
                  stack?
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClearMobile(false)}
                    className="h-8 rounded-lg border text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearStack();
                      setConfirmClearMobile(false);
                      setControlsSheetOpen(false);
                    }}
                    className="h-8 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: "var(--danger)",
                      color: "#ffffff",
                    }}
                  >
                    Yes, Clear All
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </BottomSheet>

      {/* ================================================================
          DESKTOP TRANSPORT BAR (>= md) — Single Non-Wrapping Row
          ================================================================ */}
      <div className="hidden md:flex flex-nowrap items-center justify-between gap-1.5 min-w-0">
        {/* Left: Sidebar Toggle + Primary Transport + Combined Audio/Mix Popover */}
        <div className="flex flex-nowrap items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: sidebarOpen
                ? "var(--accent-soft)"
                : "var(--bg-surface)",
              borderColor: sidebarOpen
                ? "var(--accent)"
                : "var(--border-subtle)",
              color: sidebarOpen ? "var(--accent)" : "var(--text-secondary)",
            }}
            title={
              sidebarOpen
                ? "Hide playlists sidebar"
                : "Show playlists sidebar"
            }
            aria-label={
              sidebarOpen
                ? "Hide playlists sidebar"
                : "Show playlists sidebar"
            }
          >
            {sidebarOpen ? (
              <PanelLeftClose className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftOpen className="w-3.5 h-3.5" />
            )}
            <span className="hidden xl:inline">Sidebar</span>
          </button>

          <button
            type="button"
            disabled={!hasStreams}
            onClick={onTogglePlayPauseAll}
            className="h-8 px-2.5 lg:px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
            title={
              showPauseLabel
                ? "Pause all stacked streams"
                : "Play all stacked streams"
            }
          >
            {showPauseLabel ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play All</span>
              </>
            )}
          </button>

          {/* Segmented Mute + Sync */}
          <div
            className="inline-flex items-center h-8 rounded-lg border overflow-hidden shrink-0"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              disabled={!hasStreams}
              onClick={onToggleMuteAll}
              className="h-full px-2.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-45 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: allActiveMuted
                  ? "var(--accent-soft)"
                  : "transparent",
                color: allActiveMuted
                  ? "var(--danger)"
                  : "var(--text-secondary)",
              }}
              title={
                allActiveMuted ? "Unmute all streams" : "Mute all streams"
              }
            >
              {allActiveMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span className="hidden xl:inline">
                {allActiveMuted ? "Unmute" : "Mute"}
              </span>
            </button>
            <button
              type="button"
              disabled={!hasStreams}
              onClick={onSyncAll}
              className="h-full px-2.5 border-l text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-45 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title="Restart all stacked streams together from 0:00"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Sync</span>
            </button>
          </div>

          {/* Combined Audio & Mix Popover */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() =>
                setOpenPopover((p) => (p === "audio" ? null : "audio"))
              }
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor:
                  openPopover === "audio"
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                borderColor:
                  openPopover === "audio"
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  openPopover === "audio"
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
              title="Master volume slider & quick mix presets"
              aria-expanded={openPopover === "audio"}
            >
              <VolumeIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono tabular-nums text-[11px]">
                {masterVolume}%
              </span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {openPopover === "audio" && (
              <div
                className="absolute left-0 mt-1.5 w-64 rounded-xl border p-3 space-y-3 z-40"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Master Audio &amp; Mix</span>
                  <span
                    className="text-xs font-mono tabular-nums font-semibold"
                    style={{ color: "var(--accent)" }}
                  >
                    {masterVolume}%
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!hasStreams}
                    onClick={onToggleMuteAll}
                    className="h-7 w-7 rounded-lg border flex items-center justify-center shrink-0 disabled:opacity-45 cursor-pointer"
                    style={{
                      backgroundColor: allActiveMuted
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: allActiveMuted
                        ? "var(--danger)"
                        : "var(--border-subtle)",
                      color: allActiveMuted
                        ? "var(--danger)"
                        : "var(--text-secondary)",
                    }}
                    title={allActiveMuted ? "Unmute all" : "Mute all"}
                    aria-label={allActiveMuted ? "Unmute all" : "Mute all"}
                  >
                    {allActiveMuted ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={masterVolume}
                    onChange={(e) => onChangeMasterVolume(Number(e.target.value))}
                    className="flex-1 min-w-0 cursor-pointer"
                    style={{ accentColor: "var(--accent)" }}
                    aria-label="Master volume"
                  />
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {[25, 50, 75, 100].map((val) => {
                    const active = masterVolume === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => onChangeMasterVolume(val)}
                        className="h-6 rounded-md border text-[11px] font-mono tabular-nums font-medium transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active ? "var(--accent)" : "var(--text-secondary)",
                        }}
                      >
                        {val}%
                      </button>
                    );
                  })}
                </div>

                <div
                  className="pt-2 border-t space-y-1"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <button
                    type="button"
                    disabled={!hasStreams}
                    onClick={() => {
                      onQuietLayer();
                      setOpenPopover(null);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left transition-colors hover:bg-[var(--bg-surface-subtle)] flex items-start gap-2 disabled:opacity-45 cursor-pointer"
                  >
                    <Volume1
                      className="w-3.5 h-3.5 mt-0.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <div className="min-w-0">
                      <div
                        className="text-xs font-medium"
                        style={{ color: "var(--text-primary)" }}
                      >
                        Quiet Layer
                      </div>
                      <div
                        className="text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Lower all layers to 20% bed
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={!hasStreams}
                    onClick={() => {
                      onBalanceAll();
                      setOpenPopover(null);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left transition-colors hover:bg-[var(--bg-surface-subtle)] flex items-start gap-2 disabled:opacity-45 cursor-pointer"
                  >
                    <Equal
                      className="w-3.5 h-3.5 mt-0.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <div className="min-w-0">
                      <div
                        className="text-xs font-medium"
                        style={{ color: "var(--text-primary)" }}
                      >
                        Balance All
                      </div>
                      <div
                        className="text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Equalize all streams to 50%
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Unified Display Popover + Timer + Save + Clear (2-step) */}
        <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
          {/* Desktop Unified Display & Layout Popover */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() =>
                setOpenPopover((p) => (p === "display" ? null : "display"))
              }
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor:
                  openPopover === "display" || lowPowerActive
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                borderColor:
                  openPopover === "display" || lowPowerActive
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  openPopover === "display" || lowPowerActive
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
              title="View mode, player mode, layout, sizing, and sort order"
              aria-expanded={openPopover === "display"}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>Display</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {openPopover === "display" && (
              <div
                className="absolute right-0 mt-1.5 w-80 rounded-xl border p-3.5 space-y-3.5 z-40 max-h-[80vh] overflow-y-auto"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                {/* View Mode */}
                <div className="space-y-1.5">
                  <div
                    className="text-[10.5px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    View Mode
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { id: "grid", icon: LayoutGrid, label: "Grid" },
                        { id: "mixer", icon: SlidersHorizontal, label: "Mixer" },
                        { id: "audio", icon: Headphones, label: "Audio" },
                        { id: "table", icon: Table2, label: "Table" },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = viewMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeViewMode(opt.id)}
                          className="h-11 rounded-lg border text-[10px] font-medium flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-surface)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sort Order (Per-tab) */}
                {onChangeSortMode && (
                  <div
                    className="pt-2.5 border-t space-y-1.5"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div
                      className="text-[10.5px] font-semibold uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Sort Order (This Tab)
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: "custom", label: "Custom Order" },
                          { id: "lastPlayed", label: "Last Played" },
                        ] as const
                      ).map((opt) => {
                        const active = sortMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeSortMode(opt.id)}
                            className="h-8 rounded-lg border text-xs font-medium cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active
                                ? "var(--accent-soft)"
                                : "var(--bg-surface)",
                              borderColor: active
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: active
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Player Mode & Low-Power */}
                <div
                  className="pt-2.5 border-t space-y-2"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div
                    className="text-[10.5px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Player &amp; Power
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { id: "clean", icon: MonitorPlay, label: "Clean Player" },
                        { id: "native", icon: Tv, label: "Native YouTube" },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = playerMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangePlayerMode(opt.id)}
                          className="h-8 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-surface)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  {onToggleLowPower && (
                    <button
                      type="button"
                      onClick={onToggleLowPower}
                      aria-pressed={lowPowerActive}
                      className="w-full h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-between cursor-pointer transition-colors"
                      style={{
                        backgroundColor: lowPowerActive
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: lowPowerActive
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: lowPowerActive
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5" />
                        <span>Low-Power Audio Mode</span>
                      </span>
                      <span className="text-[10.5px] font-semibold">
                        {lowPowerActive ? "On" : "Off"}
                      </span>
                    </button>
                  )}

                  {onChangeQueueCoverLimit && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between">
                        <span
                          className="text-[10.5px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Queue Folder Covers
                        </span>
                        <span
                          className="text-[10.5px] font-mono tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {queueCoverLimit === "auto"
                            ? "Fit all"
                            : `Max ${queueCoverLimit}`}
                        </span>
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {QUEUE_COVER_LIMIT_OPTIONS.map((opt) => {
                          const active = queueCoverLimit === opt.id;
                          return (
                            <button
                              key={String(opt.id)}
                              type="button"
                              onClick={() => onChangeQueueCoverLimit(opt.id)}
                              aria-pressed={active}
                              className="h-7 rounded-md border text-[11px] font-mono tabular-nums font-medium cursor-pointer transition-colors"
                              style={{
                                backgroundColor: active
                                  ? "var(--accent-soft)"
                                  : "var(--bg-surface)",
                                borderColor: active
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                              }}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div
                    className="pt-2 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <ThumbnailCacheManager streams={streams} compact />
                  </div>
                </div>

                {/* Grid Density, Columns & Sizing */}
                {viewMode !== "mixer" && viewMode !== "audio" && viewMode !== "table" && (
                  <div
                    className="pt-2.5 border-t space-y-2.5"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {onChangeGridDensity && (
                      <div className="space-y-1.5">
                        <div
                          className="text-[10.5px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Card Density
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          {(
                            [
                              { id: "comfortable", label: "Comfortable" },
                              { id: "compact", label: "Compact" },
                            ] as const
                          ).map((opt) => {
                            const active = gridDensity === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => onChangeGridDensity(opt.id)}
                                aria-pressed={active}
                                className="h-7.5 rounded-md border text-xs font-medium cursor-pointer transition-colors"
                                style={{
                                  backgroundColor: active
                                    ? "var(--accent-soft)"
                                    : "var(--bg-surface)",
                                  borderColor: active
                                    ? "var(--accent)"
                                    : "var(--border-subtle)",
                                  color: active
                                    ? "var(--accent)"
                                    : "var(--text-secondary)",
                                }}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span
                          className="text-[10.5px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Grid Columns
                        </span>
                        <span
                          className="text-[10.5px] font-mono tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {activeLayoutLabel}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {LAYOUT_PRESETS.map((opt) => {
                          const active =
                            layoutMode === opt.id ||
                            (opt.id === "1" && layoutMode === "1x1");
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onChangeLayoutMode(opt.id)}
                              className="h-7 rounded-md border text-[11px] font-mono tabular-nums font-medium cursor-pointer transition-colors"
                              style={{
                                backgroundColor: active
                                  ? "var(--accent-soft)"
                                  : "var(--bg-surface)",
                                borderColor: active
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                              }}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => onChangeSizingMode("fit")}
                        className="h-7.5 px-2 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        style={{
                          backgroundColor:
                            sizingMode === "fit"
                              ? "var(--accent-soft)"
                              : "var(--bg-surface)",
                          borderColor:
                            sizingMode === "fit"
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                          color:
                            sizingMode === "fit"
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                        }}
                      >
                        <Minimize2 className="w-3 h-3" />
                        <span>Fit Width</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeSizingMode("canvas")}
                        className="h-7.5 px-2 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        style={{
                          backgroundColor:
                            sizingMode === "canvas"
                              ? "var(--accent-soft)"
                              : "var(--bg-surface)",
                          borderColor:
                            sizingMode === "canvas"
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                          color:
                            sizingMode === "canvas"
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                        }}
                      >
                        <Maximize2 className="w-3 h-3" />
                        <span>Canvas</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sleep Timer Popover */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() =>
                setOpenPopover((p) => (p === "sleep" ? null : "sleep"))
              }
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor:
                  sleepRemainingSeconds !== null || openPopover === "sleep"
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                borderColor:
                  sleepRemainingSeconds !== null || openPopover === "sleep"
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  sleepRemainingSeconds !== null || openPopover === "sleep"
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
              title="Sleep Timer with gradual fade-out pause"
            >
              <Clock className="w-3.5 h-3.5" />
              {sleepRemainingSeconds !== null ? (
                <span className="font-mono tabular-nums">
                  {formatTimer(sleepRemainingSeconds)}
                </span>
              ) : (
                <span className="hidden xl:inline">Timer</span>
              )}
            </button>

            {openPopover === "sleep" && (
              <div
                className="absolute right-0 mt-1.5 w-64 rounded-xl border p-3 space-y-2.5 z-40"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    Sleep Timer (Fade-Out)
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenPopover(null)}
                    className="h-6 w-6 flex items-center justify-center rounded-md"
                    style={{ color: "var(--text-muted)" }}
                    aria-label="Close sleep timer menu"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p
                  className="text-[11px] leading-snug"
                  style={{ color: "var(--text-muted)" }}
                >
                  Gradually fades audio out over the final 15s, then pauses all
                  streams.
                </p>

                <div className="grid grid-cols-3 gap-1.5">
                  {SLEEP_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        onStartSleepTimer(mins);
                        setOpenPopover(null);
                      }}
                      className="h-7 rounded-lg border text-xs font-mono tabular-nums font-medium transition-colors hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {mins}m
                    </button>
                  ))}
                  {sleepRemainingSeconds !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        onCancelSleepTimer();
                        setOpenPopover(null);
                      }}
                      className="h-7 rounded-lg border text-xs font-medium transition-colors"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--danger)",
                        color: "var(--danger)",
                      }}
                    >
                      Off
                    </button>
                  )}
                </div>

                <form
                  onSubmit={handleCustomSleepSubmit}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="number"
                    min={1}
                    max={480}
                    value={customSleepMins}
                    onChange={(e) => setCustomSleepMins(e.target.value)}
                    className="w-20 h-7 px-2 rounded-lg border text-xs font-mono tabular-nums outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                    aria-label="Custom sleep timer minutes"
                  />
                  <span
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    min
                  </span>
                  <button
                    type="submit"
                    className="ml-auto h-7 px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    Start
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Save / Save Copy Popover */}
          <div className="relative shrink-0">
            <button
              type="button"
              disabled={!hasStreams}
              onClick={() =>
                setOpenPopover((p) => (p === "save" ? null : "save"))
              }
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 hover:bg-[var(--bg-surface-hover)] disabled:opacity-45 cursor-pointer"
              style={{
                backgroundColor:
                  openPopover === "save"
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                borderColor:
                  openPopover === "save"
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  openPopover === "save"
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
              title={
                isPlaylistTab
                  ? "Save a copy of this playlist (edits auto-save live)"
                  : "Save Scratch Mix as a playlist"
              }
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">
                {isPlaylistTab ? "Save Copy" : "Save"}
              </span>
            </button>

            {openPopover === "save" && (
              <div
                className="absolute right-0 mt-1.5 w-72 rounded-xl border p-3.5 space-y-2.5 z-40"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    {isPlaylistTab ? "Save Playlist Copy" : "Save Playlist"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenPopover(null)}
                    className="h-6 w-6 flex items-center justify-center rounded-md"
                    style={{ color: "var(--text-muted)" }}
                    aria-label="Close save playlist dialog"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <form onSubmit={handleSaveSubmit} className="space-y-2">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Playlist name (e.g. Deep Focus Mix)..."
                    autoFocus
                    className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />

                  <select
                    value={selectedFolderId}
                    onChange={(e) => setSelectedFolderId(e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                    aria-label="Playlist folder"
                  >
                    <option value="">Unfiled (No folder)</option>
                    {folderOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!presetName.trim()}
                      className="h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap disabled:opacity-45"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      {isPlaylistTab ? "Save Copy" : "Save Playlist"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>

          {/* Clear Tab Streams (Two-step confirmation on desktop) */}
          <div className="relative shrink-0">
            <button
              type="button"
              disabled={!hasStreams}
              onClick={() =>
                setOpenPopover((p) => (p === "clear" ? null : "clear"))
              }
              className="h-8 w-8 xl:w-auto xl:px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 hover:bg-[var(--bg-surface-hover)] disabled:opacity-45 cursor-pointer"
              style={{
                backgroundColor:
                  openPopover === "clear"
                    ? "var(--bg-surface-subtle)"
                    : "var(--bg-surface)",
                borderColor:
                  openPopover === "clear"
                    ? "var(--danger)"
                    : "var(--border-subtle)",
                color:
                  openPopover === "clear"
                    ? "var(--danger)"
                    : "var(--text-muted)",
              }}
              title="Clear all streams in this tab"
              aria-label="Clear tab streams"
              aria-expanded={openPopover === "clear"}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Clear</span>
            </button>

            {openPopover === "clear" && (
              <div
                className="absolute right-0 mt-1.5 w-64 rounded-xl border p-3 space-y-2.5 z-40"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--danger)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <div
                  className="text-xs font-medium leading-snug"
                  style={{ color: "var(--text-primary)" }}
                >
                  Clear all {stackedCount}{" "}
                  {stackedCount === 1 ? "stream" : "streams"} from this tab?
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOpenPopover(null)}
                    className="h-7 rounded-lg border text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearStack();
                      setOpenPopover(null);
                    }}
                    className="h-7 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: "var(--danger)",
                      color: "#ffffff",
                    }}
                  >
                    Yes, Clear All
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
