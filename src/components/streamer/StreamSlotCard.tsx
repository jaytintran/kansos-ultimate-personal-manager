import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Clock,
  CloudDownload,
  ExternalLink,
  Folder,
  GripVertical,
  Headphones,
  Infinity as InfinityIcon,
  Layers,
  LayoutGrid,
  Link2,
  Loader2,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { StackSlot, StreamGridDensity, StreamItem, StreamViewMode } from '../../types';
import type { AudioTrackRecord } from '../../types/audio';
import { isAudioStreamItem } from '../../utils/streamerAudio';
import type { QueueCoverLimit } from '../../utils/streamerLocalLayout';
import { buildYouTubeEmbedUrl, getYouTubeWatchUrl } from '../../utils/youtube';
import { AudioArtwork } from '../audio/AudioArtwork';
import { QueueMosaicCover, type QueueCoverItem } from './QueueMosaicCover';
import { useCachedStreamThumb } from '../../utils/streamThumbCache';

interface StreamSlotCardProps {
  slot: StackSlot;
  stream: StreamItem;
  index: number;
  viewMode: StreamViewMode;
  gridDensity?: StreamGridDensity;
  cleanPlayer: boolean;
  lowPowerMode?: boolean;
  isDenseGrid?: boolean;
  isDesktopGridViewport?: boolean;
  isFirstRow?: boolean;
  isLastRow?: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isGloballyMuted: boolean;
  completedLoops: number;
  loopTargetReached: boolean;
  isDragging: boolean;
  isAnyDragging: boolean;
  dropPosition: 'before' | 'after' | 'queue' | null;
  singleColDropAxis: boolean;
  canReorder: boolean;
  canDrag?: boolean;
  isQueue?: boolean;
  queueLabel?: string;
  queueIndex?: number;
  queueCount?: number;
  queueItems?: QueueCoverItem[];
  queueCoverLimit?: QueueCoverLimit;
  isSimultaneous?: boolean;
  simultaneousPlayingCount?: number;
  onQueuePrev?: () => void;
  onQueueNext?: () => void;
  onStopQueue?: () => void;
  onStopSlot?: () => void;
  stopNonce?: number;
  onOpenQueueDrawer?: () => void;
  cardRef?: (el: HTMLElement | null) => void;
  iframeRef: (el: HTMLIFrameElement | null) => void;
  onIframeLoad: (iframe: HTMLIFrameElement | null) => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onHeaderTouchDragStart: (clientX: number, clientY: number) => void;
  onHeaderTouchDragMove: (clientX: number, clientY: number) => void;
  onHeaderTouchDragEnd: (clientX: number, clientY: number) => void;
  onHeaderTouchDragCancel: () => void;
  onTogglePlayPause: () => void;
  onSeek: (seconds: number) => void;
  onSaveTimestamp?: (seconds: number, durationSeconds: number) => void;
  onToggleMute: () => void;
  onChangeVolume: (volume: number) => void;
  onChangePlaybackRate?: (rate: number) => void;
  onSetLoopMode: (mode: 'infinite' | 'count') => void;
  onChangeLoopCount: (count: number) => void;
  onResetLoop: () => void;
  onRemove: () => void;
  canSolo?: boolean;
  isSoloed?: boolean;
  onSoloToggle?: () => void;
  onOpenContextMenu?: (x: number, y: number) => void;
  matchedAudioTrack?: AudioTrackRecord | null;
  audioPlaybackUrl?: string | null;
  isAudioFileAvailable?: boolean;
  canPullCloudAudio?: boolean;
  isPullingAudio?: boolean;
  audioRef?: (el: HTMLAudioElement | null) => void;
  onAudioLoadedMetadata?: (el: HTMLAudioElement) => void;
  onAudioTimeUpdate?: (el: HTMLAudioElement) => void;
  onAudioPlay?: (el: HTMLAudioElement) => void;
  onAudioPause?: (el: HTMLAudioElement) => void;
  onAudioEnded?: (el: HTMLAudioElement) => void;
  onAudioError?: (el: HTMLAudioElement) => void;
  onPullAudio?: () => void;
  onRelinkAudio?: () => void;
  onOpenInAudio?: () => void;
}

function formatPlaybackTimestamp(rawSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(rawSeconds) ? rawSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const StreamSlotCard: React.FC<StreamSlotCardProps> = ({
  slot,
  stream,
  index,
  viewMode,
  gridDensity = 'comfortable',
  cleanPlayer,
  lowPowerMode = false,
  isDenseGrid = false,
  isDesktopGridViewport = true,
  isFirstRow = false,
  isLastRow = false,
  isPlaying,
  currentTime,
  duration,
  isGloballyMuted,
  completedLoops,
  loopTargetReached,
  isDragging,
  isAnyDragging,
  dropPosition,
  singleColDropAxis,
  canReorder,
  canDrag,
  isQueue = false,
  queueLabel,
  queueIndex = 0,
  queueCount = 1,
  queueItems = [],
  queueCoverLimit = 4,
  isSimultaneous = false,
  simultaneousPlayingCount = 0,
  onQueuePrev,
  onQueueNext,
  onStopQueue,
  onStopSlot,
  stopNonce = 0,
  onOpenQueueDrawer,
  cardRef,
  iframeRef,
  onIframeLoad,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  onHeaderTouchDragStart,
  onHeaderTouchDragMove,
  onHeaderTouchDragEnd,
  onHeaderTouchDragCancel,
  onTogglePlayPause,
  onSeek,
  onSaveTimestamp,
  onToggleMute,
  onChangeVolume,
  onChangePlaybackRate,
  onSetLoopMode,
  onChangeLoopCount,
  onResetLoop,
  onRemove,
  canSolo = false,
  isSoloed = false,
  onSoloToggle,
  onOpenContextMenu,
  matchedAudioTrack = null,
  audioPlaybackUrl = null,
  isAudioFileAvailable = false,
  canPullCloudAudio = false,
  isPullingAudio = false,
  audioRef,
  onAudioLoadedMetadata,
  onAudioTimeUpdate,
  onAudioPlay,
  onAudioPause,
  onAudioEnded,
  onAudioError,
  onPullAudio,
  onRelinkAudio,
  onOpenInAudio,
}) => {
  const isAudioStream = isAudioStreamItem(stream);
  const audioMissing = isAudioStream && !isAudioFileAvailable;
  const effectiveMuted = isGloballyMuted || slot.muted || slot.volume === 0;
  const displayedVolume = effectiveMuted ? 0 : slot.volume;
  const playbackRate = slot.playbackRate ?? 1;
  const isInfinite = slot.loopMode === 'infinite';
  const loopStatusText = isInfinite
    ? `${completedLoops}/∞ loops`
    : loopTargetReached
      ? `${completedLoops}/${slot.loopCount} done`
      : `${completedLoops}/${slot.loopCount} loops`;

  const isMixer = viewMode === 'mixer';
  const isTiles = viewMode === 'grid' && gridDensity === 'compact';
  const isTable = viewMode === 'table';
  const isAudioMode = viewMode === 'audio';
  const isMobileTable = isTable && !isDesktopGridViewport;
  const isMobileMixer = isMixer && !isDesktopGridViewport;
  const compactDense = isDenseGrid && !isMixer && !isTable && !isAudioMode && isDesktopGridViewport;

  const displayTitle = stream.customLabel || stream.title;
  const effectiveQueueLabel = isQueue ? (queueLabel?.trim() || `Queue (${queueCount})`) : '';
  const subtitleParts = isQueue
    ? [
        displayTitle,
        stream.channel || (isAudioStream ? 'Local Audio' : 'YouTube'),
        isMobileTable || isMobileMixer || (isAudioMode && !isDesktopGridViewport) ? '' : loopStatusText,
      ].filter(Boolean)
    : [
        stream.channel || (isAudioStream ? 'Local Audio' : 'YouTube'),
        isAudioStream && stream.audioFormat ? stream.audioFormat.toUpperCase() : stream.category || 'General',
        isMobileTable || isMobileMixer || (isAudioMode && !isDesktopGridViewport) ? '' : loopStatusText,
      ].filter(Boolean);

  const [tableExpanded, setTableExpanded] = useState(false);
  const isTableExpanded = isTable && isDesktopGridViewport && tableExpanded;

  useEffect(() => {
    if (!isTable || !isDesktopGridViewport) {
      setTableExpanded(false);
    }
  }, [isTable, isDesktopGridViewport]);

  const isOnline = useOnlineStatus();
  const { pushToast } = useWorkspace();
  const isVideoOffline = !isAudioStream && !isOnline;
  const [needsOfflineReload, setNeedsOfflineReload] = useState<boolean>(
    () => !isAudioStream && !isOnline,
  );
  const [iframeReloadNonce, setIframeReloadNonce] = useState(0);
  const showOfflinePoster = !isAudioStream && (!isOnline || needsOfflineReload);
  const displayPlaying = showOfflinePoster ? false : isPlaying;

  const [peekQueueMosaic, setPeekQueueMosaic] = useState(false);
  const prevDisplayPlayingRef = useRef(displayPlaying);
  useEffect(() => {
    if (!isQueue) {
      setPeekQueueMosaic(false);
    }
  }, [isQueue]);
  useEffect(() => {
    if (!prevDisplayPlayingRef.current && displayPlaying && peekQueueMosaic) {
      setPeekQueueMosaic(false);
    }
    prevDisplayPlayingRef.current = displayPlaying;
  }, [displayPlaying, peekQueueMosaic]);

  const isCompactQueueThumb = (isTable && !isTableExpanded) || isMobileMixer || isAudioMode;
  const canToggleQueueMosaicView =
    isQueue &&
    !isSimultaneous &&
    !isAudioStream &&
    !lowPowerMode &&
    !showOfflinePoster &&
    !isCompactQueueThumb &&
    displayPlaying;
  const showQueueMosaicOverlay =
    isQueue &&
    (isSimultaneous ||
      (!audioMissing &&
        (isCompactQueueThumb ||
          isAudioStream ||
          lowPowerMode ||
          showOfflinePoster ||
          !displayPlaying ||
          peekQueueMosaic)));
  const showActiveQueueCenterCover = Boolean(
    showQueueMosaicOverlay && !isCompactQueueThumb && displayPlaying && queueCount > 1,
  );
  const [hasActivatedIframe, setHasActivatedIframe] = useState(false);
  const lastStopNonceRef = useRef(stopNonce);

  useEffect(() => {
    if (displayPlaying && !isAudioStream && !isSimultaneous) {
      setHasActivatedIframe(true);
    }
  }, [displayPlaying, isAudioStream, isSimultaneous]);

  useEffect(() => {
    if (stopNonce !== lastStopNonceRef.current) {
      lastStopNonceRef.current = stopNonce;
      setHasActivatedIframe(false);
      wasIframeMountedRef.current = false;
      mountStartRef.current = { key: '', seconds: undefined };
      mountEmbedRef.current = { baseKey: '', videoKey: '', url: '' };
    }
  }, [stopNonce]);

  const stopHandler = onStopSlot ?? onStopQueue;
  const savedStartSecondsForStop =
    typeof stream.resumeSeconds === 'number' && stream.resumeSeconds > 0
      ? Math.floor(stream.resumeSeconds)
      : typeof stream.startSeconds === 'number' && stream.startSeconds > 0
        ? Math.floor(stream.startSeconds)
        : 0;
  const canStop =
    Boolean(stopHandler) &&
    (displayPlaying ||
      (lowPowerMode && hasActivatedIframe) ||
      currentTime > 0 ||
      savedStartSecondsForStop > 0 ||
      completedLoops > 0 ||
      (isQueue && isSimultaneous && simultaneousPlayingCount > 0));

  const handleStopQueueClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPeekQueueMosaic(false);
    setHasActivatedIframe(false);
    stopHandler?.();
  };

  const watchUrl = getYouTubeWatchUrl(stream);
  const cachedThumbUrl = useCachedStreamThumb(isAudioStream ? null : stream);
  const fallbackThumbUrl = cachedThumbUrl;
  const [thumbFailed, setThumbFailed] = useState(false);

  useEffect(() => {
    setThumbFailed(false);
  }, [stream.videoId, stream.thumbnailUrl, cachedThumbUrl]);

  useEffect(() => {
    if (isAudioStream) {
      setNeedsOfflineReload(false);
      return;
    }
    if (!isOnline) {
      setNeedsOfflineReload(true);
    }
  }, [isAudioStream, isOnline]);

  useEffect(() => {
    if (isOnline) {
      setThumbFailed(false);
    }
  }, [isOnline]);

  // Low-Power mode: mount iframe on first Play, keep mounted across Pause/Resume, unmount only on Stop
  const shouldMountIframe =
    !isAudioStream &&
    !isSimultaneous &&
    (!lowPowerMode || hasActivatedIframe || displayPlaying);

  // Track previous committed iframe mount state & videoId (StrictMode-safe via useEffect)
  const wasIframeMountedRef = useRef<boolean>(false);
  const lastVideoIdRef = useRef<string>(stream.videoId);

  // Capture initial start/resume offset once per fresh mount so auto-saving resumeSeconds
  // or live playback ticks never mutate the iframe URL or reload playback.
  const mountStartRef = useRef<{ key: string; seconds: number | undefined }>({
    key: '',
    seconds: undefined,
  });
  const savedStartSeconds =
    typeof stream.resumeSeconds === 'number' && stream.resumeSeconds > 0
      ? Math.floor(stream.resumeSeconds)
      : typeof stream.startSeconds === 'number' && stream.startSeconds > 0
        ? Math.floor(stream.startSeconds)
        : 0;

  // Freeze initial YouTube embed URL per mount so:
  // 1) toggling Low-Power later never interrupts an actively playing iframe
  // 2) YouTube -> YouTube Queue advances keep the iframe src frozen so loadVideoById plays seamlessly
  // 3) paused Low-Power iframes clear & remount fresh at the saved timestamp with autoplay=1 on Play
  const mountEmbedRef = useRef<{
    baseKey: string;
    videoKey: string;
    url: string;
  }>({
    baseKey: '',
    videoKey: '',
    url: '',
  });
  const embedBaseKey = `${slot.slotId}:${cleanPlayer ? 1 : 0}:${iframeReloadNonce}`;
  const embedVideoKey = `${embedBaseKey}:${stream.videoId}`;

  if (!shouldMountIframe) {
    mountStartRef.current = { key: '', seconds: undefined };
    mountEmbedRef.current = { baseKey: '', videoKey: '', url: '' };
  } else {
    const canReuseQueueIframe =
      isQueue &&
      wasIframeMountedRef.current &&
      mountEmbedRef.current.baseKey === embedBaseKey &&
      mountEmbedRef.current.url !== '';

    if (!canReuseQueueIframe && mountEmbedRef.current.videoKey !== embedVideoKey) {
      const videoChangedWhileUnmounted = lastVideoIdRef.current !== stream.videoId;
      const initialSec =
        !videoChangedWhileUnmounted && currentTime >= 1
          ? Math.floor(currentTime)
          : savedStartSeconds > 0
            ? savedStartSeconds
            : undefined;
      mountStartRef.current = { key: `${slot.slotId}:${stream.videoId}`, seconds: initialSec };
      mountEmbedRef.current = {
        baseKey: embedBaseKey,
        videoKey: embedVideoKey,
        url: buildYouTubeEmbedUrl(
          stream.videoId,
          cleanPlayer,
          initialSec,
          {
            lowPower: lowPowerMode,
            capMobileQuality: !isDesktopGridViewport,
            autoplay: isPlaying,
          },
        ),
      };
    }
  }

  useEffect(() => {
    wasIframeMountedRef.current = shouldMountIframe;
    if (shouldMountIframe) {
      lastVideoIdRef.current = stream.videoId;
    }
  }, [shouldMountIframe, stream.videoId]);

  // Manual numeric loop count draft & compact loop/speed dropdown state
  const [loopDraft, setLoopDraft] = useState(String(slot.loopCount));
  const [isEditingLoop, setIsEditingLoop] = useState(false);
  const [loopMenuOpen, setLoopMenuOpen] = useState(false);
  const [loopMenuPos, setLoopMenuPos] = useState<{
    left: number;
    top?: number;
    bottom?: number;
  } | null>(null);
  const loopTriggerRef = useRef<HTMLButtonElement | null>(null);
  const loopMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isEditingLoop) {
      setLoopDraft(String(slot.loopCount));
    }
  }, [slot.loopCount, isEditingLoop]);

  const commitLoopDraft = (closeMenuAfter = false) => {
    setIsEditingLoop(false);
    const parsed = parseInt(loopDraft, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      const clamped = Math.min(999, parsed);
      onChangeLoopCount(clamped);
      setLoopDraft(String(clamped));
    } else {
      setLoopDraft(String(slot.loopCount));
    }
    if (closeMenuAfter) {
      setLoopMenuOpen(false);
    }
  };

  const openOrToggleLoopMenu = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.stopPropagation();
    if (loopMenuOpen) {
      setLoopMenuOpen(false);
      return;
    }
    if (!isDesktopGridViewport) {
      setLoopMenuPos(null);
      setLoopMenuOpen(true);
      return;
    }
    const triggerEl = loopTriggerRef.current;
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    const menuWidth = 264;
    const left = Math.min(
      Math.max(8, window.innerWidth - menuWidth - 8),
      Math.max(8, rect.right - menuWidth),
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    if (spaceBelow >= 300 || spaceBelow >= rect.top) {
      setLoopMenuPos({ left, top: rect.bottom + 6 });
    } else {
      setLoopMenuPos({ left, bottom: window.innerHeight - rect.top + 6 });
    }
    setLoopMenuOpen(true);
  };

  useEffect(() => {
    if (!loopMenuOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        loopTriggerRef.current?.contains(target) ||
        loopMenuRef.current?.contains(target)
      ) {
        return;
      }
      setLoopMenuOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLoopMenuOpen(false);
        loopTriggerRef.current?.focus();
      }
    };

    const handleScrollOrResize = (e: Event) => {
      if (!isDesktopGridViewport) return;
      if (
        e.type === 'scroll' &&
        e.target instanceof Node &&
        loopMenuRef.current?.contains(e.target)
      ) {
        return;
      }
      setLoopMenuOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [loopMenuOpen, isDesktopGridViewport]);

  // Header-only drag guard (desktop HTML5 drag + mobile touch-hold)
  const dragAllowedFromHeaderRef = useRef(false);
  const didDragRef = useRef(false);
  const touchHoldRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    timerId: number | null;
    activated: boolean;
  } | null>(null);

  const onHeaderTouchCallbacksRef = useRef({
    onHeaderTouchDragMove,
    onHeaderTouchDragEnd,
    onHeaderTouchDragCancel,
  });
  onHeaderTouchCallbacksRef.current = {
    onHeaderTouchDragMove,
    onHeaderTouchDragEnd,
    onHeaderTouchDragCancel,
  };
  const touchWindowCleanupRef = useRef<(() => void) | null>(null);

  const detachTouchWindowListeners = () => {
    if (touchWindowCleanupRef.current) {
      touchWindowCleanupRef.current();
      touchWindowCleanupRef.current = null;
    }
  };

  const attachTouchWindowListeners = (pointerId: number) => {
    detachTouchWindowListeners();
    const onWinPointerMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const state = touchHoldRef.current;
      if (!state || !state.activated) return;
      onHeaderTouchCallbacksRef.current.onHeaderTouchDragMove(
        ev.clientX,
        ev.clientY,
      );
    };
    const onWinTouchMove = (ev: TouchEvent) => {
      if (touchHoldRef.current?.activated) {
        ev.preventDefault();
      }
    };
    const onWinPointerUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const state = touchHoldRef.current;
      if (!state) return;
      if (state.timerId !== null) window.clearTimeout(state.timerId);
      const wasActivated = state.activated;
      touchHoldRef.current = null;
      detachTouchWindowListeners();
      document.body.style.userSelect = '';
      document.body.style.webkitUserSelect = '';
      if (wasActivated) {
        onHeaderTouchCallbacksRef.current.onHeaderTouchDragEnd(
          ev.clientX,
          ev.clientY,
        );
      }
    };
    const onWinPointerCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const state = touchHoldRef.current;
      if (!state) return;
      if (state.timerId !== null) window.clearTimeout(state.timerId);
      const wasActivated = state.activated;
      touchHoldRef.current = null;
      detachTouchWindowListeners();
      document.body.style.userSelect = '';
      document.body.style.webkitUserSelect = '';
      if (wasActivated) {
        onHeaderTouchCallbacksRef.current.onHeaderTouchDragCancel();
      }
    };
    window.addEventListener('pointermove', onWinPointerMove, { passive: true });
    window.addEventListener('touchmove', onWinTouchMove, { passive: false });
    window.addEventListener('pointerup', onWinPointerUp);
    window.addEventListener('pointercancel', onWinPointerCancel);
    touchWindowCleanupRef.current = () => {
      window.removeEventListener('pointermove', onWinPointerMove);
      window.removeEventListener('touchmove', onWinTouchMove);
      window.removeEventListener('pointerup', onWinPointerUp);
      window.removeEventListener('pointercancel', onWinPointerCancel);
    };
  };

  useEffect(() => {
    return () => {
      if (touchHoldRef.current?.timerId !== null && touchHoldRef.current?.timerId !== undefined) {
        window.clearTimeout(touchHoldRef.current.timerId);
      }
      touchHoldRef.current = null;
      detachTouchWindowListeners();
    };
  }, []);

  const allowSlotDrag = canDrag ?? canReorder;

  const activateHeaderTouchDrag = (
    headerEl: HTMLElement,
    pointerId: number,
    clientX: number,
    clientY: number,
  ) => {
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }
    document.body.style.userSelect = 'none';
    document.body.style.webkitUserSelect = 'none';
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        // ignore
      }
    }
    try {
      headerEl.setPointerCapture(pointerId);
    } catch {
      // Window listeners still keep tracking even if capture is rejected on mobile
    }
    attachTouchWindowListeners(pointerId);
    onHeaderTouchDragStart(clientX, clientY);
  };

  const handleHeaderTouchPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!allowSlotDrag || e.pointerType === 'mouse') return;
    const targetEl = e.target as Element | null;
    const handleEl = targetEl?.closest('[data-slot-drag-handle="true"]');
    if (
      !handleEl &&
      targetEl?.closest('a, button, input, select, textarea')
    ) {
      return;
    }
    if (
      touchHoldRef.current?.timerId !== null &&
      touchHoldRef.current?.timerId !== undefined
    ) {
      window.clearTimeout(touchHoldRef.current.timerId);
    }
    const headerEl = e.currentTarget;
    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;

    // Dedicated grip handle starts touch drag immediately with zero hold delay
    if (handleEl) {
      e.stopPropagation();
      touchHoldRef.current = {
        pointerId,
        startX,
        startY,
        timerId: null,
        activated: true,
      };
      activateHeaderTouchDrag(headerEl, pointerId, startX, startY);
      return;
    }

    // Long-press anywhere on the card header activates touch drag
    const timerId = window.setTimeout(() => {
      if (
        !touchHoldRef.current ||
        touchHoldRef.current.pointerId !== pointerId
      ) {
        return;
      }
      touchHoldRef.current.activated = true;
      touchHoldRef.current.timerId = null;
      activateHeaderTouchDrag(headerEl, pointerId, startX, startY);
    }, 180);

    touchHoldRef.current = {
      pointerId,
      startX,
      startY,
      timerId,
      activated: false,
    };
  };

  const handleHeaderTouchPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const state = touchHoldRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    if (!state.activated) {
      const moved = Math.hypot(
        e.clientX - state.startX,
        e.clientY - state.startY,
      );
      if (moved > 9) {
        if (state.timerId !== null) {
          window.clearTimeout(state.timerId);
        }
        touchHoldRef.current = null;
      }
      return;
    }
    // Active drag moves are handled cleanly by the window pointermove listener
  };

  const handleHeaderTouchPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const state = touchHoldRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    if (state.timerId !== null) {
      window.clearTimeout(state.timerId);
    }
    const wasActivated = state.activated;
    touchHoldRef.current = null;
    detachTouchWindowListeners();
    document.body.style.userSelect = '';
    document.body.style.webkitUserSelect = '';
    if (wasActivated) {
      e.stopPropagation();
      onHeaderTouchDragEnd(e.clientX, e.clientY);
    }
  };

  const handleHeaderTouchPointerCancel = (e: React.PointerEvent<HTMLElement>) => {
    const state = touchHoldRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    if (state.timerId !== null) {
      window.clearTimeout(state.timerId);
    }
    const wasActivated = state.activated;
    touchHoldRef.current = null;
    detachTouchWindowListeners();
    document.body.style.userSelect = '';
    document.body.style.webkitUserSelect = '';
    if (wasActivated) {
      onHeaderTouchDragCancel();
    }
  };

  // Video overlay & Play-button touch-scroll guards
  const lastVideoPointerTypeRef = useRef<string>('mouse');
  const lastCardPointerTypeRef = useRef<string>('mouse');
  const playButtonPointerStartRef = useRef<{
    x: number;
    y: number;
    pointerType: string;
  } | null>(null);

  const triggerCardPlayPause = () => {
    if (!isAudioStream && !isOnline) {
      if (isPlaying) {
        onTogglePlayPause();
      }
      pushToast(
        "You're offline — reconnect to Wi-Fi or mobile data to play this stream.",
        'warning',
        { title: 'Stream offline', kind: 'offline' },
      );
      return;
    }
    if (!isAudioStream && needsOfflineReload) {
      setNeedsOfflineReload(false);
      setIframeReloadNonce((n) => n + 1);
      if (!isPlaying) {
        if (!isSimultaneous) setHasActivatedIframe(true);
        onTogglePlayPause();
      }
      return;
    }
    if (!isPlaying && !isAudioStream && !isSimultaneous) {
      setHasActivatedIframe(true);
    }
    onTogglePlayPause();
  };

  const handlePlayButtonPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    playButtonPointerStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      pointerType: e.pointerType,
    };
  };

  const handlePlayButtonClick = (e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    const start = playButtonPointerStartRef.current;
    playButtonPointerStartRef.current = null;
    if (start && start.pointerType !== 'mouse') {
      const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (moved > 8) return;
    }
    triggerCardPlayPause();
  };

  // Seekable progress bar hover + precision pointer scrub state
  // - Touch requires horizontal drag to seek (single-tap jump disabled to prevent accidental seeks)
  // - Dragging vertically away from the bar gears down scrub speed (1x -> 0.5x -> 0.25x -> 0.1x)
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [hoverFraction, setHoverFraction] = useState<number | null>(null);
  const [scrubFraction, setScrubFraction] = useState<number | null>(null);
  const [scrubSpeed, setScrubSpeed] = useState<number>(1);
  const [scrubStartSec, setScrubStartSec] = useState<number | null>(null);
  const activeScrubPointerIdRef = useRef<number | null>(null);
  const scrubTouchLockCleanupRef = useRef<(() => void) | null>(null);
  const scrubSessionRef = useRef<{
    pointerType: string;
    lastX: number;
    startY: number;
    frac: number;
    speed: number;
  } | null>(null);
  const pendingSeekTouchRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
  } | null>(null);

  const computeFraction = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const resolveScrubSpeedFromDeltaY = (absDy: number): number => {
    if (absDy >= 160) return 0.1;
    if (absDy >= 110) return 0.25;
    if (absDy >= 60) return 0.5;
    return 1;
  };

  const snapEdgeFraction = (frac: number): number => {
    if (frac <= 0.04) return 0;
    if (frac >= 0.985) return 1;
    return frac;
  };

  const detachScrubTouchLock = () => {
    if (scrubTouchLockCleanupRef.current) {
      scrubTouchLockCleanupRef.current();
      scrubTouchLockCleanupRef.current = null;
    }
  };

  const attachScrubTouchLock = () => {
    detachScrubTouchLock();
    const onWinTouchMove = (ev: TouchEvent) => {
      if (activeScrubPointerIdRef.current !== null) {
        ev.preventDefault();
      }
    };
    window.addEventListener('touchmove', onWinTouchMove, { passive: false });
    scrubTouchLockCleanupRef.current = () => {
      window.removeEventListener('touchmove', onWinTouchMove);
    };
  };

  useEffect(() => {
    return () => {
      detachScrubTouchLock();
    };
  }, []);

  const canSeek = duration > 0 && Number.isFinite(duration);
  const liveFraction = canSeek ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
  const isActivelyScrubbing = scrubFraction !== null;
  const displayedFraction = isActivelyScrubbing ? scrubFraction : liveFraction;
  const activeTooltipFraction = isActivelyScrubbing ? scrubFraction : hoverFraction;
  const tooltipSeconds =
    activeTooltipFraction !== null && canSeek ? activeTooltipFraction * duration : 0;
  const scrubDeltaSec =
    isActivelyScrubbing && scrubStartSec !== null && canSeek
      ? tooltipSeconds - scrubStartSec
      : null;

  const formatSignedDelta = (delta: number): string => {
    const sign = delta >= 0 ? '+' : '−';
    return `${sign}${formatPlaybackTimestamp(Math.abs(delta))}`;
  };

  const endSeekScrub = (commit: boolean) => {
    const rawFinalFrac = scrubSessionRef.current?.frac ?? scrubFraction;
    const finalFrac =
      rawFinalFrac !== null ? snapEdgeFraction(rawFinalFrac) : null;
    activeScrubPointerIdRef.current = null;
    pendingSeekTouchRef.current = null;
    scrubSessionRef.current = null;
    detachScrubTouchLock();
    setScrubFraction(null);
    setScrubStartSec(null);
    setScrubSpeed(1);
    if (commit && canSeek && finalFrac !== null) {
      onSeek(finalFrac * duration);
    }
  };

  const seekHandlers = {
    onPointerEnter: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!canSeek || e.pointerType !== 'mouse') return;
      setHoverFraction(computeFraction(e.clientX));
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!canSeek) return;
      if (activeScrubPointerIdRef.current === e.pointerId && scrubSessionRef.current) {
        const session = scrubSessionRef.current;
        if (session.pointerType === 'mouse') {
          const frac = snapEdgeFraction(computeFraction(e.clientX));
          session.frac = frac;
          session.lastX = e.clientX;
          setScrubFraction(frac);
          setHoverFraction(frac);
          return;
        }
        const el = trackRef.current;
        const width = el?.getBoundingClientRect().width || 1;
        const speed = resolveScrubSpeedFromDeltaY(Math.abs(e.clientY - session.startY));
        const dx = e.clientX - session.lastX;
        const nextFrac = snapEdgeFraction(
          Math.max(0, Math.min(1, session.frac + (dx / width) * speed)),
        );
        session.lastX = e.clientX;
        session.frac = nextFrac;
        if (speed !== session.speed) {
          session.speed = speed;
          setScrubSpeed(speed);
        }
        setScrubFraction(nextFrac);
        setHoverFraction(nextFrac);
        return;
      }
      const pending = pendingSeekTouchRef.current;
      if (pending && pending.pointerId === e.pointerId) {
        const dx = Math.abs(e.clientX - pending.startX);
        const dy = Math.abs(e.clientY - pending.startY);
        if (dy > 8 && dy > dx) {
          pendingSeekTouchRef.current = null;
          return;
        }
        if (dx >= 7 && dx >= dy) {
          pendingSeekTouchRef.current = null;
          activeScrubPointerIdRef.current = e.pointerId;
          attachScrubTouchLock();
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
              navigator.vibrate(10);
            } catch {
              // ignore
            }
          }
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          const initialSpeed = resolveScrubSpeedFromDeltaY(Math.abs(e.clientY - pending.startY));
          scrubSessionRef.current = {
            pointerType: e.pointerType,
            lastX: e.clientX,
            startY: pending.startY,
            frac: liveFraction,
            speed: initialSpeed,
          };
          setScrubStartSec(liveFraction * duration);
          setScrubSpeed(initialSpeed);
          setScrubFraction(liveFraction);
          setHoverFraction(liveFraction);
        }
        return;
      }
      if (e.pointerType === 'mouse') {
        setHoverFraction(computeFraction(e.clientX));
      }
    },
    onPointerLeave: () => {
      if (activeScrubPointerIdRef.current === null) {
        setHoverFraction(null);
      }
    },
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!canSeek) return;
      e.stopPropagation();
      if (e.pointerType === 'mouse') {
        activeScrubPointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        const frac = computeFraction(e.clientX);
        scrubSessionRef.current = {
          pointerType: 'mouse',
          lastX: e.clientX,
          startY: e.clientY,
          frac,
          speed: 1,
        };
        setScrubStartSec(liveFraction * duration);
        setScrubSpeed(1);
        setScrubFraction(frac);
        setHoverFraction(frac);
      } else {
        // Touch: arm drag only; single taps intentionally do NOT jump playback
        pendingSeekTouchRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
        };
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeScrubPointerIdRef.current === e.pointerId) {
        e.stopPropagation();
        endSeekScrub(true);
        return;
      }
      if (pendingSeekTouchRef.current?.pointerId === e.pointerId) {
        // Mobile single-tap jump intentionally disabled to avoid accidental seeks
        pendingSeekTouchRef.current = null;
      }
    },
    onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeScrubPointerIdRef.current === e.pointerId) {
        endSeekScrub(false);
      }
      if (pendingSeekTouchRef.current?.pointerId === e.pointerId) {
        pendingSeekTouchRef.current = null;
      }
      setHoverFraction(null);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!canSeek) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onSeek(Math.max(0, currentTime - 5));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onSeek(Math.min(duration, currentTime + 5));
      }
    },
  };

  const renderSeekPreviewPill = (positionClass: string) => {
    if (activeTooltipFraction === null || !canSeek) return null;
    const isTouchScrub =
      isActivelyScrubbing && scrubSessionRef.current?.pointerType !== 'mouse';

    const pillContent = (
      <>
        <span>
          {formatPlaybackTimestamp(tooltipSeconds)}
          <span style={{ color: 'var(--text-muted)' }}> / {formatPlaybackTimestamp(duration)}</span>
        </span>
        {scrubDeltaSec !== null && (
          <span
            className="text-[10.5px] font-semibold"
            style={{ color: 'var(--accent)' }}
          >
            {formatSignedDelta(scrubDeltaSec)}
          </span>
        )}
        {isTouchScrub && (
          <span
            className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            {scrubSpeed}×
          </span>
        )}
      </>
    );

    if (isTouchScrub && typeof document !== 'undefined') {
      return createPortal(
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-1/2 -translate-x-1/2 z-[95] rounded-xl border font-mono tabular-nums whitespace-nowrap flex items-center gap-2 px-3.5 py-2 text-xs font-semibold"
          style={{
            top: 'max(14px, calc(env(safe-area-inset-top, 0px) + 10px))',
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--accent)',
            color: 'var(--text-primary)',
            boxShadow: 'var(--shadow-popover)',
          }}
        >
          {pillContent}
        </div>,
        document.body,
      );
    }

    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute ${positionClass} -translate-x-1/2 rounded-lg border font-mono tabular-nums whitespace-nowrap z-30 flex items-center gap-1.5 ${
          isActivelyScrubbing ? 'px-2.5 py-1 text-[11px] font-semibold' : 'px-1.5 py-0.5 text-[10px]'
        }`}
        style={{
          left: `${Math.min(84, Math.max(16, activeTooltipFraction * 100))}%`,
          backgroundColor: 'var(--bg-elevated)',
          borderColor: isActivelyScrubbing ? 'var(--accent)' : 'var(--border-strong)',
          color: 'var(--text-primary)',
          boxShadow: 'var(--shadow-popover)',
        }}
      >
        {pillContent}
      </div>
    );
  };

  // Thin custom volume bar state (supports pan-y vertical scrolling on touch; shows % tooltip strictly while adjusting)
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

  const computeVolumeFromClientX = (clientX: number): number => {
    const el = volumeTrackRef.current;
    if (!el) return slot.volume;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return slot.volume;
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

  const renderFlushSeekBar = () => (
    <div
      ref={trackRef}
      data-progress-scrub="true"
      role="slider"
      tabIndex={canSeek ? 0 : -1}
      aria-label={`Seek position for ${displayTitle}`}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration || 0)}
      aria-valuenow={Math.round(currentTime || 0)}
      {...seekHandlers}
      className={`absolute inset-x-3 md:inset-x-0 bottom-0 z-20 h-8 flex items-end touch-pan-y select-none group/scrub ${
        canSeek ? 'cursor-pointer' : 'cursor-default opacity-60'
      }`}
    >
      {/* Elevated preview pill kept clear above thumb while scrubbing */}
      {renderSeekPreviewPill(isActivelyScrubbing ? 'bottom-12' : 'bottom-8')}

      {/* Visual track flush at bottom edge of video; expands prominently while scrubbing */}
      <div
        className={`relative w-full rounded-full md:rounded-none transition-[height] ${
          isActivelyScrubbing ? 'h-2' : 'h-[3px] group-hover/scrub:h-1.5'
        }`}
        style={{ backgroundColor: 'rgba(255, 255, 255, 0.28)' }}
      >
        <div className="absolute inset-0 overflow-hidden">
          <div
            className="h-full"
            style={{
              width: `${displayedFraction * 100}%`,
              backgroundColor: 'var(--accent)',
            }}
          />
        </div>

        {/* Playhead Dot: visible on touch devices, expands with halo ring while scrubbing */}
        {canSeek && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full transition-[opacity,transform,width,height] ${
              isActivelyScrubbing
                ? '!opacity-100 w-4 h-4 ring-4 ring-black/30'
                : 'w-2.5 h-2.5 opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/scrub:opacity-100 shadow-xs'
            }`}
            style={{
              left: `${displayedFraction * 100}%`,
              backgroundColor: 'var(--accent)',
            }}
          />
        )}
      </div>
    </div>
  );

  const renderInlineAudioSeekBar = () => {
    const activeSec =
      isActivelyScrubbing && canSeek
        ? scrubFraction * duration
        : currentTime > 0
          ? currentTime
          : savedStartSeconds;
    return (
      <div className="flex items-center gap-2 min-w-0">
        <span
          className="text-[10.5px] font-mono tabular-nums shrink-0"
          style={{ color: isPlaying || isActivelyScrubbing ? 'var(--accent)' : 'var(--text-muted)' }}
        >
          {formatPlaybackTimestamp(activeSec)}
        </span>
        <div
          ref={trackRef}
          data-progress-scrub="true"
          role="slider"
          tabIndex={canSeek ? 0 : -1}
          aria-label={`Seek position for ${displayTitle}`}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration || 0)}
          aria-valuenow={Math.round(currentTime || 0)}
          {...seekHandlers}
          className={`relative flex-1 min-w-0 h-7 flex items-center touch-pan-y select-none group/scrub ${
            canSeek ? 'cursor-pointer' : 'cursor-default opacity-50'
          }`}
        >
          {renderSeekPreviewPill(isActivelyScrubbing ? '-top-12' : '-top-7')}
          <div
            className={`relative w-full rounded-full overflow-hidden transition-[height] ${
              isActivelyScrubbing ? 'h-2' : 'h-1 group-hover/scrub:h-1.5'
            }`}
            style={{ backgroundColor: 'var(--border-strong)' }}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${displayedFraction * 100}%`,
                backgroundColor: 'var(--accent)',
              }}
            />
          </div>
          {canSeek && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full transition-[opacity,transform,width,height] ${
                isActivelyScrubbing
                  ? '!opacity-100 w-4 h-4 ring-4 ring-black/20'
                  : 'w-2.5 h-2.5 opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/scrub:opacity-100 shadow-xs'
              }`}
              style={{
                left: `${displayedFraction * 100}%`,
                backgroundColor: 'var(--accent)',
              }}
            />
          )}
        </div>
        <span
          className="text-[10.5px] font-mono tabular-nums shrink-0"
          style={{ color: 'var(--text-muted)' }}
        >
          {canSeek ? formatPlaybackTimestamp(duration) : '--:--'}
        </span>
      </div>
    );
  };

  const renderVolumeSlider = (options?: {
    consoleStyle?: boolean;
    mobileTall?: boolean;
  }) => {
    const consoleStyle = Boolean(options?.consoleStyle);
    const mobileTall = Boolean(options?.mobileTall);
    return (
      <div
        ref={volumeTrackRef}
        role="slider"
        tabIndex={0}
        aria-label={`Volume for ${displayTitle}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={displayedVolume}
        onPointerDown={(e) => {
          if (volumeToastTimerRef.current !== null) {
            window.clearTimeout(volumeToastTimerRef.current);
            volumeToastTimerRef.current = null;
          }
          if (e.pointerType === 'mouse') {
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
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            flashVolumeTooltip();
            onChangeVolume(Math.max(0, displayedVolume - 5));
          } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            flashVolumeTooltip();
            onChangeVolume(Math.min(100, displayedVolume + 5));
          }
        }}
        className={`relative flex-1 min-w-[44px] ${
          consoleStyle || mobileTall ? 'h-8 md:h-6' : 'h-6'
        } flex items-center touch-pan-y select-none cursor-pointer group/vol`}
      >
        {/* Numeric volume percentage popover shown strictly while adjusting */}
        {isAdjustingVolume && !consoleStyle && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-7 -translate-x-1/2 px-1.5 py-0.5 rounded-md border text-[10px] font-mono tabular-nums whitespace-nowrap z-30"
            style={{
              left: `${Math.min(90, Math.max(10, displayedVolume))}%`,
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
              boxShadow: 'var(--shadow-popover)',
            }}
          >
            {displayedVolume}%
          </div>
        )}

        {/* Horizontal track */}
        <div
          className={`relative w-full ${
            consoleStyle ? 'h-1.5' : 'h-1 group-hover/vol:h-1.5'
          } rounded-full overflow-hidden transition-[height]`}
          style={{ backgroundColor: 'var(--border-strong)' }}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${displayedVolume}%`,
              backgroundColor: effectiveMuted ? 'var(--text-muted)' : 'var(--accent)',
            }}
          />
        </div>

        {/* Thumb dot */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full transition-transform ${
            consoleStyle
              ? isAdjustingVolume
                ? 'w-4 h-4 scale-110 shadow-sm'
                : 'w-3.5 h-3.5 shadow-xs'
              : isAdjustingVolume
                ? 'w-3 h-3 scale-110'
                : 'w-2.5 h-2.5 group-hover/vol:scale-110'
          }`}
          style={{
            left: `${displayedVolume}%`,
            backgroundColor: effectiveMuted ? 'var(--text-muted)' : 'var(--accent)',
          }}
        />
      </div>
    );
  };

  const renderLoopControls = (compact: boolean, mobilePill = false) => {
    const isCustomRate = playbackRate !== 1;
    const hasCustomControls = !isInfinite || loopTargetReached || isCustomRate;
    const rates = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
    const summaryLabel = `${isInfinite ? '∞' : `${completedLoops}/${slot.loopCount}`}${
      onChangePlaybackRate ? ` · ${playbackRate}×` : ''
    }`;
    const mobileSheet = !isDesktopGridViewport;

    const panelBody = (
      <div className={mobileSheet ? 'space-y-4' : 'space-y-3'}>
        {/* Loop Mode Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Loop Mode
            </span>
            <span
              className="text-[11px] font-mono tabular-nums"
              style={{
                color: loopTargetReached ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {isInfinite ? 'Infinite' : `${completedLoops}/${slot.loopCount} done`}
            </span>
          </div>

          <div
            className="grid grid-cols-2 p-0.5 rounded-lg border"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              role="menuitemradio"
              aria-checked={isInfinite}
              onClick={() => onSetLoopMode('infinite')}
              className={`${
                mobileSheet ? 'h-9 text-xs' : 'h-7 text-[11px]'
              } rounded-md font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer`}
              style={{
                backgroundColor: isInfinite ? 'var(--bg-surface)' : 'transparent',
                color: isInfinite ? 'var(--accent)' : 'var(--text-secondary)',
                boxShadow: isInfinite ? '0 1px 2px rgba(0,0,0,0.08)' : undefined,
              }}
            >
              <InfinityIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Infinite</span>
            </button>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={!isInfinite}
              onClick={() => {
                if (isInfinite) {
                  onChangeLoopCount(Math.max(1, slot.loopCount || 3));
                }
              }}
              className={`${
                mobileSheet ? 'h-9 text-xs' : 'h-7 text-[11px]'
              } rounded-md font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer`}
              style={{
                backgroundColor: !isInfinite ? 'var(--bg-surface)' : 'transparent',
                color: !isInfinite ? 'var(--accent)' : 'var(--text-secondary)',
                boxShadow: !isInfinite ? '0 1px 2px rgba(0,0,0,0.08)' : undefined,
              }}
            >
              <Repeat className="w-3.5 h-3.5 shrink-0" />
              <span>Count</span>
            </button>
          </div>

          {/* Repeat Presets + Custom Input */}
          <div className="grid grid-cols-3 gap-1.5">
            {[3, 5, 10].map((preset) => {
              const activePreset = !isInfinite && slot.loopCount === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    onChangeLoopCount(preset);
                    setLoopDraft(String(preset));
                  }}
                  className={`${
                    mobileSheet ? 'h-9 text-xs' : 'h-7 text-[11px]'
                  } rounded-lg border font-mono tabular-nums font-semibold transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]`}
                  style={{
                    backgroundColor: activePreset
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-subtle)',
                    borderColor: activePreset
                      ? 'var(--accent)'
                      : 'var(--border-subtle)',
                    color: activePreset ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  {preset}×
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={3}
              value={loopDraft}
              placeholder="Custom"
              onFocus={(e) => {
                setIsEditingLoop(true);
                e.currentTarget.select();
              }}
              onChange={(e) => {
                const digitsOnly = e.target.value.replace(/\D+/g, '').slice(0, 3);
                setLoopDraft(digitsOnly);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitLoopDraft(false);
                }
              }}
              onBlur={() => commitLoopDraft(false)}
              className={`flex-1 min-w-0 ${
                mobileSheet ? 'h-9 text-sm px-3' : 'h-7 text-xs px-2'
              } rounded-lg border bg-[var(--bg-surface-subtle)] font-mono tabular-nums outline-none focus:border-[var(--accent)]`}
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
              aria-label={`Custom loop count for ${displayTitle}`}
            />
            <button
              type="button"
              onClick={() => commitLoopDraft(false)}
              className={`${
                mobileSheet ? 'h-9 px-3.5 text-xs' : 'h-7 px-2.5 text-[11px]'
              } rounded-lg border font-medium transition-colors cursor-pointer shrink-0 hover:bg-[var(--bg-surface-hover)]`}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              Set
            </button>
          </div>
        </div>

        {/* Playback Speed Section */}
        {onChangePlaybackRate && (
          <>
            <div className="border-t" style={{ borderColor: 'var(--border-subtle)' }} />
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Playback Speed
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums font-medium"
                  style={{
                    color: isCustomRate ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {playbackRate}×
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {rates.map((rate) => {
                  const active = playbackRate === rate;
                  return (
                    <button
                      key={rate}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => onChangePlaybackRate(rate)}
                      className={`${
                        mobileSheet ? 'h-9 text-xs' : 'h-7 text-[11px]'
                      } rounded-lg border font-mono tabular-nums font-semibold transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] flex items-center justify-center gap-1`}
                      style={{
                        backgroundColor: active
                          ? 'var(--accent-soft)'
                          : 'var(--bg-surface-subtle)',
                        borderColor: active
                          ? 'var(--accent)'
                          : 'var(--border-subtle)',
                        color: active ? 'var(--accent)' : 'var(--text-primary)',
                      }}
                    >
                      <span>{rate}×</span>
                      {active && <Check className="w-3 h-3 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        <div className="border-t" style={{ borderColor: 'var(--border-subtle)' }} />

        {/* Reset Loop Action */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onResetLoop();
            setLoopMenuOpen(false);
          }}
          className={`w-full ${
            mobileSheet ? 'h-10 text-sm' : 'h-8 text-xs'
          } px-3 rounded-lg font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]`}
          style={{
            backgroundColor: loopTargetReached
              ? 'var(--accent-soft)'
              : 'var(--bg-surface-subtle)',
            color: loopTargetReached ? 'var(--accent)' : 'var(--text-primary)',
          }}
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span>{loopTargetReached ? 'Reset Loops & Replay' : 'Reset Loops'}</span>
        </button>
      </div>
    );

    return (
      <div className="shrink-0">
        <button
          ref={loopTriggerRef}
          type="button"
          onClick={openOrToggleLoopMenu}
          aria-haspopup={mobileSheet ? 'dialog' : 'menu'}
          aria-expanded={loopMenuOpen}
          aria-label={`Controls for ${displayTitle}: ${summaryLabel}`}
          title={`Controls (${summaryLabel})`}
          className={`${
            mobilePill
              ? 'h-8 w-8 rounded-full md:h-6.5 md:w-6.5 md:rounded-lg'
              : compact
                ? 'h-6.5 w-6.5 rounded-lg'
                : 'h-7 w-7 rounded-lg'
          } relative border font-medium inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]`}
          style={{
            backgroundColor:
              loopMenuOpen || hasCustomControls
                ? 'var(--accent-soft)'
                : 'var(--bg-surface-subtle)',
            borderColor:
              loopMenuOpen || hasCustomControls
                ? 'var(--accent)'
                : 'var(--border-subtle)',
            color:
              loopMenuOpen || hasCustomControls
                ? 'var(--accent)'
                : 'var(--text-secondary)',
          }}
        >
          <SlidersHorizontal
            className={`${compact && !mobilePill ? 'w-3 h-3' : 'w-3.5 h-3.5'} shrink-0`}
          />
        </button>

        {loopMenuOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            mobileSheet ? (
              <div className="fixed inset-0 z-[90] flex flex-col justify-end">
                <div
                  aria-hidden="true"
                  className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
                  onClick={() => setLoopMenuOpen(false)}
                />
                <div
                  ref={loopMenuRef}
                  data-slot-loop-menu="true"
                  role="dialog"
                  aria-modal="true"
                  aria-label={`Playback controls for ${displayTitle}`}
                  onClick={(e) => e.stopPropagation()}
                  className="relative z-[95] w-full max-h-[82vh] overflow-y-auto rounded-t-2xl border-t px-4 pt-2 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                    boxShadow: '0 -12px 32px rgba(0,0,0,0.3)',
                  }}
                >
                  <div className="flex justify-center pt-0.5 pb-1">
                    <span
                      className="w-9 h-1 rounded-full"
                      style={{ backgroundColor: 'var(--border-strong)' }}
                    />
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div
                        className="text-sm font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Controls
                      </div>
                      <div
                        className="text-xs truncate"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {displayTitle}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLoopMenuOpen(false)}
                      aria-label="Close controls"
                      className="h-8 w-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: 'var(--bg-surface-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {panelBody}
                </div>
              </div>
            ) : loopMenuPos ? (
              <div
                ref={loopMenuRef}
                data-slot-loop-menu="true"
                role="menu"
                aria-label={`Playback controls for ${displayTitle}`}
                onClick={(e) => e.stopPropagation()}
                className="fixed z-[70] w-[264px] rounded-xl border p-3 space-y-3"
                style={{
                  left: loopMenuPos.left,
                  top: loopMenuPos.top,
                  bottom: loopMenuPos.bottom,
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  boxShadow: 'var(--shadow-popover)',
                }}
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span
                    className="inline-flex items-center gap-1.5 text-xs font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    <span>Controls</span>
                  </span>
                  <span
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {summaryLabel}
                  </span>
                </div>
                {panelBody}
              </div>
            ) : null,
            document.body,
          )}
      </div>
    );
  };

  return (
    <article
      ref={cardRef}
      onPointerDownCapture={(e) => {
        lastCardPointerTypeRef.current = e.pointerType;
      }}
      onMouseDownCapture={(e) => {
        if (!allowSlotDrag) {
          dragAllowedFromHeaderRef.current = false;
          e.currentTarget.draggable = false;
          return;
        }
        const targetEl = e.target instanceof Element ? e.target : null;
        const inHeader = Boolean(targetEl?.closest('[data-slot-drag-header="true"]'));
        const blockedControl = Boolean(
          targetEl?.closest('input, textarea, button, select, iframe, a, [data-progress-scrub="true"]'),
        );
        const allowDrag = inHeader && !blockedControl;
        dragAllowedFromHeaderRef.current = allowDrag;
        e.currentTarget.draggable = allowDrag;
      }}
      onMouseUpCapture={(e) => {
        dragAllowedFromHeaderRef.current = false;
        e.currentTarget.draggable = false;
      }}
      onDragStart={(e) => {
        if (!allowSlotDrag || !dragAllowedFromHeaderRef.current) {
          e.preventDefault();
          return;
        }
        didDragRef.current = true;
        onDragStart(e);
      }}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={(e) => {
        dragAllowedFromHeaderRef.current = false;
        e.currentTarget.draggable = false;
        window.setTimeout(() => {
          didDragRef.current = false;
        }, 0);
        onDragEnd();
      }}
      onContextMenu={(e) => {
        if (touchHoldRef.current || lastCardPointerTypeRef.current === 'touch') {
          e.preventDefault();
          return;
        }
        if (!onOpenContextMenu) return;
        const targetEl = e.target instanceof Element ? e.target : null;
        if (
          targetEl?.closest(
            'input, textarea, select, [data-slot-loop-menu="true"]',
          )
        ) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        onOpenContextMenu(e.clientX, e.clientY);
      }}
      className={`group relative transition-colors duration-150 ${
        isTable
          ? `${!isLastRow ? 'border-b' : ''} ${
              isFirstRow ? 'rounded-t-[11px] md:rounded-t-none' : ''
            } ${isLastRow ? 'rounded-b-[11px]' : ''} ${
              isQueue ? 'border-l-2' : ''
            } hover:bg-[var(--bg-surface-hover)]/40`
          : isQueue
            ? 'rounded-tl-none rounded-tr-xl rounded-b-xl border'
            : 'rounded-xl border'
      } ${isDragging ? 'opacity-45 scale-[0.98]' : isVideoOffline ? 'opacity-80' : ''} ${
        dropPosition
          ? 'ring-1 ring-[var(--accent)]/60 ring-offset-1 ring-offset-[var(--bg-canvas)] z-10'
          : ''
      }`}
      style={{
        order: index,
        backgroundColor: isTable
          ? isDragging
            ? 'var(--bg-surface)'
            : isQueue
              ? 'color-mix(in srgb, var(--accent) 4%, transparent)'
              : 'transparent'
          : 'var(--bg-surface)',
        borderColor: dropPosition
          ? 'var(--accent)'
          : isQueue && !isTable
            ? 'color-mix(in srgb, var(--accent) 36%, var(--border-subtle))'
            : 'var(--border-subtle)',
        ...(isTable && isQueue
          ? {
              borderLeftColor: 'var(--accent)',
            }
          : {}),
      }}
    >
      {/* Seamless flush-left folder tab silhouette matching the card header background and border */}
      {isQueue && !isTable && (() => {
        const tabBorderColor = dropPosition
          ? 'var(--accent)'
          : 'color-mix(in srgb, var(--accent) 36%, var(--border-subtle))';
        const tabFillColor =
          isAudioMode || isMobileMixer
            ? 'var(--bg-surface)'
            : 'color-mix(in srgb, var(--accent) 6%, var(--bg-surface-subtle))';
        return (
          <svg
            aria-hidden="true"
            width="76"
            height="10"
            viewBox="0 0 76 10"
            fill="none"
            className="pointer-events-none absolute -top-[8px] -left-[1px] z-[2] overflow-visible"
          >
            {/* Fill extends 1px below the card's top border to seamlessly erase the border seam */}
            <path
              d="M 0 10 V 8 C 0 3.6 3.4 0.5 8 0.5 H 51 C 57.2 0.5 59.5 7.5 66 7.5 H 76 V 10 Z"
              fill={tabFillColor}
            />
            {/* Continuous outer contour joining left vertical border to horizontal top border */}
            <path
              d="M 0.5 10 V 8 C 0.5 3.6 3.6 0.5 8 0.5 H 51 C 57.2 0.5 59.5 7.5 66 7.5 H 76"
              stroke={tabBorderColor}
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        );
      })()}

      {/* Directional accent insertion bar when reordering */}
      {(dropPosition === 'before' || dropPosition === 'after') && (
        <div
          aria-hidden="true"
          className={
            singleColDropAxis
              ? `pointer-events-none absolute inset-x-2 h-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-30 ${
                  isTable
                    ? dropPosition === 'before'
                      ? '-top-[2px]'
                      : '-bottom-[2px]'
                    : dropPosition === 'before'
                      ? '-top-1.5'
                      : '-bottom-1.5'
                }`
              : `pointer-events-none absolute top-1.5 bottom-1.5 w-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-30 ${
                  dropPosition === 'before' ? '-left-1.5' : '-right-1.5'
                }`
          }
        />
      )}

      {/* Center Drop-to-Queue overlay ring */}
      {dropPosition === 'queue' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-tl-none rounded-tr-xl rounded-b-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)]/30 backdrop-blur-[1px] z-30 flex items-center justify-center"
        >
          <div
            className="px-3 py-1.5 rounded-full border shadow-lg inline-flex items-center gap-1.5 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
            }}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{isQueue ? 'Add to Queue' : 'Group into Queue'}</span>
          </div>
        </div>
      )}

      <div
        className={
          isTable
            ? 'px-2.5 py-2 md:px-3 md:py-2 grid grid-cols-[64px_minmax(0,1fr)_auto] md:grid-cols-[72px_minmax(0,1fr)_minmax(32px,auto)_32px_92px_98px_58px] items-center gap-x-2.5 md:gap-x-2 gap-y-1.5'
            : isMixer
              ? `grid grid-cols-[72px_minmax(0,1fr)] items-center gap-x-2.5 gap-y-2 p-2.5 md:p-0 md:gap-0 md:flex md:flex-row ${isQueue ? 'rounded-tl-none rounded-tr-[11px] rounded-b-[11px]' : 'rounded-[11px]'} overflow-hidden`
              : isAudioMode
                ? `grid grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 p-2.5 md:flex md:flex-row md:items-center md:gap-3.5 md:px-3.5 md:py-2.5 ${isQueue ? 'rounded-tl-none rounded-tr-[11px] rounded-b-[11px]' : 'rounded-[11px]'} overflow-hidden`
                : `${isQueue ? 'rounded-tl-none rounded-tr-[11px] rounded-b-[11px]' : 'rounded-[11px]'} overflow-hidden flex flex-col`
        }
      >
        {/* Video Frame (kept continuously mounted in identical DOM path across Grid / Tiles / Mixer / Audio / Table so audio never drops) */}
        <div
          className={
            isTable
              ? isTableExpanded
                ? 'md:col-start-1 md:col-span-7 md:row-start-2 md:mt-1.5 md:w-[440px] md:max-w-full rounded-lg overflow-hidden shrink-0 flex flex-col'
                : 'col-start-1 row-start-1 w-[64px] h-[36px] md:w-[72px] md:h-[40px] rounded-md overflow-hidden shrink-0 flex flex-col'
              : isMixer
                ? 'col-start-1 row-start-1 w-[72px] rounded-lg overflow-hidden md:rounded-none md:w-48 lg:w-52 shrink-0 md:order-1 flex flex-col'
                : isAudioMode
                  ? 'col-start-1 row-start-1 w-[84px] sm:w-[96px] md:w-[116px] rounded-lg overflow-hidden shrink-0 flex flex-col self-center'
                  : 'w-full order-2 flex flex-col'
          }
        >
          <div className="relative w-full aspect-video bg-black">
            <div className="absolute inset-0 overflow-hidden">
              {isAudioStream ? (
                <>
                  {!isSimultaneous && isAudioFileAvailable && audioPlaybackUrl && (
                    <audio
                      ref={audioRef}
                      src={audioPlaybackUrl}
                      preload="metadata"
                      onLoadedMetadata={(e) => onAudioLoadedMetadata?.(e.currentTarget)}
                      onTimeUpdate={(e) => onAudioTimeUpdate?.(e.currentTarget)}
                      onPlay={(e) => onAudioPlay?.(e.currentTarget)}
                      onPause={(e) => onAudioPause?.(e.currentTarget)}
                      onEnded={(e) => onAudioEnded?.(e.currentTarget)}
                      onError={(e) => onAudioError?.(e.currentTarget)}
                    />
                  )}
                  <div className="w-full h-full bg-neutral-950 relative overflow-hidden">
                    <AudioArtwork
                      title={displayTitle}
                      artist={matchedAudioTrack?.artist || stream.channel || 'Local Audio'}
                      format={matchedAudioTrack?.format || stream.audioFormat || 'mp3'}
                      coverDataUrl={matchedAudioTrack?.coverDataUrl ?? null}
                      paletteIndex={matchedAudioTrack?.coverPaletteIndex ?? index}
                      coverStyle={matchedAudioTrack?.coverStyle}
                      aspect="video"
                      isPlaying={isPlaying}
                      lowPowerMode={lowPowerMode}
                      className="w-full h-full !rounded-none !border-0"
                    />
                    {audioMissing && (
                      <div
                        className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 p-2.5 text-center"
                        style={{ backgroundColor: 'rgba(10, 10, 12, 0.82)' }}
                      >
                        {(isTable && !isTableExpanded) || isMobileMixer || isAudioMode ? (
                          <AlertTriangle
                            className="w-4 h-4 shrink-0"
                            style={{ color: 'var(--warning)' }}
                            aria-label="Missing audio file"
                          />
                        ) : (
                          <>
                            <div
                              className="inline-flex items-center gap-1.5 text-[11px] font-semibold"
                              style={{ color: 'var(--warning)' }}
                            >
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>Missing audio file</span>
                            </div>
                            {!isTiles && !compactDense && (stream.audioFileName || matchedAudioTrack?.fileName) && (
                              <p className="text-[10px] text-white/70 truncate max-w-[90%] font-mono">
                                {matchedAudioTrack?.fileName || stream.audioFileName}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5">
                              {onPullAudio && (
                                <button
                                  type="button"
                                  disabled={!canPullCloudAudio || isPullingAudio}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onPullAudio();
                                  }}
                                  title={
                                    canPullCloudAudio
                                      ? 'Pull audio file from Cloudflare R2'
                                      : 'Audio R2 Pull unavailable (configure R2 or disable GitHub Gist Sync)'
                                  }
                                  className={`${
                                    isTiles || compactDense
                                      ? 'h-6.5 px-2 text-[10px]'
                                      : 'h-7 px-2.5 text-[11px]'
                                  } rounded-md font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed`}
                                  style={{
                                    backgroundColor: 'var(--accent)',
                                    color: 'var(--accent-contrast)',
                                  }}
                                >
                                  {isPullingAudio ? (
                                    <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                                  ) : (
                                    <CloudDownload className="w-3 h-3 shrink-0" />
                                  )}
                                  <span>{isPullingAudio ? 'Pulling…' : 'Pull'}</span>
                                </button>
                              )}
                              {onRelinkAudio && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onRelinkAudio();
                                  }}
                                  className={`${
                                    isTiles || compactDense
                                      ? 'h-6.5 px-2 text-[10px]'
                                      : 'h-7 px-2.5 text-[11px]'
                                  } rounded-md border border-white/25 bg-black/55 hover:bg-black/75 text-white font-medium inline-flex items-center gap-1 transition-colors cursor-pointer`}
                                >
                                  <Link2 className="w-3 h-3 shrink-0" />
                                  <span>Relink</span>
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </>
              ) : showOfflinePoster ? (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 z-[5] bg-neutral-950 select-none overflow-hidden"
                >
                  {!thumbFailed && fallbackThumbUrl ? (
                    <img
                      src={fallbackThumbUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={() => setThumbFailed(true)}
                      className={`w-full h-full object-cover ${
                        isVideoOffline ? 'opacity-70' : 'opacity-90'
                      }`}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-neutral-900 text-white/40">
                      <WifiOff
                        className={
                          (isTable && !isTableExpanded) || isMobileMixer || isAudioMode
                            ? 'w-3.5 h-3.5'
                            : 'w-6 h-6'
                        }
                      />
                    </div>
                  )}
                  <div
                    className={`absolute inset-0 ${
                      isVideoOffline
                        ? 'bg-gradient-to-t from-black/75 via-black/30 to-black/35'
                        : 'bg-gradient-to-t from-black/55 via-transparent to-black/25'
                    }`}
                  />
                  {isAudioMode && !isVideoOffline && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <span className="w-8 h-8 rounded-full bg-black/65 border border-white/20 text-white flex items-center justify-center shadow-sm">
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      </span>
                    </div>
                  )}
                  {isVideoOffline && (
                    <span
                      title="Offline — reconnect to stream"
                      aria-label="Offline"
                      className={`pointer-events-none absolute z-20 inline-flex items-center justify-center rounded-md bg-black/75 border border-white/15 text-amber-300 shadow-sm ${
                        (isTable && !isTableExpanded) || isMobileMixer || isAudioMode
                          ? 'top-1 right-1 w-5 h-5'
                          : isTable && isTableExpanded
                            ? 'bottom-2 right-2 w-6 h-6'
                            : 'top-2 right-2 w-6 h-6'
                      }`}
                    >
                      <WifiOff
                        className={
                          (isTable && !isTableExpanded) || isMobileMixer || isAudioMode
                            ? 'w-2.5 h-2.5'
                            : 'w-3.5 h-3.5'
                        }
                      />
                    </span>
                  )}
                </div>
              ) : isSimultaneous ? (
                <div className="absolute inset-0 bg-neutral-950" aria-hidden="true" />
              ) : (
                <>
                  {shouldMountIframe && (
                    <iframe
                      key={`${slot.slotId}-${iframeReloadNonce}`}
                      ref={iframeRef}
                      onLoad={(e) => onIframeLoad(e.currentTarget)}
                      src={mountEmbedRef.current.url}
                      title={displayTitle}
                      className={
                        lowPowerMode || isAudioMode
                          ? 'absolute bottom-0 right-0 w-px h-px opacity-0 pointer-events-none border-0'
                          : `absolute inset-0 w-full h-full border-0 ${
                              cleanPlayer || isAnyDragging || (isTable && !isTableExpanded) || isMobileMixer
                                ? 'pointer-events-none'
                                : ''
                            }`
                      }
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  )}
                  {(lowPowerMode || isAudioMode) && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 z-[5] bg-neutral-950 select-none overflow-hidden"
                    >
                      {!thumbFailed && fallbackThumbUrl ? (
                        <img
                          src={fallbackThumbUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          onError={() => setThumbFailed(true)}
                          className="w-full h-full object-cover opacity-80"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-neutral-900 text-white/45">
                          <Headphones className={(isTable && !isTableExpanded) || isMobileMixer || isAudioMode ? 'w-4 h-4' : 'w-7 h-7'} />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/35" />
                      {isAudioMode ? (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <span className="w-8 h-8 rounded-full bg-black/65 border border-white/20 text-white flex items-center justify-center shadow-sm">
                            {displayPlaying ? (
                              <Pause className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                            )}
                          </span>
                        </div>
                      ) : (isTable && !isTableExpanded) || isMobileMixer ? (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          {!isDesktopGridViewport ? (
                            displayPlaying ? (
                              <Pause className="w-4 h-4 text-white fill-current drop-shadow" />
                            ) : (
                              <Play className="w-4 h-4 text-white fill-current ml-0.5 drop-shadow" />
                            )
                          ) : (
                            <Headphones className="w-3.5 h-3.5 text-white/90 drop-shadow" />
                          )}
                        </div>
                      ) : (
                        <div
                          className={`pointer-events-none absolute left-2.5 flex items-center gap-1.5 text-white/90 font-medium drop-shadow ${
                            isTiles || compactDense ? 'bottom-3 text-[10px]' : 'bottom-3.5 text-[11px]'
                          }`}
                        >
                          <Headphones className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {isTiles || compactDense
                              ? 'Audio'
                              : 'Audio only · Low-Power'}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
              {/* 2x2 Folder Mosaic overlay for Queue Folder Cards (keeps iframe & audio continuously mounted underneath) */}
              {showQueueMosaicOverlay && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 z-[6] bg-neutral-950 select-none overflow-hidden"
                >
                  <QueueMosaicCover
                    items={queueItems}
                    maxCovers={queueCoverLimit}
                    compact={(isTable && !isTableExpanded) || isMobileMixer}
                    lowPowerMode={lowPowerMode}
                    isPlaying={displayPlaying}
                    activeItem={isQueue ? { stream, matchedAudioTrack } : null}
                    activeIndex={queueIndex}
                    totalCount={queueCount}
                  />
                  {!isCompactQueueThumb && (
                    <div
                      className={`pointer-events-none absolute inset-0 ${
                        isVideoOffline
                          ? 'bg-gradient-to-t from-black/75 via-black/25 to-black/30'
                          : lowPowerMode && !isAudioStream
                            ? 'bg-gradient-to-t from-black/75 via-black/20 to-black/25'
                            : 'bg-gradient-to-t from-black/45 via-transparent to-black/20'
                      }`}
                    />
                  )}
                  {isVideoOffline && (
                    <span
                      title="Offline — reconnect to stream"
                      aria-label="Offline"
                      className={`pointer-events-none absolute z-20 inline-flex items-center justify-center rounded-md bg-black/75 border border-white/15 text-amber-300 shadow-sm ${
                        isCompactQueueThumb
                          ? 'top-1 right-1 w-4.5 h-4.5'
                          : isTable && isTableExpanded
                            ? 'bottom-2 right-2 w-6 h-6'
                            : 'top-2 right-2 w-6 h-6'
                      }`}
                    >
                      <WifiOff className={isCompactQueueThumb ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'} />
                    </span>
                  )}
                  {!isCompactQueueThumb && lowPowerMode && !isAudioStream && !isVideoOffline && (
                    <div
                      className={`pointer-events-none absolute left-2.5 flex items-center gap-1.5 text-white/95 font-medium drop-shadow ${
                        isTiles || compactDense ? 'bottom-3 text-[10px]' : 'bottom-3.5 text-[11px]'
                      }`}
                    >
                      <Headphones className="w-3.5 h-3.5 shrink-0" />
                      <span>{isTiles || compactDense ? 'Audio' : 'Audio only · Low-Power'}</span>
                    </div>
                  )}
                  {displayPlaying && !isCompactQueueThumb && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-[var(--accent)]"
                    />
                  )}
                </div>
              )}

              {showQueueMosaicOverlay && !isCompactQueueThumb && onOpenQueueDrawer ? (
                /* Clicking the Queue Folder mosaic opens the Queue Drawer; Play button starts playback */
                <button
                  type="button"
                  onPointerDown={(e) => {
                    didDragRef.current = false;
                    lastVideoPointerTypeRef.current = e.pointerType;
                  }}
                  onClick={(e) => {
                    if (isAnyDragging || didDragRef.current) return;
                    e.stopPropagation();
                    onOpenQueueDrawer();
                  }}
                  title={`Open queue folder: ${effectiveQueueLabel}`}
                  aria-label={`Open queue folder ${effectiveQueueLabel}`}
                  className={`group/mosaic absolute inset-0 z-10 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)] ${
                    showActiveQueueCenterCover
                      ? 'bg-black/0 hover:bg-black/15'
                      : 'bg-black/0 hover:bg-black/30'
                  }`}
                >
                  {!showActiveQueueCenterCover && (
                    <span className="opacity-0 group-hover/mosaic:opacity-100 transition-opacity inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 text-white border border-white/20 text-[11px] font-medium shadow-md">
                      <Folder className="w-3 h-3 shrink-0" />
                      <span>Open queue</span>
                    </span>
                  )}
                </button>
              ) : isAudioMode ? (
                isQueue && onOpenQueueDrawer ? (
                  <button
                    type="button"
                    onPointerDown={() => {
                      didDragRef.current = false;
                    }}
                    onClick={(e) => {
                      if (isAnyDragging || didDragRef.current) return;
                      e.stopPropagation();
                      onOpenQueueDrawer();
                    }}
                    title={`Open queue folder: ${effectiveQueueLabel}`}
                    aria-label={`Open queue folder ${effectiveQueueLabel}`}
                    className="group/audiothumb absolute inset-0 z-10 flex items-center justify-center bg-black/0 hover:bg-black/35 transition-colors touch-pan-y select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]"
                  >
                    <span className="opacity-0 group-hover/audiothumb:opacity-100 transition-opacity w-6 h-6 rounded-full bg-black/75 text-white border border-white/20 flex items-center justify-center shadow-xs">
                      <Folder className="w-3 h-3" />
                    </span>
                  </button>
                ) : (
                  !audioMissing && (
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        didDragRef.current = false;
                        handlePlayButtonPointerDown(e);
                      }}
                      onClick={(e) => {
                        if (isAnyDragging || didDragRef.current) return;
                        handlePlayButtonClick(e);
                      }}
                      aria-label={isPlaying ? `Pause ${displayTitle}` : `Play ${displayTitle}`}
                      aria-pressed={isPlaying}
                      className="absolute inset-0 z-10 touch-pan-y select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)] group/audiothumb"
                    >
                      {isAudioStream && (
                        <span className="sr-only">
                          {isPlaying ? 'Pause' : 'Play'}
                        </span>
                      )}
                    </button>
                  )
                )
              ) : (isTable && !isTableExpanded) || isMobileMixer ? (
                /* Desktop-only inline expand overlay in Table mode; on mobile Table & Mobile Mixer, tapping mini preview toggles play/pause (or opens queue drawer on mobile mixer queue) */
                isDesktopGridViewport ? (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      lastVideoPointerTypeRef.current = e.pointerType;
                      didDragRef.current = false;
                    }}
                    onMouseDown={() => {
                      didDragRef.current = false;
                    }}
                    onClick={(e) => {
                      if (isAnyDragging || didDragRef.current) return;
                      if (lastVideoPointerTypeRef.current === 'touch') return;
                      e.stopPropagation();
                      setTableExpanded(true);
                    }}
                    title="Expand preview"
                    aria-label={`Expand preview for ${displayTitle}`}
                    className="hidden md:flex absolute inset-0 z-10 items-center justify-center bg-black/0 hover:bg-black/45 transition-colors cursor-pointer group/expand focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]"
                  >
                    <span className="opacity-0 group-hover/expand:opacity-100 transition-opacity w-6 h-6 rounded-full bg-black/75 text-white border border-white/20 flex items-center justify-center shadow-xs">
                      <Maximize2 className="w-3 h-3" />
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={audioMissing}
                    onPointerDown={(e) => {
                      didDragRef.current = false;
                      handlePlayButtonPointerDown(e);
                    }}
                    onClick={(e) => {
                      if (audioMissing || isAnyDragging || didDragRef.current) return;
                      handlePlayButtonClick(e);
                    }}
                    aria-label={isPlaying ? `Pause ${displayTitle}` : `Play ${displayTitle}`}
                    aria-pressed={isPlaying}
                    className="md:hidden absolute inset-0 z-10 touch-pan-y select-none cursor-pointer disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]"
                  />
                )
              ) : (
                /* Clean-player, Low-Power, Native Audio, Offline poster & drag shield: desktop mouse toggles play/pause; touchscreens use dedicated buttons */
                (cleanPlayer || lowPowerMode || isAudioStream || showOfflinePoster || isAnyDragging) && !audioMissing && (
                  <div
                    role={cleanPlayer || lowPowerMode || isAudioStream || showOfflinePoster ? 'button' : undefined}
                    tabIndex={cleanPlayer || lowPowerMode || isAudioStream || showOfflinePoster ? 0 : undefined}
                    aria-hidden={cleanPlayer || lowPowerMode || isAudioStream || showOfflinePoster ? undefined : true}
                    aria-label={
                      cleanPlayer || lowPowerMode || isAudioStream || showOfflinePoster
                        ? displayPlaying
                          ? `Pause ${displayTitle}`
                          : `Play ${displayTitle}`
                        : undefined
                    }
                    aria-pressed={cleanPlayer || lowPowerMode || isAudioStream || showOfflinePoster ? displayPlaying : undefined}
                    onPointerDown={(e) => {
                      lastVideoPointerTypeRef.current = e.pointerType;
                      didDragRef.current = false;
                    }}
                    onMouseDown={() => {
                      didDragRef.current = false;
                    }}
                    onClick={(e) => {
                      if ((!cleanPlayer && !lowPowerMode && !isAudioStream && !showOfflinePoster) || isAnyDragging || didDragRef.current) return;
                      if (lastVideoPointerTypeRef.current !== 'mouse') return;
                      e.stopPropagation();
                      triggerCardPlayPause();
                    }}
                    onKeyDown={(e) => {
                      if (!cleanPlayer && !lowPowerMode && !isAudioStream && !showOfflinePoster) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        triggerCardPlayPause();
                      }
                    }}
                    className={`absolute inset-0 z-10 select-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)] ${
                      cleanPlayer || lowPowerMode || isAudioStream || showOfflinePoster
                        ? isAnyDragging
                          ? 'cursor-grabbing'
                          : 'lg:cursor-pointer'
                        : ''
                    }`}
                  />
                )
              )}
            </div>

            {/* Top-left Play/Pause pill + Mini Clickable Time Badge on the video frame */}
            {(showQueueMosaicOverlay || cleanPlayer || lowPowerMode || isAudioStream || showOfflinePoster) &&
              !audioMissing &&
              !isAnyDragging &&
              (!isTable || isTableExpanded) &&
              !isMobileMixer &&
              !isAudioMode && (
              <div className="absolute top-2 left-2 z-20 flex items-center gap-1">
                <button
                  type="button"
                  onPointerDown={handlePlayButtonPointerDown}
                  onClick={handlePlayButtonClick}
                  title={displayPlaying ? 'Pause stream' : 'Play stream'}
                  aria-label={displayPlaying ? `Pause ${displayTitle}` : `Play ${displayTitle}`}
                  className={`inline-flex items-center justify-center rounded-full bg-black/75 hover:bg-black/90 text-white border border-white/15 shadow-sm transition-colors cursor-pointer ${
                    isTiles || compactDense
                      ? 'h-6.5 w-6.5'
                      : 'h-7 px-2.5 gap-1.5 text-[11px] font-medium'
                  }`}
                >
                  {displayPlaying ? (
                    <>
                      <Pause className="w-3 h-3 fill-current shrink-0" />
                      {!isTiles && !compactDense && <span>Pause</span>}
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current shrink-0 ml-0.5" />
                      {!isTiles && !compactDense && <span>Play</span>}
                    </>
                  )}
                </button>

                {(() => {
                  const displaySec = currentTime > 0 ? currentTime : savedStartSeconds;
                  const canJumpToSaved = savedStartSeconds > 0 && currentTime < 2;
                  return (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (canJumpToSaved) {
                          onSeek(savedStartSeconds);
                          if (!isPlaying) onTogglePlayPause();
                        } else if (currentTime > 0) {
                          onSaveTimestamp?.(Math.floor(currentTime), Math.floor(duration));
                        }
                      }}
                      title={
                        canJumpToSaved
                          ? `Jump to saved position ${formatPlaybackTimestamp(savedStartSeconds)}`
                          : currentTime > 0
                            ? `Save current position (${formatPlaybackTimestamp(currentTime)})`
                            : 'Timestamp position'
                      }
                      aria-label={
                        canJumpToSaved
                          ? `Jump to saved position ${formatPlaybackTimestamp(savedStartSeconds)}`
                          : `Save current timestamp ${formatPlaybackTimestamp(displaySec)}`
                      }
                      className={`inline-flex items-center gap-1 rounded-full border shadow-sm transition-colors cursor-pointer font-mono tabular-nums ${
                        isTiles || compactDense
                          ? 'h-6.5 px-1.5 text-[10px]'
                          : 'h-7 px-2 text-[10.5px]'
                      } ${
                        savedStartSeconds > 0
                          ? 'bg-black/80 border-white/30 text-white hover:bg-black/90'
                          : 'bg-black/70 border-white/15 text-white/90 hover:bg-black/85'
                      }`}
                    >
                      <Clock className="w-2.5 h-2.5 shrink-0 opacity-85" />
                      <span>{formatPlaybackTimestamp(displaySec)}</span>
                    </button>
                  );
                })()}
              </div>
            )}

            {/* Subtle toggle to peek between live YouTube video and 2x2 Queue Cover Mosaic while playing */}
            {canToggleQueueMosaicView && !isAnyDragging && !(isTable && isTableExpanded) && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setPeekQueueMosaic((prev) => !prev);
                }}
                title={peekQueueMosaic ? 'Show live video' : 'Show queue covers'}
                aria-label={peekQueueMosaic ? 'Show live video' : 'Show queue covers'}
                className="absolute top-2 right-2 z-20 h-6.5 w-6.5 rounded-full bg-black/70 hover:bg-black/90 text-white border border-white/15 shadow-sm inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                {peekQueueMosaic ? (
                  <MonitorPlay className="w-3.5 h-3.5" />
                ) : (
                  <LayoutGrid className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            {/* Desktop inline expanded collapse button */}
            {isTable && isTableExpanded && !isAnyDragging && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setTableExpanded(false);
                }}
                title="Collapse preview"
                aria-label={`Collapse preview for ${displayTitle}`}
                className="absolute top-2 right-2 z-20 h-7 px-2 rounded-full bg-black/80 hover:bg-black/90 text-white border border-white/15 shadow-sm inline-flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer"
              >
                <Minimize2 className="w-3 h-3 shrink-0" />
                <span>Minimize</span>
              </button>
            )}

            {/* Flush YouTube-style 3px seekbar with 24px upward touch zone along the video bottom edge (hidden in Table, Mobile Mixer & Audio mode) */}
            {(cleanPlayer || lowPowerMode || isAudioStream) &&
              !audioMissing &&
              !isAnyDragging &&
              !isTable &&
              !isMobileMixer &&
              !isAudioMode &&
              renderFlushSeekBar()}
          </div>
        </div>

        {isTable ? (
          <>
            {/* Col 1 placeholder button when inline video is expanded on desktop */}
            {isTableExpanded && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setTableExpanded(false);
                }}
                title="Collapse video preview"
                aria-label={`Collapse video preview for ${displayTitle}`}
                className="hidden md:flex md:col-start-1 md:row-start-1 w-[72px] h-[40px] rounded-md border items-center justify-center transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Minimize2 className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}

            {/* Col 2: Draggable Title + Subtitle */}
            <div
              data-slot-drag-header="true"
              onPointerDown={handleHeaderTouchPointerDown}
              onPointerMove={handleHeaderTouchPointerMove}
              onPointerUp={handleHeaderTouchPointerUp}
              onPointerCancel={handleHeaderTouchPointerCancel}
              onContextMenu={(e) => {
                if (touchHoldRef.current) {
                  e.preventDefault();
                }
              }}
              className={`col-start-2 row-start-1 min-w-0 select-none ${
                allowSlotDrag ? 'cursor-grab active:cursor-grabbing' : ''
              } ${isDragging ? 'touch-none' : ''}`}
              title={
                allowSlotDrag
                  ? canReorder
                    ? `${displayTitle} · Drag to reorder or move to playlist`
                    : `${displayTitle} · Drag to move to playlist`
                  : displayTitle
              }
            >
              <div className="text-[13px] font-medium leading-snug flex items-center gap-1 min-w-0">
                {allowSlotDrag && (
                  <span
                    data-slot-drag-handle="true"
                    className="lg:hidden touch-none select-none w-5 h-5 -ml-1 flex items-center justify-center rounded text-[var(--text-muted)] cursor-grab active:cursor-grabbing shrink-0"
                    aria-label="Drag to reorder stream"
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                  </span>
                )}
                {isQueue && (
                  <Folder
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: 'var(--accent)' }}
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">{isQueue ? effectiveQueueLabel : displayTitle}</span>
                {isQueue && onOpenQueueDrawer && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenQueueDrawer();
                    }}
                    title={
                      isSimultaneous
                        ? `Open layer mixer (${simultaneousPlayingCount}/${queueCount} playing simultaneously)`
                        : "Open queue folder"
                    }
                    className="h-5 px-1.5 rounded-md border text-[10px] font-mono tabular-nums inline-flex items-center gap-1 shrink-0 cursor-pointer hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Layers className="w-2.5 h-2.5" />
                    <span>
                      {isSimultaneous
                        ? `${simultaneousPlayingCount}/${queueCount}`
                        : `${queueIndex + 1}/${queueCount}`}
                    </span>
                  </button>
                )}
              </div>
              {audioMissing ? (
                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-medium"
                    style={{ color: 'var(--warning)' }}
                  >
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>Missing audio file</span>
                  </span>
                  {onPullAudio && (
                    <button
                      type="button"
                      disabled={!canPullCloudAudio || isPullingAudio}
                      onClick={(e) => {
                        e.stopPropagation();
                        onPullAudio();
                      }}
                      title={
                        canPullCloudAudio
                          ? 'Pull audio file from Cloudflare R2'
                          : 'Audio R2 Pull unavailable'
                      }
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--accent)]/40 bg-[var(--bg-accent-subtle)] text-[10px] font-medium text-[var(--accent)] cursor-pointer disabled:opacity-45"
                    >
                      {isPullingAudio ? (
                        <Loader2 className="w-2.5 h-2.5 animate-spin" />
                      ) : (
                        <CloudDownload className="w-2.5 h-2.5" />
                      )}
                      <span>{isPullingAudio ? 'Pulling…' : 'Pull R2'}</span>
                    </button>
                  )}
                  {onRelinkAudio && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRelinkAudio();
                      }}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[10px] font-medium text-[var(--text-primary)] cursor-pointer"
                    >
                      <Link2 className="w-2.5 h-2.5" />
                      <span>Relink</span>
                    </button>
                  )}
                </div>
              ) : (
                <div
                  className="text-[11px] truncate font-mono tabular-nums"
                  style={{
                    color: loopTargetReached ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  {subtitleParts.join(' · ')}
                </div>
              )}
            </div>

            {/* Row 2 on Mobile (Mute pill + 50% width Volume + Loop pill pushed right) / Cols 3-6 on Desktop */}
            <div className="col-span-3 row-start-2 flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]/60 md:contents">
              <div className="hidden md:flex items-center justify-center gap-0.5 md:col-start-3 md:row-start-1 md:justify-self-center">
                {isQueue && onQueuePrev && queueCount > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQueuePrev();
                    }}
                    title="Previous track in queue"
                    className="h-5 w-5 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <SkipBack className="w-2.5 h-2.5" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={audioMissing}
                  onPointerDown={handlePlayButtonPointerDown}
                  onClick={handlePlayButtonClick}
                  className="h-7 w-7 flex items-center justify-center shrink-0 transition-opacity cursor-pointer hover:opacity-75 disabled:opacity-35 disabled:cursor-not-allowed"
                  style={{
                    color: displayPlaying ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                  title={audioMissing ? 'Missing audio file' : displayPlaying ? 'Pause stream' : 'Play stream'}
                  aria-label={displayPlaying ? `Pause ${displayTitle}` : `Play ${displayTitle}`}
                >
                  {displayPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                </button>
                {stopHandler && (
                  <button
                    type="button"
                    disabled={!canStop}
                    onClick={handleStopQueueClick}
                    className="h-7 w-7 flex items-center justify-center shrink-0 transition-opacity cursor-pointer hover:opacity-75 disabled:opacity-35 disabled:cursor-not-allowed"
                    style={{
                      color: canStop ? 'var(--text-secondary)' : 'var(--text-muted)',
                    }}
                    title={canStop ? (isQueue ? 'Stop & reset queue' : 'Stop & reset stream') : 'Stopped'}
                    aria-label={`Stop ${isQueue ? effectiveQueueLabel : displayTitle}`}
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                )}
                {isQueue && onQueueNext && queueCount > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQueueNext();
                    }}
                    title="Next track in queue"
                    className="h-5 w-5 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <SkipForward className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>

              {isQueue && queueCount > 1 && (onQueuePrev || onQueueNext) && (
                <div className="flex md:hidden items-center gap-1 shrink-0">
                  {onQueuePrev && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQueuePrev();
                      }}
                      title="Previous track in queue"
                      aria-label="Previous track in queue"
                      className="h-8 w-8 rounded-full border flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: 'var(--bg-surface-subtle)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {onQueueNext && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQueueNext();
                      }}
                      title="Next track in queue"
                      aria-label="Next track in queue"
                      className="h-8 w-8 rounded-full border flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: 'var(--bg-surface-subtle)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={onToggleMute}
                className="h-8 px-3 rounded-full border md:h-7 md:w-7 md:px-0 md:rounded-md md:border-0 flex items-center justify-center transition-colors shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)] md:col-start-4 md:row-start-1 md:justify-self-center"
                style={{
                  backgroundColor:
                    !isDesktopGridViewport
                      ? effectiveMuted
                        ? 'var(--accent-soft)'
                        : 'var(--bg-surface-subtle)'
                      : 'transparent',
                  borderColor: effectiveMuted ? 'var(--danger)' : 'var(--border-subtle)',
                  color: effectiveMuted ? 'var(--danger)' : 'var(--text-secondary)',
                }}
                title={effectiveMuted ? 'Unmute card' : 'Mute card'}
                aria-label={effectiveMuted ? 'Unmute card' : 'Mute card'}
              >
                {effectiveMuted ? (
                  <VolumeX className="w-4 h-4 md:w-3.5 md:h-3.5" />
                ) : (
                  <Volume2 className="w-4 h-4 md:w-3.5 md:h-3.5" />
                )}
              </button>

              <div className="w-1/2 pr-2 shrink-0 flex items-center md:col-start-5 md:row-start-1 md:w-full">
                {renderVolumeSlider({ mobileTall: !isDesktopGridViewport })}
              </div>

              <div className="ml-auto shrink-0 md:ml-1 md:col-start-6 md:row-start-1 md:justify-self-start">
                {renderLoopControls(true, !isDesktopGridViewport)}
              </div>
            </div>

            {/* Col 7 (Desktop) / Row 1 Right (Mobile): Open on YouTube / Open in Audio + Remove */}
            <div className="col-start-3 row-start-1 flex items-center justify-end gap-0.5 shrink-0 md:col-start-7 md:row-start-1">
              {isQueue ? null : isAudioStream ? (
                onOpenInAudio && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenInAudio();
                    }}
                    className="h-7 w-7 hidden md:flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    title="Open in Audio Studio"
                    aria-label={`Open ${displayTitle} in Audio Studio`}
                  >
                    <Headphones className="w-3.5 h-3.5" />
                  </button>
                )
              ) : watchUrl ? (
                <a
                  href={watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="h-7 w-7 hidden md:flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                  title="Open video on YouTube"
                  aria-label={`Open ${displayTitle} on YouTube`}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : null}
              {stopHandler && (
                <button
                  type="button"
                  disabled={!canStop}
                  onClick={handleStopQueueClick}
                  className="md:hidden h-7 w-7 flex items-center justify-center transition-opacity shrink-0 cursor-pointer hover:opacity-75 disabled:opacity-35 disabled:cursor-not-allowed"
                  style={{
                    color: canStop ? 'var(--text-secondary)' : 'var(--text-muted)',
                  }}
                  title={canStop ? (isQueue ? 'Stop & reset queue' : 'Stop & reset stream') : 'Stopped'}
                  aria-label={`Stop ${isQueue ? effectiveQueueLabel : displayTitle}`}
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              )}
              <button
                type="button"
                onClick={onRemove}
                className="h-7 w-7 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                title="Remove from stack"
                aria-label={`Remove ${displayTitle} from stack`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        ) : isAudioMode ? (
          /* Horizontal Audio Rows Mode (Desktop & Mobile — clean thumbnail + title + controls, no external link icon) */
          <div className="contents md:flex md:flex-1 md:min-w-0 md:items-center md:gap-4">
            <div className="col-start-2 row-start-1 min-w-0 flex flex-col justify-center gap-1 md:flex-1 md:min-w-0">
              <div
                data-slot-drag-header="true"
                onPointerDown={handleHeaderTouchPointerDown}
                onPointerMove={handleHeaderTouchPointerMove}
                onPointerUp={handleHeaderTouchPointerUp}
                onPointerCancel={handleHeaderTouchPointerCancel}
                onContextMenu={(e) => {
                  if (touchHoldRef.current) {
                    e.preventDefault();
                  }
                }}
                className={`flex items-start justify-between gap-2 select-none ${
                  allowSlotDrag ? 'cursor-grab active:cursor-grabbing' : ''
                } ${isDragging ? 'touch-none' : ''}`}
                title={
                  allowSlotDrag
                    ? canReorder
                      ? 'Drag header to reorder or move to playlist'
                      : 'Drag header to move to playlist'
                    : undefined
                }
              >
                <div className="min-w-0 flex-1">
                  <div
                    className="text-[13px] md:text-sm font-medium leading-snug flex items-center gap-1 min-w-0"
                    title={isQueue ? effectiveQueueLabel : displayTitle}
                  >
                    {allowSlotDrag && (
                      <span
                        data-slot-drag-handle="true"
                        className="lg:hidden touch-none select-none w-5 h-5 -ml-1 flex items-center justify-center rounded text-[var(--text-muted)] cursor-grab active:cursor-grabbing shrink-0"
                        aria-label="Drag to reorder stream"
                      >
                        <GripVertical className="w-3.5 h-3.5" />
                      </span>
                    )}
                    {isQueue && (
                      <Folder
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: 'var(--accent)' }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate">{isQueue ? effectiveQueueLabel : displayTitle}</span>
                  </div>
                  {audioMissing ? (
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-medium"
                        style={{ color: 'var(--warning)' }}
                      >
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>Missing audio file</span>
                      </span>
                      {onPullAudio && (
                        <button
                          type="button"
                          disabled={!canPullCloudAudio || isPullingAudio}
                          onClick={(e) => {
                            e.stopPropagation();
                            onPullAudio();
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--accent)]/40 bg-[var(--bg-accent-subtle)] text-[10px] font-medium text-[var(--accent)] cursor-pointer disabled:opacity-45"
                        >
                          {isPullingAudio ? (
                            <Loader2 className="w-2.5 h-2.5 animate-spin" />
                          ) : (
                            <CloudDownload className="w-2.5 h-2.5" />
                          )}
                          <span>{isPullingAudio ? 'Pulling…' : 'Pull'}</span>
                        </button>
                      )}
                      {onRelinkAudio && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRelinkAudio();
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[10px] font-medium text-[var(--text-primary)] cursor-pointer"
                        >
                          <Link2 className="w-2.5 h-2.5" />
                          <span>Relink</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div
                      className="text-[11px] truncate font-mono tabular-nums"
                      style={{
                        color: loopTargetReached ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      {subtitleParts.join(' · ')}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onRemove}
                  className="md:hidden h-7 w-7 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title="Remove from stack"
                  aria-label={`Remove ${displayTitle} from stack`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {!audioMissing && isDesktopGridViewport && (
                <div className="hidden md:block">
                  {renderInlineAudioSeekBar()}
                </div>
              )}
            </div>

            {!audioMissing && !isDesktopGridViewport && (
              <div className="col-span-2 row-start-2 md:hidden">
                {renderInlineAudioSeekBar()}
              </div>
            )}

            <div
              className="col-span-2 pt-2 border-t flex items-center gap-1.5 md:pt-0 md:border-t-0 md:shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {isQueue && onOpenQueueDrawer && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenQueueDrawer();
                  }}
                  title={
                    isSimultaneous
                      ? `Open layer mixer (${simultaneousPlayingCount}/${queueCount} playing simultaneously)`
                      : "Open queue folder"
                  }
                  className="h-8 md:h-7 px-2 rounded-lg border text-[10px] font-mono tabular-nums inline-flex items-center gap-1 shrink-0 cursor-pointer hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                  }}
                >
                  <Layers className="w-3 h-3" />
                  <span>
                    {isSimultaneous
                      ? `${simultaneousPlayingCount}/${queueCount}`
                      : `${queueIndex + 1}/${queueCount}`}
                  </span>
                </button>
              )}

              {isQueue && onQueuePrev && queueCount > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onQueuePrev();
                  }}
                  title="Previous track in queue"
                  className="h-8 w-7 md:h-7 md:w-7 rounded-lg flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                disabled={audioMissing}
                onPointerDown={handlePlayButtonPointerDown}
                onClick={handlePlayButtonClick}
                className="h-8 w-8 md:h-7 md:w-7 flex items-center justify-center shrink-0 transition-opacity cursor-pointer hover:opacity-75 disabled:opacity-35 disabled:cursor-not-allowed"
                style={{
                  color: displayPlaying ? 'var(--accent)' : 'var(--text-secondary)',
                }}
                title={audioMissing ? 'Missing audio file' : displayPlaying ? 'Pause stream' : 'Play stream'}
                aria-label={displayPlaying ? `Pause ${displayTitle}` : `Play ${displayTitle}`}
                aria-pressed={displayPlaying}
              >
                {displayPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
              </button>

              {stopHandler && (
                <button
                  type="button"
                  disabled={!canStop}
                  onClick={handleStopQueueClick}
                  className="h-8 w-8 md:h-7 md:w-7 flex items-center justify-center shrink-0 transition-opacity cursor-pointer hover:opacity-75 disabled:opacity-35 disabled:cursor-not-allowed"
                  style={{
                    color: canStop ? 'var(--text-secondary)' : 'var(--text-muted)',
                  }}
                  title={canStop ? (isQueue ? 'Stop & reset queue' : 'Stop & reset stream') : 'Stopped'}
                  aria-label={`Stop ${isQueue ? effectiveQueueLabel : displayTitle}`}
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              )}

              {isQueue && onQueueNext && queueCount > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onQueueNext();
                  }}
                  title="Next track in queue"
                  className="h-8 w-7 md:h-7 md:w-7 rounded-lg flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={onToggleMute}
                className="h-8 w-8 md:h-7 md:w-7 rounded-lg border md:border-0 flex items-center justify-center transition-colors shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: !isDesktopGridViewport
                    ? effectiveMuted
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-subtle)'
                    : 'transparent',
                  borderColor: effectiveMuted ? 'var(--danger)' : 'var(--border-subtle)',
                  color: effectiveMuted ? 'var(--danger)' : 'var(--text-secondary)',
                }}
                title={effectiveMuted ? 'Unmute card' : 'Mute card'}
                aria-label={effectiveMuted ? 'Unmute card' : 'Mute card'}
                aria-pressed={effectiveMuted}
              >
                {effectiveMuted ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>

              <div className="flex-1 min-w-[56px] pr-1.5 md:w-24 lg:w-28 md:flex-none flex items-center">
                {renderVolumeSlider({ mobileTall: !isDesktopGridViewport })}
              </div>

              <div className="shrink-0 ml-0.5">
                {renderLoopControls(!isDesktopGridViewport)}
              </div>

              <button
                type="button"
                onClick={onRemove}
                className="hidden md:flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                title="Remove from stack"
                aria-label={`Remove ${displayTitle} from stack`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          /* Header + Controls Container (Grid / Tiles / Mixer) */
          <div
            className={
              isMixer
                ? 'contents md:flex md:flex-1 md:min-w-0 md:flex-col md:justify-between md:order-2'
                : 'contents'
            }
          >
            {/* Draggable Card Header (dedicated touch-none grip on mobile + header long-press; buttons excluded from drag) */}
            <div
              data-slot-drag-header="true"
              onPointerDown={handleHeaderTouchPointerDown}
              onPointerMove={handleHeaderTouchPointerMove}
              onPointerUp={handleHeaderTouchPointerUp}
              onPointerCancel={handleHeaderTouchPointerCancel}
              onContextMenu={(e) => {
                if (touchHoldRef.current) {
                  e.preventDefault();
                }
              }}
              className={`${
                isMobileMixer
                  ? 'col-start-2 row-start-1 min-w-0 py-0.5 flex items-center justify-between gap-1.5 select-none'
                  : `${isTiles || compactDense ? 'px-2 py-1' : 'px-3 py-2'} border-b flex items-center justify-between gap-1.5 select-none ${
                      isMixer ? '' : 'order-1'
                    }`
              } ${allowSlotDrag ? 'cursor-grab active:cursor-grabbing' : ''} ${
                isDragging ? 'touch-none' : ''
              }`}
              style={
                isMobileMixer
                  ? undefined
                  : {
                      borderColor: isQueue
                        ? 'color-mix(in srgb, var(--accent) 26%, var(--border-subtle))'
                        : 'var(--border-subtle)',
                      backgroundColor: isQueue
                        ? 'color-mix(in srgb, var(--accent) 6%, var(--bg-surface-subtle))'
                        : 'var(--bg-surface-subtle)',
                    }
              }
              title={
                allowSlotDrag
                  ? canReorder
                    ? 'Drag header to reorder or move to playlist'
                    : 'Drag header to move to playlist'
                  : undefined
              }
            >
              {allowSlotDrag && (
                <span
                  data-slot-drag-handle="true"
                  className={`lg:hidden touch-none select-none flex items-center justify-center rounded text-[var(--text-muted)] cursor-grab active:cursor-grabbing shrink-0 ${
                    isTiles || compactDense ? 'w-4 h-5 -ml-1' : 'w-5 h-6 -ml-1.5'
                  }`}
                  aria-label="Drag to reorder stream"
                >
                  <GripVertical className={isTiles || compactDense ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div
                  className={`${
                    isTiles || compactDense
                      ? 'text-xs'
                      : isMobileMixer
                        ? 'text-[13px]'
                        : 'text-sm'
                  } font-medium leading-snug flex items-center gap-1.5 min-w-0`}
                  title={isQueue ? effectiveQueueLabel : displayTitle}
                >
                  {isQueue && (
                    <Folder
                      className={`${isTiles || compactDense ? 'w-3 h-3' : 'w-3.5 h-3.5'} shrink-0`}
                      style={{ color: 'var(--accent)' }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">{isQueue ? effectiveQueueLabel : displayTitle}</span>
                </div>
                {!isTiles && !compactDense && (
                  audioMissing && isMobileMixer ? (
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-medium"
                        style={{ color: 'var(--warning)' }}
                      >
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>Missing audio file</span>
                      </span>
                      {onPullAudio && (
                        <button
                          type="button"
                          disabled={!canPullCloudAudio || isPullingAudio}
                          onClick={(e) => {
                            e.stopPropagation();
                            onPullAudio();
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--accent)]/40 bg-[var(--bg-accent-subtle)] text-[10px] font-medium text-[var(--accent)] cursor-pointer disabled:opacity-45"
                        >
                          {isPullingAudio ? (
                            <Loader2 className="w-2.5 h-2.5 animate-spin" />
                          ) : (
                            <CloudDownload className="w-2.5 h-2.5" />
                          )}
                          <span>{isPullingAudio ? 'Pulling…' : 'Pull'}</span>
                        </button>
                      )}
                      {onRelinkAudio && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRelinkAudio();
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[10px] font-medium text-[var(--text-primary)] cursor-pointer"
                        >
                          <Link2 className="w-2.5 h-2.5" />
                          <span>Relink</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div
                      className={`text-[11px] truncate ${
                        isMobileMixer ? '' : 'font-mono tabular-nums'
                      }`}
                      style={{
                        color: loopTargetReached && !isMobileMixer ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      {subtitleParts.join(' · ')}
                    </div>
                  )
                )}
              </div>

              {isQueue && onOpenQueueDrawer && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenQueueDrawer();
                  }}
                  title="Open queue folder drawer"
                  className={`${compactDense ? 'h-5 px-1.5 text-[10px]' : 'h-6 px-2 text-[11px]'} rounded-md border font-mono tabular-nums inline-flex items-center gap-1 shrink-0 cursor-pointer transition-opacity hover:opacity-90`}
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                  }}
                >
                  <Layers className="w-3 h-3" />
                  <span>{queueIndex + 1}/{queueCount}</span>
                </button>
              )}

              <div
                className={`flex items-center gap-0.5 shrink-0 ${
                  compactDense
                    ? 'opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-within:opacity-100 transition-opacity'
                    : ''
                }`}
              >
                {isQueue ? null : isAudioStream ? (
                  onOpenInAudio && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenInAudio();
                      }}
                      className={`${compactDense ? 'h-6 w-6' : 'h-7 w-7'} hidden md:flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer`}
                      style={{ color: 'var(--text-muted)' }}
                      title="Open in Audio Studio"
                      aria-label={`Open ${displayTitle} in Audio Studio`}
                    >
                      <Headphones className="w-3.5 h-3.5" />
                    </button>
                  )
                ) : watchUrl ? (
                  <a
                    href={watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className={`${compactDense ? 'h-6 w-6' : 'h-7 w-7'} hidden md:flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] shrink-0`}
                    style={{ color: 'var(--text-muted)' }}
                    title="Open video on YouTube"
                    aria-label={`Open ${displayTitle} on YouTube`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={onRemove}
                  className={`${compactDense ? 'h-6 w-6' : 'h-7 w-7'} flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer`}
                  style={{ color: 'var(--text-muted)' }}
                  title="Remove from stack"
                  aria-label={`Remove ${displayTitle} from stack`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Card Footer Controls */}
            {isTiles ? (
              /* Tiles Mode: Ultra-minimal single row */
              <div
                className="px-2 py-1.5 border-t order-3 flex items-center gap-1"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                {(isQueue || cleanPlayer || isAudioStream || showOfflinePoster) && (
                  <button
                    type="button"
                    disabled={audioMissing}
                    onPointerDown={handlePlayButtonPointerDown}
                    onClick={handlePlayButtonClick}
                    className="h-6.5 w-6.5 -ml-0.5 flex items-center justify-center shrink-0 transition-opacity cursor-pointer hover:opacity-75 disabled:opacity-35 disabled:cursor-not-allowed"
                    style={{
                      color: displayPlaying ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                    title={audioMissing ? 'Missing audio file' : displayPlaying ? 'Pause stream' : 'Play stream'}
                    aria-label={displayPlaying ? `Pause ${displayTitle}` : `Play ${displayTitle}`}
                  >
                    {displayPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                  </button>
                )}

                {stopHandler && (
                  <button
                    type="button"
                    disabled={!canStop}
                    onClick={handleStopQueueClick}
                    className="h-6.5 w-6.5 flex items-center justify-center shrink-0 transition-opacity cursor-pointer hover:opacity-75 disabled:opacity-35 disabled:cursor-not-allowed"
                    style={{
                      color: canStop ? 'var(--text-secondary)' : 'var(--text-muted)',
                    }}
                    title={canStop ? (isQueue ? 'Stop & reset queue' : 'Stop & reset stream') : 'Stopped'}
                    aria-label={`Stop ${isQueue ? effectiveQueueLabel : displayTitle}`}
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleMute}
                  className="h-6.5 w-6.5 rounded-md flex items-center justify-center transition-colors shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    color: effectiveMuted ? 'var(--danger)' : 'var(--text-secondary)',
                  }}
                  title={effectiveMuted ? 'Unmute card' : 'Mute card'}
                  aria-label={effectiveMuted ? 'Unmute card' : 'Mute card'}
                >
                  {effectiveMuted ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>

                {renderVolumeSlider()}

                <div className="shrink-0 ml-1.5">
                  {renderLoopControls(true)}
                </div>
              </div>
            ) : isMobileMixer ? (
              /* Mobile Mixer Mode (< md): Audio Console Channel Strip */
              <div
                className="col-span-2 row-start-2 pt-2 border-t flex flex-col gap-2"
                style={{
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {/* Console Row 1: Play/Pause + Mute + Wide Horizontal Fader + Live % Badge */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onPointerDown={handlePlayButtonPointerDown}
                    onClick={handlePlayButtonClick}
                    className="h-8 w-8 flex items-center justify-center shrink-0 transition-opacity cursor-pointer hover:opacity-75"
                    style={{
                      color: displayPlaying ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                    title={displayPlaying ? 'Pause stream' : 'Play stream'}
                    aria-label={displayPlaying ? `Pause ${displayTitle}` : `Play ${displayTitle}`}
                    aria-pressed={displayPlaying}
                  >
                    {displayPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                  </button>

                  {stopHandler && (
                    <button
                      type="button"
                      disabled={!canStop}
                      onClick={handleStopQueueClick}
                      className="h-8 w-8 flex items-center justify-center shrink-0 transition-opacity cursor-pointer hover:opacity-75 disabled:opacity-35 disabled:cursor-not-allowed"
                      style={{
                        color: canStop ? 'var(--text-secondary)' : 'var(--text-muted)',
                      }}
                      title={canStop ? (isQueue ? 'Stop & reset queue' : 'Stop & reset stream') : 'Stopped'}
                      aria-label={`Stop ${isQueue ? effectiveQueueLabel : displayTitle}`}
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onToggleMute}
                    className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: effectiveMuted
                        ? 'var(--accent-soft)'
                        : 'var(--bg-surface-subtle)',
                      borderColor: effectiveMuted
                        ? 'var(--danger)'
                        : 'var(--border-subtle)',
                      color: effectiveMuted ? 'var(--danger)' : 'var(--text-secondary)',
                    }}
                    title={effectiveMuted ? 'Unmute channel' : 'Mute channel'}
                    aria-label={effectiveMuted ? `Unmute ${displayTitle}` : `Mute ${displayTitle}`}
                    aria-pressed={effectiveMuted}
                  >
                    {effectiveMuted ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0 flex items-center">
                    {renderVolumeSlider({ consoleStyle: true })}
                  </div>

                  <span
                    className="w-10 text-right text-xs font-mono tabular-nums font-semibold shrink-0"
                    style={{
                      color: effectiveMuted ? 'var(--text-muted)' : 'var(--text-primary)',
                    }}
                  >
                    {displayedVolume}%
                  </span>
                </div>

                {/* Console Row 2: Solo + Preset Volume Chips (20%, 50%, 100%) + Loop Pill */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {onSoloToggle && (
                    <button
                      type="button"
                      disabled={!canSolo}
                      onClick={onSoloToggle}
                      className="h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center shrink-0 transition-colors disabled:opacity-40 cursor-pointer"
                      style={{
                        backgroundColor: isSoloed
                          ? 'var(--accent)'
                          : 'var(--bg-surface-subtle)',
                        borderColor: isSoloed
                          ? 'var(--accent)'
                          : 'var(--border-subtle)',
                        color: isSoloed ? 'var(--accent-fg)' : 'var(--text-secondary)',
                      }}
                      title={
                        !canSolo
                          ? 'Add at least 2 streams to Solo'
                          : isSoloed
                            ? 'Unsolo (restore all channels)'
                            : `Solo ${displayTitle}`
                      }
                      aria-label={isSoloed ? `Unsolo ${displayTitle}` : `Solo ${displayTitle}`}
                      aria-pressed={isSoloed}
                    >
                      Solo
                    </button>
                  )}

                  <div className="flex items-center gap-1">
                    {[20, 50, 100].map((presetVol) => {
                      const activeChip = !effectiveMuted && slot.volume === presetVol;
                      return (
                        <button
                          key={presetVol}
                          type="button"
                          onClick={() => onChangeVolume(presetVol)}
                          className="h-8 px-2 rounded-lg border text-[11px] font-mono tabular-nums font-medium transition-colors shrink-0 cursor-pointer"
                          style={{
                            backgroundColor: activeChip
                              ? 'var(--accent-soft)'
                              : 'var(--bg-surface-subtle)',
                            borderColor: activeChip
                              ? 'var(--accent)'
                              : 'var(--border-subtle)',
                            color: activeChip ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                          aria-label={`Set ${displayTitle} volume to ${presetVol}%`}
                          aria-pressed={activeChip}
                        >
                          {presetVol}%
                        </button>
                      );
                    })}
                  </div>

                  <div className="ml-auto flex items-center gap-1 shrink-0">
                    {isQueue && queueCount > 1 && (onQueuePrev || onQueueNext) && (
                      <>
                        {onQueuePrev && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onQueuePrev();
                            }}
                            title="Previous track in queue"
                            aria-label="Previous track in queue"
                            className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              backgroundColor: 'var(--bg-surface-subtle)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <SkipBack className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onQueueNext && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onQueueNext();
                            }}
                            title="Next track in queue"
                            aria-label="Next track in queue"
                            className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              backgroundColor: 'var(--bg-surface-subtle)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                    {renderLoopControls(false)}
                  </div>
                </div>
              </div>
            ) : (
              /* Grid & Desktop Mixer Mode: Clean single transport row below video (seekbar lives flush on video bottom edge) */
              <div
                className={`${compactDense ? 'px-2 py-1 gap-1' : 'px-3 py-2 gap-1.5'} flex items-center ${
                  isMixer ? 'border-t md:border-t-0' : 'border-t order-3'
                }`}
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                {isQueue && onQueuePrev && queueCount > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQueuePrev();
                    }}
                    title="Previous track in queue"
                    className={`${compactDense ? 'h-6 w-6' : 'h-7 w-7 -ml-1'} rounded-md flex items-center justify-center shrink-0 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]`}
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                )}

                {(isQueue || cleanPlayer || isAudioStream || showOfflinePoster) && (
                  <button
                    type="button"
                    disabled={audioMissing}
                    onPointerDown={handlePlayButtonPointerDown}
                    onClick={handlePlayButtonClick}
                    className={`${compactDense ? 'h-6.5 w-6.5' : isQueue ? 'h-7 w-7' : 'h-7 w-7 -ml-1'} flex items-center justify-center shrink-0 transition-opacity cursor-pointer hover:opacity-75 disabled:opacity-35 disabled:cursor-not-allowed`}
                    style={{
                      color: displayPlaying ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                    title={audioMissing ? 'Missing audio file' : displayPlaying ? 'Pause stream' : 'Play stream'}
                    aria-label={displayPlaying ? `Pause ${displayTitle}` : `Play ${displayTitle}`}
                  >
                    {displayPlaying ? (
                      <Pause className={`${compactDense ? 'w-3.5 h-3.5' : 'w-4 h-4'} fill-current`} />
                    ) : (
                      <Play className={`${compactDense ? 'w-3.5 h-3.5' : 'w-4 h-4'} fill-current`} />
                    )}
                  </button>
                )}

                {stopHandler && (
                  <button
                    type="button"
                    disabled={!canStop}
                    onClick={handleStopQueueClick}
                    className={`${compactDense ? 'h-6.5 w-6.5' : 'h-7 w-7'} flex items-center justify-center shrink-0 transition-opacity cursor-pointer hover:opacity-75 disabled:opacity-35 disabled:cursor-not-allowed`}
                    style={{
                      color: canStop ? 'var(--text-secondary)' : 'var(--text-muted)',
                    }}
                    title={canStop ? (isQueue ? 'Stop & reset queue' : 'Stop & reset stream') : 'Stopped'}
                    aria-label={`Stop ${isQueue ? effectiveQueueLabel : displayTitle}`}
                  >
                    <Square className={`${compactDense ? 'w-3.5 h-3.5' : 'w-4 h-4'} fill-current`} />
                  </button>
                )}

                {isQueue && onQueueNext && queueCount > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQueueNext();
                    }}
                    title="Next track in queue"
                    className={`${compactDense ? 'h-6 w-6' : 'h-7 w-7'} rounded-md flex items-center justify-center shrink-0 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]`}
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleMute}
                  className={`${compactDense ? 'h-6.5 w-6.5' : `h-7 w-7 ${cleanPlayer ? '' : '-ml-1'}`} rounded-md flex items-center justify-center transition-colors shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]`}
                  style={{
                    color: effectiveMuted ? 'var(--danger)' : 'var(--text-secondary)',
                  }}
                  title={effectiveMuted ? 'Unmute card' : 'Mute card'}
                  aria-label={effectiveMuted ? 'Unmute card' : 'Mute card'}
                >
                  {effectiveMuted ? (
                    <VolumeX className={compactDense ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                  ) : (
                    <Volume2 className={compactDense ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                  )}
                </button>

                {renderVolumeSlider()}

                <div className="shrink-0 ml-1.5">
                  {renderLoopControls(compactDense)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
};
