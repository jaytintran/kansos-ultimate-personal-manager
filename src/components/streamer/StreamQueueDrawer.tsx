import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  FolderOpen,
  GripVertical,
  Headphones,
  Infinity as InfinityIcon,
  Layers,
  ListPlus,
  Pause,
  Play,
  Plus,
  Repeat,
  Save,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  MonitorPlay,
  X,
} from "lucide-react";
import type { StackSlot, StreamItem } from "../../types";
import type { AudioTrackRecord } from "../../types/audio";
import { isAudioStreamItem, findMatchedAudioTrack } from "../../utils/streamerAudio";
import {
  clampQueueIndex,
  getQueueDisplayTitle,
  getSlotQueueStreamIds,
} from "../../utils/streamerQueue";
import { AudioArtwork } from "../audio/AudioArtwork";

interface StreamQueueDrawerProps {
  open: boolean;
  slot: StackSlot | null;
  isPlaying: boolean;
  completedLoops: number;
  streamById: Map<string, StreamItem>;
  allVaultStreams: StreamItem[];
  audioTracks: AudioTrackRecord[];
  audioTrackById: Map<string, AudioTrackRecord>;
  onClose: () => void;
  onRenameQueue: (slotId: string, nextLabel: string) => void;
  onJumpToIndex: (slotId: string, index: number) => void;
  onPrev: (slotId: string) => void;
  onNext: (slotId: string) => void;
  onTogglePlayPause: (slotId: string) => void;
  onToggleShuffle: (slotId: string) => void;
  onSetLoopMode: (slotId: string, mode: "infinite" | "count") => void;
  onSetLoopCount: (slotId: string, count: number) => void;
  onReorderQueueItem: (slotId: string, fromIndex: number, toIndex: number) => void;
  onEjectQueueItem: (slotId: string, index: number) => void;
  onRemoveQueueItem: (slotId: string, index: number) => void;
  onAppendStreamToQueue: (slotId: string, streamId: string) => void;
  onUnwrapQueue: (slotId: string) => void;
  onOpenSaveAsPlaylist: (slotId: string) => void;
}

const LOOP_PRESETS = [1, 2, 3, 5, 10] as const;

type QueueDrawerRowSize = "small" | "default" | "large";

const QUEUE_DRAWER_WIDTH_KEY = "kanso_streamer_queue_drawer_width_v1";
const QUEUE_DRAWER_ROW_SIZE_KEY = "kanso_streamer_queue_drawer_row_size_v1";
const DEFAULT_DRAWER_WIDTH = 430;
const MIN_DRAWER_WIDTH = 320;

function getMaxDrawerWidth(): number {
  if (typeof window === "undefined") return 920;
  return Math.max(MIN_DRAWER_WIDTH, Math.min(920, Math.round(window.innerWidth * 0.88)));
}

function clampDrawerWidth(raw: number): number {
  if (!Number.isFinite(raw)) return DEFAULT_DRAWER_WIDTH;
  return Math.max(MIN_DRAWER_WIDTH, Math.min(getMaxDrawerWidth(), Math.round(raw)));
}

function loadDrawerWidth(): number {
  if (typeof localStorage === "undefined") return DEFAULT_DRAWER_WIDTH;
  try {
    const raw = localStorage.getItem(QUEUE_DRAWER_WIDTH_KEY);
    if (!raw) return DEFAULT_DRAWER_WIDTH;
    return clampDrawerWidth(Number(raw));
  } catch {
    return DEFAULT_DRAWER_WIDTH;
  }
}

function loadRowSize(): QueueDrawerRowSize {
  if (typeof localStorage === "undefined") return "default";
  try {
    const raw = localStorage.getItem(QUEUE_DRAWER_ROW_SIZE_KEY);
    if (raw === "small" || raw === "default" || raw === "large") return raw;
    return "default";
  } catch {
    return "default";
  }
}

const ROW_SIZE_OPTIONS: { id: QueueDrawerRowSize; label: string }[] = [
  { id: "small", label: "Small" },
  { id: "default", label: "Default" },
  { id: "large", label: "Large" },
];

export const StreamQueueDrawer: React.FC<StreamQueueDrawerProps> = ({
  open,
  slot,
  isPlaying,
  completedLoops,
  streamById,
  allVaultStreams,
  audioTracks,
  audioTrackById,
  onClose,
  onRenameQueue,
  onJumpToIndex,
  onPrev,
  onNext,
  onTogglePlayPause,
  onToggleShuffle,
  onSetLoopMode,
  onSetLoopCount,
  onReorderQueueItem,
  onEjectQueueItem,
  onRemoveQueueItem,
  onAppendStreamToQueue,
  onUnwrapQueue,
  onOpenSaveAsPlaylist,
}) => {
  const [titleDraft, setTitleDraft] = useState("");
  const [editingTitle, setEditingTitle] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addQuery, setAddQuery] = useState("");
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [drawerWidth, setDrawerWidth] = useState<number>(() => loadDrawerWidth());
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );
  const [isResizing, setIsResizing] = useState(false);
  const [rowSize, setRowSize] = useState<QueueDrawerRowSize>(() => loadRowSize());
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => {
      setIsDesktop(window.innerWidth >= 1024);
      setDrawerWidth((prev) => clampDrawerWidth(prev));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const handleChangeRowSize = (next: QueueDrawerRowSize) => {
    setRowSize(next);
    try {
      localStorage.setItem(QUEUE_DRAWER_ROW_SIZE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const startResize = (e: React.PointerEvent) => {
    if (!isDesktop) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = drawerWidth;
    setIsResizing(true);
    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    let latestWidth = startWidth;
    const onMove = (ev: PointerEvent) => {
      const delta = startX - ev.clientX;
      latestWidth = clampDrawerWidth(startWidth + delta);
      setDrawerWidth(latestWidth);
    };
    const onUp = () => {
      setIsResizing(false);
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      try {
        localStorage.setItem(QUEUE_DRAWER_WIDTH_KEY, String(latestWidth));
      } catch {
        // Ignore storage errors
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const queueIds = useMemo(() => (slot ? getSlotQueueStreamIds(slot) : []), [slot]);
  const activeIdx = slot ? clampQueueIndex(slot) : 0;
  const activeStream = queueIds[activeIdx] ? streamById.get(queueIds[activeIdx]) : null;
  const displayTitle = slot ? getQueueDisplayTitle(slot, activeStream) : "";

  useEffect(() => {
    if (open && slot) {
      setTitleDraft(slot.queueLabel ?? "");
      setEditingTitle(false);
      setAddOpen(false);
      setAddQuery("");
    }
  }, [open, slot?.slotId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (editingTitle) {
      window.setTimeout(() => titleInputRef.current?.select(), 0);
    }
  }, [editingTitle]);

  const availableToAdd = useMemo(() => {
    if (!addOpen) return [];
    const inQueue = new Set(queueIds);
    const q = addQuery.trim().toLowerCase();
    return allVaultStreams
      .filter((st) => {
        if (inQueue.has(st.id)) return false;
        if (!q) return true;
        return (
          (st.customLabel || "").toLowerCase().includes(q) ||
          st.title.toLowerCase().includes(q) ||
          (st.channel || "").toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [addOpen, addQuery, allVaultStreams, queueIds]);

  if (!open || !slot || typeof document === "undefined") return null;

  const commitTitle = () => {
    setEditingTitle(false);
    const trimmed = titleDraft.trim();
    if (trimmed !== (slot.queueLabel ?? "")) {
      onRenameQueue(slot.slotId, trimmed);
    }
  };

  const isInfinite = slot.loopMode === "infinite";

  return createPortal(
    <div className="fixed inset-0 z-[75] flex lg:justify-end items-end lg:items-stretch">
      {/* Click-outside backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Desktop Right Drawer / Mobile Slide-Up Bottom Sheet */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Queue: ${displayTitle}`}
        className="relative z-10 w-full lg:max-w-[92vw] max-h-[85vh] lg:max-h-none lg:h-full rounded-t-2xl lg:rounded-none border-t lg:border-t-0 lg:border-l flex flex-col overflow-hidden shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: isResizing ? "var(--accent)" : "var(--border-strong)",
          width: isDesktop ? `${drawerWidth}px` : undefined,
        }}
      >
        {/* Desktop left-edge horizontal resize handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize queue drawer"
          title="Drag to resize · Double-click to reset"
          onPointerDown={startResize}
          onDoubleClick={() => {
            setDrawerWidth(DEFAULT_DRAWER_WIDTH);
            try {
              localStorage.setItem(QUEUE_DRAWER_WIDTH_KEY, String(DEFAULT_DRAWER_WIDTH));
            } catch {
              // Ignore storage errors
            }
          }}
          className="hidden lg:flex absolute top-0 bottom-0 left-0 w-2.5 z-30 cursor-col-resize items-center justify-center group/resize touch-none"
        >
          <span
            className={`w-[3px] h-10 rounded-full transition-colors ${
              isResizing
                ? "bg-[var(--accent)]"
                : "bg-transparent group-hover/resize:bg-[var(--accent)]/70"
            }`}
          />
        </div>
        {/* Mobile drag notch */}
        <div className="lg:hidden flex justify-center pt-2 pb-0.5 shrink-0">
          <span
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>

        {/* Header */}
        <div
          className="shrink-0 px-4 py-3 border-b flex items-center gap-2.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <Layers className="w-4 h-4" />
          </div>

          <div className="flex-1 min-w-0">
            {editingTitle ? (
              <input
                ref={titleInputRef}
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitTitle();
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setTitleDraft(slot.queueLabel ?? "");
                    setEditingTitle(false);
                  }
                }}
                placeholder={`Queue (${queueIds.length})`}
                className="w-full h-7 px-2 rounded-md border text-sm font-semibold focus:outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--accent)",
                  color: "var(--text-primary)",
                }}
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                title="Click to rename queue folder"
                className="text-left w-full group cursor-pointer"
              >
                <div
                  className="text-sm font-semibold truncate group-hover:text-[var(--accent)] transition-colors"
                  style={{ color: "var(--text-primary)" }}
                >
                  {displayTitle}
                </div>
                <div
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {activeIdx + 1} / {queueIds.length} tracks ·{" "}
                  {isInfinite
                    ? `Loop ∞${completedLoops > 0 ? ` (${completedLoops} done)` : ""}`
                    : `Loop ${completedLoops}/${slot.loopCount}`}
                </div>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close queue drawer"
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Playback + Loop + Shuffle Strip */}
        <div
          className="shrink-0 px-4 py-2.5 border-b space-y-2.5"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onPrev(slot.slotId)}
                disabled={queueIds.length <= 1}
                title="Previous track"
                className="h-8 w-8 rounded-lg border inline-flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] disabled:opacity-35"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onTogglePlayPause(slot.slotId)}
                title={isPlaying ? "Pause" : "Play"}
                className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                <span>{isPlaying ? "Pause" : "Play"}</span>
              </button>
              <button
                type="button"
                onClick={() => onNext(slot.slotId)}
                disabled={queueIds.length <= 1}
                title="Next track"
                className="h-8 w-8 rounded-lg border inline-flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] disabled:opacity-35"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => onToggleShuffle(slot.slotId)}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor: slot.shuffle ? "var(--accent-soft)" : "var(--bg-surface)",
                borderColor: slot.shuffle ? "var(--accent)" : "var(--border-subtle)",
                color: slot.shuffle ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Shuffle</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="text-[11px] font-medium mr-1"
              style={{ color: "var(--text-muted)" }}
            >
              Loop:
            </span>
            <button
              type="button"
              onClick={() => onSetLoopMode(slot.slotId, "infinite")}
              className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: isInfinite ? "var(--accent-soft)" : "var(--bg-surface)",
                borderColor: isInfinite ? "var(--accent)" : "var(--border-subtle)",
                color: isInfinite ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <InfinityIcon className="w-3 h-3" />
              <span>Infinite</span>
            </button>
            {LOOP_PRESETS.map((cnt) => {
              const active = !isInfinite && slot.loopCount === cnt;
              return (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => {
                    onSetLoopCount(slot.slotId, cnt);
                    if (isInfinite) onSetLoopMode(slot.slotId, "count");
                  }}
                  className="h-6 px-2 rounded-md border text-[11px] font-mono tabular-nums cursor-pointer"
                  style={{
                    backgroundColor: active ? "var(--accent-soft)" : "var(--bg-surface)",
                    borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {cnt === 1 ? "Once" : `${cnt}×`}
                </button>
              );
            })}
          </div>

          {/* Segmented row density control */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span
              className="text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              Row size
            </span>
            <div
              className="inline-grid grid-cols-3 gap-0.5 p-0.5 rounded-lg border"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              role="group"
              aria-label="Queue drawer row size"
            >
              {ROW_SIZE_OPTIONS.map((opt) => {
                const active = rowSize === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChangeRowSize(opt.id)}
                    aria-pressed={active}
                    className="h-6 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: active ? "var(--accent-soft)" : "transparent",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Track List */}
        <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-0.5">
          {queueIds.map((streamId, idx) => {
            const st = streamById.get(streamId);
            if (!st) return null;
            const isCurrent = idx === activeIdx;
            const isAudio = isAudioStreamItem(st);
            const matchedTrack = isAudio
              ? findMatchedAudioTrack(st, audioTracks, audioTrackById)
              : null;
            const title = st.customLabel || st.title;
            const isDropTarget = hoverIdx === idx && dragIdx !== null && dragIdx !== idx;

            return (
              <div
                key={`${streamId}-${idx}`}
                draggable={queueIds.length > 1}
                onDragStart={(e) => {
                  setDragIdx(idx);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", String(idx));
                }}
                onDragOver={(e) => {
                  if (dragIdx === null || dragIdx === idx) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  setHoverIdx(idx);
                }}
                onDragLeave={() => {
                  setHoverIdx((prev) => (prev === idx ? null : prev));
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIdx !== null && dragIdx !== idx) {
                    onReorderQueueItem(slot.slotId, dragIdx, idx);
                  }
                  setDragIdx(null);
                  setHoverIdx(null);
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setHoverIdx(null);
                }}
                onClick={() => onJumpToIndex(slot.slotId, idx)}
                className={`group relative flex items-center rounded-xl cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] ${
                  rowSize === "small"
                    ? "gap-1.5 px-1.5 py-1"
                    : rowSize === "large"
                      ? "gap-3 px-2.5 py-2.5"
                      : "gap-2 px-2 py-2"
                }`}
                style={{
                  backgroundColor: isCurrent ? "var(--accent-soft)" : undefined,
                  opacity: dragIdx === idx ? 0.5 : 1,
                }}
              >
                {isDropTarget && (
                  <span
                    className="absolute left-2 right-2 top-0 h-[2px] rounded-full"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                )}

                {queueIds.length > 1 && (
                  <span
                    className="cursor-grab active:cursor-grabbing opacity-35 group-hover:opacity-80 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <GripVertical className={rowSize === "small" ? "w-3 h-3" : "w-3.5 h-3.5"} />
                  </span>
                )}

                <span
                  className={`text-center font-mono tabular-nums shrink-0 ${
                    rowSize === "small" ? "w-4 text-[10px]" : "w-5 text-[11px]"
                  }`}
                  style={{ color: isCurrent ? "var(--accent)" : "var(--text-muted)" }}
                >
                  {isCurrent && isPlaying ? (
                    <Play className="w-3 h-3 inline fill-current" />
                  ) : (
                    idx + 1
                  )}
                </span>

                {/* Thumbnail */}
                <div
                  className={`overflow-hidden border shrink-0 flex items-center justify-center ${
                    rowSize === "small"
                      ? "w-8 h-5 rounded"
                      : rowSize === "large"
                        ? "w-20 h-12 rounded-lg"
                        : "w-11 h-7 rounded-md"
                  }`}
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  {isAudio ? (
                    matchedTrack ? (
                      <AudioArtwork
                        coverDataUrl={matchedTrack.coverDataUrl}
                        paletteIndex={matchedTrack.coverPaletteIndex}
                        title={matchedTrack.title || title}
                        artist={matchedTrack.artist || st.channel || ""}
                        format={matchedTrack.format || "MP3"}
                        size={rowSize === "small" ? "sm" : "md"}
                        aspect="video"
                        className="w-full h-full !aspect-auto !rounded-none !border-0 object-cover"
                      />
                    ) : (
                      <Headphones className={rowSize === "small" ? "w-3 h-3" : "w-3.5 h-3.5"} style={{ color: "var(--text-muted)" }} />
                    )
                  ) : st.thumbnailUrl ? (
                    <img
                      src={st.thumbnailUrl}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <MonitorPlay className={rowSize === "small" ? "w-3 h-3" : "w-3.5 h-3.5"} style={{ color: "var(--text-muted)" }} />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div
                    className={`font-medium truncate ${
                      rowSize === "small"
                        ? "text-[11px]"
                        : rowSize === "large"
                          ? "text-sm leading-snug"
                          : "text-xs"
                    }`}
                    style={{ color: isCurrent ? "var(--accent)" : "var(--text-primary)" }}
                  >
                    {title}
                  </div>
                  {rowSize !== "small" && (
                    <div
                      className={`flex items-center gap-1 truncate ${
                        rowSize === "large" ? "text-[11px] mt-0.5" : "text-[10px]"
                      }`}
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="inline-flex items-center gap-0.5 shrink-0">
                        {isAudio ? (
                          <Headphones className="w-2.5 h-2.5" />
                        ) : (
                          <MonitorPlay className="w-2.5 h-2.5" />
                        )}
                        {isAudio ? "Audio" : "YT"}
                      </span>
                      {st.channel && (
                        <>
                          <span>·</span>
                          <span className="truncate">{st.channel}</span>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Quick Item Actions */}
                <div
                  className="flex items-center gap-0.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onEjectQueueItem(slot.slotId, idx)}
                    title="Eject to canvas as its own card"
                    className={`rounded-lg inline-flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer ${
                      rowSize === "small"
                        ? "h-6 w-6"
                        : rowSize === "large"
                          ? "h-8 w-8"
                          : "h-7 w-7"
                    }`}
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <FolderOpen className={rowSize === "small" ? "w-3 h-3" : "w-3.5 h-3.5"} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveQueueItem(slot.slotId, idx)}
                    title="Remove from queue"
                    className={`rounded-lg inline-flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer ${
                      rowSize === "small"
                        ? "h-6 w-6"
                        : rowSize === "large"
                          ? "h-8 w-8"
                          : "h-7 w-7"
                    }`}
                    style={{ color: "var(--danger, #dc2626)" }}
                  >
                    <Trash2 className={rowSize === "small" ? "w-3 h-3" : "w-3.5 h-3.5"} />
                  </button>
                </div>
              </div>
            );
          })}

          {/* Quick Add from Vault */}
          <div className="pt-2 px-1">
            {addOpen ? (
              <div
                className="rounded-xl border p-2.5 space-y-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
                  <input
                    type="text"
                    autoFocus
                    value={addQuery}
                    onChange={(e) => setAddQuery(e.target.value)}
                    placeholder="Search Vault streams to add..."
                    className="flex-1 bg-transparent text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setAddOpen(false)}
                    className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="max-h-44 overflow-y-auto space-y-0.5">
                  {availableToAdd.length === 0 ? (
                    <div
                      className="text-[11px] py-3 text-center"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No matching Vault streams left to add.
                    </div>
                  ) : (
                    availableToAdd.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onAppendStreamToQueue(slot.slotId, st.id)}
                        className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left text-xs hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      >
                        <span className="truncate flex items-center gap-1.5 min-w-0">
                          {isAudioStreamItem(st) ? (
                            <Headphones className="w-3 h-3 shrink-0" style={{ color: "var(--accent)" }} />
                          ) : (
                            <MonitorPlay className="w-3 h-3 shrink-0" style={{ color: "var(--text-muted)" }} />
                          )}
                          <span className="truncate">{st.customLabel || st.title}</span>
                        </span>
                        <Plus className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="w-full h-9 rounded-xl border border-dashed text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent)",
                }}
              >
                <ListPlus className="w-3.5 h-3.5" />
                <span>Add stream from Vault</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div
          className="shrink-0 px-4 py-3 border-t flex items-center gap-2"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => onOpenSaveAsPlaylist(slot.slotId)}
            className="flex-1 h-9 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save as Playlist</span>
          </button>
          <button
            type="button"
            onClick={() => onUnwrapQueue(slot.slotId)}
            className="h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>Unwrap Folder</span>
          </button>
        </div>
      </aside>
    </div>,
    document.body,
  );
};
