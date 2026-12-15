import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  Infinity as InfinityIcon,
  Link2,
  ListMusic,
  Loader2,
  MonitorPlay,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Trash2,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { resolveAudioPlaybackUrl } from '../../lib/audioFileLoader';
import { StackSlot, StreamItem } from '../../types';
import type { AudioTrackRecord } from '../../types/audio';
import {
  findMatchedAudioTrack,
  isAudioStreamItem,
} from '../../utils/streamerAudio';
import {
  buildYouTubeEmbedUrl,
  parseYouTubeMessage,
  registerYouTubeListener,
  sendYouTubeCommand,
} from '../../utils/youtube';
import { AudioArtwork } from '../audio/AudioArtwork';

interface VaultNowPlayingBarProps {
  slots: StackSlot[];
  streamById: Map<string, StreamItem>;
  isVaultActive: boolean;
  autoPlaySlotIds: Set<string>;
  onUpdateSlot: (slotId: string, patch: Partial<StackSlot>) => void;
  onUpdateAllSlots: (updater: (slot: StackSlot) => StackSlot) => void;
  onRemoveSlot: (slotId: string) => void;
  onClearAll: () => void;
  onSaveAsPlaylist?: (name: string, streamIds: string[], slots: StackSlot[]) => void;
  onNotify?: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
  audioTracks?: AudioTrackRecord[];
  audioTrackById?: Map<string, AudioTrackRecord>;
  availableAudioTrackIds?: Set<string>;
  canPullCloudAudio?: boolean;
  downloadingAudioIds?: Set<string>;
  onPullAudioStream?: (stream: StreamItem) => void;
  onRelinkAudioStream?: (stream: StreamItem) => void;
}

const VAULT_NOW_PLAYING_COLLAPSED_KEY = 'kanso_vault_now_playing_collapsed_v1';
const VAULT_NOW_PLAYING_HIDE_VIDEO_KEY = 'kanso_vault_now_playing_hide_video_v1';

interface CompactVaultPlayerCardProps {
  slot: StackSlot;
  stream: StreamItem;
  orderIndex: number;
  autoPlayOnMount: boolean;
  hideVideo: boolean;
  isPlaying: boolean;
  isGloballyMuted: boolean;
  completedLoops: number;
  loopTargetReached: boolean;
  iframeRef: (el: HTMLIFrameElement | null) => void;
  onIframeLoad: (iframe: HTMLIFrameElement | null) => void;
  matchedAudioTrack?: AudioTrackRecord | null;
  audioPlaybackUrl?: string | null;
  isAudioFileAvailable?: boolean;
  canPullCloudAudio?: boolean;
  isPullingAudio?: boolean;
  audioRef?: (el: HTMLAudioElement | null) => void;
  onAudioPlay?: (el: HTMLAudioElement) => void;
  onAudioPause?: (el: HTMLAudioElement) => void;
  onAudioEnded?: (el: HTMLAudioElement) => void;
  onPullAudio?: () => void;
  onRelinkAudio?: () => void;
  onTogglePlayPause: () => void;
  onToggleMute: () => void;
  onChangeVolume: (volume: number) => void;
  onSetLoopMode: (mode: 'infinite' | 'count') => void;
  onChangeLoopCount: (count: number) => void;
  onResetLoop: () => void;
  onRemove: () => void;
}

const CompactVaultPlayerCard: React.FC<CompactVaultPlayerCardProps> = ({
  slot,
  stream,
  orderIndex,
  autoPlayOnMount,
  hideVideo,
  isPlaying,
  isGloballyMuted,
  completedLoops,
  loopTargetReached,
  iframeRef,
  onIframeLoad,
  matchedAudioTrack = null,
  audioPlaybackUrl = null,
  isAudioFileAvailable = true,
  canPullCloudAudio = false,
  isPullingAudio = false,
  audioRef,
  onAudioPlay,
  onAudioPause,
  onAudioEnded,
  onPullAudio,
  onRelinkAudio,
  onTogglePlayPause,
  onToggleMute,
  onChangeVolume,
  onSetLoopMode,
  onChangeLoopCount,
  onResetLoop,
  onRemove,
}) => {
  const isAudioStream = isAudioStreamItem(stream);
  const effectiveMuted = isGloballyMuted || slot.muted || slot.volume === 0;
  const displayedVolume = effectiveMuted ? 0 : slot.volume;
  const isInfinite = slot.loopMode === 'infinite';
  const displayTitle = stream.customLabel || stream.title;
  const fallbackThumbUrl =
    stream.thumbnailUrl || `https://i.ytimg.com/vi/${stream.videoId}/hqdefault.jpg`;

  const isOnline = useOnlineStatus();
  const { pushToast } = useWorkspace();
  const isVideoOffline = !isAudioStream && !isOnline;
  const [needsOfflineReload, setNeedsOfflineReload] = useState<boolean>(
    () => !isAudioStream && !isOnline,
  );
  const [iframeReloadNonce, setIframeReloadNonce] = useState(0);
  const showOfflinePoster = !isAudioStream && (!isOnline || needsOfflineReload);
  const displayPlaying = showOfflinePoster ? false : isPlaying;

  const [thumbFailed, setThumbFailed] = useState(false);
  const [loopMenuOpen, setLoopMenuOpen] = useState(false);
  const [loopDraft, setLoopDraft] = useState(String(slot.loopCount));
  const [loopMenuPos, setLoopMenuPos] = useState<{ left: number; top: number } | null>(
    null,
  );
  const loopTriggerRef = useRef<HTMLButtonElement | null>(null);
  const loopMenuRef = useRef<HTMLDivElement | null>(null);
  const localIframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    setThumbFailed(false);
  }, [stream.videoId, stream.thumbnailUrl]);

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

  useEffect(() => {
    setLoopDraft(String(slot.loopCount));
  }, [slot.loopCount]);

  // Capture initial mount parameters so runtime updates never reload the iframe
  const mountConfigRef = useRef<{
    key: string;
    embedUrl: string;
  } | null>(null);
  const mountKey = `${slot.slotId}:${stream.videoId}:${iframeReloadNonce}`;
  if (!mountConfigRef.current || mountConfigRef.current.key !== mountKey) {
    const startSec =
      typeof stream.resumeSeconds === 'number' && stream.resumeSeconds > 0
        ? Math.floor(stream.resumeSeconds)
        : typeof stream.startSeconds === 'number' && stream.startSeconds > 0
          ? Math.floor(stream.startSeconds)
          : undefined;
    const isMobileViewport =
      typeof window !== 'undefined' ? window.innerWidth < 1024 : false;
    const baseUrl = buildYouTubeEmbedUrl(stream.videoId, false, startSec, {
      capMobileQuality: isMobileViewport,
      autoplay: autoPlayOnMount || iframeReloadNonce > 0,
    });
    mountConfigRef.current = { key: mountKey, embedUrl: baseUrl };
  }

  useEffect(() => {
    if (!loopMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLoopMenuOpen(false);
        loopTriggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [loopMenuOpen]);

  const toggleLoopMenu = () => {
    if (loopMenuOpen) {
      setLoopMenuOpen(false);
      return;
    }
    const trigger = loopTriggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = 192;
    const left = Math.min(
      Math.max(8, window.innerWidth - menuWidth - 8),
      Math.max(8, rect.right - menuWidth),
    );
    const top = Math.min(window.innerHeight - 190, rect.bottom + 6);
    setLoopMenuPos({ left, top });
    setLoopMenuOpen(true);
  };

  const commitLoopDraft = () => {
    const parsed = parseInt(loopDraft, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      const clamped = Math.min(999, parsed);
      onChangeLoopCount(clamped);
      setLoopDraft(String(clamped));
    } else {
      setLoopDraft(String(slot.loopCount));
    }
  };

  return (
    <article
      className={`w-[248px] sm:w-[268px] shrink-0 rounded-xl border overflow-hidden flex flex-col transition-opacity duration-150 ${
        isVideoOffline ? 'opacity-80' : ''
      }`}
      style={{
        order: orderIndex,
        backgroundColor: 'var(--bg-elevated)',
        borderColor: displayPlaying ? 'var(--accent)' : 'var(--border-subtle)',
      }}
    >
      {/* Compact Header Row: Static Thumbnail + Title/Channel + Remove (X) */}
      <div
        className="px-2 py-1.5 border-b flex items-center gap-2 min-w-0"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div
          className="w-10 h-6 rounded overflow-hidden shrink-0 border flex items-center justify-center"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {isAudioStream ? (
            <AudioArtwork
              title={matchedAudioTrack?.title || displayTitle}
              artist={matchedAudioTrack?.artist || stream.channel || 'Audio Studio'}
              format={matchedAudioTrack?.format || stream.audioFormat || 'mp3'}
              coverDataUrl={matchedAudioTrack?.coverDataUrl ?? null}
              paletteIndex={matchedAudioTrack?.coverPaletteIndex ?? 0}
              aspect="video"
              size="sm"
              className="w-full h-full rounded-none border-0"
            />
          ) : !thumbFailed && fallbackThumbUrl ? (
            <img
              src={fallbackThumbUrl}
              alt={displayTitle}
              draggable={false}
              referrerPolicy="no-referrer"
              onError={() => setThumbFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <MonitorPlay className="w-3 h-3" style={{ color: 'var(--text-muted)' }} />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div
            className="text-[11px] font-semibold truncate leading-tight"
            style={{ color: 'var(--text-primary)' }}
            title={displayTitle}
          >
            {displayTitle}
          </div>
          <div
            className="text-[10px] truncate leading-tight"
            style={{ color: 'var(--text-muted)' }}
          >
            {stream.channel || (isAudioStream ? 'Audio Studio' : 'YouTube')}
          </div>
        </div>

        <button
          type="button"
          onClick={onRemove}
          className="h-6 w-6 rounded-md inline-flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
          style={{ color: 'var(--text-muted)' }}
          title={`Remove ${displayTitle}`}
          aria-label={`Remove ${displayTitle} from Now Playing`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 16:9 Live Player (Audio or YouTube) */}
      <div
        className={
          hideVideo
            ? 'h-0 overflow-hidden opacity-0 pointer-events-none'
            : 'relative aspect-video w-full bg-black overflow-hidden'
        }
        aria-hidden={hideVideo}
      >
        {isAudioStream ? (
          <>
            <AudioArtwork
              title={matchedAudioTrack?.title || displayTitle}
              artist={matchedAudioTrack?.artist || stream.channel || 'Audio Studio'}
              format={matchedAudioTrack?.format || stream.audioFormat || 'mp3'}
              coverDataUrl={matchedAudioTrack?.coverDataUrl ?? null}
              paletteIndex={matchedAudioTrack?.coverPaletteIndex ?? 0}
              aspect="video"
              size="sm"
              isPlaying={isPlaying}
              className="w-full h-full rounded-none border-0"
            />
            {audioPlaybackUrl && (
              <audio
                ref={(el) => audioRef?.(el)}
                src={audioPlaybackUrl}
                preload="metadata"
                onPlay={(e) => onAudioPlay?.(e.currentTarget)}
                onPause={(e) => onAudioPause?.(e.currentTarget)}
                onEnded={(e) => onAudioEnded?.(e.currentTarget)}
                className="hidden"
              />
            )}
            {!isAudioFileAvailable && (
              <div className="absolute inset-0 z-20 bg-black/80 flex flex-col items-center justify-center gap-1.5 p-2 text-center">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Missing audio file
                </span>
                <div className="flex items-center gap-1.5">
                  {canPullCloudAudio && onPullAudio && (
                    <button
                      type="button"
                      onClick={onPullAudio}
                      disabled={isPullingAudio}
                      className="h-6 px-2 rounded-md text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-55"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                      }}
                    >
                      {isPullingAudio ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <CloudDownload className="w-3 h-3" />
                      )}
                      <span>Pull</span>
                    </button>
                  )}
                  {onRelinkAudio && (
                    <button
                      type="button"
                      onClick={onRelinkAudio}
                      className="h-6 px-2 rounded-md border border-white/25 bg-black/60 text-white text-[10px] font-medium inline-flex items-center gap-1 hover:bg-black/80 cursor-pointer"
                    >
                      <Link2 className="w-3 h-3" />
                      <span>Relink</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        ) : showOfflinePoster ? (
          <div className="relative w-full h-full bg-neutral-950 overflow-hidden select-none">
            {!thumbFailed && fallbackThumbUrl ? (
              <img
                src={fallbackThumbUrl}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={() => setThumbFailed(true)}
                className={`w-full h-full object-cover ${
                  isVideoOffline ? 'opacity-70' : 'opacity-90'
                }`}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-neutral-900 text-white/40">
                <WifiOff className="w-5 h-5" />
              </div>
            )}
            <div
              className={`absolute inset-0 ${
                isVideoOffline
                  ? 'bg-gradient-to-t from-black/75 via-black/30 to-black/35'
                  : 'bg-gradient-to-t from-black/45 via-transparent to-black/20'
              }`}
            />
            {isVideoOffline && (
              <span
                title="Offline — reconnect to stream"
                aria-label="Offline"
                className="pointer-events-none absolute top-1.5 right-1.5 z-20 inline-flex items-center justify-center w-6 h-6 rounded-md bg-black/75 border border-white/15 text-amber-300 shadow-sm"
              >
                <WifiOff className="w-3.5 h-3.5" />
              </span>
            )}
          </div>
        ) : (
          <>
            {!thumbFailed && fallbackThumbUrl && (
              <img
                src={fallbackThumbUrl}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={() => setThumbFailed(true)}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
              />
            )}
            <iframe
              key={`${slot.slotId}-${iframeReloadNonce}`}
              ref={(el) => {
                localIframeRef.current = el;
                iframeRef(el);
              }}
              src={mountConfigRef.current.embedUrl}
              title={displayTitle}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              onLoad={(e) => onIframeLoad(e.currentTarget)}
              className="relative z-10 w-full h-full border-0"
            />
          </>
        )}
      </div>

      {/* Compact Control Strip: Play/Pause, Mute + Volume Slider, Loop Control */}
      <div
        className={`px-2 py-1.5 flex items-center gap-1.5 ${hideVideo ? '' : 'border-t'}`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => {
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
                onTogglePlayPause();
              }
              return;
            }
            onTogglePlayPause();
          }}
          className="h-7 w-7 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
          style={{
            backgroundColor: displayPlaying ? 'var(--accent-soft)' : 'var(--bg-surface)',
            borderColor: displayPlaying ? 'var(--accent)' : 'var(--border-subtle)',
            color: displayPlaying ? 'var(--accent)' : 'var(--text-primary)',
          }}
          title={displayPlaying ? 'Pause' : 'Play'}
          aria-label={displayPlaying ? `Pause ${displayTitle}` : `Play ${displayTitle}`}
        >
          {displayPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          className="h-7 w-7 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
          style={{
            backgroundColor: effectiveMuted
              ? 'var(--bg-surface-subtle)'
              : 'var(--bg-surface)',
            borderColor: effectiveMuted ? 'var(--danger)' : 'var(--border-subtle)',
            color: effectiveMuted ? 'var(--danger)' : 'var(--text-secondary)',
          }}
          title={effectiveMuted ? 'Unmute' : 'Mute'}
          aria-label={effectiveMuted ? `Unmute ${displayTitle}` : `Mute ${displayTitle}`}
        >
          {effectiveMuted ? (
            <VolumeX className="w-3.5 h-3.5" />
          ) : (
            <Volume2 className="w-3.5 h-3.5" />
          )}
        </button>

        <div className="flex-1 min-w-[64px] flex items-center gap-1.5">
          <input
            type="range"
            min={0}
            max={100}
            value={displayedVolume}
            onChange={(e) => onChangeVolume(Number(e.target.value))}
            aria-label={`Volume for ${displayTitle}`}
            className="w-full h-1.5 accent-[var(--accent)] cursor-pointer"
          />
          <span
            className="text-[10px] font-mono tabular-nums w-6 text-right shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            {displayedVolume}
          </span>
        </div>

        <button
          ref={loopTriggerRef}
          type="button"
          onClick={toggleLoopMenu}
          className="h-7 px-1.5 rounded-md border text-[10px] font-mono tabular-nums inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
          style={{
            backgroundColor: loopTargetReached
              ? 'var(--accent-soft)'
              : 'var(--bg-surface)',
            borderColor: loopTargetReached ? 'var(--accent)' : 'var(--border-subtle)',
            color: loopTargetReached ? 'var(--accent)' : 'var(--text-secondary)',
          }}
          title={
            isInfinite
              ? `Looping infinitely (${completedLoops} completed)`
              : `Loop target: ${completedLoops}/${slot.loopCount}`
          }
          aria-label={`Loop settings for ${displayTitle}`}
          aria-expanded={loopMenuOpen}
        >
          {isInfinite ? (
            <InfinityIcon className="w-3 h-3" style={{ color: 'var(--accent)' }} />
          ) : (
            <Repeat className="w-3 h-3" style={{ color: 'var(--accent)' }} />
          )}
          <span>{isInfinite ? `${completedLoops}/∞` : `${completedLoops}/${slot.loopCount}`}</span>
        </button>
      </div>

      {loopMenuOpen &&
        loopMenuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={loopMenuRef}
            className="fixed z-[90] w-48 rounded-xl border p-2.5 space-y-2"
            style={{
              left: loopMenuPos.left,
              top: loopMenuPos.top,
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-popover)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                Loop Mode
              </span>
              {completedLoops > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onResetLoop();
                    setLoopMenuOpen(false);
                  }}
                  className="text-[10px] font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => onSetLoopMode('infinite')}
                className="h-7 rounded-lg border text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: isInfinite ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  borderColor: isInfinite ? 'var(--accent)' : 'var(--border-subtle)',
                  color: isInfinite ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <InfinityIcon className="w-3 h-3" />
                <span>Infinite</span>
              </button>
              <button
                type="button"
                onClick={() => onSetLoopMode('count')}
                className="h-7 rounded-lg border text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: !isInfinite ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  borderColor: !isInfinite ? 'var(--accent)' : 'var(--border-subtle)',
                  color: !isInfinite ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Repeat className="w-3 h-3" />
                <span>Count</span>
              </button>
            </div>

            {!isInfinite && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={loopDraft}
                    onChange={(e) => setLoopDraft(e.target.value)}
                    onBlur={commitLoopDraft}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitLoopDraft();
                        setLoopMenuOpen(false);
                      }
                    }}
                    className="h-7 w-full px-2 rounded-md border text-xs font-mono tabular-nums outline-none"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                    aria-label="Target loop count"
                  />
                  <span className="text-[11px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                    ×
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[2, 3, 5, 10].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        onChangeLoopCount(preset);
                        setLoopDraft(String(preset));
                      }}
                      className="h-6 rounded border text-[10px] font-mono tabular-nums cursor-pointer"
                      style={{
                        backgroundColor:
                          slot.loopCount === preset
                            ? 'var(--accent-soft)'
                            : 'var(--bg-surface)',
                        borderColor:
                          slot.loopCount === preset
                            ? 'var(--accent)'
                            : 'var(--border-subtle)',
                        color:
                          slot.loopCount === preset
                            ? 'var(--accent)'
                            : 'var(--text-secondary)',
                      }}
                    >
                      {preset}×
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
    </article>
  );
};

export const VaultNowPlayingBar: React.FC<VaultNowPlayingBarProps> = ({
  slots,
  streamById,
  isVaultActive,
  autoPlaySlotIds,
  onUpdateSlot,
  onUpdateAllSlots,
  onRemoveSlot,
  onClearAll,
  onSaveAsPlaylist,
  onNotify,
  audioTracks = [],
  audioTrackById,
  availableAudioTrackIds,
  canPullCloudAudio = false,
  downloadingAudioIds,
  onPullAudioStream,
  onRelinkAudioStream,
}) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(VAULT_NOW_PLAYING_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [hideVideo, setHideVideo] = useState<boolean>(() => {
    try {
      return localStorage.getItem(VAULT_NOW_PLAYING_HIDE_VIDEO_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [viewMuted, setViewMuted] = useState(false);
  const [allPaused, setAllPaused] = useState(false);
  const [playerStates, setPlayerStates] = useState<Record<string, number>>({});
  const [completedLoops, setCompletedLoops] = useState<Record<string, number>>({});
  const [loopDoneMap, setLoopDoneMap] = useState<Record<string, boolean>>({});
  const [savingPlaylist, setSavingPlaylist] = useState(false);
  const [playlistDraft, setPlaylistDraft] = useState('');
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});

  const iframeRefs = useRef<Record<string, HTMLIFrameElement | null>>({});
  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const audioUrlCleanupsRef = useRef<Record<string, () => void>>({});
  const audioSourceSignatureRef = useRef<Record<string, string>>({});
  const handshakeTimersRef = useRef<Record<string, number[]>>({});
  const pausedSlotIdsRef = useRef<string[]>([]);
  const activeSlotsRef = useRef<StackSlot[]>([]);
  const viewMutedRef = useRef(viewMuted);
  viewMutedRef.current = viewMuted;
  const completedLoopsRef = useRef(completedLoops);
  completedLoopsRef.current = completedLoops;
  const playerStatesRef = useRef(playerStates);
  playerStatesRef.current = playerStates;
  const allPausedRef = useRef(allPaused);
  allPausedRef.current = allPaused;
  const autoPlayCapturedRef = useRef<Map<string, boolean>>(new Map());

  const activeSlots = useMemo(
    () => slots.filter((sl) => streamById.has(sl.streamId)),
    [slots, streamById],
  );
  activeSlotsRef.current = activeSlots;

  // Render cards in deterministic slotId DOM order with CSS order so adding/removing never moves active iframes
  const domOrderedSlots = useMemo(
    () => [...activeSlots].sort((a, b) => a.slotId.localeCompare(b.slotId)),
    [activeSlots],
  );

  const slotOrderById = useMemo(() => {
    const map = new Map<string, number>();
    activeSlots.forEach((sl, idx) => map.set(sl.slotId, idx));
    return map;
  }, [activeSlots]);

  const activeSlotIdSet = useMemo(
    () => new Set(activeSlots.map((sl) => sl.slotId)),
    [activeSlots],
  );

  useEffect(() => {
    try {
      localStorage.setItem(VAULT_NOW_PLAYING_COLLAPSED_KEY, String(isCollapsed));
    } catch {
      // Ignore storage errors
    }
  }, [isCollapsed]);

  useEffect(() => {
    try {
      localStorage.setItem(VAULT_NOW_PLAYING_HIDE_VIDEO_KEY, String(hideVideo));
    } catch {
      // Ignore storage errors
    }
  }, [hideVideo]);

  // Resolve local playback URLs for audio stream slots
  useEffect(() => {
    let cancelled = false;

    const cleanupSlotUrl = (slotId: string) => {
      const revoke = audioUrlCleanupsRef.current[slotId];
      if (revoke) {
        try {
          revoke();
        } catch {
          // Ignore
        }
        delete audioUrlCleanupsRef.current[slotId];
      }
      delete audioSourceSignatureRef.current[slotId];
    };

    for (const slotId of Object.keys(audioSourceSignatureRef.current)) {
      if (!activeSlotIdSet.has(slotId)) {
        cleanupSlotUrl(slotId);
        setAudioUrls((prev) => {
          if (!(slotId in prev)) return prev;
          const next = { ...prev };
          delete next[slotId];
          return next;
        });
      }
    }

    for (const sl of activeSlots) {
      const stream = streamById.get(sl.streamId);
      if (!stream || !isAudioStreamItem(stream)) continue;
      const matched = findMatchedAudioTrack(stream, audioTracks, audioTrackById);
      const trackId = matched?.id || stream.audioTrackId || '';
      const isAvail =
        availableAudioTrackIds !== undefined
          ? Boolean(trackId && availableAudioTrackIds.has(trackId))
          : Boolean(matched);
      const sig = isAvail && matched
        ? `${matched.id}:${matched.fileHash || ''}:${matched.storageMode || ''}:${matched.externalUri || ''}`
        : '';

      if (!sig) {
        if (audioSourceSignatureRef.current[sl.slotId]) {
          cleanupSlotUrl(sl.slotId);
          setAudioUrls((prev) => {
            if (!(sl.slotId in prev)) return prev;
            const next = { ...prev };
            delete next[sl.slotId];
            return next;
          });
        }
        continue;
      }

      if (audioSourceSignatureRef.current[sl.slotId] === sig) continue;
      audioSourceSignatureRef.current[sl.slotId] = sig;

      void resolveAudioPlaybackUrl(matched!)
        .then(({ url, revoke }) => {
          if (cancelled || audioSourceSignatureRef.current[sl.slotId] !== sig) {
            revoke();
            return;
          }
          const prevRevoke = audioUrlCleanupsRef.current[sl.slotId];
          if (prevRevoke) prevRevoke();
          audioUrlCleanupsRef.current[sl.slotId] = revoke;
          setAudioUrls((prev) => ({ ...prev, [sl.slotId]: url }));
        })
        .catch(() => {
          if (cancelled) return;
          delete audioSourceSignatureRef.current[sl.slotId];
        });
    }

    return () => {
      cancelled = true;
    };
  }, [
    activeSlots,
    activeSlotIdSet,
    streamById,
    audioTracks,
    audioTrackById,
    availableAudioTrackIds,
  ]);

  useEffect(() => {
    return () => {
      for (const revoke of Object.values(audioUrlCleanupsRef.current)) {
        try {
          revoke();
        } catch {
          // Ignore
        }
      }
      audioUrlCleanupsRef.current = {};
    };
  }, []);

  const applySlotAudio = useCallback(
    (slot: StackSlot, iframe: HTMLIFrameElement | null) => {
      const shouldMute = viewMutedRef.current || slot.muted || slot.volume === 0;
      const audioEl = audioRefs.current[slot.slotId] || null;
      if (audioEl) {
        audioEl.muted = shouldMute;
        audioEl.volume = shouldMute
          ? 0
          : Math.max(0, Math.min(1, slot.volume / 100));
        audioEl.playbackRate = slot.playbackRate || 1;
      }
      if (!iframe) return;
      if (shouldMute) {
        sendYouTubeCommand(iframe, 'mute', [], slot.slotId);
      } else {
        sendYouTubeCommand(iframe, 'unMute', [], slot.slotId);
        sendYouTubeCommand(iframe, 'setVolume', [slot.volume], slot.slotId);
      }
    },
    [],
  );

  // Sync audio changes immediately
  useEffect(() => {
    for (const slot of activeSlots) {
      const iframe = iframeRefs.current[slot.slotId] || null;
      applySlotAudio(slot, iframe);
    }
  }, [activeSlots, viewMuted, applySlotAudio]);

  // Clean up maps/timers for removed slots
  useEffect(() => {
    setPlayerStates((prev) => {
      let changed = false;
      const next: Record<string, number> = {};
      for (const k of Object.keys(prev)) {
        if (activeSlotIdSet.has(k)) next[k] = prev[k];
        else changed = true;
      }
      return changed ? next : prev;
    });
    setCompletedLoops((prev) => {
      let changed = false;
      const next: Record<string, number> = {};
      for (const k of Object.keys(prev)) {
        if (activeSlotIdSet.has(k)) next[k] = prev[k];
        else changed = true;
      }
      return changed ? next : prev;
    });
    setLoopDoneMap((prev) => {
      let changed = false;
      const next: Record<string, boolean> = {};
      for (const k of Object.keys(prev)) {
        if (activeSlotIdSet.has(k)) next[k] = prev[k];
        else changed = true;
      }
      return changed ? next : prev;
    });

    for (const key of Object.keys(handshakeTimersRef.current)) {
      if (!activeSlotIdSet.has(key)) {
        for (const t of handshakeTimersRef.current[key]) window.clearTimeout(t);
        delete handshakeTimersRef.current[key];
      }
    }
    for (const key of Array.from(autoPlayCapturedRef.current.keys())) {
      if (!activeSlotIdSet.has(key)) {
        autoPlayCapturedRef.current.delete(key);
      }
    }
    if (activeSlots.length === 0) {
      setViewMuted(false);
      setAllPaused(false);
      setSavingPlaylist(false);
      pausedSlotIdsRef.current = [];
    }
  }, [activeSlotIdSet, activeSlots.length]);

  useEffect(() => {
    return () => {
      for (const timers of Object.values(handshakeTimersRef.current)) {
        for (const t of timers) window.clearTimeout(t);
      }
      handshakeTimersRef.current = {};
    };
  }, []);

  // YouTube message listener for live state + infinite/count loops
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const parsed = parseYouTubeMessage(event);
      if (!parsed) return;

      let matchedSlotId: string | null = null;
      for (const [slotId, iframe] of Object.entries(iframeRefs.current)) {
        if (iframe && iframe.contentWindow && iframe.contentWindow === event.source) {
          matchedSlotId = slotId;
          break;
        }
      }
      if (!matchedSlotId) return;

      if (handshakeTimersRef.current[matchedSlotId]) {
        for (const timer of handshakeTimersRef.current[matchedSlotId]) {
          window.clearTimeout(timer);
        }
        delete handshakeTimersRef.current[matchedSlotId];
      }

      if (parsed.playerState !== undefined) {
        const nextState = parsed.playerState;
        const slot = activeSlotsRef.current.find((sl) => sl.slotId === matchedSlotId);
        const iframe = iframeRefs.current[matchedSlotId] || null;

        if (nextState === 1 || nextState === 3) {
          setAllPaused(false);
          if (slot && iframe) applySlotAudio(slot, iframe);
        } else if (nextState === 0 && slot) {
          const nextCount = (completedLoopsRef.current[matchedSlotId] || 0) + 1;
          completedLoopsRef.current = {
            ...completedLoopsRef.current,
            [matchedSlotId]: nextCount,
          };
          setCompletedLoops((prev) => ({
            ...prev,
            [matchedSlotId!]: nextCount,
          }));

          if (slot.loopMode === 'infinite' || nextCount < slot.loopCount) {
            setLoopDoneMap((prev) => ({ ...prev, [matchedSlotId!]: false }));
            sendYouTubeCommand(iframe, 'seekTo', [0, true], slot.slotId);
            sendYouTubeCommand(iframe, 'playVideo', [], slot.slotId);
            applySlotAudio(slot, iframe);
          } else {
            setLoopDoneMap((prev) => ({ ...prev, [matchedSlotId!]: true }));
            sendYouTubeCommand(iframe, 'pauseVideo', [], slot.slotId);
          }
        }

        setPlayerStates((prev) =>
          prev[matchedSlotId!] === nextState
            ? prev
            : { ...prev, [matchedSlotId!]: nextState },
        );
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [applySlotAudio]);

  const handleIframeLoad = useCallback(
    (slot: StackSlot, iframe: HTMLIFrameElement | null) => {
      if (!iframe) return;
      const slotId = slot.slotId;
      if (handshakeTimersRef.current[slotId]) {
        for (const t of handshakeTimersRef.current[slotId]) window.clearTimeout(t);
      }

      registerYouTubeListener(iframe, slotId);
      applySlotAudio(slot, iframe);

      const shouldAutoPlay = autoPlayCapturedRef.current.get(slotId) ?? false;
      if (shouldAutoPlay && isVaultActive) {
        sendYouTubeCommand(iframe, 'playVideo', [], slotId);
        setPlayerStates((prev) => ({ ...prev, [slotId]: 1 }));
      }

      const delays = [450, 1100, 2200, 4000, 7000];
      handshakeTimersRef.current[slotId] = delays.map((delayMs) =>
        window.setTimeout(() => {
          const el = iframeRefs.current[slotId] || iframe;
          registerYouTubeListener(el, slotId);
          const latestSlot =
            activeSlotsRef.current.find((sl) => sl.slotId === slotId) || slot;
          applySlotAudio(latestSlot, el);
        }, delayMs),
      );
    },
    [applySlotAudio, isVaultActive],
  );

  const pauseAll = useCallback((silent = false) => {
    const current = activeSlotsRef.current;
    if (current.length === 0) return;
    const playingIds = current
      .filter((sl) => {
        const st = playerStatesRef.current[sl.slotId];
        return st === 1 || st === 3;
      })
      .map((sl) => sl.slotId);
    if (playingIds.length > 0) {
      pausedSlotIdsRef.current = playingIds;
    }
    for (const sl of current) {
      const audioEl = audioRefs.current[sl.slotId] || null;
      if (audioEl) audioEl.pause();
      const iframe = iframeRefs.current[sl.slotId] || null;
      if (iframe) sendYouTubeCommand(iframe, 'pauseVideo', [], sl.slotId);
    }
    allPausedRef.current = true;
    setAllPaused(true);
    setPlayerStates((prev) => {
      const next = { ...prev };
      for (const sl of current) {
        if (next[sl.slotId] === 1 || next[sl.slotId] === 3) {
          next[sl.slotId] = 2;
        }
      }
      return next;
    });
    if (!silent) onNotify?.('Paused Vault streams');
  }, [onNotify]);

  const playAll = useCallback((silent = false) => {
    const current = activeSlotsRef.current;
    if (current.length === 0) return;
    const validIds = new Set(current.map((sl) => sl.slotId));
    const savedTargets = pausedSlotIdsRef.current.filter((id) => validIds.has(id));
    const targets =
      savedTargets.length > 0 ? savedTargets : current.map((sl) => sl.slotId);

    const resetIds: string[] = [];
    for (const slotId of targets) {
      const slot = current.find((sl) => sl.slotId === slotId);
      if (!slot) continue;
      const audioEl = audioRefs.current[slotId] || null;
      const iframe = iframeRefs.current[slotId] || null;
      const hitLoopTarget =
        slot.loopMode === 'count' &&
        (completedLoopsRef.current[slotId] || 0) >= slot.loopCount;
      if (audioEl) {
        if (hitLoopTarget) {
          resetIds.push(slotId);
          audioEl.currentTime = 0;
        }
        applySlotAudio(slot, null);
        void audioEl.play().catch(() => undefined);
      } else if (iframe) {
        if (hitLoopTarget) {
          resetIds.push(slotId);
          sendYouTubeCommand(iframe, 'seekTo', [0, true], slotId);
        }
        sendYouTubeCommand(iframe, 'playVideo', [], slotId);
        applySlotAudio(slot, iframe);
      }
    }
    if (resetIds.length > 0) {
      const nextLoops = { ...completedLoopsRef.current };
      for (const id of resetIds) nextLoops[id] = 0;
      completedLoopsRef.current = nextLoops;
      setCompletedLoops(nextLoops);
      setLoopDoneMap((prev) => {
        const next = { ...prev };
        for (const id of resetIds) next[id] = false;
        return next;
      });
    }
    allPausedRef.current = false;
    setAllPaused(false);
    setPlayerStates((prev) => {
      const next = { ...prev };
      for (const id of targets) next[id] = 1;
      return next;
    });
    if (!silent) onNotify?.('Playing Vault streams');
  }, [applySlotAudio, onNotify]);

  // Pause automatically whenever user leaves Vault View
  const wasVaultActiveRef = useRef(isVaultActive);
  useEffect(() => {
    if (wasVaultActiveRef.current && !isVaultActive) {
      pauseAll(true);
    }
    wasVaultActiveRef.current = isVaultActive;
  }, [isVaultActive, pauseAll]);

  const playingCount = useMemo(
    () =>
      activeSlots.filter((sl) => {
        const st = playerStates[sl.slotId];
        return st === 1 || st === 3;
      }).length,
    [activeSlots, playerStates],
  );
  const isAnyPlaying = playingCount > 0;
  const isEffectivelyAllPaused = allPaused || (!isAnyPlaying && activeSlots.length > 0);

  const allIndividuallyMuted = useMemo(
    () =>
      activeSlots.length > 0 &&
      activeSlots.every((sl) => sl.muted || sl.volume === 0),
    [activeSlots],
  );
  const allActiveMuted = viewMuted || allIndividuallyMuted;

  const handleTogglePauseAll = () => {
    if (isAnyPlaying && !allPaused) {
      pauseAll(false);
    } else {
      playAll(false);
    }
  };

  const handleToggleMuteAll = () => {
    if (activeSlots.length === 0) return;
    if (!allActiveMuted) {
      setViewMuted(true);
      for (const sl of activeSlots) {
        const audioEl = audioRefs.current[sl.slotId] || null;
        if (audioEl) audioEl.muted = true;
        const iframe = iframeRefs.current[sl.slotId] || null;
        if (iframe) sendYouTubeCommand(iframe, 'mute', [], sl.slotId);
      }
      onNotify?.('Muted all Vault players');
      return;
    }

    setViewMuted(false);
    if (allIndividuallyMuted) {
      onUpdateAllSlots((sl) => ({
        ...sl,
        muted: false,
        volume: sl.volume === 0 ? 50 : sl.volume,
      }));
    } else {
      for (const sl of activeSlots) {
        const audioEl = audioRefs.current[sl.slotId] || null;
        if (audioEl && !sl.muted && sl.volume > 0) {
          audioEl.muted = false;
          audioEl.volume = Math.max(0, Math.min(1, sl.volume / 100));
        }
        const iframe = iframeRefs.current[sl.slotId] || null;
        if (iframe && !sl.muted && sl.volume > 0) {
          sendYouTubeCommand(iframe, 'unMute', [], sl.slotId);
          sendYouTubeCommand(iframe, 'setVolume', [sl.volume], sl.slotId);
        }
      }
    }
    onNotify?.('Unmuted Vault players');
  };

  const handleToggleSlotPlayPause = (slot: StackSlot) => {
    const audioEl = audioRefs.current[slot.slotId] || null;
    if (audioEl) {
      if (!audioEl.paused && !audioEl.ended) {
        audioEl.pause();
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 2 }));
      } else {
        if (
          slot.loopMode === 'count' &&
          (completedLoopsRef.current[slot.slotId] || 0) >= slot.loopCount
        ) {
          const nextLoops = { ...completedLoopsRef.current, [slot.slotId]: 0 };
          completedLoopsRef.current = nextLoops;
          setCompletedLoops(nextLoops);
          setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: false }));
          audioEl.currentTime = 0;
        }
        applySlotAudio(slot, null);
        void audioEl.play().catch(() => undefined);
        setAllPaused(false);
        setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 1 }));
      }
      return;
    }

    const iframe = iframeRefs.current[slot.slotId] || null;
    if (!iframe) {
      autoPlayCapturedRef.current.set(slot.slotId, true);
      setAllPaused(false);
      setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 1 }));
      return;
    }
    const st = playerStates[slot.slotId];
    const playing = st === 1 || st === 3;
    if (playing) {
      sendYouTubeCommand(iframe, 'pauseVideo', [], slot.slotId);
      setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 2 }));
    } else {
      if (
        slot.loopMode === 'count' &&
        (completedLoopsRef.current[slot.slotId] || 0) >= slot.loopCount
      ) {
        const nextLoops = { ...completedLoopsRef.current, [slot.slotId]: 0 };
        completedLoopsRef.current = nextLoops;
        setCompletedLoops(nextLoops);
        setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: false }));
        sendYouTubeCommand(iframe, 'seekTo', [0, true], slot.slotId);
      }
      sendYouTubeCommand(iframe, 'playVideo', [], slot.slotId);
      applySlotAudio(slot, iframe);
      setAllPaused(false);
      setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 1 }));
    }
  };

  if (activeSlots.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Vault Now Playing"
      className="rounded-xl border overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-surface-subtle)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Section Header & Bar Controls */}
      <div
        className={`px-2.5 py-2 flex items-center justify-between gap-2 flex-wrap ${
          isCollapsed ? '' : 'border-b'
        }`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{
              backgroundColor: isAnyPlaying ? 'var(--accent)' : 'var(--text-muted)',
            }}
          />
          <span
            className="text-xs font-semibold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            Now Playing
          </span>
          <span
            className="text-xs font-mono tabular-nums"
            style={{ color: 'var(--text-muted)' }}
          >
            {activeSlots.length}
            {isAnyPlaying ? ` · ${playingCount} active` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={handleTogglePauseAll}
            className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
            style={{
              backgroundColor: isEffectivelyAllPaused
                ? 'var(--accent-soft)'
                : 'var(--bg-surface)',
              borderColor: isEffectivelyAllPaused
                ? 'var(--accent)'
                : 'var(--border-subtle)',
              color: isEffectivelyAllPaused
                ? 'var(--accent)'
                : 'var(--text-secondary)',
            }}
          >
            {isEffectivelyAllPaused ? (
              <Play className="w-3 h-3 fill-current" />
            ) : (
              <Pause className="w-3 h-3 fill-current" />
            )}
            <span>{isEffectivelyAllPaused ? 'Play All' : 'Pause All'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleMuteAll}
            className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
            style={{
              backgroundColor: allActiveMuted
                ? 'var(--bg-surface-subtle)'
                : 'var(--bg-surface)',
              borderColor: allActiveMuted ? 'var(--danger)' : 'var(--border-subtle)',
              color: allActiveMuted ? 'var(--danger)' : 'var(--text-secondary)',
            }}
          >
            {allActiveMuted ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
            <span>{allActiveMuted ? 'Unmute All' : 'Mute All'}</span>
          </button>

          {onSaveAsPlaylist &&
            (savingPlaylist ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed =
                    playlistDraft.trim() ||
                    `Vault Mix · ${new Date().toLocaleDateString()}`;
                  onSaveAsPlaylist(
                    trimmed,
                    activeSlots.map((sl) => sl.streamId),
                    activeSlots,
                  );
                  setSavingPlaylist(false);
                  setPlaylistDraft('');
                }}
                className="inline-flex items-center gap-1"
              >
                <input
                  type="text"
                  autoFocus
                  value={playlistDraft}
                  onChange={(e) => setPlaylistDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      setSavingPlaylist(false);
                    }
                  }}
                  placeholder="Playlist name…"
                  className="h-7 w-36 sm:w-44 px-2 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--accent)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  className="h-7 px-2.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setSavingPlaylist(false)}
                  className="h-7 w-7 rounded-lg border inline-flex items-center justify-center cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                  aria-label="Cancel save playlist"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPlaylistDraft(`Vault Mix · ${new Date().toLocaleDateString()}`);
                  setSavingPlaylist(true);
                }}
                className="h-7 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent)',
                  color: 'var(--accent)',
                }}
                title="Save active Vault players as a Streamer playlist"
              >
                <ListMusic className="w-3.5 h-3.5" />
                <span>Save as Playlist</span>
              </button>
            ))}

          <button
            type="button"
            onClick={onClearAll}
            className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            title="Stop and clear all Now Playing cards"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear All</span>
          </button>

          <button
            type="button"
            onClick={() => setHideVideo((prev) => !prev)}
            className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
            style={{
              backgroundColor: hideVideo ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: hideVideo ? 'var(--accent)' : 'var(--border-subtle)',
              color: hideVideo ? 'var(--accent)' : 'var(--text-secondary)',
            }}
            aria-pressed={hideVideo}
            title={
              hideVideo
                ? 'Show video frames on player cards'
                : 'Hide video frames to compact player cards (audio keeps playing)'
            }
          >
            {hideVideo ? (
              <Video className="w-3.5 h-3.5" />
            ) : (
              <VideoOff className="w-3.5 h-3.5" />
            )}
            <span>{hideVideo ? 'Show Video' : 'Hide Video'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            aria-expanded={!isCollapsed}
            title={
              isCollapsed
                ? 'Show horizontal player cards'
                : 'Collapse horizontal player cards (keeps playing)'
            }
          >
            {isCollapsed ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
            <span>{isCollapsed ? 'Expand' : 'Collapse'}</span>
          </button>
        </div>
      </div>

      {/* Horizontal Card Strip: keep mounted in DOM via `hidden` when collapsed so audio keeps playing */}
      <div
        className={
          isCollapsed
            ? 'hidden'
            : 'p-2.5 flex items-stretch gap-2.5 overflow-x-auto'
        }
      >
        {domOrderedSlots.map((slot) => {
          const stream = streamById.get(slot.streamId);
          if (!stream) return null;
          if (!autoPlayCapturedRef.current.has(slot.slotId)) {
            autoPlayCapturedRef.current.set(
              slot.slotId,
              autoPlaySlotIds.has(slot.slotId),
            );
          }
          const st = playerStates[slot.slotId];
          const isPlaying = st === 1 || st === 3;
          const isAudio = isAudioStreamItem(stream);
          const matchedTrack = isAudio
            ? findMatchedAudioTrack(stream, audioTracks, audioTrackById)
            : null;
          const audioTrackKey =
            matchedTrack?.id || stream.audioTrackId || '';
          const isAudioAvailable = !isAudio
            ? true
            : availableAudioTrackIds !== undefined
              ? Boolean(audioTrackKey && availableAudioTrackIds.has(audioTrackKey))
              : Boolean(matchedTrack);
          const isPulling =
            isAudio &&
            Boolean(
              downloadingAudioIds?.has(
                matchedTrack?.id || stream.audioTrackId || stream.id,
              ),
            );

          return (
            <CompactVaultPlayerCard
              key={slot.slotId}
              slot={slot}
              stream={stream}
              orderIndex={slotOrderById.get(slot.slotId) ?? 0}
              autoPlayOnMount={autoPlayCapturedRef.current.get(slot.slotId) ?? false}
              hideVideo={hideVideo}
              isPlaying={isPlaying}
              isGloballyMuted={viewMuted}
              completedLoops={completedLoops[slot.slotId] ?? 0}
              loopTargetReached={Boolean(loopDoneMap[slot.slotId])}
              iframeRef={(el) => {
                iframeRefs.current[slot.slotId] = el;
              }}
              onIframeLoad={(iframe) => handleIframeLoad(slot, iframe)}
              matchedAudioTrack={matchedTrack}
              audioPlaybackUrl={audioUrls[slot.slotId] ?? null}
              isAudioFileAvailable={isAudioAvailable}
              canPullCloudAudio={canPullCloudAudio}
              isPullingAudio={isPulling}
              audioRef={(el) => {
                audioRefs.current[slot.slotId] = el;
                if (el) applySlotAudio(slot, null);
              }}
              onAudioPlay={() => {
                setAllPaused(false);
                setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 1 }));
              }}
              onAudioPause={(el) => {
                if (!el.ended) {
                  setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 2 }));
                }
              }}
              onAudioEnded={(el) => {
                const nextCount = (completedLoopsRef.current[slot.slotId] || 0) + 1;
                completedLoopsRef.current = {
                  ...completedLoopsRef.current,
                  [slot.slotId]: nextCount,
                };
                setCompletedLoops((prev) => ({ ...prev, [slot.slotId]: nextCount }));
                if (slot.loopMode === 'infinite' || nextCount < slot.loopCount) {
                  setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: false }));
                  el.currentTime = 0;
                  void el.play().catch(() => undefined);
                } else {
                  setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: true }));
                  setPlayerStates((prev) => ({ ...prev, [slot.slotId]: 0 }));
                }
              }}
              onPullAudio={
                onPullAudioStream ? () => onPullAudioStream(stream) : undefined
              }
              onRelinkAudio={
                onRelinkAudioStream
                  ? () => onRelinkAudioStream(stream)
                  : undefined
              }
              onTogglePlayPause={() => handleToggleSlotPlayPause(slot)}
              onToggleMute={() => {
                if (viewMuted && !slot.muted && slot.volume > 0) {
                  setViewMuted(false);
                } else {
                  onUpdateSlot(slot.slotId, {
                    muted: !slot.muted,
                    volume: slot.muted && slot.volume === 0 ? 50 : slot.volume,
                  });
                }
              }}
              onChangeVolume={(volume) => {
                const clamped = Math.max(0, Math.min(100, Math.round(volume)));
                if (viewMuted && clamped > 0) {
                  setViewMuted(false);
                }
                onUpdateSlot(slot.slotId, {
                  volume: clamped,
                  muted: clamped === 0,
                });
              }}
              onSetLoopMode={(mode) => {
                onUpdateSlot(slot.slotId, { loopMode: mode });
                setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: false }));
              }}
              onChangeLoopCount={(count) => {
                onUpdateSlot(slot.slotId, { loopMode: 'count', loopCount: count });
                setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: false }));
              }}
              onResetLoop={() => {
                const nextLoops = { ...completedLoopsRef.current, [slot.slotId]: 0 };
                completedLoopsRef.current = nextLoops;
                setCompletedLoops(nextLoops);
                setLoopDoneMap((prev) => ({ ...prev, [slot.slotId]: false }));
              }}
              onRemove={() => onRemoveSlot(slot.slotId)}
            />
          );
        })}
      </div>
    </section>
  );
};
