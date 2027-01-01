import React, { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Download,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  GitMerge,
  GripVertical,
  Headphones,
  LayoutGrid,
  List,
  MonitorPlay,
  MoreHorizontal,
  Palette,
  Pencil,
  Pin,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Square,
  Star,
  Tag,
  Trash2,
  Tv,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useVaultLongPress } from '../../hooks/useVaultLongPress';
import type { ChannelPointerDropTarget } from '../../hooks/useVaultChannelDrag';
import type { VaultPointerDropTarget } from '../../hooks/useVaultStreamDrag';
import type { StreamChannelMeta, StreamFolder, StreamItem } from '../../types';
import type { AudioTrackRecord } from '../../types/audio';
import { findMatchedAudioTrack, isAudioStreamItem } from '../../utils/streamerAudio';
import { AudioArtwork } from '../audio/AudioArtwork';
import { DynamicIcon } from '../IconLibrary';
import { BottomSheet } from '../ui/BottomSheet';
import { QueueMosaicCover, type QueueCoverItem } from './QueueMosaicCover';
import { InlineEditField, InlineStreamTitle } from './StreamInlineEdit';

const ALL_CHANNELS_SPLIT_KEY = '__all_channels__';

export type ChannelsViewMode = 'carousels' | 'directory' | 'split';
export type ChannelsSortMode =
  | 'custom'
  | 'count-desc'
  | 'count-asc'
  | 'listens'
  | 'recent'
  | 'title-asc'
  | 'title-desc';

export interface ChannelSummaryEntry {
  name: string;
  streams: StreamItem[];
  totalListens: number;
  latestAddedAt: string;
  favTopIds: string[];
  previewThumbnails: { id: string; url: string }[];
  meta: StreamChannelMeta;
}

interface StreamChannelsOverviewProps {
  channels: ChannelSummaryEntry[];
  folders?: StreamFolder[];
  viewMode: ChannelsViewMode;
  cardDensity?: 'standard' | 'compact';
  collapseUnpinned?: boolean;
  onToggleCollapseUnpinned?: () => void;
  isCustomChannelSort: boolean;
  isCustomStreamSort: boolean;
  searchQuery: string;
  activeIdSet: Set<string>;
  bulkMode: boolean;
  selectedStreamIds: Set<string>;
  channelBulkMode: boolean;
  selectedChannelNames: Set<string>;
  brokenThumbs: Record<string, boolean>;
  onBrokenThumb: (streamId: string) => void;
  onOpenInlinePopover?: (
    streamId: string,
    field: InlineEditField,
    anchorEl: HTMLElement,
  ) => void;
  activeStreamDropTarget: VaultPointerDropTarget | null;
  activeDragStreamIds: Set<string>;
  isDraggingStreams?: boolean;
  onStreamPointerDown: (streamId: string, e: React.PointerEvent) => void;
  shouldSuppressStreamClick: () => boolean;
  draggingChannelName: string | null;
  activeChannelDropTarget: ChannelPointerDropTarget | null;
  onChannelPointerDown: (
    channelName: string,
    streamCount: number,
    pinned: boolean,
    e: React.PointerEvent,
  ) => void;
  shouldSuppressChannelClick: () => boolean;
  mainScrollRef?: React.RefObject<HTMLDivElement | null>;
  splitListScrollRef?: React.RefObject<HTMLDivElement | null>;
  splitDetailScrollRef?: React.RefObject<HTMLDivElement | null>;
  onToggleSelectStream: (streamId: string, shiftKey?: boolean) => void;
  onToggleSelectChannel: (channelName: string) => void;
  onSelectAllChannels: () => void;
  onClearChannelSelection: () => void;
  onCloseChannelBulkMode: () => void;
  onBulkMergeSelectedChannels: () => void;
  onBulkBatchEditChannels: () => void;
  onBulkTogglePinChannels: () => void;
  onBulkLoadSelectedChannels: () => void;
  onBulkDeleteSelectedChannels: () => void;
  onOpenChannel: (channelName: string) => void;
  onEditStream: (streamId: string) => void;
  onAddStreamInChannel: (channelName: string, defaultTopic?: string) => void;
  onStackStream: (streamId: string) => void;
  onToggleStreamInGrid: (streamId: string) => void;
  onUpdateStream: (streamId: string, patch: Partial<StreamItem>) => void;
  onIncrementListen: (streamId: string) => void;
  onLoadStreamsToGrid: (
    streamIds: string[],
    mode: 'replace' | 'append',
    label: string,
  ) => void;
  onTogglePinChannel: (channelName: string) => void;
  onRequestRenameChannel: (fromName: string, newName: string) => void;
  onOpenChannelSettings: (channelName: string) => void;
  onOpenChannelBatchEdit: (channelName: string) => void;
  onOpenChannelDelete: (channelName: string) => void;
  vaultPlayedIdSet?: Set<string>;
  onPlayInVault?: (streamId: string) => void;
  onOpenStreamContextMenu?: (streamId: string, e: React.MouseEvent) => void;
  audioTracks?: AudioTrackRecord[];
  audioTrackById?: Map<string, AudioTrackRecord>;
  availableAudioTrackIds?: Set<string>;
  canPullCloudAudio?: boolean;
  downloadingAudioIds?: Set<string>;
  onPullAudioStream?: (stream: StreamItem) => void;
  onRelinkAudioStream?: (stream: StreamItem) => void;
  wrapTitle?: boolean;
  onRegisterChannelSectionDrop?: (
    handler: ((channelName: string, sectionId: string | null) => void) | null,
  ) => void;
}

const CHANNEL_BATCH_SIZE = 24;

function renderChannelGlyph(
  ch: ChannelSummaryEntry,
  sizeClass = 'w-4 h-4',
  fallbackColor = 'var(--accent)',
) {
  const iconColor = ch.meta.color || fallbackColor;
  if (ch.meta.icon) {
    return (
      <DynamicIcon
        name={ch.meta.icon}
        className={`${sizeClass} shrink-0`}
        style={{ color: iconColor }}
      />
    );
  }
  return <Tv className={`${sizeClass} shrink-0`} style={{ color: iconColor }} />;
}

interface ChannelStreamCardProps {
  item: StreamItem;
  inGrid: boolean;
  isSelected: boolean;
  isBeingDragged: boolean;
  reorderPosition: 'before' | 'after' | null;
  isBrokenThumb: boolean;
  cardDensity: 'standard' | 'compact';
  wrapTitle?: boolean;
  bulkMode: boolean;
  isCustomStreamSort: boolean;
  isDraggingAny: boolean;
  inVaultPlayer?: boolean;
  onPlayInVault?: (streamId: string) => void;
  onContextMenu?: (streamId: string, e: React.MouseEvent) => void;
  onPointerDown: (streamId: string, e: React.PointerEvent) => void;
  shouldSuppressClick: () => boolean;
  onToggleSelect: (streamId: string, shiftKey?: boolean) => void;
  onEditStream: (streamId: string) => void;
  onBrokenThumb: (streamId: string) => void;
  onToggleInGrid: (streamId: string) => void;
  onStackStream: (streamId: string) => void;
  onToggleFavorite: (streamId: string, nextFavorite: boolean) => void;
  matchedAudioTrack?: AudioTrackRecord | null;
  isAudioMissing?: boolean;
  isPullingAudio?: boolean;
  canPullCloudAudio?: boolean;
  isOnline?: boolean;
  onPullAudio?: (stream: StreamItem) => void;
  onRelinkAudio?: (stream: StreamItem) => void;
}

const ChannelCarouselStreamCard = React.memo<ChannelStreamCardProps>(({
  item,
  inGrid,
  isSelected,
  isBeingDragged,
  reorderPosition,
  isBrokenThumb,
  cardDensity,
  wrapTitle = false,
  bulkMode,
  isDraggingAny,
  inVaultPlayer = false,
  onPlayInVault,
  onContextMenu,
  onPointerDown,
  shouldSuppressClick,
  onToggleSelect,
  onEditStream,
  onBrokenThumb,
  onToggleInGrid,
  onStackStream,
  matchedAudioTrack = null,
  isAudioMissing = false,
  isPullingAudio = false,
  canPullCloudAudio = false,
  isOnline = true,
  onPullAudio,
  onRelinkAudio,
}) => {
  const isAudioStream = isAudioStreamItem(item);
  const isVideoOffline = !isAudioStream && !isOnline;
  const rating = item.rating ?? 0;
  const listens = item.listenCount ?? 0;

  const longPress = useVaultLongPress(
    (clientX, clientY) => {
      if (!onContextMenu) return;
      onContextMenu(item.id, {
        clientX,
        clientY,
        preventDefault: () => {},
        stopPropagation: () => {},
      } as unknown as React.MouseEvent);
    },
    !onContextMenu || isDraggingAny,
  );

  return (
    <div
      data-vault-reorder-id={item.id}
      data-vault-reorder-axis="x"
      onPointerDown={(e) => onPointerDown(item.id, e)}
      onTouchStart={longPress.onTouchStart}
      onTouchMove={longPress.onTouchMove}
      onTouchEnd={longPress.onTouchEnd}
      onTouchCancel={longPress.onTouchCancel}
      onContextMenu={
        onContextMenu
          ? (e) => {
              e.preventDefault();
              e.stopPropagation();
              onContextMenu(item.id, e);
            }
          : undefined
      }
      className={`relative ${cardDensity === 'compact' ? 'w-52' : 'w-64'} shrink-0 rounded-xl border flex flex-col [content-visibility:auto] [contain:layout_paint_style] ${
        isDraggingAny ? '' : 'transition-colors duration-150'
      } ${isBeingDragged ? 'opacity-45' : isVideoOffline ? 'opacity-80' : ''} ${
        isSelected ? 'ring-2 ring-[var(--accent)]' : ''
      } ${reorderPosition ? 'ring-1 ring-[var(--accent)]/60' : ''}`}
      style={{
        containIntrinsicSize: cardDensity === 'compact' ? 'auto 208px auto 185px' : 'auto 256px auto 225px',
        backgroundColor: 'var(--bg-surface)',
        borderColor: reorderPosition || isSelected || inGrid ? 'var(--accent)' : 'var(--border-subtle)',
      }}
    >
    {reorderPosition && (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-1.5 bottom-1.5 w-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
          reorderPosition === 'before' ? 'left-0.5' : 'right-0.5'
        }`}
      />
    )}

    <div className="rounded-[11px] overflow-hidden flex-1 flex flex-col">
      <div className="relative aspect-video w-full overflow-hidden bg-[var(--bg-surface-subtle)]">
        <button
          type="button"
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          onClick={(e) => {
            if (longPress.consumeLongPress() || shouldSuppressClick()) return;
            if (bulkMode) {
              onToggleSelect(item.id, e.shiftKey);
            } else {
              onEditStream(item.id);
            }
          }}
          className="w-full h-full text-left group select-none"
        >
          {isAudioStreamItem(item) ? (
            <AudioArtwork
              title={matchedAudioTrack?.title || item.customLabel || item.title}
              artist={matchedAudioTrack?.artist || item.channel || 'Audio Track'}
              format={matchedAudioTrack?.format || item.audioFormat || 'mp3'}
              coverDataUrl={matchedAudioTrack?.coverDataUrl || item.thumbnailUrl || null}
              paletteIndex={matchedAudioTrack?.coverPaletteIndex ?? 0}
              aspect="video"
              size="md"
              disableAmbientBlur
              className="w-full h-full !rounded-none !border-0 pointer-events-none"
            />
          ) : !isBrokenThumb && item.thumbnailUrl ? (
            <img
              src={item.thumbnailUrl}
              alt={item.customLabel || item.title}
              loading="lazy"
              decoding="async"
              draggable={false}
              referrerPolicy="no-referrer"
              onError={() => onBrokenThumb(item.id)}
              className={`w-full h-full object-cover pointer-events-none select-none ${
                isVideoOffline ? 'opacity-75' : ''
              }`}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[var(--text-muted)] pointer-events-none">
              {isVideoOffline ? (
                <WifiOff className="w-5 h-5" />
              ) : (
                <MonitorPlay className="w-6 h-6" />
              )}
            </div>
          )}
        </button>

        {(bulkMode || isSelected) && (
          <button
            type="button"
            data-no-stream-drag="true"
            data-no-long-press="true"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(item.id, e.shiftKey);
            }}
            className="absolute top-2 left-2 w-5 h-5 rounded-md border flex items-center justify-center z-30 shadow-md cursor-pointer"
            style={{
              backgroundColor: isSelected ? 'var(--accent)' : 'var(--bg-surface)',
              borderColor: isSelected ? 'var(--accent)' : 'var(--border-strong)',
              color: 'var(--accent-fg)',
            }}
            aria-label="Select stream"
          >
            {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </button>
        )}

        {isAudioMissing ? (
          <div
            data-no-stream-drag="true"
            data-no-long-press="true"
            className={`absolute top-0 inset-x-0 z-20 ${
              bulkMode || isSelected ? 'pl-9 pr-2' : 'px-2'
            } py-1.5 flex items-center gap-1.5 text-[10px] border-b backdrop-blur-[2px]`}
            style={{
              backgroundColor: 'rgba(20, 14, 6, 0.88)',
              borderColor: 'rgba(251, 191, 36, 0.45)',
              color: '#fbbf24',
            }}
          >
            <AlertTriangle className="w-3 h-3 shrink-0" />
            <span className="font-semibold truncate mr-auto">Missing file</span>
            {canPullCloudAudio && onPullAudio && (
              <button
                type="button"
                data-no-stream-drag="true"
                data-no-long-press="true"
                disabled={isPullingAudio}
                onClick={(e) => {
                  e.stopPropagation();
                  onPullAudio(item);
                }}
                className="h-5 px-1.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-55 shrink-0"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
                title="Pull audio file from Cloudflare R2"
              >
                <Download className="w-2.5 h-2.5" />
                <span>{isPullingAudio ? 'Pulling…' : 'Pull'}</span>
              </button>
            )}
            {onRelinkAudio && (
              <button
                type="button"
                data-no-stream-drag="true"
                data-no-long-press="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onRelinkAudio(item);
                }}
                className="h-5 px-1.5 rounded border text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer hover:bg-white/15 shrink-0"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.1)',
                  borderColor: 'rgba(255, 255, 255, 0.25)',
                  color: '#ffffff',
                }}
                title="Relink local audio file"
              >
                <FolderOpen className="w-2.5 h-2.5" />
                <span>Relink</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {!bulkMode && !isSelected && (
              <span
                className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/80 text-white/95 text-[10px] font-mono tabular-nums inline-flex items-center gap-1 pointer-events-none"
                title={`${listens} ${listens === 1 ? 'listen' : 'listens'}`}
              >
                <Headphones className="w-2.5 h-2.5" />
                <span>{listens}</span>
              </span>
            )}

            {(rating > 0 || isVideoOffline) && (
              <div className="absolute top-2 right-2 flex items-center gap-1 pointer-events-none z-10">
                {rating > 0 && (
                  <span
                    className="px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono tabular-nums font-semibold inline-flex items-center gap-0.5 shadow-sm"
                    style={{ color: '#fbbf24' }}
                    aria-label={`Rated ${rating} of 5`}
                  >
                    <span>{rating}</span>
                    <Star className="w-2.5 h-2.5 fill-current" />
                  </span>
                )}
                {isVideoOffline && (
                  <span
                    title="Offline — reconnect to stream"
                    aria-label="Offline"
                    className="w-5 h-5 rounded-md bg-black/75 border border-white/15 text-amber-300 flex items-center justify-center shadow-sm"
                  >
                    <WifiOff className="w-3 h-3" />
                  </span>
                )}
              </div>
            )}
          </>
        )}

        {/* Bottom-right compact horizontal Stack / Stacked overlay box */}
        {!isAudioMissing && (
          <div
            data-no-stream-drag="true"
            data-no-long-press="true"
            className="absolute bottom-2 right-2 z-10 inline-flex items-center rounded-md overflow-hidden shadow-md border border-white/15"
            style={{
              backgroundColor: inGrid ? 'var(--accent)' : 'rgba(15, 17, 21, 0.88)',
            }}
          >
            <button
              type="button"
              data-no-stream-drag="true"
              data-no-long-press="true"
              onClick={(e) => {
                e.stopPropagation();
                if (inGrid) {
                  onToggleInGrid(item.id);
                } else {
                  onStackStream(item.id);
                }
              }}
              className="h-6 px-2 text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-opacity hover:opacity-90"
              style={{
                color: inGrid ? 'var(--accent-fg)' : '#ffffff',
              }}
              title={inGrid ? 'Remove all instances from Streamer grid' : 'Add stream to stack'}
              aria-label={inGrid ? `Unstack ${item.customLabel || item.title}` : `Stack ${item.customLabel || item.title}`}
            >
              {inGrid ? <X className="w-2.5 h-2.5" /> : <Plus className="w-2.5 h-2.5" />}
              <span>{inGrid ? 'Stacked' : 'Stack'}</span>
            </button>
          </div>
        )}
      </div>

      <div className={`${cardDensity === 'compact' ? 'p-2.5' : 'p-3'} flex-1 flex flex-col gap-1.5`}>
        <div className="flex items-start justify-between gap-1.5 min-w-0">
          <div className="flex items-start gap-1.5 min-w-0 flex-1">
            <div
              data-stream-drag-handle="true"
              aria-label="Drag to reorder stream"
              title="Drag to reorder stream"
              className="lg:hidden touch-none select-none w-5 h-5 -ml-1 flex items-center justify-center rounded text-[var(--text-muted)] cursor-grab active:cursor-grabbing shrink-0"
            >
              <GripVertical className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={(e) => {
                  if (shouldSuppressClick()) return;
                  if (bulkMode) {
                    onToggleSelect(item.id, e.shiftKey);
                  } else {
                    onEditStream(item.id);
                  }
                }}
                className="text-left w-full"
              >
                <h4
                  className={`text-xs font-semibold leading-snug ${
                    wrapTitle ? 'whitespace-normal break-words' : 'truncate'
                  }`}
                >
                  {item.customLabel || item.title}
                </h4>
              </button>
              <p
                className="text-[11px] truncate mt-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                {item.category || 'General'}
              </p>
            </div>
          </div>
        </div>

      </div>
    </div>
  </div>
  );
});

interface ChannelDetailRowProps {
  item: StreamItem;
  inGrid: boolean;
  isSelected: boolean;
  isBeingDragged: boolean;
  reorderPosition: 'before' | 'after' | null;
  isBrokenThumb: boolean;
  wrapTitle?: boolean;
  bulkMode: boolean;
  isDraggingAny: boolean;
  itemFolderNames: string;
  onPointerDown: (streamId: string, e: React.PointerEvent) => void;
  shouldSuppressClick: () => boolean;
  onToggleSelect: (streamId: string, shiftKey?: boolean) => void;
  onEditStream: (streamId: string) => void;
  onUpdateStream: (streamId: string, patch: Partial<StreamItem>) => void;
  onOpenInlinePopover?: (
    streamId: string,
    field: InlineEditField,
    anchorEl: HTMLElement,
  ) => void;
  onBrokenThumb: (streamId: string) => void;
  onIncrementListen: (streamId: string) => void;
  onToggleFavorite: (streamId: string, nextFavorite: boolean) => void;
  onToggleInGrid: (streamId: string) => void;
  onStackStream: (streamId: string) => void;
  inVaultPlayer?: boolean;
  onPlayInVault?: (streamId: string) => void;
  onContextMenu?: (streamId: string, e: React.MouseEvent) => void;
  matchedAudioTrack?: AudioTrackRecord | null;
  isAudioMissing?: boolean;
  isPullingAudio?: boolean;
  canPullCloudAudio?: boolean;
  isOnline?: boolean;
  onPullAudio?: (stream: StreamItem) => void;
  onRelinkAudio?: (stream: StreamItem) => void;
}

const ChannelDetailStreamRow = React.memo<ChannelDetailRowProps>(({
  item,
  inGrid,
  isSelected,
  isBeingDragged,
  reorderPosition,
  isBrokenThumb,
  wrapTitle = false,
  bulkMode,
  isDraggingAny,
  itemFolderNames,
  onPointerDown,
  shouldSuppressClick,
  onToggleSelect,
  onEditStream,
  onUpdateStream,
  onOpenInlinePopover,
  onBrokenThumb,
  onIncrementListen,
  onToggleFavorite,
  onToggleInGrid,
  onStackStream,
  inVaultPlayer = false,
  onPlayInVault,
  onContextMenu,
  matchedAudioTrack = null,
  isAudioMissing = false,
  isPullingAudio = false,
  canPullCloudAudio = false,
  onPullAudio,
  onRelinkAudio,
}) => {
  const dropShadow = reorderPosition
    ? reorderPosition === 'before'
      ? 'inset 0 2.5px 0 var(--accent)'
      : 'inset 0 -2.5px 0 var(--accent)'
    : undefined;

  const longPress = useVaultLongPress(
    (clientX, clientY) => {
      if (!onContextMenu) return;
      onContextMenu(item.id, {
        clientX,
        clientY,
        preventDefault: () => {},
        stopPropagation: () => {},
      } as unknown as React.MouseEvent);
    },
    !onContextMenu || isDraggingAny,
  );

  return (
    <div
      data-vault-reorder-id={item.id}
      data-vault-reorder-axis="y"
      onPointerDown={(e) => onPointerDown(item.id, e)}
      onTouchStart={longPress.onTouchStart}
      onTouchMove={longPress.onTouchMove}
      onTouchEnd={longPress.onTouchEnd}
      onTouchCancel={longPress.onTouchCancel}
      onContextMenu={
        onContextMenu
          ? (e) => {
              e.preventDefault();
              e.stopPropagation();
              onContextMenu(item.id, e);
            }
          : undefined
      }
      className={`px-4 py-2.5 flex items-center justify-between gap-3 [content-visibility:auto] ${
        isDraggingAny ? '' : 'hover:bg-[var(--bg-surface-hover)]/50 transition-colors'
      } ${isBeingDragged ? 'opacity-45' : ''}`}
      style={{
        containIntrinsicSize: 'auto 58px',
        boxShadow: dropShadow,
        backgroundColor: isSelected ? 'var(--accent-soft)' : undefined,
      }}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {(bulkMode || isSelected) && (
          <button
            type="button"
            data-no-stream-drag="true"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(item.id, e.shiftKey);
            }}
            className="w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer"
            style={{
              backgroundColor: isSelected ? 'var(--accent)' : 'var(--bg-surface)',
              borderColor: isSelected ? 'var(--accent)' : 'var(--border-strong)',
              color: 'var(--accent-fg)',
            }}
            aria-label="Select stream"
          >
            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
          </button>
        )}

        <div
          data-stream-drag-handle="true"
          aria-label="Drag to reorder stream"
          title="Drag to reorder stream"
          className="lg:hidden touch-none select-none w-5 h-6 -ml-1 flex items-center justify-center rounded text-[var(--text-muted)] cursor-grab active:cursor-grabbing shrink-0"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </div>

        <button
          type="button"
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          onClick={(e) => {
            if (shouldSuppressClick()) return;
            if (bulkMode) {
              onToggleSelect(item.id, e.shiftKey);
            } else {
              onEditStream(item.id);
            }
          }}
          className="w-16 h-9 rounded-md overflow-hidden border shrink-0 bg-[var(--bg-surface-subtle)] select-none"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {isAudioStreamItem(item) ? (
            <AudioArtwork
              title={matchedAudioTrack?.title || item.customLabel || item.title}
              artist={matchedAudioTrack?.artist || item.channel || 'Audio Track'}
              format={matchedAudioTrack?.format || item.audioFormat || 'mp3'}
              coverDataUrl={matchedAudioTrack?.coverDataUrl || item.thumbnailUrl || null}
              paletteIndex={matchedAudioTrack?.coverPaletteIndex ?? 0}
              aspect="video"
              size="sm"
              disableAmbientBlur
              className="w-full h-full !rounded-none !border-0 pointer-events-none"
            />
          ) : !isBrokenThumb && item.thumbnailUrl ? (
            <img
              src={item.thumbnailUrl}
              alt={item.customLabel || item.title}
              loading="lazy"
              decoding="async"
              draggable={false}
              referrerPolicy="no-referrer"
              onError={() => onBrokenThumb(item.id)}
              className="w-full h-full object-cover pointer-events-none select-none"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center pointer-events-none">
              <MonitorPlay className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            </div>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <InlineStreamTitle
            item={item}
            bulkMode={bulkMode}
            shouldSuppressClick={shouldSuppressClick}
            onToggleSelect={onToggleSelect}
            onUpdateStream={onUpdateStream}
            singleLine={!wrapTitle}
            className={`text-xs font-semibold ${
              wrapTitle ? 'whitespace-normal break-words leading-snug' : ''
            }`}
          />
          <div
            className="text-[11px] flex items-center gap-1 min-w-0 overflow-hidden"
            style={{ color: 'var(--text-muted)' }}
          >
            {onOpenInlinePopover ? (
              <>
                <button
                  type="button"
                  data-no-stream-drag="true"
                  onClick={(e) => {
                    if (shouldSuppressClick()) return;
                    e.stopPropagation();
                    onOpenInlinePopover(item.id, 'channel', e.currentTarget);
                  }}
                  className="truncate hover:text-[var(--text-primary)] hover:underline cursor-pointer max-w-[30%]"
                  title="Edit channel"
                >
                  {item.channel || 'Set channel'}
                </button>
                <span aria-hidden="true" className="shrink-0">·</span>
                <button
                  type="button"
                  data-no-stream-drag="true"
                  onClick={(e) => {
                    if (shouldSuppressClick()) return;
                    e.stopPropagation();
                    onOpenInlinePopover(item.id, 'topic', e.currentTarget);
                  }}
                  className="truncate hover:text-[var(--text-primary)] hover:underline cursor-pointer max-w-[26%]"
                  title="Edit topic"
                >
                  {item.category || 'Set topic'}
                </button>
                {item.tags.length > 0 && (
                  <>
                    <span aria-hidden="true" className="shrink-0">·</span>
                    <button
                      type="button"
                      data-no-stream-drag="true"
                      onClick={(e) => {
                        if (shouldSuppressClick()) return;
                        e.stopPropagation();
                        onOpenInlinePopover(item.id, 'tags', e.currentTarget);
                      }}
                      className="truncate hover:text-[var(--text-primary)] hover:underline cursor-pointer max-w-[30%]"
                      title="Edit tags"
                    >
                      {item.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}
                    </button>
                  </>
                )}
                <span aria-hidden="true" className="shrink-0">·</span>
                <button
                  type="button"
                  data-no-stream-drag="true"
                  onClick={(e) => {
                    if (shouldSuppressClick()) return;
                    e.stopPropagation();
                    onOpenInlinePopover(item.id, 'folders', e.currentTarget);
                  }}
                  className="inline-flex items-center gap-1 truncate hover:text-[var(--text-primary)] hover:underline cursor-pointer min-w-0"
                  title={itemFolderNames ? `Folders: ${itemFolderNames}` : 'Edit folders'}
                >
                  <Folder className="w-3 h-3 shrink-0 opacity-75" />
                  <span className="truncate">{itemFolderNames || '+folder'}</span>
                </button>
              </>
            ) : (
              <span className="truncate">
                {[
                  item.category || 'General',
                  item.tags.length > 0 ? item.tags.slice(0, 3).map((t) => `#${t}`).join(' ') : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {isAudioMissing && (
          <>
            <span
              className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: 'rgba(245, 158, 11, 0.14)',
                color: 'var(--warning)',
              }}
              title="Audio file is missing on this device"
            >
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>Missing audio</span>
            </span>
            {canPullCloudAudio && onPullAudio && (
              <button
                type="button"
                data-no-stream-drag="true"
                disabled={isPullingAudio}
                onClick={(e) => {
                  e.stopPropagation();
                  onPullAudio(item);
                }}
                className="h-7 px-2 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.14)',
                  borderColor: 'rgba(245, 158, 11, 0.45)',
                  color: 'var(--warning)',
                }}
                title="Pull audio file from Cloudflare R2"
              >
                <Download className="w-3 h-3" />
                <span>{isPullingAudio ? 'Pulling…' : 'Pull'}</span>
              </button>
            )}
            {onRelinkAudio && (
              <button
                type="button"
                data-no-stream-drag="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onRelinkAudio(item);
                }}
                className="h-7 px-2 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
                title="Relink local audio file"
              >
                <FolderOpen className="w-3 h-3" />
                <span>Relink</span>
              </button>
            )}
          </>
        )}

        <button
          type="button"
          data-no-stream-drag="true"
          onClick={() => onIncrementListen(item.id)}
          className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
          title="Log +1 listen"
        >
          <Headphones className="w-3 h-3" />
          <span>{item.listenCount ?? 0}</span>
        </button>

        <button
          type="button"
          data-no-stream-drag="true"
          onClick={() => onToggleFavorite(item.id, !item.favorite)}
          className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer"
          style={{
            color: item.favorite ? 'var(--warning)' : 'var(--text-muted)',
          }}
          aria-label={item.favorite ? 'Unfavorite' : 'Favorite'}
        >
          <Star className={`w-3.5 h-3.5 ${item.favorite ? 'fill-current' : ''}`} />
        </button>

        {!isAudioMissing && onPlayInVault && (
          <button
            type="button"
            data-no-stream-drag="true"
            onClick={() => onPlayInVault(item.id)}
            className={`h-7 px-2 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              inVaultPlayer ? '' : 'hover:bg-[var(--bg-surface-hover)]'
            }`}
            style={{
              backgroundColor: inVaultPlayer ? 'var(--accent)' : 'var(--bg-surface)',
              borderColor: inVaultPlayer ? 'var(--accent)' : 'var(--border-subtle)',
              color: inVaultPlayer ? 'var(--accent-fg)' : 'var(--text-primary)',
            }}
            title={inVaultPlayer ? 'Stop playing in Vault' : 'Play in Vault'}
            aria-label={
              inVaultPlayer
                ? `Stop playing ${item.customLabel || item.title} in Vault`
                : `Play ${item.customLabel || item.title} in Vault`
            }
          >
            {inVaultPlayer ? (
              <Square className="w-2.5 h-2.5 fill-current" />
            ) : (
              <Play className="w-2.5 h-2.5 fill-current" style={{ color: 'var(--accent)' }} />
            )}
            <span>{inVaultPlayer ? 'Stop' : 'Play'}</span>
          </button>
        )}

        <button
          type="button"
          data-no-stream-drag="true"
          data-no-long-press="true"
          onClick={() => (inGrid ? onToggleInGrid(item.id) : onStackStream(item.id))}
          className="h-7 px-2.5 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
          style={{
            backgroundColor: inGrid ? 'var(--accent-soft)' : 'var(--bg-surface-subtle)',
            borderColor: inGrid ? 'var(--accent)' : 'var(--border-subtle)',
            color: inGrid ? 'var(--accent)' : 'var(--text-primary)',
          }}
          title={inGrid ? 'Remove all instances from Streamer grid' : 'Add stream to stack'}
        >
          {inGrid ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
          <span>{inGrid ? 'Stacked' : 'Stack'}</span>
        </button>
      </div>
    </div>
  );
});

const SPLIT_DETAIL_MODE_KEY = 'kanso_channels_split_detail_mode_v1';
const SPLIT_WIDTH_STORAGE_KEY = 'kanso_channels_split_pane_width_v1';
const SPLIT_DENSITY_STORAGE_KEY = 'kanso_channels_split_pane_density_v1';
const SPLIT_SECTIONS_STORAGE_KEY = 'kanso_channels_split_sections_v1';

const DEFAULT_SPLIT_WIDTH = 288;
const MIN_SPLIT_WIDTH = 220;
const MAX_SPLIT_WIDTH = 480;

interface ChannelSplitSection {
  id: string;
  title: string;
  collapsed?: boolean;
}

interface ChannelSplitSectionsState {
  sections: ChannelSplitSection[];
  channelSectionByName: Record<string, string>;
}

function loadSplitPaneWidth(): number {
  if (typeof localStorage === 'undefined') return DEFAULT_SPLIT_WIDTH;
  try {
    const raw = localStorage.getItem(SPLIT_WIDTH_STORAGE_KEY);
    const num = raw ? Number(raw) : NaN;
    if (!Number.isFinite(num)) return DEFAULT_SPLIT_WIDTH;
    return Math.max(MIN_SPLIT_WIDTH, Math.min(MAX_SPLIT_WIDTH, Math.round(num)));
  } catch {
    return DEFAULT_SPLIT_WIDTH;
  }
}

function loadSplitPaneDensity(): 'default' | 'compact' {
  if (typeof localStorage === 'undefined') return 'default';
  try {
    return localStorage.getItem(SPLIT_DENSITY_STORAGE_KEY) === 'compact' ? 'compact' : 'default';
  } catch {
    return 'default';
  }
}

function loadSplitSectionsState(): ChannelSplitSectionsState {
  if (typeof localStorage === 'undefined') {
    return { sections: [], channelSectionByName: {} };
  }
  try {
    const raw = localStorage.getItem(SPLIT_SECTIONS_STORAGE_KEY);
    if (!raw) return { sections: [], channelSectionByName: {} };
    const parsed = JSON.parse(raw) as Partial<ChannelSplitSectionsState>;
    const sections = Array.isArray(parsed.sections)
      ? parsed.sections.filter(
          (s): s is ChannelSplitSection =>
            Boolean(s && typeof s.id === 'string' && typeof s.title === 'string' && s.title.trim()),
        )
      : [];
    const validIds = new Set(sections.map((s) => s.id));
    const channelSectionByName: Record<string, string> = {};
    if (parsed.channelSectionByName && typeof parsed.channelSectionByName === 'object') {
      for (const [chName, secId] of Object.entries(parsed.channelSectionByName)) {
        if (typeof secId === 'string' && validIds.has(secId)) {
          channelSectionByName[chName] = secId;
        }
      }
    }
    return { sections, channelSectionByName };
  } catch {
    return { sections: [], channelSectionByName: {} };
  }
}

const ChannelSplitMiniCard = React.memo<ChannelDetailRowProps>(({
  item,
  inGrid,
  isSelected,
  isBeingDragged,
  reorderPosition,
  isBrokenThumb,
  wrapTitle = false,
  bulkMode,
  isDraggingAny,
  itemFolderNames,
  onPointerDown,
  shouldSuppressClick,
  onToggleSelect,
  onEditStream,
  onUpdateStream,
  onOpenInlinePopover,
  onBrokenThumb,
  onToggleInGrid,
  onStackStream,
  onContextMenu,
  matchedAudioTrack = null,
  isAudioMissing = false,
  isPullingAudio = false,
  canPullCloudAudio = false,
  isOnline = true,
  onPullAudio,
  onRelinkAudio,
}) => {
  const isAudioStream = isAudioStreamItem(item);
  const isVideoOffline = !isAudioStream && !isOnline;
  const rating = item.rating ?? 0;
  const listens = item.listenCount ?? 0;

  const longPress = useVaultLongPress(
    (clientX, clientY) => {
      if (!onContextMenu) return;
      onContextMenu(item.id, {
        clientX,
        clientY,
        preventDefault: () => {},
        stopPropagation: () => {},
      } as unknown as React.MouseEvent);
    },
    !onContextMenu || isDraggingAny,
  );

  return (
    <div
      data-vault-reorder-id={item.id}
      data-vault-reorder-axis="x"
      onPointerDown={(e) => onPointerDown(item.id, e)}
      onTouchStart={longPress.onTouchStart}
      onTouchMove={longPress.onTouchMove}
      onTouchEnd={longPress.onTouchEnd}
      onTouchCancel={longPress.onTouchCancel}
      onContextMenu={
        onContextMenu
          ? (e) => {
              e.preventDefault();
              e.stopPropagation();
              onContextMenu(item.id, e);
            }
          : undefined
      }
      className={`relative rounded-xl border flex flex-col [content-visibility:auto] [contain:layout_paint_style] ${
        isDraggingAny ? '' : 'transition-colors duration-150'
      } ${isBeingDragged ? 'opacity-45' : isVideoOffline ? 'opacity-80' : ''} ${
        isSelected ? 'ring-2 ring-[var(--accent)]' : ''
      } ${reorderPosition ? 'ring-1 ring-[var(--accent)]/60' : ''}`}
      style={{
        containIntrinsicSize: 'auto 180px auto 175px',
        backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-canvas)',
        borderColor:
          reorderPosition || isSelected || inGrid
            ? 'var(--accent)'
            : 'var(--border-subtle)',
      }}
    >
      {reorderPosition && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-1.5 bottom-1.5 w-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
            reorderPosition === 'before' ? 'left-0.5' : 'right-0.5'
          }`}
        />
      )}

      <div className="rounded-[11px] overflow-hidden flex-1 flex flex-col">
        {/* Compact 16:9 Thumbnail */}
        <div className="relative aspect-video w-full overflow-hidden bg-[var(--bg-surface-subtle)]">
          <button
            type="button"
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            onClick={(e) => {
              if (longPress.consumeLongPress() || shouldSuppressClick()) return;
              if (bulkMode) {
                onToggleSelect(item.id, e.shiftKey);
              } else {
                onEditStream(item.id);
              }
            }}
            className="w-full h-full text-left select-none cursor-pointer"
          >
            {isAudioStreamItem(item) ? (
              <AudioArtwork
                title={matchedAudioTrack?.title || item.customLabel || item.title}
                artist={matchedAudioTrack?.artist || item.channel || 'Audio Track'}
                format={matchedAudioTrack?.format || item.audioFormat || 'mp3'}
                coverDataUrl={matchedAudioTrack?.coverDataUrl || item.thumbnailUrl || null}
                paletteIndex={matchedAudioTrack?.coverPaletteIndex ?? 0}
                aspect="video"
                size="sm"
                disableAmbientBlur
                className="w-full h-full !rounded-none !border-0 pointer-events-none"
              />
            ) : !isBrokenThumb && item.thumbnailUrl ? (
              <img
                src={item.thumbnailUrl}
                alt={item.customLabel || item.title}
                loading="lazy"
                decoding="async"
                draggable={false}
                referrerPolicy="no-referrer"
                onError={() => onBrokenThumb(item.id)}
                className={`w-full h-full object-cover pointer-events-none select-none ${
                  isVideoOffline ? 'opacity-75' : ''
                }`}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[var(--text-muted)] pointer-events-none">
                {isVideoOffline ? (
                  <WifiOff className="w-4 h-4" />
                ) : (
                  <MonitorPlay className="w-5 h-5" />
                )}
              </div>
            )}
          </button>

          {(bulkMode || isSelected) && (
            <button
              type="button"
              data-no-stream-drag="true"
              data-no-long-press="true"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelect(item.id, e.shiftKey);
              }}
              className="absolute top-1.5 left-1.5 w-4 h-4 rounded border flex items-center justify-center z-30 shadow cursor-pointer"
              style={{
                backgroundColor: isSelected ? 'var(--accent)' : 'var(--bg-surface)',
                borderColor: isSelected ? 'var(--accent)' : 'var(--border-strong)',
                color: 'var(--accent-fg)',
              }}
              aria-label="Select stream"
            >
              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
            </button>
          )}

          {isAudioMissing ? (
            <div
              data-no-stream-drag="true"
              data-no-long-press="true"
              className={`absolute top-0 inset-x-0 z-20 ${
                bulkMode || isSelected ? 'pl-8 pr-1.5' : 'px-1.5'
              } py-1 flex items-center gap-1 text-[9px] border-b backdrop-blur-[2px]`}
              style={{
                backgroundColor: 'rgba(20, 14, 6, 0.88)',
                borderColor: 'rgba(251, 191, 36, 0.45)',
                color: '#fbbf24',
              }}
            >
              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
              <span className="font-semibold truncate mr-auto">Missing</span>
              {canPullCloudAudio && onPullAudio && (
                <button
                  type="button"
                  data-no-stream-drag="true"
                  data-no-long-press="true"
                  disabled={isPullingAudio}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPullAudio(item);
                  }}
                  className="h-4.5 px-1.5 rounded text-[9px] font-semibold inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer disabled:opacity-55 shrink-0"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                  title="Pull audio file from Cloudflare R2"
                >
                  <Download className="w-2.5 h-2.5" />
                  <span>{isPullingAudio ? '…' : 'Pull'}</span>
                </button>
              )}
              {onRelinkAudio && (
                <button
                  type="button"
                  data-no-stream-drag="true"
                  data-no-long-press="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRelinkAudio(item);
                  }}
                  className="h-4.5 px-1.5 rounded border text-[9px] font-semibold inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer hover:bg-white/15 shrink-0"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.1)',
                    borderColor: 'rgba(255, 255, 255, 0.25)',
                    color: '#ffffff',
                  }}
                  title="Relink local audio file"
                >
                  <FolderOpen className="w-2.5 h-2.5" />
                  <span>Relink</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {!bulkMode && !isSelected && (
                <span
                  className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/80 text-white/95 text-[9px] font-mono tabular-nums inline-flex items-center gap-0.5 pointer-events-none"
                  title={`${listens} ${listens === 1 ? 'listen' : 'listens'}`}
                >
                  <Headphones className="w-2.5 h-2.5" />
                  <span>{listens}</span>
                </span>
              )}

              {(rating > 0 || isVideoOffline) && (
                <div className="absolute top-1.5 right-1.5 flex items-center gap-1 pointer-events-none z-10">
                  {rating > 0 && (
                    <span
                      className="px-1 py-0.5 rounded bg-black/80 text-[9px] font-mono tabular-nums font-semibold inline-flex items-center gap-0.5 shadow-sm"
                      style={{ color: '#fbbf24' }}
                      aria-label={`Rated ${rating} of 5`}
                    >
                      <span>{rating}</span>
                      <Star className="w-2.5 h-2.5 fill-current" />
                    </span>
                  )}
                  {isVideoOffline && (
                    <span
                      title="Offline — reconnect to stream"
                      aria-label="Offline"
                      className="w-5 h-5 rounded bg-black/75 border border-white/15 text-amber-300 flex items-center justify-center shadow-sm"
                    >
                      <WifiOff className="w-3 h-3" />
                    </span>
                  )}
                </div>
              )}
            </>
          )}

          {/* Bottom-right compact horizontal Stack / Stacked overlay box */}
          {!isAudioMissing && (
            <div
              data-no-stream-drag="true"
              data-no-long-press="true"
              className="absolute bottom-1.5 right-1.5 z-10 inline-flex items-center rounded-md overflow-hidden shadow-md border border-white/15"
              style={{
                backgroundColor: inGrid ? 'var(--accent)' : 'rgba(15, 17, 21, 0.88)',
              }}
            >
              <button
                type="button"
                data-no-stream-drag="true"
                data-no-long-press="true"
                onClick={(e) => {
                  e.stopPropagation();
                  if (inGrid) {
                    onToggleInGrid(item.id);
                  } else {
                    onStackStream(item.id);
                  }
                }}
                className="h-5.5 px-1.5 text-[10px] font-semibold inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer transition-opacity hover:opacity-90"
                style={{
                  color: inGrid ? 'var(--accent-fg)' : '#ffffff',
                }}
                title={inGrid ? 'Remove all instances from Streamer grid' : 'Add stream to stack'}
                aria-label={inGrid ? `Unstack ${item.customLabel || item.title}` : `Stack ${item.customLabel || item.title}`}
              >
                {inGrid ? <X className="w-2.5 h-2.5" /> : <Plus className="w-2.5 h-2.5" />}
                <span>{inGrid ? 'Stacked' : 'Stack'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Mini Body */}
        <div className="p-2 flex-1 flex flex-col gap-1">
          <div className="flex items-start justify-between gap-1 min-w-0">
            <div className="flex items-start gap-1 min-w-0 flex-1">
              <div
                data-stream-drag-handle="true"
                aria-label="Drag to reorder stream"
                title="Drag to reorder stream"
                className="lg:hidden touch-none select-none w-4 h-4 -ml-0.5 flex items-center justify-center rounded text-[var(--text-muted)] cursor-grab active:cursor-grabbing shrink-0"
              >
                <GripVertical className="w-3 h-3" />
              </div>
              <div className="min-w-0 flex-1">
                <InlineStreamTitle
                  item={item}
                  bulkMode={bulkMode}
                  shouldSuppressClick={shouldSuppressClick}
                  onToggleSelect={onToggleSelect}
                  onUpdateStream={onUpdateStream}
                  singleLine={!wrapTitle}
                  className={`text-[11px] font-semibold leading-snug ${
                    wrapTitle ? 'whitespace-normal break-words' : ''
                  }`}
                />
              </div>
            </div>
          </div>

          <div
            className="text-[10px] flex items-center justify-between gap-1.5 min-w-0"
            style={{ color: 'var(--text-muted)' }}
          >
            {onOpenInlinePopover ? (
              <button
                type="button"
                data-no-stream-drag="true"
                data-no-long-press="true"
                onClick={(e) => {
                  if (shouldSuppressClick()) return;
                  e.stopPropagation();
                  onOpenInlinePopover(item.id, 'topic', e.currentTarget);
                }}
                className="truncate hover:text-[var(--text-primary)] hover:underline cursor-pointer text-left min-w-0"
                title="Edit topic"
              >
                {item.category || 'General'}
              </button>
            ) : (
              <span className="truncate min-w-0">{item.category || 'General'}</span>
            )}
          </div>

        </div>
      </div>
    </div>
  );
});

export const StreamChannelsOverview: React.FC<StreamChannelsOverviewProps> = ({
  channels,
  folders = [],
  viewMode,
  cardDensity = 'standard',
  collapseUnpinned = false,
  onToggleCollapseUnpinned,
  isCustomChannelSort,
  isCustomStreamSort,
  searchQuery,
  activeIdSet,
  bulkMode,
  selectedStreamIds,
  channelBulkMode,
  selectedChannelNames,
  brokenThumbs,
  onBrokenThumb,
  onOpenInlinePopover,
  activeStreamDropTarget,
  activeDragStreamIds,
  isDraggingStreams = false,
  onStreamPointerDown,
  shouldSuppressStreamClick,
  draggingChannelName,
  activeChannelDropTarget,
  onChannelPointerDown,
  shouldSuppressChannelClick,
  mainScrollRef,
  splitListScrollRef,
  splitDetailScrollRef,
  onToggleSelectStream,
  onToggleSelectChannel,
  onSelectAllChannels,
  onClearChannelSelection,
  onCloseChannelBulkMode,
  onBulkMergeSelectedChannels,
  onBulkBatchEditChannels,
  onBulkTogglePinChannels,
  onBulkLoadSelectedChannels,
  onBulkDeleteSelectedChannels,
  onOpenChannel,
  onEditStream,
  onAddStreamInChannel,
  onStackStream,
  onToggleStreamInGrid,
  onUpdateStream,
  onIncrementListen,
  onLoadStreamsToGrid,
  onTogglePinChannel,
  onRequestRenameChannel,
  onOpenChannelSettings,
  onOpenChannelBatchEdit,
  onOpenChannelDelete,
  vaultPlayedIdSet,
  onPlayInVault,
  onOpenStreamContextMenu,
  audioTracks,
  audioTrackById,
  availableAudioTrackIds,
  canPullCloudAudio = false,
  downloadingAudioIds,
  onPullAudioStream,
  onRelinkAudioStream,
  wrapTitle = false,
  onRegisterChannelSectionDrop,
}) => {
  const isOnline = useOnlineStatus();
  const isDraggingAny = Boolean(isDraggingStreams || draggingChannelName);
  const resolveItemAudio = (item: StreamItem) => {
    if (!isAudioStreamItem(item)) {
      return { matchedAudioTrack: null as AudioTrackRecord | null, isAudioMissing: false, isPullingAudio: false };
    }
    const matched = findMatchedAudioTrack(item, audioTracks ?? [], audioTrackById);
    const trackKey = matched?.id || item.audioTrackId || '';
    const isAvail =
      availableAudioTrackIds !== undefined
        ? Boolean(trackKey && availableAudioTrackIds.has(trackKey))
        : Boolean(matched);
    const isPulling = Boolean(downloadingAudioIds?.has(matched?.id || item.audioTrackId || item.id));
    return { matchedAudioTrack: matched, isAudioMissing: !isAvail, isPullingAudio: isPulling };
  };
  const folderById = useMemo(() => {
    const map = new Map<string, StreamFolder>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);
  const [renamingChannel, setRenamingChannel] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [selectedSplitChannel, setSelectedSplitChannel] = useState<string | null>(
    () => ALL_CHANNELS_SPLIT_KEY,
  );
  const [mobileActionsChannel, setMobileActionsChannel] = useState<{
    name: string;
    showOpenFull?: boolean;
    showAddUrl?: boolean;
  } | null>(null);
  const [splitPickerOpen, setSplitPickerOpen] = useState(false);
  const [splitPickerQuery, setSplitPickerQuery] = useState('');
  const [splitSearchQuery, setSplitSearchQuery] = useState('');
  const [splitPinnedOnly, setSplitPinnedOnly] = useState(false);
  const [splitPaneWidth, setSplitPaneWidth] = useState<number>(loadSplitPaneWidth);
  const [splitIsResizing, setSplitIsResizing] = useState(false);
  const [splitDensity, setSplitDensity] = useState<'default' | 'compact'>(loadSplitPaneDensity);
  const [splitOptionsOpen, setSplitOptionsOpen] = useState(false);
  const [splitDetailMoreOpen, setSplitDetailMoreOpen] = useState(false);
  const [sectionsState, setSectionsState] = useState<ChannelSplitSectionsState>(loadSplitSectionsState);
  const [creatingSection, setCreatingSection] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [renamingSectionId, setRenamingSectionId] = useState<string | null>(null);
  const [renameSectionDraft, setRenameSectionDraft] = useState('');
  const [unassignedCollapsed, setUnassignedCollapsed] = useState(false);
  const [assigningChannelName, setAssigningChannelName] = useState<string | null>(null);
  const [managingSectionId, setManagingSectionId] = useState<string | null>(null);
  const [splitDetailDisplayMode, setSplitDetailDisplayMode] = useState<'list' | 'cards'>(() => {
    try {
      const saved = localStorage.getItem(SPLIT_DETAIL_MODE_KEY);
      if (saved === 'cards' || saved === 'list') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'list';
  });
  const [channelBatchLimit, setChannelBatchLimit] = useState(CHANNEL_BATCH_SIZE);
  const [splitStreamLimit, setSplitStreamLimit] = useState(CHANNEL_BATCH_SIZE);
  const [splitChannelListLimit, setSplitChannelListLimit] = useState(CHANNEL_BATCH_SIZE);
  const [expandedCarousels, setExpandedCarousels] = useState<Record<string, boolean>>({});
  const [singleDirectoryCol, setSingleDirectoryCol] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  const mobileStripBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const directoryGridRef = useRef<HTMLDivElement | null>(null);
  const channelLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const splitStreamLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const splitListLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const fallbackSplitDetailScrollRef = useRef<HTMLDivElement | null>(null);
  const splitOptionsRef = useRef<HTMLDivElement | null>(null);
  const splitDetailMoreRef = useRef<HTMLDivElement | null>(null);
  const resolvedSplitDetailScrollRef = splitDetailScrollRef ?? fallbackSplitDetailScrollRef;

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_DETAIL_MODE_KEY, splitDetailDisplayMode);
    } catch {
      // Ignore storage errors
    }
  }, [splitDetailDisplayMode]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_WIDTH_STORAGE_KEY, String(splitPaneWidth));
    } catch {
      // Ignore storage errors
    }
  }, [splitPaneWidth]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_DENSITY_STORAGE_KEY, splitDensity);
    } catch {
      // Ignore storage errors
    }
  }, [splitDensity]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_SECTIONS_STORAGE_KEY, JSON.stringify(sectionsState));
    } catch {
      // Ignore storage errors
    }
  }, [sectionsState]);

  useEffect(() => {
    if (!splitOptionsOpen && !splitDetailMoreOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        splitOptionsOpen &&
        splitOptionsRef.current &&
        !splitOptionsRef.current.contains(e.target as Node)
      ) {
        setSplitOptionsOpen(false);
      }
      if (
        splitDetailMoreOpen &&
        splitDetailMoreRef.current &&
        !splitDetailMoreRef.current.contains(e.target as Node)
      ) {
        setSplitDetailMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSplitOptionsOpen(false);
        setSplitDetailMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [splitOptionsOpen, splitDetailMoreOpen]);

  const handleStartSplitResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = splitPaneWidth;
    setSplitIsResizing(true);

    const handleMove = (ev: PointerEvent) => {
      const next = Math.max(
        MIN_SPLIT_WIDTH,
        Math.min(MAX_SPLIT_WIDTH, Math.round(startWidth + (ev.clientX - startX))),
      );
      setSplitPaneWidth(next);
    };

    const handleUp = () => {
      setSplitIsResizing(false);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const handleCreateSection = (title: string) => {
    const clean = title.trim();
    if (!clean) return;
    const id = `chsec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    setSectionsState((prev) => ({
      ...prev,
      sections: [...prev.sections, { id, title: clean, collapsed: false }],
    }));
  };

  const handleRenameSection = (sectionId: string, title: string) => {
    const clean = title.trim();
    if (!clean) return;
    setSectionsState((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, title: clean } : s)),
    }));
  };

  const handleDeleteSection = (sectionId: string) => {
    setSectionsState((prev) => {
      const nextMap: Record<string, string> = {};
      for (const [chName, sid] of Object.entries(prev.channelSectionByName)) {
        if (sid !== sectionId) nextMap[chName] = sid;
      }
      return {
        sections: prev.sections.filter((s) => s.id !== sectionId),
        channelSectionByName: nextMap,
      };
    });
  };

  const handleToggleSectionCollapsed = (sectionId: string) => {
    setSectionsState((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId ? { ...s, collapsed: !s.collapsed } : s,
      ),
    }));
  };

  const handleSetAllSectionsCollapsed = (collapsed: boolean) => {
    setSectionsState((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => ({ ...s, collapsed })),
    }));
    setUnassignedCollapsed(collapsed);
  };

  const handleAssignChannelSection = (channelName: string, sectionId: string | null) => {
    setSectionsState((prev) => {
      const nextMap = { ...prev.channelSectionByName };
      if (!sectionId) {
        delete nextMap[channelName];
      } else {
        nextMap[channelName] = sectionId;
      }
      return { ...prev, channelSectionByName: nextMap };
    });
  };

  useEffect(() => {
    if (!onRegisterChannelSectionDrop) return;
    onRegisterChannelSectionDrop(handleAssignChannelSection);
    return () => onRegisterChannelSectionDrop(null);
  }, [onRegisterChannelSectionDrop]);

  useEffect(() => {
    setChannelBatchLimit(CHANNEL_BATCH_SIZE);
  }, [viewMode, searchQuery]);

  useEffect(() => {
    setSplitStreamLimit(CHANNEL_BATCH_SIZE);
  }, [selectedSplitChannel]);

  useEffect(() => {
    setSplitChannelListLimit(CHANNEL_BATCH_SIZE);
  }, [splitSearchQuery, splitPinnedOnly, viewMode]);

  useEffect(() => {
    if (viewMode !== 'directory') return;
    const updateCols = () => {
      const grid = directoryGridRef.current;
      if (grid) {
        const cols = getComputedStyle(grid)
          .gridTemplateColumns.split(' ')
          .filter(Boolean).length;
        if (cols > 0) {
          setSingleDirectoryCol(cols === 1);
          return;
        }
      }
      setSingleDirectoryCol(typeof window !== 'undefined' ? window.innerWidth < 640 : false);
    };
    updateCols();
    const gridEl = directoryGridRef.current;
    if (gridEl && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateCols);
      ro.observe(gridEl);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateCols);
    return () => window.removeEventListener('resize', updateCols);
  }, [viewMode, cardDensity, channels.length]);

  // Keep split selection valid when channels list changes (search, rename, delete)
  useEffect(() => {
    if (channels.length === 0) {
      setSelectedSplitChannel(ALL_CHANNELS_SPLIT_KEY);
      return;
    }
    if (selectedSplitChannel === ALL_CHANNELS_SPLIT_KEY) return;
    if (!selectedSplitChannel || !channels.some((c) => c.name === selectedSplitChannel)) {
      setSelectedSplitChannel(ALL_CHANNELS_SPLIT_KEY);
    }
  }, [channels, selectedSplitChannel]);

  // Keep active channel pill visible in mobile horizontal strip when selection changes
  useEffect(() => {
    if (!selectedSplitChannel || viewMode !== 'split') return;
    const btn = mobileStripBtnRefs.current.get(selectedSplitChannel);
    if (btn) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }, [selectedSplitChannel, viewMode]);

  const pinnedChannels = useMemo(
    () => channels.filter((c) => Boolean(c.meta.pinned)),
    [channels],
  );
  const unpinnedChannels = useMemo(
    () => channels.filter((c) => !c.meta.pinned),
    [channels],
  );
  const hasPinnedSplit = pinnedChannels.length > 0 && unpinnedChannels.length > 0;

  const visiblePinnedChannels = useMemo(
    () => pinnedChannels.slice(0, channelBatchLimit),
    [pinnedChannels, channelBatchLimit],
  );
  const visibleUnpinnedChannels = useMemo(() => {
    const remaining = Math.max(0, channelBatchLimit - visiblePinnedChannels.length);
    return unpinnedChannels.slice(0, remaining);
  }, [unpinnedChannels, channelBatchLimit, visiblePinnedChannels.length]);

  const totalVisibleChannelItems =
    pinnedChannels.length + (hasPinnedSplit && collapseUnpinned ? 0 : unpinnedChannels.length);
  const hasMoreChannels =
    (viewMode === 'directory' || viewMode === 'carousels') &&
    totalVisibleChannelItems > channelBatchLimit;

  useEffect(() => {
    if (!hasMoreChannels) return;
    const sentinel = channelLoadMoreRef.current;
    const rootEl = mainScrollRef?.current ?? null;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          startTransition(() => {
            setChannelBatchLimit((prev) => prev + CHANNEL_BATCH_SIZE);
          });
        }
      },
      { root: rootEl, rootMargin: '420px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreChannels, mainScrollRef]);

  const activeSplitChannel = useMemo(
    () =>
      selectedSplitChannel === ALL_CHANNELS_SPLIT_KEY
        ? null
        : channels.find((c) => c.name === selectedSplitChannel) ?? channels[0] ?? null,
    [channels, selectedSplitChannel],
  );
  const hasMoreSplitStreams =
    viewMode === 'split' &&
    Boolean(activeSplitChannel && activeSplitChannel.streams.length > splitStreamLimit);

  useEffect(() => {
    if (!hasMoreSplitStreams) return;
    const sentinel = splitStreamLoadMoreRef.current;
    const rootEl = resolvedSplitDetailScrollRef.current ?? mainScrollRef?.current ?? null;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          startTransition(() => {
            setSplitStreamLimit((prev) => prev + CHANNEL_BATCH_SIZE);
          });
        }
      },
      { root: rootEl, rootMargin: '420px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreSplitStreams, mainScrollRef, resolvedSplitDetailScrollRef]);

  const handleToggleFavorite = React.useCallback(
    (streamId: string, nextFavorite: boolean) => {
      onUpdateStream(streamId, { favorite: nextFavorite });
    },
    [onUpdateStream],
  );

  const startInlineRename = (channelName: string) => {
    setRenamingChannel(channelName);
    setRenameDraft(channelName === 'Unknown Channel' ? '' : channelName);
  };

  const commitInlineRename = (fromName: string) => {
    const trimmed = renameDraft.trim();
    const resolvedTarget = trimmed || 'Unknown Channel';
    setRenamingChannel(null);
    if (resolvedTarget === fromName) return;
    setSectionsState((prev) => {
      if (!(fromName in prev.channelSectionByName)) return prev;
      const nextMap = { ...prev.channelSectionByName };
      nextMap[resolvedTarget] = nextMap[fromName];
      delete nextMap[fromName];
      return { ...prev, channelSectionByName: nextMap };
    });
    onRequestRenameChannel(fromName, resolvedTarget);
  };

  const cancelInlineRename = () => {
    setRenamingChannel(null);
    setRenameDraft('');
  };

  const renderChannelIcon = renderChannelGlyph;

  if (channels.length === 0) {
    return (
      <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
        <div
          className="w-11 h-11 rounded-xl border flex items-center justify-center"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          <Tv className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h3 className="font-display text-sm font-bold">No channels found</h3>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {searchQuery
              ? 'No channels or tracks match your search query.'
              : 'Save streams with creator channels to organize them here.'}
          </p>
        </div>
      </div>
    );
  }

  /* --------------------------------------------------------------------------
     SHARED HEADER ACTIONS RENDERER (Carousels + Split Right Header)
     -------------------------------------------------------------------------- */
  const renderChannelManagementButtons = (
    ch: ChannelSummaryEntry,
    options?: { showOpenFull?: boolean; showAddUrl?: boolean },
  ) => {
    const isPinned = Boolean(ch.meta.pinned);
    return (
      <>
        {/* Mobile compact Load + More sheet trigger */}
        <div
          className="flex md:hidden items-center gap-1 shrink-0"
          data-no-channel-drag="true"
        >
          <button
            type="button"
            onClick={() =>
              onLoadStreamsToGrid(
                ch.streams.map((s) => s.id),
                'replace',
                ch.name,
              )
            }
            className="h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            title={`Replace Live Grid with ${ch.name}`}
          >
            <Play className="w-3 h-3 fill-current" style={{ color: 'var(--accent)' }} />
            <span>Load</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setMobileActionsChannel({
                name: ch.name,
                showOpenFull: options?.showOpenFull,
                showAddUrl: options?.showAddUrl,
              })
            }
            className="h-7 w-7 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: isPinned ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: isPinned ? 'var(--accent)' : 'var(--border-subtle)',
              color: isPinned ? 'var(--accent)' : 'var(--text-secondary)',
            }}
            aria-label={`More actions for ${ch.name}`}
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Desktop full inline management buttons */}
        <div
          className="hidden md:flex items-center gap-1.5 shrink-0 flex-wrap"
          data-no-channel-drag="true"
        >
          <div
            className="inline-flex items-center rounded-lg border overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() =>
                onLoadStreamsToGrid(
                  ch.streams.map((s) => s.id),
                  'replace',
                  ch.name,
                )
              }
              className="h-7 px-2.5 text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
              title={`Replace Live Grid with ${ch.name}`}
            >
              <Play className="w-3 h-3 fill-current" style={{ color: 'var(--accent)' }} />
              <span>Load Stack</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onLoadStreamsToGrid(
                  ch.streams.map((s) => s.id),
                  'append',
                  ch.name,
                )
              }
              className="h-7 px-2 border-l text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
              title={`Layer ${ch.name} onto Live Grid`}
            >
              <Plus className="w-3 h-3" />
              <span>Layer</span>
            </button>
            {ch.favTopIds.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onLoadStreamsToGrid(
                    ch.favTopIds,
                    'replace',
                    `${ch.name} · Favorites & Top`,
                  )
                }
                className="h-7 px-2 border-l text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--warning)',
                }}
                title={`Load ${ch.favTopIds.length} favorite or top-rated (4–5★) streams from ${ch.name}`}
              >
                <Star className="w-3 h-3 fill-current" />
                <span>Favs ({ch.favTopIds.length})</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onTogglePinChannel(ch.name)}
            className="h-7 w-7 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: isPinned ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: isPinned ? 'var(--accent)' : 'var(--border-subtle)',
              color: isPinned ? 'var(--accent)' : 'var(--text-muted)',
            }}
            title={isPinned ? 'Unpin channel' : 'Pin channel to top'}
            aria-label={isPinned ? `Unpin ${ch.name}` : `Pin ${ch.name}`}
          >
            <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => onOpenChannelBatchEdit(ch.name)}
            className="h-7 w-7 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            title={`Batch edit topic & tags for ${ch.name}`}
            aria-label={`Batch edit topic and tags for ${ch.name}`}
          >
            <Tag className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onOpenChannelSettings(ch.name)}
            className="h-7 w-7 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            title={`Customize icon, color & default topic for ${ch.name}`}
            aria-label={`Customize ${ch.name}`}
          >
            <Palette className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onOpenChannelDelete(ch.name)}
            className="h-7 w-7 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--danger)',
            }}
            title={`Delete ${ch.name} and its streams`}
            aria-label={`Delete ${ch.name}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          {options?.showAddUrl && (
            <button
              type="button"
              onClick={() => onAddStreamInChannel(ch.name, ch.meta.defaultTopic)}
              className="h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
              }}
            >
              <Plus className="w-3 h-3" />
              <span>Add URL</span>
            </button>
          )}

          {options?.showOpenFull && (
            <button
              type="button"
              onClick={() => onOpenChannel(ch.name)}
              className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
              title={`Open dedicated ${ch.name} Vault view`}
            >
              <span>View All</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </>
    );
  };

  /* --------------------------------------------------------------------------
     VIEW MODE 1: HORIZONTAL CAROUSELS
     -------------------------------------------------------------------------- */
  const renderCarouselSection = (ch: ChannelSummaryEntry) => {
    const isRenaming = renamingChannel === ch.name;
    const isChannelSelected = selectedChannelNames.has(ch.name);
    const isDraggingThisChannel = draggingChannelName === ch.name;
    const channelDropTarget =
      activeChannelDropTarget?.kind === 'reorder' &&
      activeChannelDropTarget.channelName === ch.name
        ? activeChannelDropTarget
        : null;

    return (
      <section
        key={ch.name}
        data-channel-reorder-id={ch.name}
        data-channel-reorder-axis="y"
        data-channel-pinned={ch.meta.pinned ? 'true' : 'false'}
        onPointerDown={(e) =>
          onChannelPointerDown(ch.name, ch.streams.length, Boolean(ch.meta.pinned), e)
        }
        className={`relative space-y-2.5 rounded-xl transition-opacity ${
          isDraggingThisChannel ? 'opacity-45' : ''
        }`}
      >
        {channelDropTarget && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-1 h-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
              channelDropTarget.position === 'before' ? '-top-2' : '-bottom-2'
            }`}
          />
        )}

        {/* Channel Row Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-1">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div
              data-channel-drag-handle="true"
              title="Drag to reorder channel"
              aria-label={`Drag to reorder ${ch.name}`}
              className="lg:hidden touch-none select-none w-6 h-6 -ml-1 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] cursor-grab active:cursor-grabbing shrink-0"
            >
              <GripVertical className="w-3.5 h-3.5" />
            </div>

            {(channelBulkMode || isChannelSelected) && (
              <button
                type="button"
                data-no-channel-drag="true"
                onClick={() => onToggleSelectChannel(ch.name)}
                className="w-4.5 h-4.5 rounded border flex items-center justify-center shrink-0 cursor-pointer"
                style={{
                  backgroundColor: isChannelSelected ? 'var(--accent)' : 'var(--bg-surface)',
                  borderColor: isChannelSelected ? 'var(--accent)' : 'var(--border-strong)',
                  color: 'var(--accent-fg)',
                }}
                aria-label={`Select channel ${ch.name}`}
              >
                {isChannelSelected && <Check className="w-3 h-3 stroke-[3]" />}
              </button>
            )}

            {isRenaming ? (
              <form
                data-no-channel-drag="true"
                onSubmit={(e) => {
                  e.preventDefault();
                  commitInlineRename(ch.name);
                }}
                className="flex items-center gap-1.5 min-w-[200px] max-w-sm flex-1"
              >
                {renderChannelIcon(ch)}
                <input
                  type="text"
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      cancelInlineRename();
                    }
                  }}
                  placeholder="Channel name (empty = Unknown Channel)"
                  className="flex-1 min-w-0 h-7 px-2.5 rounded-lg border text-xs font-medium outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--accent)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                  aria-label="Save channel rename"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={cancelInlineRename}
                  className="h-7 w-7 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                  aria-label="Cancel channel rename"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  data-no-channel-drag="true"
                  onClick={() => {
                    if (shouldSuppressChannelClick()) return;
                    onOpenChannel(ch.name);
                  }}
                  className="font-display text-sm font-bold hover:underline truncate text-left inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                  title={`Open dedicated view for ${ch.name}`}
                >
                  {renderChannelIcon(ch)}
                  <span className="truncate">{ch.name}</span>
                </button>

                <button
                  type="button"
                  data-no-channel-drag="true"
                  onClick={() => startInlineRename(ch.name)}
                  className="h-6 w-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title={`Rename ${ch.name}`}
                  aria-label={`Rename ${ch.name}`}
                >
                  <Pencil className="w-3 h-3" />
                </button>

                <span
                  className="text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                >
                  · {ch.streams.length} {ch.streams.length === 1 ? 'stream' : 'streams'}
                  {ch.meta.defaultTopic ? ` · Default: ${ch.meta.defaultTopic}` : ''}
                </span>
              </div>
            )}
          </div>

          {renderChannelManagementButtons(ch, { showOpenFull: true })}
        </div>

        {/* Horizontal scrollable carousel supporting in-channel stream drag reorder */}
        <div
          data-no-channel-drag="true"
          className="overflow-x-auto flex gap-3.5 pb-2.5 pt-0.5 scrollbar-none"
        >
          {(expandedCarousels[ch.name] ? ch.streams : ch.streams.slice(0, CHANNEL_BATCH_SIZE)).map((item) => {
            const reorderTarget =
              activeStreamDropTarget?.kind === 'stream-reorder' &&
              activeStreamDropTarget.streamId === item.id
                ? activeStreamDropTarget.position
                : null;

            const audioInfo = resolveItemAudio(item);

            return (
              <ChannelCarouselStreamCard
                key={item.id}
                item={item}
                inGrid={activeIdSet.has(item.id)}
                isSelected={selectedStreamIds.has(item.id)}
                isBeingDragged={activeDragStreamIds.has(item.id)}
                reorderPosition={reorderTarget}
                isBrokenThumb={Boolean(brokenThumbs[item.id])}
                cardDensity={cardDensity}
                wrapTitle={wrapTitle}
                bulkMode={bulkMode}
                isCustomStreamSort={isCustomStreamSort}
                isDraggingAny={isDraggingAny}
                inVaultPlayer={vaultPlayedIdSet?.has(item.id) ?? false}
                onPlayInVault={onPlayInVault}
                onContextMenu={onOpenStreamContextMenu}
                onPointerDown={onStreamPointerDown}
                shouldSuppressClick={shouldSuppressStreamClick}
                onToggleSelect={onToggleSelectStream}
                onEditStream={onEditStream}
                onBrokenThumb={onBrokenThumb}
                onToggleInGrid={onToggleStreamInGrid}
                onStackStream={onStackStream}
                onToggleFavorite={handleToggleFavorite}
                matchedAudioTrack={audioInfo.matchedAudioTrack}
                isAudioMissing={audioInfo.isAudioMissing}
                isPullingAudio={audioInfo.isPullingAudio}
                canPullCloudAudio={canPullCloudAudio}
                isOnline={isOnline}
                onPullAudio={onPullAudioStream}
                onRelinkAudio={onRelinkAudioStream}
              />
            );
          })}
          {!expandedCarousels[ch.name] && ch.streams.length > CHANNEL_BATCH_SIZE && (
            <button
              type="button"
              onClick={() =>
                setExpandedCarousels((prev) => ({ ...prev, [ch.name]: true }))
              }
              className="w-36 shrink-0 rounded-xl border border-dashed flex flex-col items-center justify-center gap-1 text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-secondary)',
              }}
            >
              <span>+{ch.streams.length - CHANNEL_BATCH_SIZE} more</span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Show all
              </span>
            </button>
          )}
        </div>
      </section>
    );
  };

  /* --------------------------------------------------------------------------
     VIEW MODE 2: DIRECTORY CARDS GRID
     -------------------------------------------------------------------------- */
  const renderDirectoryCard = (ch: ChannelSummaryEntry) => {
    const isRenaming = renamingChannel === ch.name;
    const isChannelSelected = selectedChannelNames.has(ch.name);
    const isPinned = Boolean(ch.meta.pinned);
    const isDraggingThisChannel = draggingChannelName === ch.name;
    const channelDropTarget =
      activeChannelDropTarget?.kind === 'reorder' &&
      activeChannelDropTarget.channelName === ch.name
        ? activeChannelDropTarget
        : null;
    const singleCol = singleDirectoryCol;
    const validThumbs = ch.previewThumbnails.filter((t) => !brokenThumbs[t.id]).slice(0, 4);

    return (
      <article
        key={ch.name}
        data-channel-reorder-id={ch.name}
        data-channel-reorder-axis={singleCol ? 'y' : 'x'}
        data-channel-pinned={isPinned ? 'true' : 'false'}
        onPointerDown={(e) =>
          onChannelPointerDown(ch.name, ch.streams.length, isPinned, e)
        }
        className={`relative rounded-xl border flex flex-col [content-visibility:auto] ${
          isDraggingAny ? '' : 'transition-colors duration-150'
        } ${isDraggingThisChannel ? 'opacity-45' : ''} ${
          isChannelSelected ? 'ring-2 ring-[var(--accent)]' : ''
        } ${channelDropTarget ? 'ring-1 ring-[var(--accent)]/60' : ''}`}
        style={{
          containIntrinsicSize: cardDensity === 'compact' ? '220px 240px' : '280px 300px',
          backgroundColor: 'var(--bg-surface)',
          borderColor:
            channelDropTarget || isChannelSelected
              ? 'var(--accent)'
              : 'var(--border-subtle)',
        }}
      >
        {channelDropTarget && (
          <div
            aria-hidden="true"
            className={
              singleCol
                ? `pointer-events-none absolute inset-x-2 h-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
                    channelDropTarget.position === 'before' ? 'top-0.5' : 'bottom-0.5'
                  }`
                : `pointer-events-none absolute top-1.5 bottom-1.5 w-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
                    channelDropTarget.position === 'before' ? 'left-0.5' : 'right-0.5'
                  }`
            }
          />
        )}

        <div className="rounded-[11px] overflow-hidden flex-1 flex flex-col">
          {/* Preview Thumbnails Collage (clicking opens Single-Channel Vault view) */}
          <div className="relative aspect-video w-full bg-[var(--bg-surface-subtle)] overflow-hidden">
            <button
              type="button"
              onClick={() => {
                if (shouldSuppressChannelClick()) return;
                if (channelBulkMode) {
                  onToggleSelectChannel(ch.name);
                  return;
                }
                onOpenChannel(ch.name);
              }}
              className="w-full h-full block text-left cursor-pointer"
              title={`Open ${ch.name}`}
            >
              {validThumbs.length >= 4 ? (
                <div className="grid grid-cols-2 grid-rows-2 w-full h-full gap-0.5 bg-[var(--bg-canvas)]">
                  {validThumbs.map((t) => (
                    <img
                      key={t.id}
                      src={t.url}
                      alt={ch.name}
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      onError={() => onBrokenThumb(t.id)}
                      className="w-full h-full object-cover pointer-events-none select-none"
                    />
                  ))}
                </div>
              ) : validThumbs.length >= 2 ? (
                <div className="grid grid-cols-2 w-full h-full gap-0.5 bg-[var(--bg-canvas)]">
                  {validThumbs.slice(0, 2).map((t) => (
                    <img
                      key={t.id}
                      src={t.url}
                      alt={ch.name}
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      onError={() => onBrokenThumb(t.id)}
                      className="w-full h-full object-cover pointer-events-none select-none"
                    />
                  ))}
                </div>
              ) : validThumbs.length === 1 ? (
                <img
                  src={validThumbs[0].url}
                  alt={ch.name}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onError={() => onBrokenThumb(validThumbs[0].id)}
                  className="w-full h-full object-cover pointer-events-none select-none"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  {renderChannelIcon(ch, 'w-8 h-8')}
                </div>
              )}
            </button>

            {(channelBulkMode || isChannelSelected) && (
              <button
                type="button"
                data-no-channel-drag="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSelectChannel(ch.name);
                }}
                className="absolute top-2 left-2 w-5 h-5 rounded-md border flex items-center justify-center z-10 shadow cursor-pointer"
                style={{
                  backgroundColor: isChannelSelected ? 'var(--accent)' : 'var(--bg-surface)',
                  borderColor: isChannelSelected ? 'var(--accent)' : 'var(--border-strong)',
                  color: 'var(--accent-fg)',
                }}
                aria-label={`Select channel ${ch.name}`}
              >
                {isChannelSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </button>
            )}

            <button
              type="button"
              data-no-channel-drag="true"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePinChannel(ch.name);
              }}
              className="absolute top-2 right-2 w-7 h-7 rounded-lg border flex items-center justify-center z-10 shadow-sm cursor-pointer"
              style={{
                backgroundColor: isPinned ? 'var(--accent)' : 'var(--bg-elevated)',
                borderColor: isPinned ? 'var(--accent)' : 'var(--border-strong)',
                color: isPinned ? 'var(--accent-fg)' : 'var(--text-muted)',
              }}
              title={isPinned ? 'Unpin channel' : 'Pin channel to top'}
              aria-label={isPinned ? `Unpin ${ch.name}` : `Pin ${ch.name}`}
            >
              <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} />
            </button>
          </div>

          {/* Directory Card Body */}
          <div className="p-3.5 flex-1 flex flex-col gap-2">
            {isRenaming ? (
              <form
                data-no-channel-drag="true"
                onSubmit={(e) => {
                  e.preventDefault();
                  commitInlineRename(ch.name);
                }}
                className="flex items-center gap-1"
              >
                <input
                  type="text"
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      cancelInlineRename();
                    }
                  }}
                  placeholder="Channel name"
                  className="flex-1 min-w-0 h-7 px-2 rounded-md border text-xs font-medium outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    borderColor: 'var(--accent)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  className="h-7 w-7 rounded-md flex items-center justify-center shrink-0 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  aria-label="Save rename"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={cancelInlineRename}
                  className="h-7 w-7 rounded-md border flex items-center justify-center shrink-0 cursor-pointer"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                  aria-label="Cancel rename"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5 min-w-0">
                <div
                  data-channel-drag-handle="true"
                  title="Drag to reorder channel"
                  aria-label={`Drag to reorder ${ch.name}`}
                  className="lg:hidden touch-none select-none w-5 h-5 -ml-1 flex items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] cursor-grab active:cursor-grabbing shrink-0"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </div>
                {renderChannelIcon(ch, 'w-3.5 h-3.5')}
                <button
                  type="button"
                  data-no-channel-drag="true"
                  onClick={() => {
                    if (shouldSuppressChannelClick()) return;
                    onOpenChannel(ch.name);
                  }}
                  className="flex-1 min-w-0 text-left font-display text-sm font-semibold truncate hover:underline cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {ch.name}
                </button>
                <button
                  type="button"
                  data-no-channel-drag="true"
                  onClick={() => startInlineRename(ch.name)}
                  className="h-6 w-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title={`Rename ${ch.name}`}
                  aria-label={`Rename ${ch.name}`}
                >
                  <Pencil className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* Unboxed Summary Stats (Zero-Pill discipline) */}
            <div
              className="text-[11px] font-mono tabular-nums truncate"
              style={{ color: 'var(--text-muted)' }}
            >
              {ch.streams.length} {ch.streams.length === 1 ? 'stream' : 'streams'}
              {ch.meta.defaultTopic ? ` · ${ch.meta.defaultTopic}` : ''}
            </div>

            {/* Footer Controls */}
            <div
              data-no-channel-drag="true"
              className="flex items-center justify-between gap-1.5 pt-2 mt-auto border-t"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="inline-flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    onLoadStreamsToGrid(
                      ch.streams.map((s) => s.id),
                      'replace',
                      ch.name,
                    )
                  }
                  className="h-7 px-2 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                  title={`Load ${ch.name} to Live Grid`}
                >
                  <Play className="w-3 h-3 fill-current" style={{ color: 'var(--accent)' }} />
                  <span>Load</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onLoadStreamsToGrid(
                      ch.streams.map((s) => s.id),
                      'append',
                      ch.name,
                    )
                  }
                  className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-0.5 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                  title={`Layer ${ch.name} onto Live Grid`}
                >
                  <Plus className="w-3 h-3" />
                  <span>Layer</span>
                </button>
                {ch.favTopIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onLoadStreamsToGrid(
                        ch.favTopIds,
                        'replace',
                        `${ch.name} · Favorites & Top`,
                      )
                    }
                    className="h-7 px-1.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--warning)',
                    }}
                    title={`Load ${ch.favTopIds.length} favorite or top-rated streams`}
                  >
                    <Star className="w-3 h-3 fill-current" />
                    <span className="font-mono tabular-nums">{ch.favTopIds.length}</span>
                  </button>
                )}
              </div>

              <div className="inline-flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenChannelBatchEdit(ch.name)}
                  className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title={`Batch edit topic & tags for ${ch.name}`}
                  aria-label={`Batch edit ${ch.name}`}
                >
                  <Tag className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenChannelSettings(ch.name)}
                  className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title={`Customize ${ch.name}`}
                  aria-label={`Customize ${ch.name}`}
                >
                  <Palette className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenChannelDelete(ch.name)}
                  className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: 'var(--danger)' }}
                  title={`Delete ${ch.name}`}
                  aria-label={`Delete ${ch.name}`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </article>
    );
  };

  /* --------------------------------------------------------------------------
     VIEW MODE 3: SPLIT MASTER-DETAIL LIST (Lists/Notes-inspired full-bleed 2-pane split)
     -------------------------------------------------------------------------- */
  const renderSplitView = () => {
    const isAllChannelsSelected = selectedSplitChannel === ALL_CHANNELS_SPLIT_KEY;
    const activeChannel =
      isAllChannelsSelected
        ? channels[0] ?? null
        : channels.find((c) => c.name === selectedSplitChannel) ?? channels[0] ?? null;
    if (!activeChannel && channels.length === 0) return null;

    const isRenamingActive = activeChannel ? renamingChannel === activeChannel.name : false;
    const isCompactSplit = splitDensity === 'compact';
    const hasCustomSections = sectionsState.sections.length > 0;

    const renderSplitChannelRow = (ch: ChannelSummaryEntry) => {
      const isSelectedDetail = !isAllChannelsSelected && activeChannel?.name === ch.name;
      const isChannelBulkChecked = selectedChannelNames.has(ch.name);
      const isPinned = Boolean(ch.meta.pinned);
      const isDraggingThis = draggingChannelName === ch.name;
      const dropTarget =
        activeChannelDropTarget?.kind === 'reorder' &&
        activeChannelDropTarget.channelName === ch.name
          ? activeChannelDropTarget
          : null;
      const firstThumb = ch.previewThumbnails.find((t) => !brokenThumbs[t.id]);
      const rowSectionId = hasCustomSections
        ? sectionsState.channelSectionByName[ch.name] &&
          new Set(sectionsState.sections.map((s) => s.id)).has(
            sectionsState.channelSectionByName[ch.name],
          )
          ? sectionsState.channelSectionByName[ch.name]
          : '__unassigned__'
        : undefined;

      const isStreamDropHover =
        activeStreamDropTarget?.kind === 'split-channel' &&
        activeStreamDropTarget.id === ch.name;

      return (
        <div
          key={ch.name}
          data-channel-reorder-id={ch.name}
          data-channel-reorder-axis="y"
          data-channel-pinned={isPinned ? 'true' : 'false'}
          data-channel-section-id={rowSectionId}
          data-vault-drop-kind="split-channel"
          data-vault-drop-id={ch.name}
          data-vault-drop-label={ch.name}
          onPointerDown={(e) =>
            onChannelPointerDown(ch.name, ch.streams.length, isPinned, e)
          }
          onClick={() => {
            if (shouldSuppressChannelClick()) return;
            setSelectedSplitChannel(ch.name);
          }}
          className={`relative group flex items-center gap-1.5 rounded-lg cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] ${
            isCompactSplit ? 'min-h-[26px] px-1.5 py-0.5' : 'min-h-[30px] px-2 py-1'
          } ${isDraggingThis ? 'opacity-45' : ''} ${
            isStreamDropHover ? 'ring-1 ring-[var(--accent)]' : ''
          }`}
          style={{
            backgroundColor: isStreamDropHover
              ? 'var(--accent-soft)'
              : isSelectedDetail
                ? 'var(--bg-surface-hover)'
                : undefined,
            boxShadow: dropTarget
              ? dropTarget.position === 'before'
                ? 'inset 0 2px 0 var(--accent)'
                : 'inset 0 -2px 0 var(--accent)'
              : undefined,
          }}
        >
          {(channelBulkMode || isChannelBulkChecked) && (
            <button
              type="button"
              data-no-channel-drag="true"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelectChannel(ch.name);
              }}
              className="w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer"
              style={{
                backgroundColor: isChannelBulkChecked
                  ? 'var(--accent)'
                  : 'var(--bg-surface)',
                borderColor: isChannelBulkChecked
                  ? 'var(--accent)'
                  : 'var(--border-strong)',
                color: 'var(--accent-fg)',
              }}
              aria-label={`Select channel ${ch.name}`}
            >
              {isChannelBulkChecked && <Check className="w-3 h-3 stroke-[3]" />}
            </button>
          )}

          {!isCompactSplit && (
            <div
              className="w-7 h-5 rounded overflow-hidden border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {firstThumb ? (
                <img
                  src={firstThumb.url}
                  alt={ch.name}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onError={() => onBrokenThumb(firstThumb.id)}
                  className="w-full h-full object-cover pointer-events-none select-none"
                />
              ) : (
                renderChannelIcon(
                  ch,
                  'w-3 h-3',
                  isSelectedDetail ? 'var(--accent)' : 'var(--text-muted)',
                )
              )}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              {isCompactSplit &&
                renderChannelIcon(
                  ch,
                  'w-3 h-3',
                  isSelectedDetail ? 'var(--accent)' : 'var(--text-muted)',
                )}
              <span
                className={`truncate ${isCompactSplit ? 'text-[12px]' : 'text-[12.5px]'} ${
                  isSelectedDetail ? 'font-semibold' : 'font-medium'
                }`}
                style={{
                  color: isSelectedDetail
                    ? 'var(--accent)'
                    : 'var(--text-secondary)',
                }}
              >
                {ch.name}
              </span>
            </div>
          </div>

          <div
            className="flex items-center gap-0.5 shrink-0"
            data-no-channel-drag="true"
          >
            {hasCustomSections && (
              <button
                type="button"
                data-no-channel-drag="true"
                onClick={(e) => {
                  e.stopPropagation();
                  setAssigningChannelName(ch.name);
                }}
                className="w-5 h-5 rounded flex items-center justify-center shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--bg-surface)] cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                title={`Move ${ch.name} to section`}
                aria-label={`Move ${ch.name} to section`}
              >
                <FolderInput className="w-3 h-3" />
              </button>
            )}

            <button
              type="button"
              data-no-channel-drag="true"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePinChannel(ch.name);
              }}
              className={`w-5 h-5 rounded flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface)] ${
                isPinned
                  ? 'opacity-100'
                  : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
              }`}
              style={{ color: isPinned ? 'var(--accent)' : 'var(--text-muted)' }}
              title={isPinned ? 'Unpin channel' : 'Pin channel'}
              aria-label={isPinned ? `Unpin ${ch.name}` : `Pin ${ch.name}`}
            >
              <Pin className={`w-3 h-3 ${isPinned ? 'fill-current' : ''}`} />
            </button>

            <span
              className="text-[10.5px] font-mono tabular-nums shrink-0 min-w-[18px] text-right"
              style={{
                color: isSelectedDetail ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              {ch.streams.length}
            </span>
          </div>
        </div>
      );
    };

    const normalizedSplitQuery = splitSearchQuery.trim().toLowerCase();
    const matchesSplitChannel = (ch: ChannelSummaryEntry, q: string) => {
      if (!q) return true;
      const nameMatch = ch.name.toLowerCase().includes(q);
      const topicMatch = (ch.meta.defaultTopic ?? '').toLowerCase().includes(q);
      return nameMatch || topicMatch;
    };

    const splitDesktopFiltered = channels.filter((ch) => {
      if (splitPinnedOnly && !ch.meta.pinned) return false;
      return matchesSplitChannel(ch, normalizedSplitQuery);
    });
    const splitPinnedChannels = splitDesktopFiltered.filter((c) => Boolean(c.meta.pinned));
    const splitUnpinnedChannels = splitDesktopFiltered.filter((c) => !c.meta.pinned);
    const hasSplitPinnedSection =
      splitPinnedChannels.length > 0 && splitUnpinnedChannels.length > 0;
    const showSplitUnpinnedRows =
      Boolean(normalizedSplitQuery) || !hasSplitPinnedSection || !collapseUnpinned;

    // Group filtered channels into custom sections when sections exist
    const validSectionIdSet = new Set(sectionsState.sections.map((s) => s.id));
    const customSectionBuckets = sectionsState.sections.map((sec) => ({
      section: sec,
      channels: splitDesktopFiltered.filter(
        (ch) => sectionsState.channelSectionByName[ch.name] === sec.id,
      ),
    }));
    const unassignedChannels = splitDesktopFiltered.filter((ch) => {
      const assignedId = sectionsState.channelSectionByName[ch.name];
      return !assignedId || !validSectionIdSet.has(assignedId);
    });

    const normalizedPickerQuery = splitPickerQuery.trim().toLowerCase();
    const pickerMatches = normalizedPickerQuery
      ? channels.filter((ch) => matchesSplitChannel(ch, normalizedPickerQuery))
      : channels;

    const assigningChannelCurrentSection = assigningChannelName
      ? sectionsState.channelSectionByName[assigningChannelName] ?? null
      : null;
    const managingSection = managingSectionId
      ? sectionsState.sections.find((s) => s.id === managingSectionId) ?? null
      : null;

    const submitCreateSection = (e: React.FormEvent) => {
      e.preventDefault();
      if (newSectionTitle.trim()) {
        handleCreateSection(newSectionTitle);
      }
      setNewSectionTitle('');
      setCreatingSection(false);
    };

    const submitRenameSection = (e: React.FormEvent) => {
      e.preventDefault();
      if (renamingSectionId && renameSectionDraft.trim()) {
        handleRenameSection(renamingSectionId, renameSectionDraft);
      }
      setRenamingSectionId(null);
      setRenameSectionDraft('');
    };

    const renderSectionHeader = (sec: ChannelSplitSection, count: number) => {
      const isCollapsed = Boolean(sec.collapsed) && !normalizedSplitQuery;
      const isRenamingThis = renamingSectionId === sec.id;
      if (isRenamingThis) {
        return (
          <form
            onSubmit={submitRenameSection}
            className="flex items-center gap-1 px-1.5 py-1"
            data-no-channel-drag="true"
          >
            <input
              type="text"
              value={renameSectionDraft}
              onChange={(e) => setRenameSectionDraft(e.target.value)}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setRenamingSectionId(null);
                  setRenameSectionDraft('');
                }
              }}
              className="flex-1 min-w-0 h-6 px-2 rounded border text-[11px] font-medium outline-none"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--accent)',
                color: 'var(--text-primary)',
              }}
              placeholder="Section title..."
            />
            <button
              type="submit"
              className="h-6 w-6 rounded flex items-center justify-center shrink-0 cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              aria-label="Save section title"
            >
              <Check className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                setRenamingSectionId(null);
                setRenameSectionDraft('');
              }}
              className="h-6 w-6 rounded flex items-center justify-center shrink-0 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              aria-label="Cancel rename section"
            >
              <X className="w-3 h-3" />
            </button>
          </form>
        );
      }

      const isSectionDropHover =
        activeChannelDropTarget?.kind === 'section' &&
        activeChannelDropTarget.sectionId === sec.id;
      return (
        <div
          data-channel-drop-section={sec.id}
          data-channel-drop-section-label={sec.title}
          className={`group/sec flex items-center gap-1 px-1.5 pt-2 pb-0.5 first:pt-0.5 rounded-md transition-colors ${
            isSectionDropHover ? 'ring-1 ring-[var(--accent)]' : ''
          }`}
          style={{
            backgroundColor: isSectionDropHover ? 'var(--accent-soft)' : undefined,
          }}
          data-no-channel-drag="true"
        >
          <button
            type="button"
            onClick={() => handleToggleSectionCollapsed(sec.id)}
            className="flex-1 min-w-0 flex items-center gap-1 text-left cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            {isCollapsed ? (
              <ChevronRight className="w-3 h-3 shrink-0 opacity-75" />
            ) : (
              <ChevronDown className="w-3 h-3 shrink-0 opacity-75" />
            )}
            <span className="text-[10.5px] font-semibold uppercase tracking-wider truncate">
              {sec.title}
            </span>
            <span className="text-[10px] font-mono tabular-nums shrink-0 opacity-70 ml-0.5">
              {count}
            </span>
          </button>

          <div className="flex items-center gap-0.5 opacity-0 group-hover/sec:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
            <button
              type="button"
              onClick={() => setManagingSectionId(sec.id)}
              title={`Add or remove channels in ${sec.title}`}
              aria-label={`Manage channels in ${sec.title}`}
              className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <Plus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                setRenamingSectionId(sec.id);
                setRenameSectionDraft(sec.title);
              }}
              title={`Rename ${sec.title}`}
              aria-label={`Rename ${sec.title}`}
              className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <Pencil className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onClick={() => handleDeleteSection(sec.id)}
              title={`Delete section ${sec.title} (keeps channels)`}
              aria-label={`Delete section ${sec.title}`}
              className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <Trash2 className="w-2.5 h-2.5" />
            </button>
          </div>
        </div>
      );
    };

    return (
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Mobile / Tablet (< lg): Left Quick-Jump Picker + Horizontal Channel Strip */}
        <div
          className="lg:hidden px-3 py-2 border-b shrink-0 flex items-center gap-2"
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderColor: 'var(--border-subtle)',
          }}
          data-no-channel-drag="true"
        >
          <button
            type="button"
            onClick={() => {
              setSplitPickerQuery('');
              setSplitPickerOpen(true);
            }}
            className="h-8 px-2.5 rounded-lg border flex items-center gap-1.5 shrink-0 text-xs font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            aria-label={`Open channel quick picker (${channels.length} channels)`}
          >
            <ChevronsUpDown
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: 'var(--text-muted)' }}
            />
            <span className="font-mono tabular-nums text-[11px]">
              {channels.length}
            </span>
          </button>

          <div
            className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="tablist"
            aria-label="Channels strip"
          >
            <button
              ref={(el) => {
                if (el) {
                  mobileStripBtnRefs.current.set(ALL_CHANNELS_SPLIT_KEY, el);
                } else {
                  mobileStripBtnRefs.current.delete(ALL_CHANNELS_SPLIT_KEY);
                }
              }}
              type="button"
              role="tab"
              aria-selected={isAllChannelsSelected}
              onClick={() => setSelectedSplitChannel(ALL_CHANNELS_SPLIT_KEY)}
              className="snap-start shrink-0 h-8 px-2.5 rounded-lg border flex items-center gap-1.5 transition-colors cursor-pointer"
              style={{
                backgroundColor: isAllChannelsSelected
                  ? 'var(--accent-soft)'
                  : 'var(--bg-surface)',
                borderColor: isAllChannelsSelected
                  ? 'var(--accent)'
                  : 'var(--border-subtle)',
              }}
            >
              <LayoutGrid
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: isAllChannelsSelected ? 'var(--accent)' : 'var(--text-muted)' }}
              />
              <span
                className={`text-xs whitespace-nowrap ${
                  isAllChannelsSelected ? 'font-semibold' : 'font-medium'
                }`}
                style={{
                  color: isAllChannelsSelected
                    ? 'var(--text-primary)'
                    : 'var(--text-secondary)',
                }}
              >
                All Channels
              </span>
              <span
                className="text-[11px] font-mono tabular-nums shrink-0 px-1 py-0.25 rounded"
                style={{
                  color: isAllChannelsSelected ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                {channels.length}
              </span>
            </button>
            {channels.map((ch) => {
              const isSelected = !isAllChannelsSelected && ch.name === activeChannel?.name;
              const isPinned = Boolean(ch.meta.pinned);
              return (
                <button
                  key={ch.name}
                  ref={(el) => {
                    if (el) {
                      mobileStripBtnRefs.current.set(ch.name, el);
                    } else {
                      mobileStripBtnRefs.current.delete(ch.name);
                    }
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedSplitChannel(ch.name)}
                  className="snap-start shrink-0 h-8 px-2.5 rounded-lg border flex items-center gap-1.5 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface)',
                    borderColor: isSelected
                      ? 'var(--accent)'
                      : 'var(--border-subtle)',
                  }}
                >
                  {renderChannelIcon(ch, 'w-3.5 h-3.5')}
                  <span
                    className={`text-xs max-w-[136px] truncate ${
                      isSelected ? 'font-semibold' : 'font-medium'
                    }`}
                    style={{
                      color: isSelected
                        ? 'var(--text-primary)'
                        : 'var(--text-secondary)',
                    }}
                  >
                    {ch.name}
                  </span>
                  {isPinned && (
                    <Pin
                      className="w-3 h-3 fill-current shrink-0"
                      style={{ color: 'var(--accent)' }}
                      aria-label="Pinned"
                    />
                  )}
                  <span
                    className="text-[11px] font-mono tabular-nums shrink-0 px-1 py-0.25 rounded"
                    style={{
                      color: isSelected ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                  >
                    {ch.streams.length}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setSplitPickerQuery('');
              setSplitPickerOpen(true);
              setCreatingSection(true);
              setNewSectionTitle('');
            }}
            className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            title="New channel section"
            aria-label="New channel section"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* ================= DESKTOP LEFT PANE (Lists/Notes Unified Single Row + Resizable Rail) ================= */}
        <div
          className="hidden lg:flex relative flex-col min-h-0 h-full border-r shrink-0 w-[var(--channels-split-w)]"
          style={
            {
              '--channels-split-w': `${splitPaneWidth}px`,
              borderColor: splitIsResizing ? 'var(--accent)' : 'var(--border-subtle)',
              backgroundColor: 'var(--bg-sidebar)',
            } as React.CSSProperties
          }
        >
          {/* Unified Single Top Toolbar Row: Options | Search | + Section */}
          <div
            className="shrink-0 h-10 px-2 border-b flex items-center gap-1.5"
            style={{
              backgroundColor: 'var(--bg-sidebar)',
              borderColor: 'var(--border-subtle)',
            }}
            data-no-channel-drag="true"
          >
            {/* Options Popover Trigger */}
            <div ref={splitOptionsRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setSplitOptionsOpen((v) => !v)}
                aria-haspopup="dialog"
                aria-expanded={splitOptionsOpen}
                title="Channel rail options"
                aria-label="Channel rail options"
                className="h-7 w-7 rounded-md border inline-flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor:
                    splitOptionsOpen || splitPinnedOnly || isCompactSplit
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface)',
                  borderColor:
                    splitOptionsOpen || splitPinnedOnly || isCompactSplit
                      ? 'var(--accent)'
                      : 'var(--border-subtle)',
                  color:
                    splitOptionsOpen || splitPinnedOnly || isCompactSplit
                      ? 'var(--accent)'
                      : 'var(--text-secondary)',
                }}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>

              {splitOptionsOpen && (
                <div
                  role="dialog"
                  aria-label="Channel split rail options"
                  className="absolute left-0 top-[calc(100%+6px)] z-50 w-[224px] rounded-xl border p-2.5 space-y-2.5"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                    boxShadow: 'var(--shadow-popover)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setSplitPinnedOnly((prev) => !prev)}
                    aria-pressed={splitPinnedOnly}
                    className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                    style={{
                      backgroundColor: splitPinnedOnly ? 'var(--accent-soft)' : 'transparent',
                      color: splitPinnedOnly ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Pin className={`w-3.5 h-3.5 ${splitPinnedOnly ? 'fill-current' : ''}`} />
                      <span>Pinned only</span>
                    </span>
                    {splitPinnedOnly && <Check className="w-3.5 h-3.5" />}
                  </button>

                  <div className="h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />

                  <div className="space-y-1">
                    <div
                      className="px-1.5 text-[10px] font-mono uppercase tracking-wider"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Row Density
                    </div>
                    <div
                      className="grid grid-cols-2 p-0.5 rounded-lg border"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {(['default', 'compact'] as const).map((d) => {
                        const active = splitDensity === d;
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setSplitDensity(d)}
                            aria-pressed={active}
                            className="h-6 rounded-md text-[11px] font-medium capitalize cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                              color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                            }}
                          >
                            {d}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {hasCustomSections && (
                    <>
                      <div className="h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            handleSetAllSectionsCollapsed(false);
                            setSplitOptionsOpen(false);
                          }}
                          className="flex-1 h-7 rounded-md border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          Expand all
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleSetAllSectionsCollapsed(true);
                            setSplitOptionsOpen(false);
                          }}
                          className="flex-1 h-7 rounded-md border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          Collapse all
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Flex Search Input */}
            <div
              className="flex-1 min-w-0 h-7 px-2 rounded-md border flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <Search
                className="w-3 h-3 shrink-0"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={splitSearchQuery}
                onChange={(e) => setSplitSearchQuery(e.target.value)}
                placeholder="Search channels..."
                aria-label="Filter channels by name or default topic"
                className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-65"
                style={{ color: 'var(--text-primary)' }}
              />
              {splitSearchQuery && (
                <button
                  type="button"
                  onClick={() => setSplitSearchQuery('')}
                  className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="Clear channel search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Create Custom Section Button */}
            <button
              type="button"
              onClick={() => {
                setCreatingSection(true);
                setNewSectionTitle('');
              }}
              title="New section to group channels"
              aria-label="Create new channel section"
              className="h-7 w-7 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
              style={{
                backgroundColor: creatingSection ? 'var(--accent-soft)' : 'var(--bg-surface)',
                borderColor: creatingSection ? 'var(--accent)' : 'var(--border-subtle)',
                color: creatingSection ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Independently Scrollable Left Channel Rail */}
          <div
            ref={splitListScrollRef}
            onScroll={(e) => {
              if (hasCustomSections) return;
              const el = e.currentTarget;
              if (el.scrollHeight - el.scrollTop - el.clientHeight < 280) {
                setSplitChannelListLimit((prev) =>
                  prev >= splitDesktopFiltered.length ? prev : prev + CHANNEL_BATCH_SIZE,
                );
              }
            }}
            className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-1"
          >
            {/* Inline New Section Form */}
            {creatingSection && (
              <form
                onSubmit={submitCreateSection}
                className="flex items-center gap-1 px-1 pb-1.5 mb-1 border-b"
                style={{ borderColor: 'var(--border-subtle)' }}
                data-no-channel-drag="true"
              >
                <input
                  type="text"
                  value={newSectionTitle}
                  onChange={(e) => setNewSectionTitle(e.target.value)}
                  placeholder="Section title..."
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setCreatingSection(false);
                      setNewSectionTitle('');
                    }
                  }}
                  className="flex-1 min-w-0 h-7 px-2 rounded-md border text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--accent)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  className="h-7 w-7 rounded-md flex items-center justify-center shrink-0 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  aria-label="Create section"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingSection(false);
                    setNewSectionTitle('');
                  }}
                  className="h-7 w-7 rounded-md flex items-center justify-center shrink-0 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="Cancel new section"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            )}

            {/* First Row: All Channels collection view */}
            <button
              type="button"
              onClick={() => setSelectedSplitChannel(ALL_CHANNELS_SPLIT_KEY)}
              data-no-channel-drag="true"
              className={`relative w-full px-2.5 ${
                isCompactSplit ? 'py-1.5' : 'py-2'
              } rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                isAllChannelsSelected
                  ? ''
                  : 'hover:bg-[var(--bg-surface-hover)]'
              }`}
              style={{
                backgroundColor: isAllChannelsSelected
                  ? 'var(--accent-soft)'
                  : 'transparent',
              }}
            >
              {isAllChannelsSelected && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
              <span className="flex items-center gap-2 min-w-0">
                <LayoutGrid
                  className="w-3.5 h-3.5 shrink-0"
                  style={{
                    color: isAllChannelsSelected
                      ? 'var(--accent)'
                      : 'var(--text-muted)',
                  }}
                />
                <span
                  className="text-xs font-semibold truncate"
                  style={{
                    color: isAllChannelsSelected
                      ? 'var(--accent)'
                      : 'var(--text-primary)',
                  }}
                >
                  All Channels
                </span>
              </span>
              <span
                className="text-[11px] font-mono tabular-nums shrink-0"
                style={{
                  color: isAllChannelsSelected
                    ? 'var(--accent)'
                    : 'var(--text-muted)',
                }}
              >
                {channels.length}
              </span>
            </button>
            <div
              className="my-1 mx-1 border-t"
              style={{ borderColor: 'var(--border-subtle)' }}
            />

            {splitDesktopFiltered.length === 0 && !hasCustomSections ? (
              <div className="px-3 py-8 text-center space-y-2">
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  No channels match the current filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSplitSearchQuery('');
                    setSplitPinnedOnly(false);
                  }}
                  className="h-7 px-2.5 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  Reset filter
                </button>
              </div>
            ) : hasCustomSections ? (
              <div className="space-y-1.5">
                {customSectionBuckets.map(({ section, channels: secChannels }) => {
                  const isCollapsed = Boolean(section.collapsed) && !normalizedSplitQuery;
                  return (
                    <div key={section.id} className="space-y-0.5">
                      {renderSectionHeader(section, secChannels.length)}
                      {!isCollapsed && (
                        <>
                          {secChannels.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => setManagingSectionId(section.id)}
                              data-channel-drop-section={section.id}
                              data-channel-drop-section-label={section.title}
                              className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] text-left flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors ${
                                activeChannelDropTarget?.kind === 'section' &&
                                activeChannelDropTarget.sectionId === section.id
                                  ? 'ring-1 ring-[var(--accent)] border border-dashed border-[var(--accent)]'
                                  : ''
                              }`}
                              style={{
                                backgroundColor:
                                  activeChannelDropTarget?.kind === 'section' &&
                                  activeChannelDropTarget.sectionId === section.id
                                    ? 'var(--accent-soft)'
                                    : undefined,
                                color:
                                  activeChannelDropTarget?.kind === 'section' &&
                                  activeChannelDropTarget.sectionId === section.id
                                    ? 'var(--accent)'
                                    : 'var(--text-muted)',
                              }}
                              data-no-channel-drag="true"
                            >
                              <Plus className="w-3 h-3 shrink-0" />
                              <span>
                                {draggingChannelName
                                  ? 'Drop channel here'
                                  : 'Add channels…'}
                              </span>
                            </button>
                          ) : (
                            secChannels.map(renderSplitChannelRow)
                          )}
                        </>
                      )}
                    </div>
                  );
                })}

                {(unassignedChannels.length > 0 || Boolean(draggingChannelName)) && (
                  <div
                    className="space-y-0.5 pt-1.5 mt-1 border-t"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setUnassignedCollapsed((v) => !v)}
                      data-channel-drop-section="__unassigned__"
                      data-channel-drop-section-label="Unassigned"
                      className={`w-full px-1.5 py-0.5 rounded-md flex items-center gap-1 text-left cursor-pointer transition-colors ${
                        activeChannelDropTarget?.kind === 'section' &&
                        activeChannelDropTarget.sectionId === null
                          ? 'ring-1 ring-[var(--accent)]'
                          : ''
                      }`}
                      style={{
                        backgroundColor:
                          activeChannelDropTarget?.kind === 'section' &&
                          activeChannelDropTarget.sectionId === null
                            ? 'var(--accent-soft)'
                            : undefined,
                        color:
                          activeChannelDropTarget?.kind === 'section' &&
                          activeChannelDropTarget.sectionId === null
                            ? 'var(--accent)'
                            : 'var(--text-muted)',
                      }}
                      data-no-channel-drag="true"
                    >
                      {unassignedCollapsed && !normalizedSplitQuery ? (
                        <ChevronRight className="w-3 h-3 shrink-0 opacity-75" />
                      ) : (
                        <ChevronDown className="w-3 h-3 shrink-0 opacity-75" />
                      )}
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider truncate">
                        Unassigned
                      </span>
                      <span className="text-[10px] font-mono tabular-nums shrink-0 opacity-70 ml-0.5">
                        {unassignedChannels.length}
                      </span>
                    </button>
                    {(!unassignedCollapsed || Boolean(normalizedSplitQuery)) &&
                      unassignedChannels.map(renderSplitChannelRow)}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-0.5">
                {(() => {
                  const visibleSplitPinned = splitPinnedChannels.slice(0, splitChannelListLimit);
                  const remainingForUnpinned = Math.max(
                    0,
                    splitChannelListLimit - visibleSplitPinned.length,
                  );
                  const visibleSplitUnpinned = splitUnpinnedChannels.slice(0, remainingForUnpinned);
                  const hasMoreSplitChannels =
                    splitPinnedChannels.length +
                      (showSplitUnpinnedRows ? splitUnpinnedChannels.length : 0) >
                    splitChannelListLimit;

                  return (
                    <>
                      {visibleSplitPinned.length > 0 && (
                        <>
                          {hasSplitPinnedSection && (
                            <div
                              className="px-2 pt-0.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              Pinned
                            </div>
                          )}
                          {visibleSplitPinned.map(renderSplitChannelRow)}
                        </>
                      )}
                      {splitUnpinnedChannels.length > 0 && (
                        <>
                          {hasSplitPinnedSection && (
                            <button
                              type="button"
                              onClick={() => onToggleCollapseUnpinned?.()}
                              className="w-full px-2 pt-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider border-t mt-1 flex items-center justify-between hover:opacity-80 cursor-pointer"
                              style={{
                                color: 'var(--text-muted)',
                                borderColor: 'var(--border-subtle)',
                              }}
                            >
                              <span>Channels ({splitUnpinnedChannels.length})</span>
                              {collapseUnpinned && !normalizedSplitQuery ? (
                                <ChevronRight className="w-3 h-3" />
                              ) : (
                                <ChevronDown className="w-3 h-3" />
                              )}
                            </button>
                          )}
                          {showSplitUnpinnedRows &&
                            visibleSplitUnpinned.map(renderSplitChannelRow)}
                        </>
                      )}
                      {hasMoreSplitChannels && (
                        <div ref={splitListLoadMoreRef} className="py-2 flex justify-center">
                          <button
                            type="button"
                            onClick={() =>
                              setSplitChannelListLimit((prev) => prev + CHANNEL_BATCH_SIZE)
                            }
                            className="h-7 px-2.5 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            Load more channels
                          </button>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            {/* Inline + New Channel drop target */}
            <div
              data-vault-drop-kind="split-new-channel"
              data-vault-drop-label="New Channel"
              className={`mt-2 px-2 py-1.5 rounded-lg border border-dashed flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
                activeStreamDropTarget?.kind === 'split-new-channel'
                  ? 'ring-1 ring-[var(--accent)]'
                  : isDraggingStreams
                    ? 'opacity-100'
                    : 'opacity-55 hover:opacity-100'
              }`}
              style={{
                borderColor:
                  activeStreamDropTarget?.kind === 'split-new-channel' || isDraggingStreams
                    ? 'var(--accent)'
                    : 'var(--border-subtle)',
                backgroundColor:
                  activeStreamDropTarget?.kind === 'split-new-channel'
                    ? 'var(--accent-soft)'
                    : 'transparent',
                color:
                  activeStreamDropTarget?.kind === 'split-new-channel' || isDraggingStreams
                    ? 'var(--accent)'
                    : 'var(--text-muted)',
              }}
            >
              <Plus className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {isDraggingStreams
                  ? 'Drop for new channel'
                  : 'Drop stream for new channel'}
              </span>
            </div>
          </div>

          {/* Resizable Divider Handle (matching Lists & Notes 2-Pane Split) */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize channels rail"
            onPointerDown={handleStartSplitResize}
            data-no-channel-drag="true"
            className="hidden lg:flex absolute top-0 bottom-0 -right-1.5 w-3 z-30 cursor-col-resize items-center justify-center group/resize touch-none"
          >
            <span
              className={`w-[3px] h-10 rounded-full transition-colors ${
                splitIsResizing
                  ? 'bg-[var(--accent)]'
                  : 'bg-transparent group-hover/resize:bg-[var(--accent)]/65'
              }`}
            />
          </div>
        </div>

        {/* Mobile Split Channel Picker BottomSheet */}
        <BottomSheet
          isOpen={splitPickerOpen}
          onClose={() => setSplitPickerOpen(false)}
          title={`Switch Channel (${channels.length})`}
          ariaLabel="Switch channel"
        >
          <div className="p-4 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  value={splitPickerQuery}
                  onChange={(e) => setSplitPickerQuery(e.target.value)}
                  placeholder="Filter channels or topics..."
                  className="w-full h-8 pl-8 pr-7 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                {splitPickerQuery && (
                  <button
                    type="button"
                    onClick={() => setSplitPickerQuery('')}
                    className="h-6 w-6 rounded flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--text-muted)' }}
                    aria-label="Clear channel filter"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreatingSection(true);
                  setNewSectionTitle('');
                }}
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Section</span>
              </button>
            </div>

            {creatingSection && (
              <form onSubmit={submitCreateSection} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newSectionTitle}
                  onChange={(e) => setNewSectionTitle(e.target.value)}
                  placeholder="New section title..."
                  autoFocus
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--accent)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  className="h-8 px-3 rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  Add
                </button>
              </form>
            )}

            <div className="space-y-2 max-h-[55dvh] overflow-y-auto">
              {hasCustomSections ? (
                <>
                  {sectionsState.sections.map((sec) => {
                    const secItems = pickerMatches.filter(
                      (c) => sectionsState.channelSectionByName[c.name] === sec.id,
                    );
                    if (secItems.length === 0 && normalizedPickerQuery) return null;
                    return (
                      <div key={sec.id} className="space-y-1">
                        <div className="flex items-center justify-between px-1">
                          <span
                            className="text-[10px] font-semibold uppercase tracking-wider"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {sec.title} ({secItems.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => setManagingSectionId(sec.id)}
                            className="text-[11px] font-medium cursor-pointer"
                            style={{ color: 'var(--accent)' }}
                          >
                            Edit
                          </button>
                        </div>
                        {secItems.map((ch) => {
                          const selected = ch.name === activeChannel.name;
                          return (
                            <button
                              key={ch.name}
                              type="button"
                              onClick={() => {
                                setSelectedSplitChannel(ch.name);
                                setSplitPickerOpen(false);
                              }}
                              className="w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                              style={{
                                backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                                borderColor: selected ? 'var(--accent)' : 'var(--border-subtle)',
                              }}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {renderChannelIcon(ch, 'w-4 h-4')}
                                <span
                                  className="text-xs font-semibold truncate"
                                  style={{ color: selected ? 'var(--accent)' : 'var(--text-primary)' }}
                                >
                                  {ch.name}
                                </span>
                              </div>
                              <span className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                {ch.streams.length}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                  {(() => {
                    const rest = pickerMatches.filter((c) => {
                      const sid = sectionsState.channelSectionByName[c.name];
                      return !sid || !validSectionIdSet.has(sid);
                    });
                    if (rest.length === 0) return null;
                    return (
                      <div className="space-y-1">
                        <span
                          className="block px-1 text-[10px] font-semibold uppercase tracking-wider"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Unassigned ({rest.length})
                        </span>
                        {rest.map((ch) => {
                          const selected = ch.name === activeChannel.name;
                          return (
                            <button
                              key={ch.name}
                              type="button"
                              onClick={() => {
                                setSelectedSplitChannel(ch.name);
                                setSplitPickerOpen(false);
                              }}
                              className="w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                              style={{
                                backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                                borderColor: selected ? 'var(--accent)' : 'var(--border-subtle)',
                              }}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {renderChannelIcon(ch, 'w-4 h-4')}
                                <span
                                  className="text-xs font-semibold truncate"
                                  style={{ color: selected ? 'var(--accent)' : 'var(--text-primary)' }}
                                >
                                  {ch.name}
                                </span>
                              </div>
                              <span className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                {ch.streams.length}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </>
              ) : (
                pickerMatches.map((ch) => {
                  const selected = ch.name === activeChannel.name;
                  return (
                    <button
                      key={ch.name}
                      type="button"
                      onClick={() => {
                        setSelectedSplitChannel(ch.name);
                        setSplitPickerOpen(false);
                      }}
                      className="w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                      style={{
                        backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        borderColor: selected ? 'var(--accent)' : 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {renderChannelIcon(ch, 'w-4 h-4')}
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span
                            className="text-xs font-semibold truncate"
                            style={{ color: selected ? 'var(--accent)' : 'var(--text-primary)' }}
                          >
                            {ch.name}
                          </span>
                          {ch.meta.pinned && (
                            <Pin
                              className="w-3 h-3 fill-current shrink-0"
                              style={{ color: 'var(--accent)' }}
                              aria-label="Pinned"
                            />
                          )}
                        </div>
                      </div>
                      <span
                        className="text-[11px] font-mono tabular-nums shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {ch.streams.length}
                      </span>
                    </button>
                  );
                })
              )}
              {pickerMatches.length === 0 && (
                <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  No matching channels.
                </p>
              )}
            </div>
          </div>
        </BottomSheet>

        {/* Move Channel to Section BottomSheet */}
        <BottomSheet
          isOpen={Boolean(assigningChannelName)}
          onClose={() => setAssigningChannelName(null)}
          title={assigningChannelName ? `Move "${assigningChannelName}"` : 'Move channel'}
          ariaLabel="Move channel to section"
        >
          <div className="p-4 space-y-1.5">
            <button
              type="button"
              onClick={() => {
                if (assigningChannelName) {
                  handleAssignChannelSection(assigningChannelName, null);
                }
                setAssigningChannelName(null);
              }}
              className="w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor:
                  assigningChannelCurrentSection === null
                    ? 'var(--accent-soft)'
                    : 'var(--bg-surface)',
                borderColor:
                  assigningChannelCurrentSection === null
                    ? 'var(--accent)'
                    : 'var(--border-subtle)',
                color:
                  assigningChannelCurrentSection === null
                    ? 'var(--accent)'
                    : 'var(--text-primary)',
              }}
            >
              <span>Unassigned (no section)</span>
              {assigningChannelCurrentSection === null && <Check className="w-3.5 h-3.5" />}
            </button>

            {sectionsState.sections.map((sec) => {
              const active = assigningChannelCurrentSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    if (assigningChannelName) {
                      handleAssignChannelSection(assigningChannelName, sec.id);
                    }
                    setAssigningChannelName(null);
                  }}
                  className="w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  <span className="truncate">{sec.title}</span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </BottomSheet>

        {/* Manage Channels in Section BottomSheet */}
        <BottomSheet
          isOpen={Boolean(managingSection)}
          onClose={() => setManagingSectionId(null)}
          title={managingSection ? `Channels in "${managingSection.title}"` : 'Manage section'}
          ariaLabel="Manage channels in section"
        >
          {managingSection && (
            <div className="p-4 space-y-2 max-h-[60dvh] overflow-y-auto">
              <div className="space-y-1">
                {channels.map((ch) => {
                  const inThisSection =
                    sectionsState.channelSectionByName[ch.name] === managingSection.id;
                  const otherSectionId = sectionsState.channelSectionByName[ch.name];
                  const otherSection =
                    !inThisSection && otherSectionId
                      ? sectionsState.sections.find((s) => s.id === otherSectionId)
                      : null;
                  return (
                    <button
                      key={ch.name}
                      type="button"
                      onClick={() =>
                        handleAssignChannelSection(
                          ch.name,
                          inThisSection ? null : managingSection.id,
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left cursor-pointer"
                      style={{
                        backgroundColor: inThisSection
                          ? 'var(--accent-soft)'
                          : 'var(--bg-surface)',
                        borderColor: inThisSection
                          ? 'var(--accent)'
                          : 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: inThisSection
                              ? 'var(--accent)'
                              : 'var(--bg-canvas)',
                            borderColor: inThisSection
                              ? 'var(--accent)'
                              : 'var(--border-strong)',
                            color: 'var(--accent-fg)',
                          }}
                        >
                          {inThisSection && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        {renderChannelIcon(ch, 'w-3.5 h-3.5')}
                        <span
                          className="text-xs font-medium truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {ch.name}
                        </span>
                      </div>
                      <span
                        className="text-[10.5px] shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {otherSection ? `in ${otherSection.title}` : ch.streams.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </BottomSheet>

        {/* ================= RIGHT PANE (All Channels Mosaic Grid OR Full-bleed Detail Stream Panel) ================= */}
        {isAllChannelsSelected || !activeChannel ? (
          <div
            data-no-channel-drag="true"
            className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          >
            <div
              className="px-4 h-11 border-b flex items-center justify-between gap-3 shrink-0"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="min-w-0 flex items-center gap-2.5">
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'color-mix(in srgb, var(--accent) 30%, var(--border-subtle))',
                    color: 'var(--accent)',
                  }}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0 flex items-baseline gap-2">
                  <span
                    className="font-display text-sm font-semibold truncate"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    All Channels
                  </span>
                  <span
                    className="text-[11px] font-mono tabular-nums shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {channels.length} {channels.length === 1 ? 'channel' : 'channels'}
                  </span>
                </div>
              </div>
              <span
                className="text-[11px] font-mono tabular-nums shrink-0"
                style={{ color: 'var(--text-muted)' }}
              >
                {channels.reduce((sum, ch) => sum + ch.streams.length, 0)} streams
              </span>
            </div>

            <div
              ref={resolvedSplitDetailScrollRef}
              className="flex-1 min-h-0 overflow-y-auto px-4 py-4 pb-16"
            >
              {(() => {
                const displayChannels =
                  splitDesktopFiltered.length > 0 || normalizedSplitQuery || splitPinnedOnly
                    ? splitDesktopFiltered
                    : channels;
                if (displayChannels.length === 0) {
                  return (
                    <div
                      className="rounded-xl border px-4 py-10 text-center text-xs"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      No channels match the current filter.
                    </div>
                  );
                }

                const renderAllChannelCard = (ch: ChannelSummaryEntry) => {
                  const coverItems: QueueCoverItem[] = ch.streams
                    .slice(0, 4)
                    .map((s) => ({
                      stream: s,
                      matchedAudioTrack: findMatchedAudioTrack(
                        s,
                        audioTracks ?? [],
                        audioTrackById,
                      ),
                    }));
                  const isPinned = Boolean(ch.meta.pinned);
                  return (
                    <article
                      key={ch.name}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedSplitChannel(ch.name)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedSplitChannel(ch.name);
                        }
                      }}
                      className="group relative rounded-xl border overflow-hidden cursor-pointer transition-all hover:-translate-y-0.5 hover:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {/* Header matching Queue Folder Card top strip */}
                      <div
                        className="px-3 py-2 border-b flex items-center justify-between gap-2"
                        style={{
                          borderColor: 'color-mix(in srgb, var(--accent) 18%, var(--border-subtle))',
                          backgroundColor: 'color-mix(in srgb, var(--accent) 5%, var(--bg-surface-subtle))',
                        }}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="shrink-0 flex items-center justify-center"
                            style={{ color: ch.meta.color || 'var(--accent)' }}
                          >
                            {renderChannelIcon(ch, 'w-3.5 h-3.5')}
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              wrapTitle ? 'whitespace-normal break-words' : 'truncate'
                            }`}
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {ch.name}
                          </span>
                          {isPinned && (
                            <Pin
                              className="w-3 h-3 fill-current shrink-0"
                              style={{ color: 'var(--accent)' }}
                              aria-label="Pinned"
                            />
                          )}
                        </div>
                        <span
                          className="text-[11px] font-mono tabular-nums shrink-0"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {ch.streams.length}
                        </span>
                      </div>

                      {/* 16:9 QueueMosaicCover Thumbnail Grid */}
                      <div className="relative aspect-video w-full bg-neutral-950 overflow-hidden">
                        <QueueMosaicCover
                          items={coverItems}
                          maxCovers={4}
                          totalCount={ch.streams.length}
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                        <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[11px] text-white/95 drop-shadow">
                          <span className="truncate font-medium">
                            {ch.meta.defaultTopic || `${ch.streams.length} ${ch.streams.length === 1 ? 'stream' : 'streams'}`}
                          </span>
                          {ch.meta.defaultTopic && (
                            <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-black/55 border border-white/15 shrink-0">
                              {ch.streams.length}
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                };

                if (!hasCustomSections) {
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 max-w-[1800px]">
                      {displayChannels.map(renderAllChannelCard)}
                    </div>
                  );
                }

                return (
                  <div className="space-y-6 max-w-[1800px]">
                    {sectionsState.sections.map((sec) => {
                      const secChannels = displayChannels.filter(
                        (ch) => sectionsState.channelSectionByName[ch.name] === sec.id,
                      );
                      if (secChannels.length === 0 && (normalizedSplitQuery || splitPinnedOnly)) {
                        return null;
                      }
                      const isCollapsed = Boolean(sec.collapsed) && !normalizedSplitQuery;
                      return (
                        <section key={sec.id} className="space-y-3">
                          <button
                            type="button"
                            onClick={() => handleToggleSectionCollapsed(sec.id)}
                            className="w-full flex items-center gap-2 pb-1.5 border-b text-left cursor-pointer group"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            {isCollapsed ? (
                              <ChevronRight
                                className="w-4 h-4 shrink-0"
                                style={{ color: 'var(--text-muted)' }}
                              />
                            ) : (
                              <ChevronDown
                                className="w-4 h-4 shrink-0"
                                style={{ color: 'var(--text-muted)' }}
                              />
                            )}
                            <span
                              className="text-xs font-semibold uppercase tracking-wider truncate"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {sec.title}
                            </span>
                            <span
                              className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md shrink-0"
                              style={{
                                backgroundColor: 'var(--bg-surface-subtle)',
                                color: 'var(--text-muted)',
                              }}
                            >
                              {secChannels.length}
                            </span>
                          </button>
                          {!isCollapsed &&
                            (secChannels.length === 0 ? (
                              <div
                                className="rounded-xl border border-dashed px-4 py-6 text-center text-xs"
                                style={{
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-muted)',
                                }}
                              >
                                No channels in this section yet. Drag channels here from the sidebar.
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                                {secChannels.map(renderAllChannelCard)}
                              </div>
                            ))}
                        </section>
                      );
                    })}

                    {(() => {
                      const unassigned = displayChannels.filter((ch) => {
                        const sid = sectionsState.channelSectionByName[ch.name];
                        return !sid || !validSectionIdSet.has(sid);
                      });
                      if (unassigned.length === 0) return null;
                      const isCollapsed = unassignedCollapsed && !normalizedSplitQuery;
                      return (
                        <section className="space-y-3">
                          <button
                            type="button"
                            onClick={() => setUnassignedCollapsed((v) => !v)}
                            className="w-full flex items-center gap-2 pb-1.5 border-b text-left cursor-pointer group"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            {isCollapsed ? (
                              <ChevronRight
                                className="w-4 h-4 shrink-0"
                                style={{ color: 'var(--text-muted)' }}
                              />
                            ) : (
                              <ChevronDown
                                className="w-4 h-4 shrink-0"
                                style={{ color: 'var(--text-muted)' }}
                              />
                            )}
                            <span
                              className="text-xs font-semibold uppercase tracking-wider truncate"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              Unassigned
                            </span>
                            <span
                              className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md shrink-0"
                              style={{
                                backgroundColor: 'var(--bg-surface-subtle)',
                                color: 'var(--text-muted)',
                              }}
                            >
                              {unassigned.length}
                            </span>
                          </button>
                          {!isCollapsed && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                              {unassigned.map(renderAllChannelCard)}
                            </div>
                          )}
                        </section>
                      );
                    })()}
                  </div>
                );
              })()}
            </div>
          </div>
        ) : (
        <div
          data-no-channel-drag="true"
          className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden"
          style={{ backgroundColor: 'var(--bg-canvas)' }}
        >
          {/* Clean Organized Single-Row Detail Header */}
          <div
            className="px-4 h-11 border-b flex items-center justify-between gap-3 shrink-0"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {/* Left: Identity */}
            <div className="min-w-0 flex items-center gap-2.5">
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border"
                style={{
                  backgroundColor: activeChannel.meta.color
                    ? `${activeChannel.meta.color}18`
                    : 'var(--bg-canvas)',
                  borderColor: activeChannel.meta.color
                    ? `${activeChannel.meta.color}38`
                    : 'var(--border-subtle)',
                  color: activeChannel.meta.color || 'var(--accent)',
                }}
              >
                {renderChannelIcon(activeChannel, 'w-3.5 h-3.5')}
              </span>
              <div className="min-w-0 flex items-baseline gap-2">
                <button
                  type="button"
                  onClick={() => onOpenChannel(activeChannel.name)}
                  className="font-display text-sm font-semibold truncate hover:underline text-left cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                  title={`Open full ${activeChannel.name} view`}
                >
                  {activeChannel.name}
                </button>
                <span
                  className="hidden sm:inline text-[11px] font-mono tabular-nums shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {activeChannel.streams.length}
                </span>
                {activeChannel.meta.defaultTopic && (
                  <span
                    className="hidden xl:inline text-[11px] truncate"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    · {activeChannel.meta.defaultTopic}
                  </span>
                )}
              </div>
            </div>

            {/* Right: Focused Controls + Edit Modal + Overflow Popover */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Segmented Rows / Cards toggle */}
              <div
                className="inline-flex items-center h-7 p-0.5 rounded-lg border shrink-0"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                }}
                role="group"
                aria-label="Split detail display mode"
              >
                <button
                  type="button"
                  onClick={() => setSplitDetailDisplayMode('list')}
                  className="h-full px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor:
                      splitDetailDisplayMode === 'list'
                        ? 'var(--accent-soft)'
                        : 'transparent',
                    color:
                      splitDetailDisplayMode === 'list'
                        ? 'var(--accent)'
                        : 'var(--text-muted)',
                  }}
                  title="Stacked stream rows"
                  aria-pressed={splitDetailDisplayMode === 'list'}
                >
                  <List className="w-3 h-3" />
                  <span className="hidden md:inline">Rows</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSplitDetailDisplayMode('cards')}
                  className="h-full px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor:
                      splitDetailDisplayMode === 'cards'
                        ? 'var(--accent-soft)'
                        : 'transparent',
                    color:
                      splitDetailDisplayMode === 'cards'
                        ? 'var(--accent)'
                        : 'var(--text-muted)',
                  }}
                  title="Compact mini stream cards"
                  aria-pressed={splitDetailDisplayMode === 'cards'}
                >
                  <LayoutGrid className="w-3 h-3" />
                  <span className="hidden md:inline">Cards</span>
                </button>
              </div>

              {/* Edit Channel Modal trigger (title, color, icon, default topic) */}
              <button
                type="button"
                onClick={() => onOpenChannelSettings(activeChannel.name)}
                className="h-7 w-7 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
                title={`Edit ${activeChannel.name} (title, color, icon)`}
                aria-label={`Edit ${activeChannel.name}`}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>

              {/* More actions popover */}
              <div ref={splitDetailMoreRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setSplitDetailMoreOpen((prev) => !prev)}
                  className="h-7 w-7 rounded-lg border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: splitDetailMoreOpen ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    borderColor: splitDetailMoreOpen ? 'var(--accent)' : 'var(--border-subtle)',
                    color: splitDetailMoreOpen ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                  title="More channel actions"
                  aria-label="More channel actions"
                  aria-expanded={splitDetailMoreOpen}
                  aria-haspopup="menu"
                >
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>

                {splitDetailMoreOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-1.5 z-40 w-52 rounded-xl border p-1.5 shadow-xl space-y-0.5"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-strong)',
                      boxShadow: 'var(--shadow-popover)',
                    }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSplitDetailMoreOpen(false);
                        onTogglePinChannel(activeChannel.name);
                      }}
                      className="w-full h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <Pin
                        className={`w-3.5 h-3.5 shrink-0 ${activeChannel.meta.pinned ? 'fill-current' : ''}`}
                        style={{ color: activeChannel.meta.pinned ? 'var(--accent)' : 'var(--text-secondary)' }}
                      />
                      <span>{activeChannel.meta.pinned ? 'Unpin Channel' : 'Pin Channel'}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSplitDetailMoreOpen(false);
                        onLoadStreamsToGrid(
                          activeChannel.streams.map((s) => s.id),
                          'replace',
                          activeChannel.name,
                        );
                      }}
                      className="w-full h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <Play className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                      <span>Load All to Live Grid</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSplitDetailMoreOpen(false);
                        onOpenChannelBatchEdit(activeChannel.name);
                      }}
                      className="w-full h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <Tag className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                      <span>Batch Edit Topic & Tags</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSplitDetailMoreOpen(false);
                        onOpenChannel(activeChannel.name);
                      }}
                      className="w-full h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                      <span>Open Full Channel View</span>
                    </button>

                    <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSplitDetailMoreOpen(false);
                        onOpenChannelDelete(activeChannel.name);
                      }}
                      className="w-full h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: 'var(--danger)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Delete Channel</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Primary Add URL button */}
              <button
                type="button"
                onClick={() =>
                  onAddStreamInChannel(activeChannel.name, activeChannel.meta.defaultTopic)
                }
                className="h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0 transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Add</span>
              </button>
            </div>
          </div>

          {/* Independently Scrollable Right Detail Stream Catalog */}
          <div
            ref={resolvedSplitDetailScrollRef}
            onScroll={(e) => {
              if (!hasMoreSplitStreams) return;
              const el = e.currentTarget;
              if (el.scrollHeight - el.scrollTop - el.clientHeight < 360) {
                setSplitStreamLimit((prev) =>
                  Math.min(activeChannel.streams.length, prev + CHANNEL_BATCH_SIZE),
                );
              }
            }}
            className={`@container flex-1 min-h-0 overflow-y-auto ${
              isDraggingAny ? 'pb-40' : ''
            }`}
          >
            {splitDetailDisplayMode === 'cards' ? (
              <div className="p-3 sm:p-4 grid grid-cols-2 @[380px]:grid-cols-3 @[620px]:grid-cols-4 @[900px]:grid-cols-5 gap-2.5">
                {activeChannel.streams.slice(0, splitStreamLimit).map((item) => {
                  const reorderTarget =
                    activeStreamDropTarget?.kind === 'stream-reorder' &&
                    activeStreamDropTarget.streamId === item.id
                      ? activeStreamDropTarget.position
                      : null;
                  const itemFolderNames = (item.folderIds ?? [])
                    .map((fid) => folderById.get(fid)?.name)
                    .filter((n): n is string => Boolean(n))
                    .join(', ');

                  const audioInfo = resolveItemAudio(item);

                  return (
                    <ChannelSplitMiniCard
                      key={item.id}
                      item={item}
                      inGrid={activeIdSet.has(item.id)}
                      isSelected={selectedStreamIds.has(item.id)}
                      isBeingDragged={activeDragStreamIds.has(item.id)}
                      reorderPosition={reorderTarget}
                      isBrokenThumb={Boolean(brokenThumbs[item.id])}
                      wrapTitle={wrapTitle}
                      bulkMode={bulkMode}
                      isDraggingAny={isDraggingAny}
                      itemFolderNames={itemFolderNames}
                      onPointerDown={onStreamPointerDown}
                      shouldSuppressClick={shouldSuppressStreamClick}
                      onToggleSelect={onToggleSelectStream}
                      onEditStream={onEditStream}
                      onUpdateStream={onUpdateStream}
                      onOpenInlinePopover={onOpenInlinePopover}
                      onBrokenThumb={onBrokenThumb}
                      onIncrementListen={onIncrementListen}
                      onToggleFavorite={handleToggleFavorite}
                      onToggleInGrid={onToggleStreamInGrid}
                      onStackStream={onStackStream}
                      inVaultPlayer={vaultPlayedIdSet?.has(item.id) ?? false}
                      onPlayInVault={onPlayInVault}
                      onContextMenu={onOpenStreamContextMenu}
                      matchedAudioTrack={audioInfo.matchedAudioTrack}
                      isAudioMissing={audioInfo.isAudioMissing}
                      isPullingAudio={audioInfo.isPullingAudio}
                      canPullCloudAudio={canPullCloudAudio}
                      isOnline={isOnline}
                      onPullAudio={onPullAudioStream}
                      onRelinkAudio={onRelinkAudioStream}
                    />
                  );
                })}
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {activeChannel.streams.slice(0, splitStreamLimit).map((item) => {
                  const reorderTarget =
                    activeStreamDropTarget?.kind === 'stream-reorder' &&
                    activeStreamDropTarget.streamId === item.id
                      ? activeStreamDropTarget.position
                      : null;
                  const itemFolderNames = (item.folderIds ?? [])
                    .map((fid) => folderById.get(fid)?.name)
                    .filter((n): n is string => Boolean(n))
                    .join(', ');
                  const audioInfo = resolveItemAudio(item);

                  return (
                    <ChannelDetailStreamRow
                      key={item.id}
                      item={item}
                      inGrid={activeIdSet.has(item.id)}
                      isSelected={selectedStreamIds.has(item.id)}
                      isBeingDragged={activeDragStreamIds.has(item.id)}
                      reorderPosition={reorderTarget}
                      isBrokenThumb={Boolean(brokenThumbs[item.id])}
                      wrapTitle={wrapTitle}
                      bulkMode={bulkMode}
                      isDraggingAny={isDraggingAny}
                      itemFolderNames={itemFolderNames}
                      onPointerDown={onStreamPointerDown}
                      shouldSuppressClick={shouldSuppressStreamClick}
                      onToggleSelect={onToggleSelectStream}
                      onEditStream={onEditStream}
                      onUpdateStream={onUpdateStream}
                      onOpenInlinePopover={onOpenInlinePopover}
                      onBrokenThumb={onBrokenThumb}
                      onIncrementListen={onIncrementListen}
                      onToggleFavorite={handleToggleFavorite}
                      onToggleInGrid={onToggleStreamInGrid}
                      onStackStream={onStackStream}
                      inVaultPlayer={vaultPlayedIdSet?.has(item.id) ?? false}
                      onPlayInVault={onPlayInVault}
                      onContextMenu={onOpenStreamContextMenu}
                      matchedAudioTrack={audioInfo.matchedAudioTrack}
                      isAudioMissing={audioInfo.isAudioMissing}
                      isPullingAudio={audioInfo.isPullingAudio}
                      canPullCloudAudio={canPullCloudAudio}
                      isOnline={isOnline}
                      onPullAudio={onPullAudioStream}
                      onRelinkAudio={onRelinkAudioStream}
                    />
                  );
                })}
              </div>
            )}

            {activeChannel.streams.length > splitStreamLimit && (
              <div ref={splitStreamLoadMoreRef} className="py-3 flex justify-center">
                <button
                  type="button"
                  onClick={() =>
                    setSplitStreamLimit((prev) =>
                      Math.min(activeChannel.streams.length, prev + CHANNEL_BATCH_SIZE),
                    )
                  }
                  className="h-7 px-3 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Load more ({activeChannel.streams.length - splitStreamLimit} remaining)
                </button>
              </div>
            )}
          </div>
        </div>
        )}
      </div>
    );
  };

  /* --------------------------------------------------------------------------
     FLOATING CHANNEL BULK ACTION BAR
     -------------------------------------------------------------------------- */
  const renderChannelBulkBar = () => {
    if (!channelBulkMode || selectedChannelNames.size === 0) return null;
    const count = selectedChannelNames.size;

    return (
      <div
        role="region"
        aria-label="Channel bulk selection actions"
        className="fixed bottom-3 md:bottom-6 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-1.5rem)] sm:max-w-4xl w-full flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 rounded-2xl border shadow-2xl overflow-x-auto scrollbar-none"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-popover)',
        }}
      >
        <div className="flex items-center gap-2 shrink-0">
          <span
            className="font-mono tabular-nums text-xs font-semibold px-2 py-0.5 rounded-md"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            {count} {count === 1 ? 'channel' : 'channels'}
          </span>

          {count < channels.length ? (
            <button
              type="button"
              onClick={onSelectAllChannels}
              className="h-7 px-2 text-xs font-medium rounded-lg inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">All ({channels.length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClearChannelSelection}
              className="h-7 px-2 text-xs font-medium rounded-lg inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span>Deselect</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onBulkLoadSelectedChannels}
            className="h-7 px-2.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
            }}
          >
            <Play className="w-3 h-3 fill-current" />
            <span>Load Stack</span>
          </button>

          <button
            type="button"
            disabled={count < 2}
            onClick={onBulkMergeSelectedChannels}
            className="h-7 px-2.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            title={
              count < 2
                ? 'Select 2 or more channels to merge'
                : 'Merge selected channels into one'
            }
          >
            <GitMerge className="w-3 h-3" />
            <span>Merge</span>
          </button>

          <button
            type="button"
            onClick={onBulkBatchEditChannels}
            className="h-7 px-2.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Tag className="w-3 h-3" />
            <span>Topic & Tags</span>
          </button>

          <button
            type="button"
            onClick={onBulkTogglePinChannels}
            className="h-7 px-2.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Pin className="w-3 h-3" />
            <span>Pin / Unpin</span>
          </button>

          <button
            type="button"
            onClick={onBulkDeleteSelectedChannels}
            className="h-7 px-2.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--danger)',
            }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Delete</span>
          </button>

          <button
            type="button"
            onClick={onCloseChannelBulkMode}
            className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] ml-1 cursor-pointer"
            aria-label="Exit channel bulk mode"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  const renderMobileChannelActionsSheet = () => {
    const ch = mobileActionsChannel
      ? channels.find((c) => c.name === mobileActionsChannel.name) ?? null
      : null;
    if (!ch || !mobileActionsChannel) return null;
    const isPinned = Boolean(ch.meta.pinned);
    const rowCls =
      'w-full h-10 px-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer';

    return (
      <BottomSheet
        isOpen={Boolean(mobileActionsChannel)}
        onClose={() => setMobileActionsChannel(null)}
        title={ch.name}
        ariaLabel={`${ch.name} channel actions`}
      >
        <div className="p-4 space-y-2">
          <button
            type="button"
            onClick={() => {
              onLoadStreamsToGrid(
                ch.streams.map((s) => s.id),
                'replace',
                ch.name,
              );
              setMobileActionsChannel(null);
            }}
            className={rowCls}
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
            }}
          >
            <span className="inline-flex items-center gap-2 font-semibold">
              <Play className="w-4 h-4 fill-current" />
              <span>Load Stack ({ch.streams.length})</span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-70" />
          </button>

          <button
            type="button"
            onClick={() => {
              onLoadStreamsToGrid(
                ch.streams.map((s) => s.id),
                'append',
                ch.name,
              );
              setMobileActionsChannel(null);
            }}
            className={rowCls}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="w-4 h-4" />
              <span>Layer onto Current Grid</span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-50" />
          </button>

          {ch.favTopIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onLoadStreamsToGrid(
                  ch.favTopIds,
                  'replace',
                  `${ch.name} · Favorites & Top`,
                );
                setMobileActionsChannel(null);
              }}
              className={rowCls}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--warning)',
              }}
            >
              <span className="inline-flex items-center gap-2">
                <Star className="w-4 h-4 fill-current" />
                <span>Load Favorites & Top ({ch.favTopIds.length})</span>
              </span>
              <ChevronRight className="w-4 h-4 opacity-50" />
            </button>
          )}

          {mobileActionsChannel.showOpenFull && (
            <button
              type="button"
              onClick={() => {
                setMobileActionsChannel(null);
                onOpenChannel(ch.name);
              }}
              className={rowCls}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="inline-flex items-center gap-2">
                <Tv className="w-4 h-4" />
                <span>Open Full Channel View</span>
              </span>
              <ChevronRight className="w-4 h-4 opacity-50" />
            </button>
          )}

          {mobileActionsChannel.showAddUrl && (
            <button
              type="button"
              onClick={() => {
                setMobileActionsChannel(null);
                onAddStreamInChannel(ch.name, ch.meta.defaultTopic);
              }}
              className={rowCls}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="inline-flex items-center gap-2">
                <Plus className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <span>Add URL to {ch.name}</span>
              </span>
              <ChevronRight className="w-4 h-4 opacity-50" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onTogglePinChannel(ch.name);
              setMobileActionsChannel(null);
            }}
            className={rowCls}
            style={{
              backgroundColor: isPinned ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: isPinned ? 'var(--accent)' : 'var(--border-subtle)',
              color: isPinned ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            <span className="inline-flex items-center gap-2">
              <Pin className={`w-4 h-4 ${isPinned ? 'fill-current' : ''}`} />
              <span>{isPinned ? 'Unpin Channel' : 'Pin Channel to Top'}</span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-50" />
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileActionsChannel(null);
              startInlineRename(ch.name);
            }}
            className={rowCls}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <span className="inline-flex items-center gap-2">
              <Pencil className="w-4 h-4" />
              <span>Rename or Merge Channel</span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-50" />
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileActionsChannel(null);
              onOpenChannelBatchEdit(ch.name);
            }}
            className={rowCls}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <span className="inline-flex items-center gap-2">
              <Tag className="w-4 h-4" />
              <span>Batch Edit Topic & Tags</span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-50" />
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileActionsChannel(null);
              onOpenChannelSettings(ch.name);
            }}
            className={rowCls}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <span className="inline-flex items-center gap-2">
              <Palette className="w-4 h-4" />
              <span>Customize Icon, Color & Default Topic</span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-50" />
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileActionsChannel(null);
              onOpenChannelDelete(ch.name);
            }}
            className={rowCls}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--danger)',
            }}
          >
            <span className="inline-flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              <span>Delete Channel & Streams</span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-50" />
          </button>
        </div>
      </BottomSheet>
    );
  };

  /* --------------------------------------------------------------------------
     MAIN RENDER BY SELECTED VIEW MODE
     -------------------------------------------------------------------------- */
  if (viewMode === 'split') {
    return (
      <>
        {renderSplitView()}
        {renderChannelBulkBar()}
        {renderMobileChannelActionsSheet()}
      </>
    );
  }

  if (viewMode === 'directory') {
    return (
      <>
        <div className="space-y-6 max-w-[1800px] pb-16">
          {visiblePinnedChannels.length > 0 && (
            <div className="space-y-2.5">
              {hasPinnedSplit && (
                <div
                  className="text-xs font-semibold flex items-center gap-1.5 px-0.5"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Pin className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Pinned Channels</span>
                </div>
              )}
              <div
                ref={directoryGridRef}
                className={
                  cardDensity === 'compact'
                    ? 'grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5'
                    : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4'
                }
              >
                {visiblePinnedChannels.map(renderDirectoryCard)}
              </div>
            </div>
          )}

          {unpinnedChannels.length > 0 && (
            <div className="space-y-2.5">
              {hasPinnedSplit && (
                <button
                  type="button"
                  onClick={() => onToggleCollapseUnpinned?.()}
                  className="w-full text-xs font-semibold px-0.5 pt-2 border-t flex items-center justify-between hover:opacity-80 cursor-pointer"
                  style={{
                    color: 'var(--text-muted)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span>All Channels ({unpinnedChannels.length})</span>
                  {collapseUnpinned ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              {(!hasPinnedSplit || !collapseUnpinned) && visibleUnpinnedChannels.length > 0 && (
                <div
                  ref={visiblePinnedChannels.length === 0 ? directoryGridRef : undefined}
                  className={
                    cardDensity === 'compact'
                      ? 'grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5'
                      : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4'
                  }
                >
                  {visibleUnpinnedChannels.map(renderDirectoryCard)}
                </div>
              )}
            </div>
          )}

          {hasMoreChannels && (
            <div ref={channelLoadMoreRef} className="py-4 flex items-center justify-center">
              <button
                type="button"
                onClick={() =>
                  setChannelBatchLimit((prev) => prev + CHANNEL_BATCH_SIZE)
                }
                className="h-8 px-3.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                Load more channels ({totalVisibleChannelItems - channelBatchLimit} remaining)
              </button>
            </div>
          )}
        </div>
        {renderChannelBulkBar()}
        {renderMobileChannelActionsSheet()}
      </>
    );
  }

  return (
    <>
      <div className="space-y-7 max-w-[1800px] pb-16">
        {visiblePinnedChannels.length > 0 && (
          <div className="space-y-7">
            {hasPinnedSplit && (
              <div
                className="text-xs font-semibold flex items-center gap-1.5 px-1"
                style={{ color: 'var(--text-muted)' }}
              >
                <Pin className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>Pinned Channels</span>
              </div>
            )}
            {visiblePinnedChannels.map(renderCarouselSection)}
          </div>
        )}

        {unpinnedChannels.length > 0 && (
          <div className="space-y-7">
            {hasPinnedSplit && (
              <button
                type="button"
                onClick={() => onToggleCollapseUnpinned?.()}
                className="w-full text-xs font-semibold px-1 pt-3 border-t flex items-center justify-between hover:opacity-80 cursor-pointer"
                style={{
                  color: 'var(--text-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <span>All Channels ({unpinnedChannels.length})</span>
                {collapseUnpinned ? (
                  <ChevronRight className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            {(!hasPinnedSplit || !collapseUnpinned) &&
              visibleUnpinnedChannels.map(renderCarouselSection)}
          </div>
        )}

        {hasMoreChannels && (
          <div ref={channelLoadMoreRef} className="py-4 flex items-center justify-center">
            <button
              type="button"
              onClick={() =>
                setChannelBatchLimit((prev) => prev + CHANNEL_BATCH_SIZE)
              }
              className="h-8 px-3.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              Load more channels ({totalVisibleChannelItems - channelBatchLimit} remaining)
            </button>
          </div>
        )}
      </div>
      {renderChannelBulkBar()}
      {renderMobileChannelActionsSheet()}
    </>
  );
};
