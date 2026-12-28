import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  FolderOpen,
  GripVertical,
  Headphones,
  Infinity as InfinityIcon,
  Layers,
  LayoutGrid,
  List,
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
  Volume2,
  VolumeX,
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
import {
  DEFAULT_QUEUE_LAYER_STATE,
  getQueueDrawerViewMode,
  getQueueLayerStatesSnapshot,
  getQueueSlotPlayModesSnapshot,
  makeQueueLayerKey,
  patchAllQueueLayersForSlot,
  patchQueueLayerState,
  setQueueDrawerViewMode,
  setQueueSlotPlayMode,
  SIMULTANEOUS_SOFT_WARNING_THRESHOLD,
  subscribeQueueLayerPrefs,
  type QueueDrawerViewMode,
  type QueueLayerState,
  type QueuePlayMode,
} from "../../utils/streamerQueueLayers";
import { useCachedStreamThumb } from "../../utils/streamThumbCache";
import { formatMediaTimestamp } from "../../utils/youtube";
import { AudioArtwork } from "../audio/AudioArtwork";

interface StreamQueueDrawerProps {
  open: boolean;
  slot: StackSlot | null;
  isPlaying: boolean;
  completedLoops: number;
  getPlaybackState?: (slotId: string) => {
    isPlaying: boolean;
    completedLoops: number;
    currentTime: number;
    duration: number;
  };
  onSeek?: (slotId: string, seconds: number) => void;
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
const SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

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

function nextPlaybackSpeed(current: number): number {
  const idx = SPEED_PRESETS.findIndex((s) => Math.abs(s - current) < 0.01);
  if (idx === -1) return 1;
  return SPEED_PRESETS[(idx + 1) % SPEED_PRESETS.length];
}

const ROW_SIZE_OPTIONS: { id: QueueDrawerRowSize; label: string }[] = [
  { id: "small", label: "Small" },
  { id: "default", label: "Default" },
  { id: "large", label: "Large" },
];

const DrawerStreamThumb: React.FC<{
  stream: StreamItem;
  isAudio: boolean;
  matchedTrack: AudioTrackRecord | null;
  title: string;
  size?: "sm" | "md";
  className?: string;
}> = ({ stream, isAudio, matchedTrack, title, size = "md", className = "" }) => {
  const cachedUrl = useCachedStreamThumb(isAudio ? null : stream);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [cachedUrl]);

  if (isAudio) {
    return matchedTrack ? (
      <AudioArtwork
        coverDataUrl={matchedTrack.coverDataUrl}
        paletteIndex={matchedTrack.coverPaletteIndex}
        title={matchedTrack.title || title}
        artist={matchedTrack.artist || stream.channel || ""}
        format={matchedTrack.format || "MP3"}
        size={size}
        aspect="video"
        className={`w-full h-full !aspect-auto !rounded-none !border-0 object-cover ${className}`}
      />
    ) : (
      <Headphones
        className={size === "sm" ? "w-3 h-3" : "w-4 h-4"}
        style={{ color: "var(--text-muted)" }}
      />
    );
  }

  if (cachedUrl && !failed) {
    return (
      <img
        src={cachedUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <MonitorPlay
      className={size === "sm" ? "w-3 h-3" : "w-4 h-4"}
      style={{ color: "var(--text-muted)" }}
    />
  );
};

export const StreamQueueDrawer: React.FC<StreamQueueDrawerProps> = ({
  open,
  slot,
  isPlaying,
  completedLoops,
  getPlaybackState,
  onSeek,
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
  const queueListScrollRef = useRef<HTMLDivElement | null>(null);
  const queuePointerDragRef = useRef<{
    pointerId: number;
    fromIdx: number;
    startX: number;
    startY: number;
    lastY: number;
    lastX: number;
    timerId: number | null;
    activated: boolean;
  } | null>(null);
  const justQueueDraggedUntilRef = useRef(0);
  const onReorderQueueRef = useRef(onReorderQueueItem);
  onReorderQueueRef.current = onReorderQueueItem;
  const activeSlotIdRef = useRef(slot?.slotId ?? "");
  activeSlotIdRef.current = slot?.slotId ?? "";
  const dragIdxRef = useRef<number | null>(null);
  dragIdxRef.current = dragIdx;
  const hoverIdxRef = useRef<number | null>(null);
  hoverIdxRef.current = hoverIdx;

  const resolveQueueDropIdx = useCallback((clientX: number, clientY: number): number | null => {
    if (typeof document === "undefined") return null;
    const els = document.elementsFromPoint(clientX, clientY);
    for (const el of els) {
      if (!(el instanceof HTMLElement)) continue;
      const row = el.closest<HTMLElement>("[data-queue-reorder-idx]");
      if (!row) continue;
      const parsed = Number(row.dataset.queueReorderIdx);
      if (Number.isInteger(parsed) && parsed >= 0) return parsed;
    }
    return null;
  }, []);

  const endQueuePointerDrag = useCallback((commit: boolean, clientX?: number, clientY?: number) => {
    const state = queuePointerDragRef.current;
    if (!state) return;
    if (state.timerId !== null) window.clearTimeout(state.timerId);
    queuePointerDragRef.current = null;
    document.body.style.userSelect = "";
    document.body.style.webkitUserSelect = "";
    const fromIdx = state.fromIdx;
    const wasActivated = state.activated;
    let toIdx: number | null = hoverIdxRef.current;
    if (commit && wasActivated && clientX !== undefined && clientY !== undefined) {
      toIdx = resolveQueueDropIdx(clientX, clientY) ?? toIdx;
    }
    setDragIdx(null);
    setHoverIdx(null);
    if (wasActivated) {
      justQueueDraggedUntilRef.current = Date.now() + 260;
      if (commit && toIdx !== null && toIdx !== fromIdx && activeSlotIdRef.current) {
        onReorderQueueRef.current(activeSlotIdRef.current, fromIdx, toIdx);
      }
    }
  }, [resolveQueueDropIdx]);

  useEffect(() => {
    const onWinPointerMove = (e: PointerEvent) => {
      const state = queuePointerDragRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      if (!state.activated) {
        if (Math.hypot(e.clientX - state.startX, e.clientY - state.startY) > 9) {
          if (state.timerId !== null) window.clearTimeout(state.timerId);
          queuePointerDragRef.current = null;
        }
        return;
      }
      const nextHover = resolveQueueDropIdx(e.clientX, e.clientY);
      if (nextHover !== hoverIdxRef.current) {
        hoverIdxRef.current = nextHover;
        setHoverIdx(nextHover);
      }
    };
    const onWinTouchMove = (e: TouchEvent) => {
      if (queuePointerDragRef.current?.activated) {
        e.preventDefault();
      }
    };
    const onWinPointerUp = (e: PointerEvent) => {
      const state = queuePointerDragRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      endQueuePointerDrag(true, e.clientX, e.clientY);
    };
    const onWinPointerCancel = (e: PointerEvent) => {
      const state = queuePointerDragRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      endQueuePointerDrag(false);
    };
    window.addEventListener("pointermove", onWinPointerMove, { passive: true });
    window.addEventListener("touchmove", onWinTouchMove, { passive: false });
    window.addEventListener("pointerup", onWinPointerUp);
    window.addEventListener("pointercancel", onWinPointerCancel);
    return () => {
      window.removeEventListener("pointermove", onWinPointerMove);
      window.removeEventListener("touchmove", onWinTouchMove);
      window.removeEventListener("pointerup", onWinPointerUp);
      window.removeEventListener("pointercancel", onWinPointerCancel);
      if (queuePointerDragRef.current?.timerId !== null && queuePointerDragRef.current?.timerId !== undefined) {
        window.clearTimeout(queuePointerDragRef.current.timerId);
      }
      queuePointerDragRef.current = null;
    };
  }, [endQueuePointerDrag, resolveQueueDropIdx]);

  // Edge auto-scroll while dragging a queue track
  useEffect(() => {
    if (dragIdx === null) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const state = queuePointerDragRef.current;
      const scroller = queueListScrollRef.current;
      if (state?.activated && scroller && scroller.scrollHeight > scroller.clientHeight + 2) {
        const rect = scroller.getBoundingClientRect();
        const zonePx = 56;
        const maxSpeed = 480;
        let vy = 0;
        if (state.lastY >= rect.top - 24 && state.lastY < rect.top + zonePx) {
          const ratio = Math.min(zonePx, Math.max(0, rect.top + zonePx - state.lastY)) / zonePx;
          vy = -Math.pow(ratio, 1.3) * maxSpeed;
        } else if (state.lastY > rect.bottom - zonePx && state.lastY <= rect.bottom + 24) {
          const ratio = Math.min(zonePx, Math.max(0, state.lastY - (rect.bottom - zonePx))) / zonePx;
          vy = Math.pow(ratio, 1.3) * maxSpeed;
        }
        if (vy !== 0) {
          const prevTop = scroller.scrollTop;
          scroller.scrollTop += vy * dt;
          if (scroller.scrollTop !== prevTop) {
            const nextHover = resolveQueueDropIdx(state.lastX, state.lastY);
            if (nextHover !== hoverIdxRef.current) {
              hoverIdxRef.current = nextHover;
              setHoverIdx(nextHover);
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [dragIdx, resolveQueueDropIdx]);

  const queueIdsCountRef = useRef(0);

  const handleQueueItemPointerDown = useCallback((idx: number, e: React.PointerEvent) => {
    if (queueIdsCountRef.current <= 1) return;
    if (e.pointerType === "mouse") return; // keep snappy HTML5 drag on desktop mouse
    const targetEl = e.target as HTMLElement | null;
    const handleEl = targetEl?.closest('[data-queue-drag-handle="true"]');
    if (!handleEl && targetEl?.closest("button, a, input, select, textarea")) {
      return;
    }
    if (queuePointerDragRef.current?.timerId !== null && queuePointerDragRef.current?.timerId !== undefined) {
      window.clearTimeout(queuePointerDragRef.current.timerId);
    }
    const startDrag = (pointerId: number, x: number, y: number) => {
      document.body.style.userSelect = "none";
      document.body.style.webkitUserSelect = "none";
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(12);
        } catch {
          // ignore
        }
      }
      setDragIdx(idx);
      setHoverIdx(idx);
      queuePointerDragRef.current = {
        pointerId,
        fromIdx: idx,
        startX: x,
        startY: y,
        lastX: x,
        lastY: y,
        timerId: null,
        activated: true,
      };
    };
    if (handleEl) {
      e.stopPropagation();
      startDrag(e.pointerId, e.clientX, e.clientY);
      return;
    }
    const timerId = window.setTimeout(() => {
      const cur = queuePointerDragRef.current;
      if (cur && cur.pointerId === e.pointerId && !cur.activated) {
        startDrag(e.pointerId, cur.startX, cur.startY);
      }
    }, 210);
    queuePointerDragRef.current = {
      pointerId: e.pointerId,
      fromIdx: idx,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      timerId,
      activated: false,
    };
  }, []);

  const [drawerWidth, setDrawerWidth] = useState<number>(() => loadDrawerWidth());
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );
  const [isResizing, setIsResizing] = useState(false);
  const [rowSize, setRowSize] = useState<QueueDrawerRowSize>(() => loadRowSize());
  const [slotPlayModes, setSlotPlayModes] = useState<Record<string, QueuePlayMode>>(
    () => getQueueSlotPlayModesSnapshot(),
  );
  const [layerStates, setLayerStates] = useState<Record<string, QueueLayerState>>(
    () => getQueueLayerStatesSnapshot(),
  );
  const [drawerViewMode, setDrawerViewModeState] = useState<QueueDrawerViewMode>(
    () => getQueueDrawerViewMode(),
  );
  const [pendingSimWarning, setPendingSimWarning] = useState(false);
  const [liveProgress, setLiveProgress] = useState<{
    isPlaying: boolean;
    completedLoops: number;
    currentTime: number;
    duration: number;
  }>({ isPlaying, completedLoops, currentTime: 0, duration: 0 });
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return subscribeQueueLayerPrefs(() => {
      setSlotPlayModes(getQueueSlotPlayModesSnapshot());
      setLayerStates(getQueueLayerStatesSnapshot());
      setDrawerViewModeState(getQueueDrawerViewMode());
    });
  }, []);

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
  queueIdsCountRef.current = queueIds.length;
  const activeIdx = slot ? clampQueueIndex(slot) : 0;
  const activeStream = queueIds[activeIdx] ? streamById.get(queueIds[activeIdx]) : null;
  const displayTitle = slot ? getQueueDisplayTitle(slot, activeStream) : "";
  const isSimultaneous = slot ? slotPlayModes[slot.slotId] === "simultaneous" : false;

  const simultaneousStats = useMemo(() => {
    if (!slot || !isSimultaneous) {
      return { playingCount: 0, anyPlaying: false, allMuted: false };
    }
    let playingCount = 0;
    let mutedCount = 0;
    for (const sid of queueIds) {
      const st = layerStates[makeQueueLayerKey(slot.slotId, sid)] ?? DEFAULT_QUEUE_LAYER_STATE;
      if (st.playing) playingCount += 1;
      if (st.muted) mutedCount += 1;
    }
    return {
      playingCount,
      anyPlaying: playingCount > 0,
      allMuted: queueIds.length > 0 && mutedCount === queueIds.length,
    };
  }, [slot, isSimultaneous, queueIds, layerStates]);

  useEffect(() => {
    if (open && slot) {
      setTitleDraft(slot.queueLabel ?? "");
      setEditingTitle(false);
      setAddOpen(false);
      setAddQuery("");
      setPendingSimWarning(false);
      setScrubSeconds(null);
    }
  }, [open, slot?.slotId]);

  useEffect(() => {
    if (!open || !slot || isSimultaneous || !getPlaybackState) return;
    const sync = () => {
      const next = getPlaybackState(slot.slotId);
      setLiveProgress((prev) =>
        prev.isPlaying === next.isPlaying &&
        prev.completedLoops === next.completedLoops &&
        Math.abs(prev.currentTime - next.currentTime) < 0.25 &&
        Math.abs(prev.duration - next.duration) < 0.25
          ? prev
          : next,
      );
    };
    sync();
    const timer = window.setInterval(sync, 450);
    return () => window.clearInterval(timer);
  }, [open, slot?.slotId, isSimultaneous, getPlaybackState]);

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

  const handleRequestPlayMode = (nextMode: QueuePlayMode) => {
    if (nextMode === "simultaneous" && !isSimultaneous) {
      if (queueIds.length > SIMULTANEOUS_SOFT_WARNING_THRESHOLD) {
        setPendingSimWarning(true);
        return;
      }
      setQueueSlotPlayMode(slot.slotId, "simultaneous");
      return;
    }
    setPendingSimWarning(false);
    setQueueSlotPlayMode(slot.slotId, nextMode);
  };

  const handleConfirmSimultaneous = () => {
    setPendingSimWarning(false);
    setQueueSlotPlayMode(slot.slotId, "simultaneous");
  };

  const handleMasterPlayAllToggle = () => {
    patchAllQueueLayersForSlot(slot.slotId, queueIds, (cur) => ({
      ...cur,
      playing: !simultaneousStats.anyPlaying,
    }));
  };

  const handleMasterMuteAllToggle = () => {
    patchAllQueueLayersForSlot(slot.slotId, queueIds, (cur) => ({
      ...cur,
      muted: !simultaneousStats.allMuted,
    }));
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
                  {isSimultaneous
                    ? `${simultaneousStats.playingCount} / ${queueIds.length} layers live · Loop ∞ · Local`
                    : `${activeIdx + 1} / ${queueIds.length} tracks · ${
                        isInfinite
                          ? `Loop ∞${completedLoops > 0 ? ` (${completedLoops} done)` : ""}`
                          : `Loop ${completedLoops}/${slot.loopCount}`
                      }`}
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

        {/* Mode Switcher + Playback Strip */}
        <div
          className="shrink-0 px-4 py-2.5 border-b space-y-2.5"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Queue vs Simultaneous mode (device-local only) */}
          <div className="flex items-center justify-between gap-2">
            <div
              className="inline-grid grid-cols-2 gap-0.5 p-0.5 rounded-lg border flex-1"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              role="group"
              aria-label="Folder playback mode"
            >
              <button
                type="button"
                onClick={() => handleRequestPlayMode("queue")}
                aria-pressed={!isSimultaneous}
                className="h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: !isSimultaneous ? "var(--accent-soft)" : "transparent",
                  color: !isSimultaneous ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                Queue
              </button>
              <button
                type="button"
                onClick={() => handleRequestPlayMode("simultaneous")}
                aria-pressed={isSimultaneous}
                className="h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
                style={{
                  backgroundColor: isSimultaneous ? "var(--accent-soft)" : "transparent",
                  color: isSimultaneous ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Layers className="w-3 h-3" />
                <span>Simultaneous</span>
              </button>
            </div>

            {isSimultaneous && (
              <div
                className="inline-grid grid-cols-2 gap-0.5 p-0.5 rounded-lg border shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                role="group"
                aria-label="Layer view layout"
              >
                <button
                  type="button"
                  onClick={() => setQueueDrawerViewMode("rows")}
                  aria-pressed={drawerViewMode === "rows"}
                  title="Rows view"
                  className="h-7 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                  style={{
                    backgroundColor:
                      drawerViewMode === "rows" ? "var(--accent-soft)" : "transparent",
                    color:
                      drawerViewMode === "rows" ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Rows</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQueueDrawerViewMode("cards")}
                  aria-pressed={drawerViewMode === "cards"}
                  title="Cards view"
                  className="h-7 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                  style={{
                    backgroundColor:
                      drawerViewMode === "cards" ? "var(--accent-soft)" : "transparent",
                    color:
                      drawerViewMode === "cards" ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Cards</span>
                </button>
              </div>
            )}
          </div>

          {/* Soft warning banner for >8 simultaneous items */}
          {pendingSimWarning && (
            <div
              className="rounded-xl border p-2.5 space-y-2 text-xs"
              style={{
                backgroundColor: "color-mix(in srgb, var(--warning, #d97706) 12%, var(--bg-surface))",
                borderColor: "color-mix(in srgb, var(--warning, #d97706) 45%, transparent)",
                color: "var(--text-primary)",
              }}
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="w-4 h-4 shrink-0 mt-0.5"
                  style={{ color: "var(--warning, #d97706)" }}
                />
                <div className="text-[11px] leading-relaxed">
                  <strong>{queueIds.length} streams</strong> playing simultaneously may slow down
                  older or mobile devices. You can still turn it on anytime.
                </div>
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setPendingSimWarning(false)}
                  className="h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer"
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
                  onClick={handleConfirmSimultaneous}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Turn on anyway
                </button>
              </div>
            </div>
          )}

          {isSimultaneous ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleMasterPlayAllToggle}
                    className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    {simultaneousStats.anyPlaying ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{simultaneousStats.anyPlaying ? "Pause All" : "Play All"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleMasterMuteAllToggle}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      backgroundColor: simultaneousStats.allMuted
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: simultaneousStats.allMuted
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: simultaneousStats.allMuted
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    {simultaneousStats.allMuted ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    <span>{simultaneousStats.allMuted ? "Unmute All" : "Mute All"}</span>
                  </button>
                </div>
                <span
                  className="text-[11px] font-medium inline-flex items-center gap-1 px-2 py-1 rounded-md border"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <InfinityIcon className="w-3 h-3" style={{ color: "var(--accent)" }} />
                  <span>All loop</span>
                </span>
              </div>

              {drawerViewMode === "rows" && (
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
              )}
            </>
          ) : (
            <>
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
            </>
          )}
        </div>

        {/* Track List / Layer Canvas */}
        <div ref={queueListScrollRef} className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5">
          {isSimultaneous && drawerViewMode === "cards" ? (
            <div
              className="grid gap-2.5"
              style={{
                gridTemplateColumns: "repeat(auto-fill, minmax(195px, 1fr))",
              }}
            >
              {queueIds.map((streamId, idx) => {
                const st = streamById.get(streamId);
                if (!st) return null;
                const isAudio = isAudioStreamItem(st);
                const matchedTrack = isAudio
                  ? findMatchedAudioTrack(st, audioTracks, audioTrackById)
                  : null;
                const title = st.customLabel || st.title;
                const layerKey = makeQueueLayerKey(slot.slotId, streamId);
                const layer = layerStates[layerKey] ?? DEFAULT_QUEUE_LAYER_STATE;
                const effectiveMuted = layer.muted || layer.volume === 0;

                return (
                  <div
                    key={`${streamId}-${idx}`}
                    className="rounded-xl border overflow-hidden flex flex-col transition-colors"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: layer.playing ? "var(--accent)" : "var(--border-subtle)",
                    }}
                  >
                    <div className="relative aspect-video bg-neutral-950 overflow-hidden flex items-center justify-center">
                      <DrawerStreamThumb
                        stream={st}
                        isAudio={isAudio}
                        matchedTrack={matchedTrack}
                        title={title}
                        size="md"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          patchQueueLayerState(slot.slotId, streamId, {
                            playing: !layer.playing,
                          })
                        }
                        aria-label={layer.playing ? `Pause ${title}` : `Play ${title}`}
                        className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/40 transition-colors cursor-pointer"
                      >
                        <span
                          className="w-9 h-9 rounded-full flex items-center justify-center shadow-md"
                          style={{
                            backgroundColor: layer.playing
                              ? "var(--accent)"
                              : "rgba(0,0,0,0.68)",
                            color: layer.playing ? "var(--accent-fg)" : "#fff",
                          }}
                        >
                          {layer.playing ? (
                            <Pause className="w-4 h-4 fill-current" />
                          ) : (
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          )}
                        </span>
                      </button>
                      <span
                        className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md text-[9.5px] font-mono inline-flex items-center gap-0.5"
                        style={{
                          backgroundColor: "rgba(0,0,0,0.65)",
                          color: "#fff",
                        }}
                      >
                        <InfinityIcon className="w-2.5 h-2.5" />
                      </span>
                    </div>

                    <div className="p-2.5 space-y-2 flex-1 flex flex-col justify-between">
                      <div className="min-w-0">
                        <div
                          className="text-xs font-medium truncate"
                          style={{
                            color: layer.playing ? "var(--accent)" : "var(--text-primary)",
                          }}
                          title={title}
                        >
                          {title}
                        </div>
                        <div
                          className="text-[10px] truncate flex items-center gap-1 mt-0.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {isAudio ? (
                            <Headphones className="w-2.5 h-2.5 shrink-0" />
                          ) : (
                            <MonitorPlay className="w-2.5 h-2.5 shrink-0" />
                          )}
                          <span className="truncate">
                            {st.channel || (isAudio ? "Audio" : "YouTube")}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              patchQueueLayerState(slot.slotId, streamId, {
                                muted: !layer.muted,
                              })
                            }
                            aria-label={effectiveMuted ? "Unmute layer" : "Mute layer"}
                            className="h-6 w-6 rounded-md inline-flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{
                              color: effectiveMuted ? "var(--accent)" : "var(--text-secondary)",
                            }}
                          >
                            {effectiveMuted ? (
                              <VolumeX className="w-3.5 h-3.5" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={effectiveMuted ? 0 : layer.volume}
                            onChange={(e) => {
                              const vol = Number(e.target.value);
                              patchQueueLayerState(slot.slotId, streamId, {
                                volume: vol,
                                muted: vol === 0,
                              });
                            }}
                            aria-label={`${title} volume`}
                            className="flex-1 min-w-0 h-1.5 accent-[var(--accent)] cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              patchQueueLayerState(slot.slotId, streamId, {
                                playbackRate: nextPlaybackSpeed(layer.playbackRate),
                              })
                            }
                            title="Cycle playback speed"
                            className="h-6 px-1.5 rounded-md border text-[10px] font-mono tabular-nums shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            {layer.playbackRate}×
                          </button>
                        </div>

                        <div
                          className="flex items-center justify-end gap-1 pt-1 border-t"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <button
                            type="button"
                            onClick={() => onEjectQueueItem(slot.slotId, idx)}
                            title="Eject to canvas as its own card"
                            className="h-6 w-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <FolderOpen className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveQueueItem(slot.slotId, idx)}
                            title="Remove from folder"
                            className="h-6 w-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: "var(--danger, #dc2626)" }}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-0.5">
              {queueIds.map((streamId, idx) => {
                const st = streamById.get(streamId);
                if (!st) return null;
                const isCurrent = !isSimultaneous && idx === activeIdx;
                const isAudio = isAudioStreamItem(st);
                const matchedTrack = isAudio
                  ? findMatchedAudioTrack(st, audioTracks, audioTrackById)
                  : null;
                const title = st.customLabel || st.title;
                const isDropTarget = hoverIdx === idx && dragIdx !== null && dragIdx !== idx;

                const layerKey = makeQueueLayerKey(slot.slotId, streamId);
                const layer = layerStates[layerKey] ?? DEFAULT_QUEUE_LAYER_STATE;
                const layerMuted = layer.muted || layer.volume === 0;
                const highlightRow = isSimultaneous ? layer.playing : isCurrent;

                return (
                  <div
                    key={`${streamId}-${idx}`}
                    data-queue-reorder-idx={idx}
                    draggable={queueIds.length > 1}
                    onPointerDown={(e) => handleQueueItemPointerDown(idx, e)}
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
                    onClick={() => {
                      if (Date.now() < justQueueDraggedUntilRef.current) return;
                      if (isSimultaneous) {
                        patchQueueLayerState(slot.slotId, streamId, {
                          playing: !layer.playing,
                        });
                      } else {
                        onJumpToIndex(slot.slotId, idx);
                      }
                    }}
                    className={`group relative rounded-xl cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] ${
                      rowSize === "small"
                        ? "px-1.5 py-1"
                        : rowSize === "large"
                          ? "px-2.5 py-2.5"
                          : "px-2 py-2"
                    }`}
                    style={{
                      backgroundColor: highlightRow ? "var(--accent-soft)" : undefined,
                      opacity: dragIdx === idx ? 0.5 : 1,
                    }}
                  >
                    {isDropTarget && (
                      <span
                        className="absolute left-2 right-2 top-0 h-[2px] rounded-full"
                        style={{ backgroundColor: "var(--accent)" }}
                      />
                    )}

                    <div
                      className={`flex items-center ${
                        rowSize === "small"
                          ? "gap-1.5"
                          : rowSize === "large"
                            ? "gap-3"
                            : "gap-2"
                      }`}
                    >
                      {queueIds.length > 1 && (
                        <span
                          data-queue-drag-handle="true"
                          className="touch-none select-none cursor-grab active:cursor-grabbing opacity-45 lg:opacity-35 group-hover:opacity-80 shrink-0 -ml-0.5 p-0.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <GripVertical
                            className={rowSize === "small" ? "w-3 h-3" : "w-3.5 h-3.5"}
                          />
                        </span>
                      )}

                      {isSimultaneous ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            patchQueueLayerState(slot.slotId, streamId, {
                              playing: !layer.playing,
                            });
                          }}
                          aria-label={layer.playing ? `Pause ${title}` : `Play ${title}`}
                          className={`rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer ${
                            rowSize === "small" ? "w-6 h-6" : "w-7 h-7"
                          }`}
                          style={{
                            backgroundColor: layer.playing
                              ? "var(--accent)"
                              : "var(--bg-surface)",
                            color: layer.playing
                              ? "var(--accent-fg)"
                              : "var(--text-primary)",
                            border: layer.playing
                              ? "none"
                              : "1px solid var(--border-subtle)",
                          }}
                        >
                          {layer.playing ? (
                            <Pause className="w-3 h-3 fill-current" />
                          ) : (
                            <Play className="w-3 h-3 fill-current ml-0.5" />
                          )}
                        </button>
                      ) : (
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
                      )}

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
                        <DrawerStreamThumb
                          stream={st}
                          isAudio={isAudio}
                          matchedTrack={matchedTrack}
                          title={title}
                          size={rowSize === "small" ? "sm" : "md"}
                        />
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
                          style={{
                            color: highlightRow ? "var(--accent)" : "var(--text-primary)",
                          }}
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
                            {isSimultaneous && (
                              <>
                                <span>·</span>
                                <InfinityIcon className="w-2.5 h-2.5 shrink-0" />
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

                    {/* Progress / seek bar on the active row in Queue mode */}
                    {isCurrent && !isSimultaneous && onSeek && (() => {
                      const activeDur = liveProgress.duration;
                      const activeTime =
                        scrubSeconds !== null ? scrubSeconds : liveProgress.currentTime;
                      const maxDur = activeDur > 0 ? activeDur : 0;
                      const safeVal = maxDur > 0 ? Math.min(maxDur, Math.max(0, activeTime)) : 0;
                      const commitSeek = (nextSec: number) => {
                        setScrubSeconds(null);
                        onSeek(slot.slotId, nextSec);
                        setLiveProgress((prev) => ({
                          ...prev,
                          currentTime: nextSec,
                        }));
                      };
                      return (
                        <div
                          className={`flex items-center gap-2 ${
                            rowSize === "small" ? "mt-1 pl-6" : "mt-1.5 pl-8"
                          }`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span
                            className="text-[10px] font-mono tabular-nums shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {formatMediaTimestamp(safeVal)}
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={maxDur > 0 ? maxDur : 100}
                            step={1}
                            value={safeVal}
                            disabled={maxDur <= 0}
                            onChange={(e) => {
                              setScrubSeconds(Number(e.target.value));
                            }}
                            onMouseUp={(e) => {
                              commitSeek(Number(e.currentTarget.value));
                            }}
                            onTouchEnd={(e) => {
                              commitSeek(Number(e.currentTarget.value));
                            }}
                            onKeyUp={(e) => {
                              commitSeek(Number(e.currentTarget.value));
                            }}
                            aria-label={`Seek ${title}`}
                            className="flex-1 min-w-0 h-1.5 accent-[var(--accent)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          />
                          <span
                            className="text-[10px] font-mono tabular-nums shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {maxDur > 0 ? formatMediaTimestamp(maxDur) : "--:--"}
                          </span>
                        </div>
                      );
                    })()}

                    {/* Per-layer volume & speed controls in Simultaneous rows mode */}
                    {isSimultaneous && (
                      <div
                        className={`flex items-center gap-2 ${
                          rowSize === "small" ? "mt-1 pl-7" : "mt-1.5 pl-9"
                        }`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            patchQueueLayerState(slot.slotId, streamId, {
                              muted: !layer.muted,
                            })
                          }
                          aria-label={layerMuted ? "Unmute layer" : "Mute layer"}
                          className="h-5 w-5 rounded inline-flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface)] cursor-pointer"
                          style={{
                            color: layerMuted ? "var(--accent)" : "var(--text-secondary)",
                          }}
                        >
                          {layerMuted ? (
                            <VolumeX className="w-3 h-3" />
                          ) : (
                            <Volume2 className="w-3 h-3" />
                          )}
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={layerMuted ? 0 : layer.volume}
                          onChange={(e) => {
                            const vol = Number(e.target.value);
                            patchQueueLayerState(slot.slotId, streamId, {
                              volume: vol,
                              muted: vol === 0,
                            });
                          }}
                          aria-label={`${title} volume`}
                          className="flex-1 min-w-0 h-1.5 accent-[var(--accent)] cursor-pointer"
                        />
                        <span
                          className="text-[10px] font-mono tabular-nums w-7 text-right shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {layerMuted ? 0 : layer.volume}%
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            patchQueueLayerState(slot.slotId, streamId, {
                              playbackRate: nextPlaybackSpeed(layer.playbackRate),
                            })
                          }
                          title="Cycle playback speed"
                          className="h-5 px-1.5 rounded border text-[10px] font-mono tabular-nums shrink-0 cursor-pointer hover:bg-[var(--bg-surface)]"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {layer.playbackRate}×
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick Add from Vault */}
          <div className="pt-2.5">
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
