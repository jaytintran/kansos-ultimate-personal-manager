import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  CloudDownload,
  Columns2,
  Folder,
  FolderOpen,
  FolderPlus,
  GalleryHorizontal,
  GripVertical,
  Hash,
  Headphones,
  History,
  Layers,
  LayoutGrid,
  Link2,
  List,
  ListFilter,
  Loader2,
  Menu,
  MonitorPlay,
  MoreHorizontal,
  Palette,
  Pause,
  Pencil,
  Pin,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Square,
  Star,
  Tag,
  Trash2,
  Tv,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useVaultChannelDrag } from '../../hooks/useVaultChannelDrag';
import { useVaultStreamDrag } from '../../hooks/useVaultStreamDrag';
import { emitDomainJump } from '../../lib/crossViewBacklinks';
import {
  StackSlot,
  StreamChannelMeta,
  StreamFolder,
  StreamItem,
  StreamLayoutMode,
  StreamViewMode,
} from '../../types';
import type { AudioTrackRecord } from '../../types/audio';
import { stripHtmlToText } from '../../utils/noteMarkdown';
import {
  findMatchedAudioTrack,
  isAudioStreamItem,
} from '../../utils/streamerAudio';
import { VIEW_PREFERENCE_SYNC_EVENT } from '../../utils/viewPreferences';
import {
  formatMediaTimestamp,
  getYouTubeWatchUrl,
} from '../../utils/youtube';
import { AudioArtwork } from '../audio/AudioArtwork';
import { DynamicIcon } from '../IconLibrary';
import { FloatingStreamFolderDropDock } from './FloatingStreamFolderDropDock';
import {
  ChannelBatchEditModal,
  ChannelDeleteModal,
  ChannelRenameMergeModal,
  ChannelSettingsModal,
  PendingChannelMerge,
} from './StreamChannelsModals';
import {
  ChannelsSortMode,
  ChannelsViewMode,
  ChannelSummaryEntry,
  StreamChannelsOverview,
} from './StreamChannelsOverview';
import { VaultNowPlayingBar } from './VaultNowPlayingBar';
import { StreamItemQuickEditModal } from './StreamItemQuickEditModal';
import { StreamFolderAddStreamsModal } from './StreamFolderAddStreamsModal';
import {
  ActiveInlinePopoverState,
  InlineEditField,
  InlineStreamTitle,
  StreamInlinePopover,
} from './StreamInlineEdit';
import {
  PendingStreamFolderDrop,
  StreamFolderDropActionModal,
  StreamFolderPickerModal,
} from './StreamFolderDropModal';
import { StreamFolderEditModal } from './StreamFolderEditModal';
import { StreamTopicIconModal } from './StreamTopicIconModal';
import { StreamVaultBulkBar } from './StreamVaultBulkBar';
import {
  BulkEditPatch,
  BulkModalType,
  StreamVaultBulkModal,
} from './StreamVaultBulkModal';
import { CleanupTab, StreamVaultCleanupModal } from './StreamVaultCleanupModal';
import { StreamVaultHistoryPanel } from './StreamVaultHistoryPanel';
import { StreamVaultRulesModal } from './StreamVaultRulesModal';
import { useVaultLongPress } from '../../hooks/useVaultLongPress';
import {
  StreamVaultControlsSheet,
  StreamVaultScopeActionsSheet,
  VaultCardDensity,
  VaultGridStatusFilter,
  VaultGroupByMode,
  VaultMinRatingFilter,
  VaultSortMode,
  VaultViewMode,
} from './StreamVaultControlsSheet';
import {
  compareStreamFolders,
  getDescendantFolderIds,
  StreamVaultSidebar,
  VaultScope,
} from './StreamVaultSidebar';
import { VaultCardContextMenu } from './VaultCardContextMenu';

const VAULT_SORT_PREFS_KEY = 'kanso_streamer_vault_sort_v1';
const VAULT_DENSITY_PREFS_KEY = 'kanso_streamer_vault_density_v1';
const VAULT_WRAP_TITLE_PREFS_KEY = 'kanso_streamer_vault_wrap_title_v1';
const VAULT_SCOPE_VIEW_PREFS_KEY = 'kanso_streamer_vault_scope_prefs_v1';
const CHANNELS_PREFS_KEY = 'kanso_streamer_channels_prefs_v1';
const VAULT_PLAYED_IDS_KEY = 'kanso_vault_played_ids_v1';
const VAULT_PLAYED_SLOTS_KEY = 'kanso_vault_played_slots_v1';
const STREAM_BATCH_SIZE = 24;

interface VaultScopeViewPref {
  viewMode?: VaultViewMode;
  cardDensity?: VaultCardDensity;
  wrapTitle?: boolean;
  sortBy?: VaultSortMode;
  groupBy?: VaultGroupByMode;
}

function getVaultScopeKey(scope: VaultScope): string {
  switch (scope.kind) {
    case 'folder':
      return `folder:${scope.folderId}`;
    case 'topic':
      return `topic:${scope.topic}`;
    case 'channel':
      return `channel:${scope.channel}`;
    default:
      return scope.kind;
  }
}

function loadVaultScopeViewPrefs(): Record<string, VaultScopeViewPref> {
  try {
    const raw = localStorage.getItem(VAULT_SCOPE_VIEW_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, VaultScopeViewPref>) : {};
  } catch {
    return {};
  }
}

function saveVaultScopeViewPref(scopeKey: string, pref: VaultScopeViewPref): void {
  try {
    const current = loadVaultScopeViewPrefs();
    current[scopeKey] = pref;
    localStorage.setItem(VAULT_SCOPE_VIEW_PREFS_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage errors
  }
}

function createVaultPlayedSlot(streamId: string): StackSlot {
  return {
    slotId: `vslot_${streamId}_${Math.random().toString(36).slice(2, 8)}`,
    streamId,
    volume: 100,
    muted: false,
    loopMode: 'infinite',
    loopCount: 10,
    playbackRate: 1,
  };
}

function loadVaultPlayedSlots(): StackSlot[] {
  try {
    const rawSlots = localStorage.getItem(VAULT_PLAYED_SLOTS_KEY);
    if (rawSlots) {
      const parsed = JSON.parse(rawSlots);
      if (Array.isArray(parsed)) {
        const clean: StackSlot[] = [];
        for (const entry of parsed) {
          if (!entry || typeof entry !== 'object' || typeof entry.streamId !== 'string') continue;
          const sid = entry.streamId.trim();
          if (!sid) continue;
          clean.push({
            slotId:
              typeof entry.slotId === 'string' && entry.slotId.trim()
                ? entry.slotId
                : `vslot_${sid}_${Math.random().toString(36).slice(2, 8)}`,
            streamId: sid,
            volume:
              typeof entry.volume === 'number' && Number.isFinite(entry.volume)
                ? Math.max(0, Math.min(100, Math.round(entry.volume)))
                : 100,
            muted: typeof entry.muted === 'boolean' ? entry.muted : false,
            loopMode: entry.loopMode === 'count' ? 'count' : 'infinite',
            loopCount:
              typeof entry.loopCount === 'number' && Number.isFinite(entry.loopCount)
                ? Math.max(1, Math.min(999, Math.round(entry.loopCount)))
                : 10,
            playbackRate:
              typeof entry.playbackRate === 'number' && Number.isFinite(entry.playbackRate)
                ? Math.max(0.25, Math.min(2, entry.playbackRate))
                : 1,
          });
        }
        return clean;
      }
    }
    const rawIds = localStorage.getItem(VAULT_PLAYED_IDS_KEY);
    if (rawIds) {
      const parsedIds = JSON.parse(rawIds);
      if (Array.isArray(parsedIds)) {
        return parsedIds
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .map((id) => createVaultPlayedSlot(id));
      }
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

const VALID_CHANNELS_VIEWS: ChannelsViewMode[] = ['carousels', 'directory', 'split'];
const VALID_CHANNELS_SORTS: ChannelsSortMode[] = [
  'custom',
  'count-desc',
  'count-asc',
  'listens',
  'recent',
  'title-asc',
  'title-desc',
];

function loadChannelsPrefs(): { viewMode: ChannelsViewMode; sortBy: ChannelsSortMode } {
  try {
    const raw = localStorage.getItem(CHANNELS_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<{
        viewMode: ChannelsViewMode;
        sortBy: ChannelsSortMode;
      }>;
      return {
        viewMode:
          parsed.viewMode && VALID_CHANNELS_VIEWS.includes(parsed.viewMode)
            ? parsed.viewMode
            : 'split',
        sortBy:
          parsed.sortBy && VALID_CHANNELS_SORTS.includes(parsed.sortBy)
            ? parsed.sortBy
            : 'count-desc',
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { viewMode: 'split', sortBy: 'count-desc' };
}

interface StreamVaultViewProps {
  isActiveView?: boolean;
  jumpFolderRequest?: { folderId: string; nonce: number } | null;
  streams: StreamItem[];
  folders: StreamFolder[];
  activeStreams: StreamItem[];
  activeIdSet: Set<string>;
  playingCount: number;
  isAllPaused: boolean;
  allActiveMuted: boolean;
  onTogglePauseAll: () => void;
  onToggleViewMute: () => void;
  onClearStack?: () => void;
  onBackToGrid: () => void;
  onAddStream: (stream: Omit<StreamItem, 'id' | 'addedAt'>, addToGrid: boolean) => void;
  onUpdateStream: (id: string, patch: Partial<StreamItem>) => void;
  onDeleteStream: (id: string) => void;
  onToggleStreamInGrid: (id: string) => void;
  onStackStream: (id: string) => void;
  onLoadStreamsToGrid: (streamIds: string[], mode?: 'replace' | 'append', label?: string) => void;
  onReorderStreams: (sortOrderById: Record<string, number>) => void;
  onIncrementListen: (id: string) => void;
  onAddFolder: (name: string, parentId?: string | null) => StreamFolder;
  onRenameFolder: (id: string, name: string) => void;
  onUpdateFolder?: (id: string, patch: Partial<StreamFolder>) => void;
  onReorderFolders?: (
    draggedId: string,
    targetId: string,
    position: 'before' | 'after' | 'inside',
  ) => void;
  onDeleteFolder: (id: string) => void;
  topicIcons?: Record<string, string>;
  topicOrder?: string[];
  savedTopics?: string[];
  savedTags?: string[];
  onSetTopicIcon?: (topic: string, icon: string | undefined) => void;
  onCreateTopic?: (topic: string) => boolean;
  onRenameTopic?: (fromTopic: string, targetTopic: string) => number;
  onDeleteTopic?: (topic: string) => number;
  onCreateTag?: (tag: string) => boolean;
  onRenameTag?: (fromTag: string, targetTag: string) => number;
  onDeleteTag?: (tag: string) => number;
  onReorderTopics?: (orderedTopics: string[]) => void;
  onResetTopicOrder?: () => void;
  channelConfigs?: Record<string, StreamChannelMeta>;
  onUpdateChannelMeta?: (channelName: string, patch: Partial<StreamChannelMeta>) => void;
  onReorderChannels?: (orderedChannelNames: string[]) => void;
  onRenameOrMergeChannels?: (fromNames: string[], targetName: string) => number;
  onBatchUpdateChannels?: (
    channelNames: string[],
    update: { topic?: string; tags?: string[]; tagsMode?: 'append' | 'replace' },
  ) => number;
  onDeleteChannels?: (channelNames: string[]) => number;
  onSavePlayedAsPlaylist?: (
    name: string,
    streamIds: string[],
    slots?: StackSlot[],
    layout?: {
      viewMode?: StreamViewMode;
      layoutMode?: StreamLayoutMode;
      customCols?: number;
      playerMode?: 'clean' | 'native';
    },
  ) => void;
  audioTracks?: AudioTrackRecord[];
  audioTrackById?: Map<string, AudioTrackRecord>;
  availableAudioTrackIds?: Set<string>;
  canPullCloudAudio?: boolean;
  downloadingAudioIds?: Set<string>;
  onPullAudioStream?: (stream: StreamItem) => void;
  onRelinkAudioStream?: (stream: StreamItem) => void;
  onOpenAudioPicker?: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
}

interface VaultStreamRowProps {
  item: StreamItem;
  inGrid: boolean;
  isSelected: boolean;
  isBeingDragged: boolean;
  reorderPosition: 'before' | 'after' | null;
  isBrokenThumb: boolean;
  singleCol: boolean;
  isCompactDensity: boolean;
  wrapTitle?: boolean;
  bulkMode: boolean;
  isDraggingStreams: boolean;
  itemFolderNames: string;
  previewText: string;
  inVaultPlayer?: boolean;
  onPlayInVault?: (streamId: string) => void;
  onContextMenu?: (streamId: string, e: React.MouseEvent) => void;
  onPointerDown: (streamId: string, e: React.PointerEvent) => void;
  shouldSuppressClick: () => boolean;
  onToggleSelect: (streamId: string, shiftKey?: boolean) => void;
  onOpenEdit: (streamId: string) => void;
  onUpdateStream: (streamId: string, patch: Partial<StreamItem>) => void;
  onOpenInlinePopover: (
    streamId: string,
    field: InlineEditField,
    anchorEl: HTMLElement,
  ) => void;
  onBrokenThumb: (streamId: string) => void;
  onToggleFavorite: (streamId: string, nextFavorite: boolean) => void;
  onSetRating: (streamId: string, rating: number) => void;
  onIncrementListen: (streamId: string) => void;
  onToggleInGrid: (streamId: string) => void;
  onStackStream: (streamId: string) => void;
  matchedAudioTrack?: AudioTrackRecord | null;
  isAudioFileAvailable?: boolean;
  canPullCloudAudio?: boolean;
  isPullingAudio?: boolean;
  isOnline?: boolean;
  onPullAudio?: (stream: StreamItem) => void;
  onRelinkAudio?: (stream: StreamItem) => void;
}

const VaultStreamCard = React.memo<VaultStreamRowProps>(({
  item,
  inGrid,
  isSelected,
  isBeingDragged,
  reorderPosition,
  isBrokenThumb,
  singleCol,
  isCompactDensity,
  wrapTitle = false,
  bulkMode,
  isDraggingStreams,
  itemFolderNames,
  previewText,
  inVaultPlayer = false,
  onPlayInVault,
  onContextMenu,
  onPointerDown,
  shouldSuppressClick,
  onToggleSelect,
  onOpenEdit,
  onUpdateStream,
  onOpenInlinePopover,
  onBrokenThumb,
  onToggleInGrid,
  onStackStream,
  matchedAudioTrack = null,
  isAudioFileAvailable = true,
  canPullCloudAudio = false,
  isPullingAudio = false,
  isOnline = true,
  onPullAudio,
  onRelinkAudio,
}) => {
  const isAudioStream = isAudioStreamItem(item);
  const rating = item.rating ?? 0;
  const listens = item.listenCount ?? 0;
  const isDropTarget = reorderPosition !== null;
  const isVideoOffline = !isAudioStream && !isOnline;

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
    !onContextMenu || isDraggingStreams,
  );

  return (
    <article
      data-vault-reorder-id={item.id}
      data-vault-reorder-axis={singleCol ? 'y' : 'x'}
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
        isDraggingStreams ? '' : 'transition-colors duration-150'
      } ${isBeingDragged ? 'opacity-45' : isVideoOffline ? 'opacity-80' : ''} ${
        isSelected ? 'ring-2 ring-[var(--accent)]' : ''
      } ${
        isDropTarget
          ? 'ring-1 ring-[var(--accent)]/60'
          : ''
      }`}
      style={{
        containIntrinsicSize: isCompactDensity ? 'auto 220px auto 195px' : 'auto 280px auto 245px',
        backgroundColor: 'var(--bg-surface)',
        borderColor: isDropTarget || isSelected || inGrid
          ? 'var(--accent)'
          : 'var(--border-subtle)',
      }}
    >
      {reorderPosition && (
        <div
          aria-hidden="true"
          className={
            singleCol
              ? `pointer-events-none absolute inset-x-2 h-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
                  reorderPosition === 'before' ? 'top-0.5' : 'bottom-0.5'
                }`
              : `pointer-events-none absolute top-1.5 bottom-1.5 w-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
                  reorderPosition === 'before' ? 'left-0.5' : 'right-0.5'
                }`
          }
        />
      )}

      <div className="rounded-[11px] overflow-hidden flex-1 flex flex-col">
        {/* Thumbnail */}
        <div className="relative aspect-video w-full overflow-hidden group select-none" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
        <button
          type="button"
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          onClick={(e) => {
            if (longPress.consumeLongPress() || shouldSuppressClick()) return;
            if (bulkMode) {
              onToggleSelect(item.id, e.shiftKey);
              return;
            }
            onOpenEdit(item.id);
          }}
          className="relative w-full h-full overflow-hidden text-left block"
        >
          {isAudioStream ? (
            <AudioArtwork
              title={matchedAudioTrack?.title || item.customLabel || item.title}
              artist={matchedAudioTrack?.artist || item.channel || 'Audio Studio'}
              format={matchedAudioTrack?.format || item.audioFormat || 'mp3'}
              coverDataUrl={matchedAudioTrack?.coverDataUrl ?? null}
              paletteIndex={matchedAudioTrack?.coverPaletteIndex ?? 0}
              aspect="video"
              size={isCompactDensity ? 'sm' : 'md'}
              disableAmbientBlur
              className="w-full h-full rounded-none border-0 pointer-events-none"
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
            <div
              className="w-full h-full flex items-center justify-center pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            >
              {isVideoOffline ? (
                <WifiOff className="w-6 h-6" />
              ) : (
                <MonitorPlay className="w-7 h-7" />
              )}
            </div>
          )}
          {(bulkMode || isSelected) && (
            <div
              role="checkbox"
              data-no-stream-drag="true"
              data-no-long-press="true"
              aria-checked={isSelected}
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
            </div>
          )}
          {isAudioStream && !isAudioFileAvailable ? (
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
                  onClick={(e) => {
                    e.stopPropagation();
                    onPullAudio(item);
                  }}
                  disabled={isPullingAudio}
                  className="h-5 px-1.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-55 shrink-0"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  {isPullingAudio ? (
                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                  ) : (
                    <CloudDownload className="w-2.5 h-2.5" />
                  )}
                  <span>Pull</span>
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
                  className="h-5 px-1.5 rounded border text-[10px] font-semibold inline-flex items-center gap-1 hover:bg-white/15 cursor-pointer shrink-0"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.1)',
                    borderColor: 'rgba(255, 255, 255, 0.25)',
                    color: '#ffffff',
                  }}
                >
                  <Link2 className="w-2.5 h-2.5" />
                  <span>Relink</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {!bulkMode && !isSelected && (
                <span
                  className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-black/80 text-white/95 text-[10px] font-mono tabular-nums inline-flex items-center gap-1 pointer-events-none"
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
                      className="px-1.5 py-0.5 rounded-md bg-black/80 text-[10px] font-mono tabular-nums font-semibold inline-flex items-center gap-0.5 shadow-sm"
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
          {(item.resumeSeconds ?? item.startSeconds ?? 0) > 0 && (
            <span
              className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-white font-mono text-[10px] pointer-events-none"
            >
              {formatMediaTimestamp(item.resumeSeconds ?? item.startSeconds ?? 0)}
            </span>
          )}
        </button>

        {/* Bottom-right compact horizontal Stack / Stacked overlay box */}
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
        </div>

        {/* Body */}
        <div
          className={
            isCompactDensity
              ? 'p-2.5 flex-1 flex flex-col gap-1'
              : 'p-3 flex-1 flex flex-col gap-1.5'
          }
        >
          <div className="flex items-start justify-between gap-1.5">
            <div className="flex items-start gap-1.5 min-w-0 flex-1">
              <div
                data-stream-drag-handle="true"
                aria-label="Drag to reorder"
                title="Drag to reorder"
                className="lg:hidden touch-none select-none w-5 h-6 -ml-1 -mt-0.5 flex items-center justify-center rounded-md text-[var(--text-muted)] cursor-grab active:cursor-grabbing shrink-0"
              >
                <GripVertical className="w-3.5 h-3.5" />
              </div>
              <InlineStreamTitle
                item={item}
                bulkMode={bulkMode}
                shouldSuppressClick={shouldSuppressClick}
                onToggleSelect={onToggleSelect}
                onUpdateStream={onUpdateStream}
                singleLine={!wrapTitle}
                className={
                  isCompactDensity
                    ? `text-xs font-medium leading-snug ${wrapTitle ? 'whitespace-normal break-words' : ''}`
                    : `text-sm font-medium leading-snug ${wrapTitle ? 'whitespace-normal break-words' : ''}`
                }
              />
            </div>
          </div>

          <div
            className="text-[11px] leading-relaxed flex items-center gap-1 min-w-0 overflow-hidden"
            style={{ color: 'var(--text-muted)' }}
          >
            <button
              type="button"
              data-no-stream-drag="true"
              data-no-long-press="true"
              onClick={(e) => {
                if (shouldSuppressClick()) return;
                e.stopPropagation();
                onOpenInlinePopover(item.id, 'channel', e.currentTarget);
              }}
              className="truncate hover:text-[var(--text-primary)] hover:underline cursor-pointer max-w-[40%]"
              title="Edit channel"
            >
              {item.channel || 'Set channel'}
            </button>
            <span aria-hidden="true" className="shrink-0">·</span>
            <button
              type="button"
              data-no-stream-drag="true"
              data-no-long-press="true"
              onClick={(e) => {
                if (shouldSuppressClick()) return;
                e.stopPropagation();
                onOpenInlinePopover(item.id, 'topic', e.currentTarget);
              }}
              className="truncate hover:text-[var(--text-primary)] hover:underline cursor-pointer max-w-[36%]"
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
                  data-no-long-press="true"
                  onClick={(e) => {
                    if (shouldSuppressClick()) return;
                    e.stopPropagation();
                    onOpenInlinePopover(item.id, 'tags', e.currentTarget);
                  }}
                  className="truncate hover:text-[var(--text-primary)] hover:underline cursor-pointer min-w-0"
                  title="Edit tags"
                >
                  {item.tags
                    .slice(0, isCompactDensity ? 2 : 3)
                    .map((t) => `#${t}`)
                    .join(' ')}
                </button>
              </>
            )}
          </div>

          {!isCompactDensity && previewText && (
            <p
              className="text-[11px] leading-relaxed line-clamp-2"
              style={{ color: 'var(--text-secondary)' }}
            >
              {previewText}
            </p>
          )}
        </div>
      </div>
    </article>
  );
});

interface VaultMobileRowProps {
  item: StreamItem;
  inGrid: boolean;
  isSelected: boolean;
  isBeingDragged: boolean;
  reorderPosition: 'before' | 'after' | null;
  isBrokenThumb: boolean;
  wrapTitle?: boolean;
  bulkMode: boolean;
  isDraggingStreams: boolean;
  itemFolderNames: string;
  onPointerDown: (streamId: string, e: React.PointerEvent) => void;
  shouldSuppressClick: () => boolean;
  onToggleSelect: (streamId: string, shiftKey?: boolean) => void;
  onOpenEdit: (streamId: string) => void;
  onUpdateStream: (streamId: string, patch: Partial<StreamItem>) => void;
  onOpenInlinePopover: (
    streamId: string,
    field: InlineEditField,
    anchorEl: HTMLElement,
  ) => void;
  onBrokenThumb: (streamId: string) => void;
  onToggleInGrid: (streamId: string) => void;
  onStackStream: (streamId: string) => void;
  inVaultPlayer?: boolean;
  onPlayInVault?: (streamId: string) => void;
  onContextMenu?: (streamId: string, e: React.MouseEvent) => void;
  matchedAudioTrack?: AudioTrackRecord | null;
  isAudioFileAvailable?: boolean;
  canPullCloudAudio?: boolean;
  isPullingAudio?: boolean;
  isOnline?: boolean;
  onPullAudio?: (stream: StreamItem) => void;
  onRelinkAudio?: (stream: StreamItem) => void;
}

const VaultMobileCompactRow = React.memo<VaultMobileRowProps>(({
  item,
  inGrid,
  isSelected,
  isBeingDragged,
  reorderPosition,
  isBrokenThumb,
  wrapTitle = false,
  bulkMode,
  isDraggingStreams,
  itemFolderNames,
  onPointerDown,
  shouldSuppressClick,
  onToggleSelect,
  onOpenEdit,
  onUpdateStream,
  onOpenInlinePopover,
  onBrokenThumb,
  onToggleInGrid,
  onStackStream,
  inVaultPlayer = false,
  onPlayInVault,
  onContextMenu,
  matchedAudioTrack = null,
  isAudioFileAvailable = true,
  canPullCloudAudio = false,
  isPullingAudio = false,
  isOnline = true,
  onPullAudio,
  onRelinkAudio,
}) => {
  const isAudioStream = isAudioStreamItem(item);
  const isVideoOffline = !isAudioStream && !isOnline;
  const rating = item.rating ?? 0;
  const folderCount = item.folderIds?.length ?? 0;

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
    !onContextMenu || isDraggingStreams,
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
      className={`relative px-3 py-2.5 flex items-center gap-2.5 [content-visibility:auto] ${
        isDraggingStreams ? '' : 'transition-colors'
      } ${isBeingDragged ? 'opacity-45' : isVideoOffline ? 'opacity-80' : ''}`}
      style={{
        containIntrinsicSize: 'auto 58px',
        backgroundColor: isSelected ? 'var(--accent-soft)' : undefined,
        boxShadow: reorderPosition
          ? reorderPosition === 'before'
            ? 'inset 0 2.5px 0 var(--accent)'
            : 'inset 0 -2.5px 0 var(--accent)'
          : undefined,
      }}
    >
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
        aria-label="Drag to reorder"
        className="w-6 h-8 -ml-1 flex items-center justify-center text-[var(--text-muted)] shrink-0 touch-none select-none cursor-grab active:cursor-grabbing"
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
            return;
          }
          onOpenEdit(item.id);
        }}
        className="relative w-14 h-9 rounded-md overflow-hidden shrink-0 border select-none"
        style={{
          backgroundColor: 'var(--bg-surface-subtle)',
          borderColor: inGrid ? 'var(--accent)' : 'var(--border-subtle)',
        }}
      >
        {isAudioStream ? (
          <AudioArtwork
            title={matchedAudioTrack?.title || item.customLabel || item.title}
            artist={matchedAudioTrack?.artist || item.channel || 'Audio Studio'}
            format={matchedAudioTrack?.format || item.audioFormat || 'mp3'}
            coverDataUrl={matchedAudioTrack?.coverDataUrl ?? null}
            paletteIndex={matchedAudioTrack?.coverPaletteIndex ?? 0}
            aspect="video"
            size="sm"
            disableAmbientBlur
            className="w-full h-full rounded-none border-0 pointer-events-none"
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
          <div className="w-full h-full flex items-center justify-center pointer-events-none">
            {isVideoOffline ? (
              <WifiOff className="w-3 h-3" style={{ color: 'var(--text-muted)' }} />
            ) : (
              <MonitorPlay className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
            )}
          </div>
        )}
        {isVideoOffline && (
          <span
            title="Offline — reconnect to stream"
            aria-label="Offline"
            className="absolute top-0.5 right-0.5 w-4 h-4 rounded bg-black/75 text-amber-300 flex items-center justify-center pointer-events-none"
          >
            <WifiOff className="w-2.5 h-2.5" />
          </span>
        )}
      </button>

      <div className="min-w-0 flex-1 text-left">
        <div className="flex items-center gap-1 min-w-0">
          {item.favorite && (
            <Star
              className="w-3 h-3 fill-current shrink-0"
              style={{ color: 'var(--warning)' }}
            />
          )}
          <div className="min-w-0 flex-1">
            <InlineStreamTitle
              item={item}
              bulkMode={bulkMode}
              shouldSuppressClick={shouldSuppressClick}
              onToggleSelect={onToggleSelect}
              onUpdateStream={onUpdateStream}
              singleLine={!wrapTitle}
              className={`text-xs font-semibold ${wrapTitle ? 'whitespace-normal break-words leading-snug' : ''}`}
            />
          </div>
        </div>
        <div
          className="text-[11px] flex items-center gap-1 min-w-0 overflow-hidden"
          style={{ color: 'var(--text-muted)' }}
        >
          <button
            type="button"
            data-no-stream-drag="true"
            onClick={(e) => {
              if (shouldSuppressClick()) return;
              e.stopPropagation();
              onOpenInlinePopover(item.id, 'channel', e.currentTarget);
            }}
            className="truncate hover:text-[var(--text-primary)] hover:underline cursor-pointer max-w-[36%]"
            title="Edit channel"
          >
            {item.channel || 'Channel'}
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
            className="truncate hover:text-[var(--text-primary)] hover:underline cursor-pointer max-w-[30%]"
            title="Edit topic"
          >
            {item.category || 'Topic'}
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
                className="truncate hover:text-[var(--text-primary)] hover:underline cursor-pointer shrink-0 max-w-[28%]"
                title="Edit tags"
              >
                {`#${item.tags[0]}${item.tags.length > 1 ? `+${item.tags.length - 1}` : ''}`}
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
            className="inline-flex items-center gap-0.5 shrink-0 hover:text-[var(--text-primary)] cursor-pointer"
            title={itemFolderNames ? `Folders: ${itemFolderNames}` : 'Edit folders'}
            aria-label="Edit folders"
          >
            <Folder className="w-2.5 h-2.5" />
            {folderCount > 0 && <span className="font-mono">{folderCount}</span>}
          </button>
          {rating > 0 && (
            <span className="shrink-0 font-mono" style={{ color: 'var(--warning)' }}>
              · {rating}★
            </span>
          )}
        </div>
        {isAudioStream && !isAudioFileAvailable && (
          <div
            className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]"
            style={{ color: 'var(--warning)' }}
          >
            <span className="inline-flex items-center gap-1 font-semibold">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>Missing audio</span>
            </span>
            {canPullCloudAudio && onPullAudio && (
              <button
                type="button"
                data-no-stream-drag="true"
                onClick={() => onPullAudio(item)}
                disabled={isPullingAudio}
                className="h-6 px-2 rounded text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-55"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                {isPullingAudio ? (
                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                ) : (
                  <CloudDownload className="w-2.5 h-2.5" />
                )}
                <span>Pull</span>
              </button>
            )}
            {onRelinkAudio && (
              <button
                type="button"
                data-no-stream-drag="true"
                onClick={() => onRelinkAudio(item)}
                className="h-6 px-2 rounded border text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <Link2 className="w-2.5 h-2.5" />
                <span>Relink</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="inline-flex items-center gap-1 shrink-0">
        {onPlayInVault && (
          <button
            type="button"
            data-no-stream-drag="true"
            onClick={() => onPlayInVault(item.id)}
            className={`h-7 px-2 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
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
          className="h-7 px-2 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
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

interface VaultDesktopTableRowProps {
  item: StreamItem;
  inGrid: boolean;
  isSelected: boolean;
  isBeingDragged: boolean;
  reorderPosition: 'before' | 'after' | null;
  isBrokenThumb: boolean;
  wrapTitle?: boolean;
  bulkMode: boolean;
  isDraggingStreams: boolean;
  itemFolderNames: string;
  previewText: string;
  onPointerDown: (streamId: string, e: React.PointerEvent) => void;
  shouldSuppressClick: () => boolean;
  onToggleSelect: (streamId: string, shiftKey?: boolean) => void;
  onOpenEdit: (streamId: string) => void;
  onUpdateStream: (streamId: string, patch: Partial<StreamItem>) => void;
  onOpenInlinePopover: (
    streamId: string,
    field: InlineEditField,
    anchorEl: HTMLElement,
  ) => void;
  onBrokenThumb: (streamId: string) => void;
  onSelectChannel: (channelName: string) => void;
  onSetRating: (streamId: string, rating: number) => void;
  onIncrementListen: (streamId: string) => void;
  onToggleInGrid: (streamId: string) => void;
  onStackStream: (streamId: string) => void;
  onDeleteStream: (streamId: string) => void;
  inVaultPlayer?: boolean;
  onPlayInVault?: (streamId: string) => void;
  onContextMenu?: (streamId: string, e: React.MouseEvent) => void;
  matchedAudioTrack?: AudioTrackRecord | null;
  isAudioFileAvailable?: boolean;
  canPullCloudAudio?: boolean;
  isPullingAudio?: boolean;
  isOnline?: boolean;
  onPullAudio?: (stream: StreamItem) => void;
  onRelinkAudio?: (stream: StreamItem) => void;
}

const VaultDesktopTableRow = React.memo<VaultDesktopTableRowProps>(({
  item,
  inGrid,
  isSelected,
  isBeingDragged,
  reorderPosition,
  isBrokenThumb,
  wrapTitle = false,
  bulkMode,
  isDraggingStreams,
  itemFolderNames,
  previewText,
  onPointerDown,
  shouldSuppressClick,
  onToggleSelect,
  onOpenEdit,
  onUpdateStream,
  onOpenInlinePopover,
  onBrokenThumb,
  onSelectChannel,
  onSetRating,
  onIncrementListen,
  onToggleInGrid,
  onStackStream,
  inVaultPlayer = false,
  onPlayInVault,
  onContextMenu,
  matchedAudioTrack = null,
  isAudioFileAvailable = true,
  canPullCloudAudio = false,
  isPullingAudio = false,
  isOnline = true,
  onPullAudio,
  onRelinkAudio,
}) => {
  const isAudioStream = isAudioStreamItem(item);
  const isVideoOffline = !isAudioStream && !isOnline;
  const rating = item.rating ?? 0;
  const listens = item.listenCount ?? 0;
  const rowDropShadow = reorderPosition
    ? reorderPosition === 'before'
      ? 'inset 0 2.5px 0 var(--accent)'
      : 'inset 0 -2.5px 0 var(--accent)'
    : undefined;

  return (
    <tr
      data-vault-reorder-id={item.id}
      data-vault-reorder-axis="y"
      onPointerDown={(e) => onPointerDown(item.id, e)}
      onContextMenu={
        onContextMenu
          ? (e) => {
              e.preventDefault();
              e.stopPropagation();
              onContextMenu(item.id, e);
            }
          : undefined
      }
      className={`${
        isDraggingStreams ? '' : 'transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02]'
      } ${isBeingDragged ? 'opacity-45' : isVideoOffline ? 'opacity-80' : ''}`}
      style={{
        borderColor: 'var(--border-subtle)',
        backgroundColor: isSelected ? 'var(--accent-soft)' : undefined,
      }}
    >
      <td className="py-2 pl-3.5 pr-3 max-w-[300px]" style={{ boxShadow: rowDropShadow }}>
        <div className="flex items-center gap-2 min-w-0">
          {(bulkMode || isSelected) && (
            <button
              type="button"
              data-no-stream-drag="true"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelect(item.id, e.shiftKey);
              }}
              className="w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer shadow-sm"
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
            aria-label="Drag to reorder"
            title="Drag to reorder"
            className="lg:hidden touch-none select-none w-6 h-6 -ml-1 flex items-center justify-center rounded-md text-[var(--text-muted)] cursor-grab active:cursor-grabbing shrink-0"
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
                return;
              }
              onOpenEdit(item.id);
            }}
            className="relative w-14 h-8 rounded overflow-hidden shrink-0 border select-none"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {isAudioStream ? (
              <AudioArtwork
                title={matchedAudioTrack?.title || item.customLabel || item.title}
                artist={matchedAudioTrack?.artist || item.channel || 'Audio Studio'}
                format={matchedAudioTrack?.format || item.audioFormat || 'mp3'}
                coverDataUrl={matchedAudioTrack?.coverDataUrl ?? null}
                paletteIndex={matchedAudioTrack?.coverPaletteIndex ?? 0}
                aspect="video"
                size="sm"
                disableAmbientBlur
                className="w-full h-full rounded-none border-0 pointer-events-none"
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
              <div className="w-full h-full flex items-center justify-center pointer-events-none">
                {isVideoOffline ? (
                  <WifiOff className="w-3 h-3" style={{ color: 'var(--text-muted)' }} />
                ) : (
                  <MonitorPlay className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                )}
              </div>
            )}
            {isVideoOffline && (
              <span
                title="Offline — reconnect to stream"
                aria-label="Offline"
                className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded bg-black/75 text-amber-300 flex items-center justify-center pointer-events-none"
              >
                <WifiOff className="w-2.5 h-2.5" />
              </span>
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
              className={`text-xs font-semibold ${wrapTitle ? 'whitespace-normal break-words leading-snug' : ''}`}
            />
            {isAudioStream && !isAudioFileAvailable ? (
              <div
                className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]"
                style={{ color: 'var(--warning)' }}
              >
                <span className="inline-flex items-center gap-1 font-semibold">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>Missing file</span>
                </span>
                {canPullCloudAudio && onPullAudio && (
                  <button
                    type="button"
                    data-no-stream-drag="true"
                    onClick={() => onPullAudio(item)}
                    disabled={isPullingAudio}
                    className="h-5 px-1.5 rounded text-[10px] font-semibold inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-55"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                    }}
                  >
                    {isPullingAudio ? (
                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                    ) : (
                      <CloudDownload className="w-2.5 h-2.5" />
                    )}
                    <span>Pull</span>
                  </button>
                )}
                {onRelinkAudio && (
                  <button
                    type="button"
                    data-no-stream-drag="true"
                    onClick={() => onRelinkAudio(item)}
                    className="h-5 px-1.5 rounded border text-[10px] font-medium inline-flex items-center gap-0.5 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Link2 className="w-2.5 h-2.5" />
                    <span>Relink</span>
                  </button>
                )}
              </div>
            ) : previewText ? (
              <div
                className="text-[11px] truncate max-w-[240px]"
                style={{ color: 'var(--text-muted)' }}
              >
                {previewText}
              </div>
            ) : null}
          </div>
        </div>
      </td>

      <td className="py-2 px-3 text-xs whitespace-nowrap" style={{ boxShadow: rowDropShadow }}>
        <div className="inline-flex items-center gap-1 max-w-[165px]">
          <button
            type="button"
            data-no-stream-drag="true"
            onClick={(e) => {
              if (shouldSuppressClick()) return;
              e.stopPropagation();
              onOpenInlinePopover(item.id, 'channel', e.currentTarget);
            }}
            className="hover:underline truncate text-left cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
            title="Edit channel"
          >
            {item.channel || 'Set channel'}
          </button>
          <button
            type="button"
            data-no-stream-drag="true"
            onClick={(e) => {
              e.stopPropagation();
              onSelectChannel(item.channel.trim() || 'Unknown Channel');
            }}
            className="h-5 w-5 rounded inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] shrink-0 opacity-65 hover:opacity-100 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            title={`Filter by ${item.channel.trim() || 'Unknown Channel'}`}
            aria-label={`Filter by ${item.channel.trim() || 'Unknown Channel'}`}
          >
            <ListFilter className="w-3 h-3" />
          </button>
        </div>
      </td>

      <td className="py-2 px-3 text-xs max-w-[220px]" style={{ boxShadow: rowDropShadow }}>
        <div className="flex items-center gap-1 truncate" style={{ color: 'var(--text-secondary)' }}>
          <button
            type="button"
            data-no-stream-drag="true"
            onClick={(e) => {
              if (shouldSuppressClick()) return;
              e.stopPropagation();
              onOpenInlinePopover(item.id, 'topic', e.currentTarget);
            }}
            className="truncate hover:underline cursor-pointer"
            title="Edit topic"
          >
            {item.category || 'Set topic'}
          </button>
          {item.tags.length > 0 && (
            <>
              <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>·</span>
              <button
                type="button"
                data-no-stream-drag="true"
                onClick={(e) => {
                  if (shouldSuppressClick()) return;
                  e.stopPropagation();
                  onOpenInlinePopover(item.id, 'tags', e.currentTarget);
                }}
                className="truncate hover:underline cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                title="Edit tags"
              >
                {item.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}
              </button>
            </>
          )}
        </div>
      </td>

      <td
        className="py-2 px-3 text-xs hidden xl:table-cell max-w-[170px]"
        style={{ boxShadow: rowDropShadow }}
      >
        <button
          type="button"
          data-no-stream-drag="true"
          onClick={(e) => {
            if (shouldSuppressClick()) return;
            e.stopPropagation();
            onOpenInlinePopover(item.id, 'folders', e.currentTarget);
          }}
          className="truncate block max-w-full text-left hover:underline cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
          title="Edit folders"
        >
          {itemFolderNames || '+ folder'}
        </button>
      </td>

      <td className="py-2 px-3 whitespace-nowrap" style={{ boxShadow: rowDropShadow }}>
        <div className="inline-flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              data-no-stream-drag="true"
              onClick={() => onSetRating(item.id, rating === star ? 0 : star)}
              style={{
                color: star <= rating ? 'var(--warning)' : 'var(--border-strong)',
              }}
              aria-label={`Rate ${star}`}
            >
              <Star className={`w-3 h-3 ${star <= rating ? 'fill-current' : ''}`} />
            </button>
          ))}
        </div>
      </td>

      <td
        className="py-2 px-3 text-right whitespace-nowrap"
        style={{ boxShadow: rowDropShadow }}
      >
        <button
          type="button"
          data-no-stream-drag="true"
          onClick={() => onIncrementListen(item.id)}
          className="text-xs font-mono tabular-nums inline-flex items-center gap-1 hover:opacity-80"
          style={{ color: 'var(--text-secondary)' }}
          title="Log +1 listen"
        >
          <span>{listens}</span>
          <Plus className="w-3 h-3 opacity-60" />
        </button>
      </td>

      <td
        className="py-2 pl-3 pr-3.5 text-right whitespace-nowrap"
        style={{ boxShadow: rowDropShadow }}
      >
        <div className="inline-flex items-center gap-1">
          {onPlayInVault && (
            <button
              type="button"
              data-no-stream-drag="true"
              onClick={() => onPlayInVault(item.id)}
              className={`h-7 px-2 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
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
            onClick={() => (inGrid ? onToggleInGrid(item.id) : onStackStream(item.id))}
            className="h-7 px-2.5 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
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
      </td>
    </tr>
  );
});

export const StreamVaultView: React.FC<StreamVaultViewProps> = ({
  isActiveView = true,
  jumpFolderRequest = null,
  streams,
  folders,
  activeStreams,
  activeIdSet,
  isAllPaused,
  allActiveMuted,
  onTogglePauseAll,
  onToggleViewMute,
  onClearStack,
  onAddStream,
  onUpdateStream,
  onDeleteStream,
  onToggleStreamInGrid,
  onStackStream,
  onLoadStreamsToGrid,
  onReorderStreams,
  onIncrementListen,
  onAddFolder,
  onRenameFolder,
  onUpdateFolder,
  onReorderFolders,
  onDeleteFolder,
  topicIcons = {},
  topicOrder = [],
  savedTopics = [],
  savedTags = [],
  onSetTopicIcon,
  onCreateTopic,
  onRenameTopic,
  onDeleteTopic,
  onCreateTag,
  onRenameTag,
  onDeleteTag,
  onReorderTopics,
  onResetTopicOrder,
  channelConfigs = {},
  onUpdateChannelMeta,
  onReorderChannels,
  onRenameOrMergeChannels,
  onBatchUpdateChannels,
  onDeleteChannels,
  onSavePlayedAsPlaylist,
  audioTracks = [],
  audioTrackById,
  availableAudioTrackIds,
  canPullCloudAudio = false,
  downloadingAudioIds,
  onPullAudioStream,
  onRelinkAudioStream,
  onOpenAudioPicker,
  onNotify,
}) => {
  const [scope, setScope] = useState<VaultScope>({ kind: 'all' });
  useEffect(() => {
    if (!jumpFolderRequest) return;
    setScope({ kind: 'folder', folderId: jumpFolderRequest.folderId });
  }, [jumpFolderRequest]);
  const [vaultPlayedSlots, setVaultPlayedSlots] = useState<StackSlot[]>(loadVaultPlayedSlots);
  const [autoPlaySlotIds, setAutoPlaySlotIds] = useState<Set<string>>(() => new Set());
  const [vaultCardContextMenu, setVaultCardContextMenu] = useState<{
    streamId: string;
    x: number;
    y: number;
  } | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<VaultViewMode>('grid');
  const [cardDensity, setCardDensity] = useState<VaultCardDensity>(() => {
    try {
      const saved = localStorage.getItem(VAULT_DENSITY_PREFS_KEY);
      if (saved === 'compact' || saved === 'standard') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'standard';
  });
  const [wrapTitle, setWrapTitle] = useState<boolean>(() => {
    try {
      return localStorage.getItem(VAULT_WRAP_TITLE_PREFS_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [groupBy, setGroupBy] = useState<VaultGroupByMode>('none');
  const [minRating, setMinRating] = useState<VaultMinRatingFilter>(0);
  const [gridStatusFilter, setGridStatusFilter] = useState<VaultGridStatusFilter>('all');
  const [untaggedOnly, setUntaggedOnly] = useState(false);
  const [pinnedOnlyChannels, setPinnedOnlyChannels] = useState(false);
  const [collapseUnpinnedChannels, setCollapseUnpinnedChannels] = useState(false);
  const [channelsViewMode, setChannelsViewMode] = useState<ChannelsViewMode>(
    () => loadChannelsPrefs().viewMode,
  );
  const [channelSortBy, setChannelSortBy] = useState<ChannelsSortMode>(
    () => loadChannelsPrefs().sortBy,
  );
  const [sortBy, setSortBy] = useState<VaultSortMode>(() => {
    try {
      const saved = localStorage.getItem(VAULT_SORT_PREFS_KEY);
      if (
        saved === 'custom' ||
        saved === 'recent' ||
        saved === 'listens' ||
        saved === 'rating' ||
        saved === 'title' ||
        saved === 'channel'
      ) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'recent';
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const [mobileControlsSection, setMobileControlsSection] = useState<'display' | 'filters'>('display');
  const [mobileScopeActionsOpen, setMobileScopeActionsOpen] = useState(false);
  const [openToolbarPopover, setOpenToolbarPopover] = useState<
    'display' | 'filters' | 'load' | 'add' | 'scope' | null
  >(null);
  const toolbarPopoverRef = useRef<HTMLDivElement | null>(null);
  const [confirmClearStackDesktop, setConfirmClearStackDesktop] = useState(false);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const isOnline = useOnlineStatus();
  useEffect(() => {
    if (isOnline) {
      setBrokenThumbs({});
    }
  }, [isOnline]);
  const [inlinePopover, setInlinePopover] = useState<ActiveInlinePopoverState | null>(null);

  const handleOpenInlinePopover = useCallback(
    (streamId: string, field: InlineEditField, anchorEl: HTMLElement) => {
      const rect = anchorEl.getBoundingClientRect();
      setInlinePopover((prev) =>
        prev && prev.streamId === streamId && prev.field === field
          ? null
          : {
              streamId,
              field,
              anchorRect: {
                top: rect.top,
                bottom: rect.bottom,
                left: rect.left,
                right: rect.right,
                width: rect.width,
                height: rect.height,
              },
            },
      );
    },
    [],
  );

  // Bulk edit state (streams & channels)
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedStreamIds, setSelectedStreamIds] = useState<Set<string>>(new Set());
  const [bulkModalType, setBulkModalType] = useState<BulkModalType>(null);
  const [channelBulkMode, setChannelBulkMode] = useState(false);
  const [selectedChannelNames, setSelectedChannelNames] = useState<Set<string>>(new Set());

  // Channel management modals & inline single-channel rename state
  const [channelSettingsTarget, setChannelSettingsTarget] = useState<string | null>(null);
  const [pendingChannelMerge, setPendingChannelMerge] =
    useState<PendingChannelMerge | null>(null);
  const [channelBatchTargets, setChannelBatchTargets] = useState<string[] | null>(null);
  const [channelDeleteTargets, setChannelDeleteTargets] = useState<
    { name: string; count: number }[] | null
  >(null);
  const [renamingSingleChannel, setRenamingSingleChannel] = useState(false);
  const [singleChannelRenameDraft, setSingleChannelRenameDraft] = useState('');

  // Folder canvas inline subfolder + add streams state
  const [creatingSubfolder, setCreatingSubfolder] = useState(false);
  const [subfolderDraft, setSubfolderDraft] = useState('');
  const [addingStreamsToFolderId, setAddingStreamsToFolderId] = useState<string | null>(null);

  // Topic canvas inline rename & icon picker state
  const [renamingTopic, setRenamingTopic] = useState(false);
  const [topicRenameDraft, setTopicRenameDraft] = useState('');
  const [topicIconModalTarget, setTopicIconModalTarget] = useState<string | null>(null);

  // Phase 2: Cleanup helper modal, Link Health, Rules & Split Mode drop-to-new-channel modal
  const [cleanupModalOpen, setCleanupModalOpen] = useState(false);
  const [cleanupInitialTab, setCleanupInitialTab] = useState<CleanupTab>('duplicates');
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [pendingNewChannelDropIds, setPendingNewChannelDropIds] = useState<string[] | null>(null);
  const [newChannelDropDraft, setNewChannelDropDraft] = useState('');
  const lastSelectedStreamIdRef = useRef<string | null>(null);

  const toggleSelectStream = useCallback((streamId: string, shiftKey?: boolean) => {
    setSelectedStreamIds((prev) => {
      const next = new Set(prev);
      if (shiftKey && lastSelectedStreamIdRef.current && lastSelectedStreamIdRef.current !== streamId) {
        const anchorId = lastSelectedStreamIdRef.current;
        const orderIds = visibleStreamsRef.current.map((s) => s.id);
        const aIdx = orderIds.indexOf(anchorId);
        const bIdx = orderIds.indexOf(streamId);
        if (aIdx !== -1 && bIdx !== -1) {
          const [start, end] = aIdx < bIdx ? [aIdx, bIdx] : [bIdx, aIdx];
          for (let i = start; i <= end; i++) {
            next.add(orderIds[i]);
          }
          lastSelectedStreamIdRef.current = streamId;
          return next;
        }
      }
      if (next.has(streamId)) next.delete(streamId);
      else next.add(streamId);
      lastSelectedStreamIdRef.current = streamId;
      return next;
    });
  }, []);

  const toggleSelectChannel = useCallback((channelName: string) => {
    setSelectedChannelNames((prev) => {
      const next = new Set(prev);
      if (next.has(channelName)) next.delete(channelName);
      else next.add(channelName);
      return next;
    });
  }, []);

  // Drag-and-drop scroll containers & folder drop modals
  const gridRef = useRef<HTMLDivElement | null>(null);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const splitListScrollRef = useRef<HTMLDivElement | null>(null);
  const splitDetailScrollRef = useRef<HTMLDivElement | null>(null);
  const sidebarScrollRef = useRef<HTMLDivElement | null>(null);
  const dockScrollRef = useRef<HTMLDivElement | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(STREAM_BATCH_SIZE);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true,
  );
  const [isSingleGridCol, setIsSingleGridCol] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  const [pendingFolderDrop, setPendingFolderDrop] =
    useState<PendingStreamFolderDrop | null>(null);
  const [folderPickerStreamIds, setFolderPickerStreamIds] =
    useState<string[] | null>(null);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsDesktopViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (viewMode === 'table') {
      setIsSingleGridCol(true);
      return;
    }
    const updateCols = () => {
      const grid = gridRef.current;
      if (grid) {
        const cols = getComputedStyle(grid)
          .gridTemplateColumns.split(' ')
          .filter(Boolean).length;
        if (cols > 0) {
          setIsSingleGridCol(cols === 1);
          return;
        }
      }
      setIsSingleGridCol(typeof window !== 'undefined' ? window.innerWidth < 640 : false);
    };
    updateCols();
    const gridEl = gridRef.current;
    if (gridEl && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateCols);
      ro.observe(gridEl);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateCols);
    return () => window.removeEventListener('resize', updateCols);
  }, [viewMode, cardDensity, scope.kind]);

  useEffect(() => {
    setRenamingSingleChannel(false);
    setSingleChannelRenameDraft('');
    setRenamingTopic(false);
    setTopicRenameDraft('');
    setCreatingSubfolder(false);
    setSubfolderDraft('');
    setConfirmClearStackDesktop(false);
    setOpenToolbarPopover(null);
    setVaultCardContextMenu(null);
    if (scope.kind !== 'channels') {
      setChannelBulkMode(false);
      setSelectedChannelNames(new Set());
    }
  }, [scope]);

  useEffect(() => {
    if (!isActiveView) {
      setVaultCardContextMenu(null);
    }
  }, [isActiveView]);

  useEffect(() => {
    if (openToolbarPopover !== 'scope') {
      setConfirmClearStackDesktop(false);
    }
    if (!openToolbarPopover) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        toolbarPopoverRef.current &&
        !toolbarPopoverRef.current.contains(e.target as Node)
      ) {
        setOpenToolbarPopover(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenToolbarPopover(null);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('touchstart', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openToolbarPopover]);

  const hydratingScopePrefsRef = useRef(false);
  const currentScopeKey = getVaultScopeKey(scope);

  useEffect(() => {
    hydratingScopePrefsRef.current = true;
    const saved = loadVaultScopeViewPrefs()[currentScopeKey];
    if (saved) {
      if (saved.viewMode === 'grid' || saved.viewMode === 'table') {
        setViewMode(saved.viewMode);
      }
      if (saved.cardDensity === 'standard' || saved.cardDensity === 'compact') {
        setCardDensity(saved.cardDensity);
      }
      if (typeof saved.wrapTitle === 'boolean') {
        setWrapTitle(saved.wrapTitle);
      }
      if (
        saved.sortBy === 'custom' ||
        saved.sortBy === 'recent' ||
        saved.sortBy === 'listens' ||
        saved.sortBy === 'rating' ||
        saved.sortBy === 'title' ||
        saved.sortBy === 'channel'
      ) {
        setSortBy(saved.sortBy);
      }
      if (saved.groupBy) {
        setGroupBy(saved.groupBy);
      }
    }
    const timer = window.setTimeout(() => {
      hydratingScopePrefsRef.current = false;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [currentScopeKey]);

  useEffect(() => {
    if (hydratingScopePrefsRef.current) return;
    saveVaultScopeViewPref(currentScopeKey, {
      viewMode,
      cardDensity,
      wrapTitle,
      sortBy,
      groupBy,
    });
  }, [currentScopeKey, viewMode, cardDensity, wrapTitle, sortBy, groupBy]);

  useEffect(() => {
    try {
      localStorage.setItem(VAULT_SORT_PREFS_KEY, sortBy);
    } catch {
      // Ignore storage errors
    }
  }, [sortBy]);

  useEffect(() => {
    try {
      localStorage.setItem(VAULT_DENSITY_PREFS_KEY, cardDensity);
    } catch {
      // Ignore storage errors
    }
  }, [cardDensity]);

  useEffect(() => {
    try {
      localStorage.setItem(VAULT_WRAP_TITLE_PREFS_KEY, wrapTitle ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
  }, [wrapTitle]);

  useEffect(() => {
    try {
      localStorage.setItem(
        CHANNELS_PREFS_KEY,
        JSON.stringify({ viewMode: channelsViewMode, sortBy: channelSortBy }),
      );
    } catch {
      // Ignore storage errors
    }
  }, [channelsViewMode, channelSortBy]);

  useEffect(() => {
    const onSynced = () => {
      try {
        const saved = localStorage.getItem(VAULT_SORT_PREFS_KEY);
        if (
          saved === 'custom' ||
          saved === 'recent' ||
          saved === 'listens' ||
          saved === 'rating' ||
          saved === 'title' ||
          saved === 'channel'
        ) {
          setSortBy(saved);
        }
        const chPrefs = loadChannelsPrefs();
        setChannelsViewMode(chPrefs.viewMode);
        setChannelSortBy(chPrefs.sortBy);
      } catch {
        // Ignore
      }
    };
    window.addEventListener(VIEW_PREFERENCE_SYNC_EVENT, onSynced);
    return () => {
      window.removeEventListener(VIEW_PREFERENCE_SYNC_EVENT, onSynced);
    };
  }, []);

  // Editor drawer state
  const [drawerState, setDrawerState] = useState<
    | { open: false }
    | { open: true; mode: 'create'; defaultChannel?: string; defaultTopic?: string }
    | { open: true; mode: 'edit'; streamId: string }
  >({ open: false });

  const folderById = useMemo(() => {
    const map = new Map<string, StreamFolder>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const existingTopics = useMemo(() => {
    const set = new Set<string>();
    for (const t of savedTopics) {
      if (t?.trim()) set.add(t.trim());
    }
    for (const s of streams) {
      if (s.category?.trim()) set.add(s.category.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [streams, savedTopics]);

  const existingTags = useMemo(() => {
    const set = new Set<string>();
    for (const t of savedTags) {
      if (t?.trim()) set.add(t.trim().toLowerCase());
    }
    for (const s of streams) {
      for (const t of s.tags) {
        if (t.trim()) set.add(t.trim().toLowerCase());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [streams, savedTags]);

  const existingChannels = useMemo(() => {
    const set = new Set<string>();
    for (const s of streams) {
      if (s.channel?.trim()) set.add(s.channel.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [streams]);

  const handleToggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  // Resolve current scope header info
  const scopeMeta = useMemo(() => {
    switch (scope.kind) {
      case 'all':
        return {
          breadcrumb: 'Vault / All Saved',
          title: 'All Saved Streams',
          description: 'Browse, organize, and launch subliminals, frequencies, and ambient stacks.',
          canBatchLoad: true,
        };
      case 'in-grid':
        return {
          breadcrumb: 'Vault / Active Stack',
          title: 'Currently In Live Stack',
          description: 'Streams active in your live multi-stream stack right now.',
          canBatchLoad: false,
        };
      case 'favorites':
        return {
          breadcrumb: 'Vault / Favorites',
          title: 'Favorites',
          description: 'Starred subliminals and frequencies ready for quick recall.',
          canBatchLoad: true,
        };
      case 'top-rated':
        return {
          breadcrumb: 'Vault / Top Rated',
          title: 'Top Rated (4–5 Stars)',
          description: 'Your highest-rated streams by personal effectiveness.',
          canBatchLoad: true,
        };
      case 'history':
        return {
          breadcrumb: 'Vault / History',
          title: 'History',
          description: 'Recently played streams, listen counts, and channel/topic insights.',
          canBatchLoad: false,
        };
      case 'folder': {
        const folder = folderById.get(scope.folderId);
        const chain: string[] = [];
        let cursor = folder;
        let safety = 0;
        while (cursor && safety < 8) {
          chain.unshift(cursor.name);
          cursor = cursor.parentId ? folderById.get(cursor.parentId) : undefined;
          safety++;
        }
        return {
          breadcrumb: `Vault / Folders / ${chain.join(' / ') || 'Folder'}`,
          title: folder?.name || 'Folder',
          icon: folder?.icon,
          description: folder?.description || 'Listening stack & folder collection.',
          canBatchLoad: true,
        };
      }
      case 'topic':
        return {
          breadcrumb: `Vault / Topics / ${scope.topic}`,
          title: scope.topic,
          icon: topicIcons[scope.topic.trim().toLowerCase()],
          description: `All saved streams grouped under the ${scope.topic} theme.`,
          canBatchLoad: true,
        };
      case 'channels':
        return {
          breadcrumb: 'Vault / Channels',
          title: 'Channels Overview',
          description: 'Manage, sort, pin, and browse creator channels.',
          canBatchLoad: false,
        };
      case 'channel': {
        const chMeta = channelConfigs[scope.channel];
        return {
          breadcrumb: `Vault / Channels / ${scope.channel}`,
          title: scope.channel,
          icon: chMeta?.icon,
          color: chMeta?.color,
          description: `Saved catalog from creator ${scope.channel}.`,
          canBatchLoad: true,
        };
      }
    }
  }, [scope, folderById, topicIcons, channelConfigs]);

  const customStreamOrderCompare = useCallback((a: StreamItem, b: StreamItem) => {
    const aOrder =
      typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder)
        ? a.sortOrder
        : null;
    const bOrder =
      typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder)
        ? b.sortOrder
        : null;
    if (aOrder !== null && bOrder !== null) {
      if (aOrder !== bOrder) return aOrder - bOrder;
    } else if (aOrder === null && bOrder !== null) {
      return -1;
    } else if (aOrder !== null && bOrder === null) {
      return 1;
    }
    return b.addedAt.localeCompare(a.addedAt) || a.id.localeCompare(b.id);
  }, []);

  const isCustomSort =
    sortBy === 'custom' && !(scope.kind !== 'channels' && groupBy !== 'none');
  const isCustomChannelSort = channelSortBy === 'custom';

  const compareChannelEntries = useCallback(
    (
      a: {
        name: string;
        count: number;
        totalListens: number;
        latestAddedAt: string;
        meta: StreamChannelMeta;
      },
      b: {
        name: string;
        count: number;
        totalListens: number;
        latestAddedAt: string;
        meta: StreamChannelMeta;
      },
    ) => {
      const aPinned = a.meta.pinned ? 1 : 0;
      const bPinned = b.meta.pinned ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;

      switch (channelSortBy) {
        case 'custom': {
          const aOrder =
            typeof a.meta.sortOrder === 'number' && Number.isFinite(a.meta.sortOrder)
              ? a.meta.sortOrder
              : null;
          const bOrder =
            typeof b.meta.sortOrder === 'number' && Number.isFinite(b.meta.sortOrder)
              ? b.meta.sortOrder
              : null;
          if (aOrder !== null && bOrder !== null && aOrder !== bOrder) {
            return aOrder - bOrder;
          }
          if (aOrder !== null && bOrder === null) return -1;
          if (aOrder === null && bOrder !== null) return 1;
          return b.count - a.count || a.name.localeCompare(b.name);
        }
        case 'count-asc':
          return a.count - b.count || a.name.localeCompare(b.name);
        case 'listens':
          return (
            b.totalListens - a.totalListens ||
            b.count - a.count ||
            a.name.localeCompare(b.name)
          );
        case 'recent':
          return (
            b.latestAddedAt.localeCompare(a.latestAddedAt) ||
            a.name.localeCompare(b.name)
          );
        case 'title-asc':
          return a.name.localeCompare(b.name);
        case 'title-desc':
          return b.name.localeCompare(a.name);
        case 'count-desc':
        default:
          return b.count - a.count || a.name.localeCompare(b.name);
      }
    },
    [channelSortBy],
  );

  // Canonical directory of all exact case-sensitive channels (unfiltered) for duplicate/merge & ordering
  const allChannelsDirectory = useMemo(() => {
    const map = new Map<string, StreamItem[]>();
    for (const s of streams) {
      const ch = s.channel.trim() || 'Unknown Channel';
      const list = map.get(ch) || [];
      list.push(s);
      map.set(ch, list);
    }

    const entries = Array.from(map.entries()).map(([name, chStreams]) => {
      let totalListens = 0;
      let latestAddedAt = '';
      for (const s of chStreams) {
        totalListens += s.listenCount ?? 0;
        if (s.addedAt > latestAddedAt) latestAddedAt = s.addedAt;
      }
      return {
        name,
        allStreams: chStreams,
        count: chStreams.length,
        totalListens,
        latestAddedAt,
        meta: channelConfigs[name] ?? {},
      };
    });

    entries.sort(compareChannelEntries);
    return entries;
  }, [streams, channelConfigs, compareChannelEntries]);

  // Channels overview data when scope.kind === 'channels'
  const channelsOverviewData = useMemo<ChannelSummaryEntry[]>(() => {
    if (scope.kind !== 'channels') return [];
    const q = searchQuery.trim().toLowerCase();

    const result: ChannelSummaryEntry[] = [];

    for (const entry of allChannelsDirectory) {
      if (pinnedOnlyChannels && !entry.meta.pinned) continue;
      const channelMatchesQuery = q && entry.name.toLowerCase().includes(q);

      const filtered = entry.allStreams.filter((s) => {
        if (minRating > 0 && (s.rating ?? 0) < minRating) return false;
        if (gridStatusFilter === 'stacked' && !activeIdSet.has(s.id)) return false;
        if (gridStatusFilter === 'unstacked' && activeIdSet.has(s.id)) return false;
        if (untaggedOnly && s.tags.some((t) => t.trim().length > 0)) return false;
        if (selectedTags.length > 0) {
          const streamTags = new Set(s.tags.map((t) => t.trim().toLowerCase()));
          for (const req of selectedTags) {
            if (!streamTags.has(req)) return false;
          }
        }
        if (!q) return true;
        if (channelMatchesQuery) return true;
        const haystack = [
          s.title,
          s.customLabel,
          s.channel,
          s.category,
          stripHtmlToText(s.affirmations || ''),
          stripHtmlToText(s.notes || ''),
          ...s.tags,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });

      if (filtered.length > 0) {
        const sorted = [...filtered].sort((a, b) => {
          switch (sortBy) {
            case 'custom':
              return customStreamOrderCompare(a, b);
            case 'listens':
              return (
                (b.listenCount ?? 0) - (a.listenCount ?? 0) ||
                b.addedAt.localeCompare(a.addedAt)
              );
            case 'rating':
              return (
                (b.rating ?? 0) - (a.rating ?? 0) ||
                (b.listenCount ?? 0) - (a.listenCount ?? 0)
              );
            case 'title':
              return (a.customLabel || a.title).localeCompare(b.customLabel || b.title);
            case 'channel':
              return (a.channel || 'zzz').localeCompare(b.channel || 'zzz');
            case 'recent':
            default:
              return b.addedAt.localeCompare(a.addedAt);
          }
        });

        let totalListens = 0;
        let latestAddedAt = '';
        const favTopIds: string[] = [];
        for (const s of sorted) {
          totalListens += s.listenCount ?? 0;
          if (s.addedAt > latestAddedAt) latestAddedAt = s.addedAt;
          if (s.favorite || (s.rating ?? 0) >= 4) {
            favTopIds.push(s.id);
          }
        }

        result.push({
          name: entry.name,
          streams: sorted,
          totalListens,
          latestAddedAt,
          favTopIds,
          previewThumbnails: sorted
            .slice(0, 4)
            .map((s) => ({ id: s.id, url: s.thumbnailUrl })),
          meta: entry.meta,
        });
      }
    }

    result.sort((a, b) =>
      compareChannelEntries(
        {
          name: a.name,
          count: a.streams.length,
          totalListens: a.totalListens,
          latestAddedAt: a.latestAddedAt,
          meta: a.meta,
        },
        {
          name: b.name,
          count: b.streams.length,
          totalListens: b.totalListens,
          latestAddedAt: b.latestAddedAt,
          meta: b.meta,
        },
      ),
    );
    return result;
  }, [
    scope,
    allChannelsDirectory,
    searchQuery,
    selectedTags,
    minRating,
    gridStatusFilter,
    untaggedOnly,
    pinnedOnlyChannels,
    activeIdSet,
    sortBy,
    customStreamOrderCompare,
    compareChannelEntries,
  ]);

  const vaultStreamById = useMemo(() => {
    const map = new Map<string, StreamItem>();
    for (const s of streams) map.set(s.id, s);
    return map;
  }, [streams]);

  const validVaultPlayedSlots = useMemo(
    () => vaultPlayedSlots.filter((sl) => vaultStreamById.has(sl.streamId)),
    [vaultPlayedSlots, vaultStreamById],
  );

  const validVaultPlayedIds = useMemo(
    () => validVaultPlayedSlots.map((sl) => sl.streamId),
    [validVaultPlayedSlots],
  );

  const vaultPlayedIdSet = useMemo(
    () => new Set(validVaultPlayedIds),
    [validVaultPlayedIds],
  );

  useEffect(() => {
    try {
      localStorage.setItem(VAULT_PLAYED_SLOTS_KEY, JSON.stringify(validVaultPlayedSlots));
      localStorage.setItem(VAULT_PLAYED_IDS_KEY, JSON.stringify(validVaultPlayedIds));
    } catch {
      // Ignore storage errors
    }
  }, [validVaultPlayedSlots, validVaultPlayedIds]);

  const handleUpdateVaultPlayerSlot = useCallback(
    (slotId: string, patch: Partial<StackSlot>) => {
      setVaultPlayedSlots((prev) =>
        prev.map((sl) => (sl.slotId === slotId ? { ...sl, ...patch } : sl)),
      );
    },
    [],
  );

  const handleUpdateAllVaultPlayerSlots = useCallback(
    (updater: (slot: StackSlot) => StackSlot) => {
      setVaultPlayedSlots((prev) => prev.map((sl) => updater(sl)));
    },
    [],
  );

  const handleRemoveVaultPlayerSlot = useCallback((slotId: string) => {
    setVaultPlayedSlots((prev) => prev.filter((sl) => sl.slotId !== slotId));
  }, []);

  const handlePlayInVault = useCallback(
    (streamId: string) => {
      const target = streams.find((s) => s.id === streamId);
      if (!target) return;
      if (vaultPlayedIdSet.has(streamId)) {
        setVaultPlayedSlots((prev) => prev.filter((sl) => sl.streamId !== streamId));
        onNotify(`Stopped “${target.customLabel || target.title}”`);
        return;
      }
      const slotEntry = createVaultPlayedSlot(streamId);
      setAutoPlaySlotIds((prev) => {
        const next = new Set(prev);
        next.add(slotEntry.slotId);
        return next;
      });
      setVaultPlayedSlots((prev) => [
        slotEntry,
        ...prev.filter((sl) => sl.streamId !== streamId),
      ]);
      onNotify(`Playing “${target.customLabel || target.title}”`, 'success');
    },
    [streams, vaultPlayedIdSet, onNotify],
  );

  // Filter + sort visible streams
  const visibleStreams = useMemo(() => {
    if (scope.kind === 'channels') {
      return channelsOverviewData.flatMap((c) => c.streams);
    }

    const q = searchQuery.trim().toLowerCase();
    const folderSubtree =
      scope.kind === 'folder' ? getDescendantFolderIds(scope.folderId, folders) : null;

    const filtered = streams.filter((s) => {
      if (scope.kind === 'in-grid' && !activeIdSet.has(s.id)) return false;
      if (scope.kind === 'favorites' && !s.favorite) return false;
      if (scope.kind === 'top-rated' && (s.rating ?? 0) < 4) return false;
      if (scope.kind === 'folder' && folderSubtree) {
        if (!s.folderIds?.some((fid) => folderSubtree.has(fid))) return false;
      }
      if (scope.kind === 'topic') {
        const cat = s.category.trim() || 'Uncategorized';
        if (cat !== scope.topic) return false;
      }
      if (scope.kind === 'channel') {
        const ch = s.channel.trim() || 'Unknown Channel';
        if (ch !== scope.channel) return false;
      }

      if (minRating > 0 && (s.rating ?? 0) < minRating) return false;
      if (scope.kind !== 'in-grid') {
        if (gridStatusFilter === 'stacked' && !activeIdSet.has(s.id)) return false;
        if (gridStatusFilter === 'unstacked' && activeIdSet.has(s.id)) return false;
      }
      if (untaggedOnly && s.tags.some((t) => t.trim().length > 0)) return false;

      if (selectedTags.length > 0) {
        const streamTags = new Set(s.tags.map((t) => t.trim().toLowerCase()));
        for (const req of selectedTags) {
          if (!streamTags.has(req)) return false;
        }
      }

      if (q) {
        const haystack = [
          s.title,
          s.customLabel,
          s.channel,
          s.category,
          stripHtmlToText(s.affirmations || ''),
          stripHtmlToText(s.notes || ''),
          ...s.tags,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'custom':
          return customStreamOrderCompare(a, b);
        case 'listens':
          return (b.listenCount ?? 0) - (a.listenCount ?? 0) || b.addedAt.localeCompare(a.addedAt);
        case 'rating':
          return (b.rating ?? 0) - (a.rating ?? 0) || (b.listenCount ?? 0) - (a.listenCount ?? 0);
        case 'title':
          return (a.customLabel || a.title).localeCompare(b.customLabel || b.title);
        case 'channel':
          return (a.channel || 'zzz').localeCompare(b.channel || 'zzz');
        case 'recent':
        default:
          return b.addedAt.localeCompare(a.addedAt);
      }
    });
    return sorted;
  }, [
    streams,
    scope,
    folders,
    activeIdSet,
    selectedTags,
    minRating,
    gridStatusFilter,
    untaggedOnly,
    searchQuery,
    sortBy,
    customStreamOrderCompare,
    channelsOverviewData,
  ]);

  const currentFolder = useMemo(
    () => (scope.kind === 'folder' ? folderById.get(scope.folderId) ?? null : null),
    [scope, folderById],
  );

  const childFoldersInScope = useMemo(() => {
    if (scope.kind !== 'folder') return [];
    return folders
      .filter((f) => f.parentId === scope.folderId)
      .sort(compareStreamFolders);
  }, [scope, folders]);

  const folderStreamCountsMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of folders) {
      const subtree = getDescendantFolderIds(f.id, folders);
      let count = 0;
      for (const s of streams) {
        if (s.folderIds?.some((fid) => subtree.has(fid))) count++;
      }
      map.set(f.id, count);
    }
    return map;
  }, [folders, streams]);

  const groupedVisibleStreams = useMemo(() => {
    if (scope.kind === 'channels' || groupBy === 'none') return null;
    const map = new Map<string, StreamItem[]>();
    for (const s of visibleStreams) {
      const key =
        groupBy === 'topic'
          ? s.category.trim() || 'Uncategorized'
          : s.channel.trim() || 'Unknown Channel';
      const list = map.get(key) || [];
      list.push(s);
      map.set(key, list);
    }
    return Array.from(map.entries())
      .map(([name, items]) => ({ name, items }))
      .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name));
  }, [scope.kind, groupBy, visibleStreams]);

  const visibleStreamsRef = useRef<StreamItem[]>(visibleStreams);
  visibleStreamsRef.current = visibleStreams;

  // Cmd/Ctrl+A selects all visible streams (when not typing in a field)
  useEffect(() => {
    if (!isActiveView || scope.kind === 'channels') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'a' || e.altKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (
        drawerState.open ||
        bulkModalType ||
        pendingFolderDrop ||
        folderPickerStreamIds ||
        editingFolderId ||
        addingStreamsToFolderId ||
        topicIconModalTarget ||
        cleanupModalOpen ||
        pendingNewChannelDropIds ||
        channelSettingsTarget ||
        pendingChannelMerge ||
        channelBatchTargets ||
        channelDeleteTargets
      ) {
        return;
      }
      const list = visibleStreamsRef.current;
      if (list.length === 0) return;
      e.preventDefault();
      setBulkMode(true);
      setSelectedStreamIds(new Set(list.map((s) => s.id)));
      onNotify(`Selected all ${list.length} visible streams`, 'neutral');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isActiveView,
    scope.kind,
    drawerState.open,
    bulkModalType,
    pendingFolderDrop,
    folderPickerStreamIds,
    editingFolderId,
    addingStreamsToFolderId,
    topicIconModalTarget,
    cleanupModalOpen,
    pendingNewChannelDropIds,
    channelSettingsTarget,
    pendingChannelMerge,
    channelBatchTargets,
    channelDeleteTargets,
    onNotify,
  ]);

  useEffect(() => {
    setVisibleLimit(STREAM_BATCH_SIZE);
  }, [
    scope,
    searchQuery,
    selectedTags,
    minRating,
    gridStatusFilter,
    untaggedOnly,
    sortBy,
    groupBy,
  ]);

  const renderedStreams = useMemo(
    () => visibleStreams.slice(0, visibleLimit),
    [visibleStreams, visibleLimit],
  );

  const renderedGroupedStreams = useMemo(() => {
    if (!groupedVisibleStreams) return null;
    const out: {
      name: string;
      totalCount: number;
      allItems: StreamItem[];
      items: StreamItem[];
    }[] = [];
    let remaining = visibleLimit;
    for (const group of groupedVisibleStreams) {
      if (remaining <= 0) break;
      const slice = group.items.slice(0, remaining);
      out.push({
        name: group.name,
        totalCount: group.items.length,
        allItems: group.items,
        items: slice,
      });
      remaining -= slice.length;
    }
    return out;
  }, [groupedVisibleStreams, visibleLimit]);

  const hasMoreStreams =
    scope.kind !== 'channels' && visibleStreams.length > visibleLimit;

  const visibleStreamsLengthRef = useRef(visibleStreams.length);
  visibleStreamsLengthRef.current = visibleStreams.length;

  useEffect(() => {
    if (!hasMoreStreams) return;
    const sentinel = loadMoreSentinelRef.current;
    const rootEl = mainScrollRef.current;
    if (!sentinel || !rootEl || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          startTransition(() => {
            setVisibleLimit((prev) => {
              const total = visibleStreamsLengthRef.current;
              return prev >= total ? prev : prev + STREAM_BATCH_SIZE;
            });
          });
        }
      },
      { root: rootEl, rootMargin: '420px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreStreams]);

  const activeSecondaryFilterCount =
    selectedTags.length +
    (minRating > 0 ? 1 : 0) +
    (scope.kind !== 'in-grid' && gridStatusFilter !== 'all' ? 1 : 0) +
    (untaggedOnly ? 1 : 0) +
    (scope.kind === 'channels' && pinnedOnlyChannels ? 1 : 0);

  const resetSecondaryFilters = useCallback(() => {
    setSelectedTags([]);
    setMinRating(0);
    setGridStatusFilter('all');
    setUntaggedOnly(false);
    setPinnedOnlyChannels(false);
  }, []);

  const handleCommitTopicRename = useCallback(
    (fromTopic: string, rawTarget: string) => {
      const target = rawTarget.trim() || 'Uncategorized';
      setRenamingTopic(false);
      if (target === fromTopic) return;
      if (onRenameTopic) {
        const count = onRenameTopic(fromTopic, target);
        setScope({ kind: 'topic', topic: target });
        onNotify(
          `Renamed topic to “${target}” (${count} ${count === 1 ? 'stream' : 'streams'})`,
          'success',
        );
      }
    },
    [onRenameTopic, onNotify],
  );

  const handleCreateSubfolderInline = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (scope.kind !== 'folder') return;
      const trimmed = subfolderDraft.trim();
      if (!trimmed) {
        setCreatingSubfolder(false);
        return;
      }
      const created = onAddFolder(trimmed, scope.folderId);
      setSubfolderDraft('');
      setCreatingSubfolder(false);
      onNotify(`Created subfolder “${created.name}”`, 'success');
    },
    [scope, subfolderDraft, onAddFolder, onNotify],
  );

  const handleAddExistingStreamsToFolder = useCallback(
    (folderId: string, streamIds: string[]) => {
      if (streamIds.length === 0) return;
      const targetSet = new Set(streamIds);
      for (const s of streams) {
        if (!targetSet.has(s.id)) continue;
        const nextFolders = Array.from(new Set([...(s.folderIds ?? []), folderId]));
        onUpdateStream(s.id, { folderIds: nextFolders });
      }
      const folderName = folderById.get(folderId)?.name || 'folder';
      onNotify(
        `Added ${streamIds.length} ${streamIds.length === 1 ? 'stream' : 'streams'} to “${folderName}”`,
        'success',
      );
    },
    [streams, onUpdateStream, folderById, onNotify],
  );

  const handleReorderStreams = useCallback(
    (draggedIds: string[], targetId: string, position: 'before' | 'after') => {
      if (draggedIds.length === 0 || !targetId) return;
      const draggedSet = new Set(draggedIds);
      if (draggedSet.has(targetId)) return;

      const visibleIds = visibleStreams.map((s) => s.id);
      if (!visibleIds.includes(targetId)) return;

      const movingVisibleIds = visibleIds.filter((id) => draggedSet.has(id));
      if (movingVisibleIds.length === 0) return;

      const remainingVisible = visibleIds.filter((id) => !draggedSet.has(id));
      const targetIndex = remainingVisible.indexOf(targetId);
      if (targetIndex === -1) return;

      const insertIndex = position === 'before' ? targetIndex : targetIndex + 1;
      const nextVisibleIds = [
        ...remainingVisible.slice(0, insertIndex),
        ...movingVisibleIds,
        ...remainingVisible.slice(insertIndex),
      ];

      if (nextVisibleIds.every((id, idx) => id === visibleIds[idx])) return;

      const visibleSet = new Set(visibleIds);
      const globalSorted = [...streams].sort(customStreamOrderCompare);
      const byId = new Map(streams.map((s) => [s.id, s]));
      let visibleCursor = 0;
      const reorderedGlobal: StreamItem[] = [];

      for (const st of globalSorted) {
        if (visibleSet.has(st.id)) {
          const nextId = nextVisibleIds[visibleCursor++];
          const nextSt = nextId ? byId.get(nextId) : undefined;
          if (nextSt) reorderedGlobal.push(nextSt);
        } else {
          reorderedGlobal.push(st);
        }
      }
      while (visibleCursor < nextVisibleIds.length) {
        const nextSt = byId.get(nextVisibleIds[visibleCursor++]);
        if (nextSt) reorderedGlobal.push(nextSt);
      }

      const sortOrderById: Record<string, number> = {};
      reorderedGlobal.forEach((s, idx) => {
        sortOrderById[s.id] = idx;
      });
      onReorderStreams(sortOrderById);
      if (sortBy !== 'custom') {
        setSortBy('custom');
      }
    },
    [visibleStreams, streams, customStreamOrderCompare, onReorderStreams, sortBy]
  );

  const handleBrokenThumb = useCallback((streamId: string) => {
    setBrokenThumbs((prev) => (prev[streamId] ? prev : { ...prev, [streamId]: true }));
  }, []);

  const handleOpenEditDrawer = useCallback((streamId: string) => {
    setDrawerState({ open: true, mode: 'edit', streamId });
  }, []);

  const handleToggleFavoriteStream = useCallback(
    (streamId: string, nextFavorite: boolean) => {
      onUpdateStream(streamId, { favorite: nextFavorite });
    },
    [onUpdateStream],
  );

  const handleSetRatingStream = useCallback(
    (streamId: string, rating: number) => {
      onUpdateStream(streamId, { rating });
    },
    [onUpdateStream],
  );

  const handleSelectChannelScope = useCallback((channelName: string) => {
    setScope({ kind: 'channel', channel: channelName });
  }, []);

  const handleDropToFolder = useCallback(
    (streamIds: string[], folderId: string) => {
      const targetFolder = folderById.get(folderId);
      if (!targetFolder || streamIds.length === 0) return;

      const targetSet = new Set(streamIds);
      const targetStreams = streams.filter((s) => targetSet.has(s.id));
      if (targetStreams.length === 0) return;

      const allAlreadyInTarget = targetStreams.every((s) =>
        (s.folderIds ?? []).includes(folderId)
      );
      if (allAlreadyInTarget) {
        setPendingFolderDrop({
          actionMode: 'remove',
          targetFolderId: folderId,
          targetFolderName: targetFolder.name,
          streamIds,
          streamTitles: targetStreams.map((s) => s.customLabel || s.title),
          existingFolderNames: [],
        });
        return;
      }

      const otherFolderIds = new Set<string>();
      for (const s of targetStreams) {
        for (const fid of s.folderIds ?? []) {
          if (fid !== folderId) otherFolderIds.add(fid);
        }
      }

      if (otherFolderIds.size > 0) {
        const existingNames = Array.from(otherFolderIds)
          .map((fid) => folderById.get(fid)?.name)
          .filter((n): n is string => Boolean(n));
        setPendingFolderDrop({
          actionMode: 'add-or-move',
          targetFolderId: folderId,
          targetFolderName: targetFolder.name,
          streamIds,
          streamTitles: targetStreams.map((s) => s.customLabel || s.title),
          existingFolderNames: existingNames,
        });
        return;
      }

      for (const s of targetStreams) {
        onUpdateStream(s.id, { folderIds: [folderId] });
      }
      onNotify(
        targetStreams.length === 1
          ? `Moved “${targetStreams[0].customLabel || targetStreams[0].title}” to ${targetFolder.name}`
          : `Moved ${targetStreams.length} streams to ${targetFolder.name}`,
        'success'
      );
    },
    [folderById, streams, onUpdateStream, onNotify]
  );

  const handleConfirmDropAdd = useCallback(() => {
    if (!pendingFolderDrop) return;
    const { streamIds, targetFolderId, targetFolderName } = pendingFolderDrop;
    const targetSet = new Set(streamIds);
    for (const s of streams) {
      if (!targetSet.has(s.id)) continue;
      const next = Array.from(new Set([...(s.folderIds ?? []), targetFolderId]));
      onUpdateStream(s.id, { folderIds: next });
    }
    setPendingFolderDrop(null);
    onNotify(
      streamIds.length === 1
        ? `Added stream to ${targetFolderName}`
        : `Added ${streamIds.length} streams to ${targetFolderName}`,
      'success'
    );
  }, [pendingFolderDrop, streams, onUpdateStream, onNotify]);

  const handleConfirmDropMove = useCallback(() => {
    if (!pendingFolderDrop) return;
    const { streamIds, targetFolderId, targetFolderName } = pendingFolderDrop;
    for (const id of streamIds) {
      onUpdateStream(id, { folderIds: [targetFolderId] });
    }
    setPendingFolderDrop(null);
    onNotify(
      streamIds.length === 1
        ? `Moved stream to ${targetFolderName}`
        : `Moved ${streamIds.length} streams to ${targetFolderName}`,
      'success'
    );
  }, [pendingFolderDrop, onUpdateStream, onNotify]);

  const handleConfirmDropRemove = useCallback(() => {
    if (!pendingFolderDrop) return;
    const { streamIds, targetFolderId, targetFolderName } = pendingFolderDrop;
    const targetSet = new Set(streamIds);
    for (const s of streams) {
      if (!targetSet.has(s.id)) continue;
      const next = (s.folderIds ?? []).filter((fid) => fid !== targetFolderId);
      onUpdateStream(s.id, { folderIds: next });
    }
    setPendingFolderDrop(null);
    onNotify(
      streamIds.length === 1
        ? `Removed stream from ${targetFolderName}`
        : `Removed ${streamIds.length} streams from ${targetFolderName}`,
      'success'
    );
  }, [pendingFolderDrop, streams, onUpdateStream, onNotify]);

  const handleDropToFavorites = useCallback(
    (streamIds: string[]) => {
      if (streamIds.length === 0) return;
      for (const id of streamIds) {
        onUpdateStream(id, { favorite: true });
      }
      onNotify(
        streamIds.length === 1
          ? 'Added stream to Favorites'
          : `Added ${streamIds.length} streams to Favorites`,
        'success'
      );
    },
    [onUpdateStream, onNotify]
  );

  const handleDropToTopic = useCallback(
    (streamIds: string[], topicName: string) => {
      if (streamIds.length === 0) return;
      const nextCategory = topicName === 'Uncategorized' ? '' : topicName;
      for (const id of streamIds) {
        onUpdateStream(id, { category: nextCategory });
      }
      onNotify(
        nextCategory
          ? streamIds.length === 1
            ? `Set topic to ${nextCategory}`
            : `Set topic to ${nextCategory} for ${streamIds.length} streams`
          : streamIds.length === 1
            ? 'Cleared stream topic'
            : `Cleared topic for ${streamIds.length} streams`,
        'success'
      );
    },
    [onUpdateStream, onNotify]
  );

  const handleApplyFolderPicker = useCallback(
    (streamIds: string[], addFolderIds: string[], removeFolderIds: string[]) => {
      const targetSet = new Set(streamIds);
      const removeSet = new Set(removeFolderIds);
      for (const s of streams) {
        if (!targetSet.has(s.id)) continue;
        const filtered = (s.folderIds ?? []).filter((fid) => !removeSet.has(fid));
        const next = Array.from(new Set([...filtered, ...addFolderIds]));
        onUpdateStream(s.id, { folderIds: next });
      }
      onNotify(
        streamIds.length === 1
          ? 'Updated folders for stream'
          : `Updated folders for ${streamIds.length} streams`,
        'success'
      );
    },
    [streams, onUpdateStream, onNotify]
  );

  const anyChannelModalOpen = Boolean(
    channelSettingsTarget ||
      pendingChannelMerge ||
      channelBatchTargets ||
      channelDeleteTargets,
  );

  const handleReorderChannels = useCallback(
    (draggedName: string, targetName: string, position: 'before' | 'after') => {
      if (!onReorderChannels || !draggedName || !targetName || draggedName === targetName) {
        return;
      }
      const orderedNames = allChannelsDirectory.map((c) => c.name);
      if (!orderedNames.includes(draggedName) || !orderedNames.includes(targetName)) {
        return;
      }
      const remaining = orderedNames.filter((n) => n !== draggedName);
      const targetIdx = remaining.indexOf(targetName);
      if (targetIdx === -1) return;
      const insertIdx = position === 'before' ? targetIdx : targetIdx + 1;
      const nextOrder = [
        ...remaining.slice(0, insertIdx),
        draggedName,
        ...remaining.slice(insertIdx),
      ];
      if (nextOrder.every((n, i) => n === orderedNames[i])) return;
      onReorderChannels(nextOrder);
      if (channelSortBy !== 'custom') {
        setChannelSortBy('custom');
      }
    },
    [allChannelsDirectory, onReorderChannels, channelSortBy],
  );

  const channelSectionDropHandlerRef = useRef<
    ((channelName: string, sectionId: string | null) => void) | null
  >(null);
  const handleRegisterChannelSectionDrop = useCallback(
    (handler: ((channelName: string, sectionId: string | null) => void) | null) => {
      channelSectionDropHandlerRef.current = handler;
    },
    [],
  );

  const {
    isDraggingChannel,
    draggingChannelName,
    activeChannelDropTarget,
    handleChannelPointerDown,
    shouldSuppressChannelClick,
    renderChannelDragPreview,
  } = useVaultChannelDrag({
    enabled:
      isActiveView &&
      scope.kind === 'channels' &&
      !drawerState.open &&
      !bulkModalType &&
      !pendingFolderDrop &&
      !folderPickerStreamIds &&
      !editingFolderId &&
      !addingStreamsToFolderId &&
      !topicIconModalTarget &&
      !mobileControlsOpen &&
      !mobileScopeActionsOpen &&
      !anyChannelModalOpen,
    scrollContainerRef: mainScrollRef,
    secondaryScrollRef: splitListScrollRef,
    onReorderChannels: handleReorderChannels,
    onDropChannelToSection: (channelName, sectionId) => {
      channelSectionDropHandlerRef.current?.(channelName, sectionId);
    },
  });

  const isChannelsSplitMode = scope.kind === 'channels' && channelsViewMode === 'split';

  const {
    isDraggingStreams,
    activeDropTarget,
    activeDragStreamIds,
    handleStreamPointerDown,
    shouldSuppressClick,
    renderDragPreview,
  } = useVaultStreamDrag({
    enabled:
      isActiveView &&
      !isDraggingChannel &&
      !drawerState.open &&
      !bulkModalType &&
      !pendingFolderDrop &&
      !folderPickerStreamIds &&
      !editingFolderId &&
      !addingStreamsToFolderId &&
      !topicIconModalTarget &&
      !cleanupModalOpen &&
      !pendingNewChannelDropIds &&
      !mobileControlsOpen &&
      !mobileScopeActionsOpen &&
      !anyChannelModalOpen &&
      !vaultCardContextMenu,
    streams,
    selectedIds: selectedStreamIds,
    allowReorder: !(scope.kind !== 'channels' && groupBy !== 'none'),
    mainScrollRef: isChannelsSplitMode ? splitDetailScrollRef : mainScrollRef,
    sidebarScrollRef,
    dockScrollRef,
    onDropToFolder: handleDropToFolder,
    onDropToTopic: handleDropToTopic,
    onDropToFavorites: handleDropToFavorites,
    onDropToMoreFolders: (ids) => setFolderPickerStreamIds(ids),
    onDropToChannel: (ids, channelName) => {
      const target = channelName === 'Unknown Channel' ? '' : channelName;
      for (const id of ids) {
        onUpdateStream(id, { channel: target });
      }
      onNotify(
        `Moved ${ids.length} ${ids.length === 1 ? 'stream' : 'streams'} to “${channelName}”`,
        'success',
      );
      if (bulkMode && ids.length > 1) {
        setSelectedStreamIds(new Set());
        setBulkMode(false);
      }
    },
    onDropToNewChannel: (ids) => {
      setNewChannelDropDraft('');
      setPendingNewChannelDropIds(ids);
    },
    onReorderStreams: handleReorderStreams,
  });

  useEffect(() => {
    if (isDraggingStreams || isDraggingChannel || drawerState.open) {
      setInlinePopover(null);
    }
  }, [isDraggingStreams, isDraggingChannel, drawerState.open]);

  const handleTogglePinChannel = useCallback(
    (channelName: string) => {
      if (!onUpdateChannelMeta) return;
      const nextPinned = !channelConfigs[channelName]?.pinned;
      onUpdateChannelMeta(channelName, { pinned: nextPinned });
      onNotify(
        nextPinned ? `Pinned “${channelName}” to top` : `Unpinned “${channelName}”`,
        'success',
      );
    },
    [channelConfigs, onUpdateChannelMeta, onNotify],
  );

  const executeRenameOrMergeChannels = useCallback(
    (fromNames: string[], targetName: string) => {
      if (!onRenameOrMergeChannels) return;
      const resolvedTarget = targetName.trim() || 'Unknown Channel';
      const updatedCount = onRenameOrMergeChannels(fromNames, resolvedTarget);
      if (scope.kind === 'channel' && fromNames.includes(scope.channel)) {
        setScope({ kind: 'channel', channel: resolvedTarget });
      }
      setSelectedChannelNames((prev) => {
        if (prev.size === 0) return prev;
        const next = new Set(prev);
        for (const f of fromNames) next.delete(f);
        return next;
      });
      setChannelBulkMode(false);
      onNotify(
        fromNames.length > 1
          ? `Merged ${fromNames.length} channels (${updatedCount} ${updatedCount === 1 ? 'stream' : 'streams'}) into “${resolvedTarget}”`
          : `Updated “${resolvedTarget}” (${updatedCount} ${updatedCount === 1 ? 'stream' : 'streams'})`,
        'success',
      );
    },
    [onRenameOrMergeChannels, scope, onNotify],
  );

  const handleRequestRenameChannel = useCallback(
    (fromName: string, rawTargetName: string) => {
      const targetName = rawTargetName.trim() || 'Unknown Channel';
      if (targetName === fromName) return;
      const sourceEntry = allChannelsDirectory.find((c) => c.name === fromName);
      const existingTarget = allChannelsDirectory.find((c) => c.name === targetName);
      if (existingTarget) {
        setPendingChannelMerge({
          mode: 'confirm-rename-merge',
          sourceChannels: [{ name: fromName, count: sourceEntry?.count ?? 0 }],
          suggestedTargetName: targetName,
          targetExistingCount: existingTarget.count,
        });
        return;
      }
      executeRenameOrMergeChannels([fromName], targetName);
    },
    [allChannelsDirectory, executeRenameOrMergeChannels],
  );

  const handleBatchUpdateChannelsApply = useCallback(
    (
      channelNames: string[],
      update: { topic?: string; tags?: string[]; tagsMode?: 'append' | 'replace' },
    ) => {
      if (!onBatchUpdateChannels) return;
      const count = onBatchUpdateChannels(channelNames, update);
      setSelectedChannelNames(new Set());
      setChannelBulkMode(false);
      onNotify(
        `Updated ${count} ${count === 1 ? 'stream' : 'streams'} across ${channelNames.length} ${channelNames.length === 1 ? 'channel' : 'channels'}`,
        'success',
      );
    },
    [onBatchUpdateChannels, onNotify],
  );

  const handleDeleteChannelsConfirm = useCallback(
    (channelNames: string[]) => {
      if (!onDeleteChannels) return;
      const removed = onDeleteChannels(channelNames);
      if (scope.kind === 'channel' && channelNames.includes(scope.channel)) {
        setScope({ kind: 'channels' });
      }
      setSelectedChannelNames(new Set());
      setChannelBulkMode(false);
      onNotify(
        `Deleted ${channelNames.length} ${channelNames.length === 1 ? 'channel' : 'channels'} (${removed} ${removed === 1 ? 'stream' : 'streams'})`,
        'success',
      );
    },
    [onDeleteChannels, scope, onNotify],
  );

  const singleChannelFavTopIds = useMemo(() => {
    if (scope.kind !== 'channel') return [];
    return visibleStreams
      .filter((s) => s.favorite || (s.rating ?? 0) >= 4)
      .map((s) => s.id);
  }, [scope.kind, visibleStreams]);

  const channelBatchAffectedCount = useMemo(() => {
    if (!channelBatchTargets || channelBatchTargets.length === 0) return 0;
    const set = new Set(channelBatchTargets);
    return streams.filter((s) => set.has(s.channel.trim() || 'Unknown Channel')).length;
  }, [channelBatchTargets, streams]);

  const trayMemberFolderIds = useMemo(() => {
    if (bulkMode || activeDragStreamIds.size !== 1) {
      return new Set<string>();
    }
    const singleId = Array.from(activeDragStreamIds)[0];
    const stream = streams.find((s) => s.id === singleId);
    return new Set(stream?.folderIds ?? []);
  }, [bulkMode, activeDragStreamIds, streams]);

  const handleLoadFolderToGrid = (folderId: string, folderName: string) => {
    const subtree = getDescendantFolderIds(folderId, folders);
    const ids = streams
      .filter((s) => s.folderIds?.some((fid) => subtree.has(fid)))
      .map((s) => s.id);
    onLoadStreamsToGrid(ids, 'replace', folderName);
  };

  const handleLoadChannelToGrid = (channelName: string) => {
    const ids = streams
      .filter((s) => (s.channel.trim() || 'Unknown Channel') === channelName)
      .map((s) => s.id);
    onLoadStreamsToGrid(ids, 'replace', channelName);
  };

  const handleLoadTopicToGrid = (topicName: string) => {
    const ids = streams
      .filter((s) => (s.category.trim() || 'Uncategorized') === topicName)
      .map((s) => s.id);
    onLoadStreamsToGrid(ids, 'replace', topicName);
  };

  const handleBulkApplyChannel = useCallback(
    (newChannel: string) => {
      for (const id of selectedStreamIds) {
        onUpdateStream(id, { channel: newChannel });
      }
      onNotify(
        newChannel
          ? `Moved ${selectedStreamIds.size} streams to “${newChannel}”`
          : `Cleared channel for ${selectedStreamIds.size} streams`,
        'success',
      );
      setSelectedStreamIds(new Set());
      setBulkMode(false);
    },
    [selectedStreamIds, onUpdateStream, onNotify],
  );

  const handleBulkApplyEditAll = useCallback(
    (patch: BulkEditPatch) => {
      for (const id of selectedStreamIds) {
        const stream = streams.find((s) => s.id === id);
        if (!stream) continue;
        const update: Partial<StreamItem> = {};
        if (patch.channel !== undefined) update.channel = patch.channel;
        if (patch.topic !== undefined) update.category = patch.topic;
        if (patch.tags !== undefined) {
          update.tags =
            patch.tagsMode === 'append'
              ? Array.from(new Set([...stream.tags, ...patch.tags]))
              : patch.tags;
        }
        if (patch.folderIds !== undefined) {
          update.folderIds =
            patch.foldersMode === 'append'
              ? Array.from(new Set([...(stream.folderIds || []), ...patch.folderIds]))
              : patch.folderIds;
        }
        if (patch.favorite === 'yes') update.favorite = true;
        else if (patch.favorite === 'no') update.favorite = false;
        if (patch.rating !== undefined && patch.rating !== null) {
          update.rating = patch.rating;
        }
        if (Object.keys(update).length > 0) {
          onUpdateStream(id, update);
        }
      }
      onNotify(`Updated ${selectedStreamIds.size} selected streams`, 'success');
      setSelectedStreamIds(new Set());
      setBulkMode(false);
    },
    [selectedStreamIds, streams, onUpdateStream, onNotify],
  );

  const handleBulkApplyTopic = useCallback(
    (newTopic: string) => {
      for (const id of selectedStreamIds) {
        onUpdateStream(id, { category: newTopic });
      }
      onNotify(`Updated topic for ${selectedStreamIds.size} streams`, 'success');
      setSelectedStreamIds(new Set());
      setBulkMode(false);
    },
    [selectedStreamIds, onUpdateStream, onNotify]
  );

  const handleBulkApplyTags = useCallback(
    (tags: string[], mode: 'append' | 'replace') => {
      for (const id of selectedStreamIds) {
        const stream = streams.find((s) => s.id === id);
        if (!stream) continue;
        const nextTags =
          mode === 'append'
            ? Array.from(new Set([...stream.tags, ...tags]))
            : tags;
        onUpdateStream(id, { tags: nextTags });
      }
      onNotify(`Updated tags for ${selectedStreamIds.size} streams`, 'success');
      setSelectedStreamIds(new Set());
      setBulkMode(false);
    },
    [selectedStreamIds, streams, onUpdateStream, onNotify]
  );

  const handleBulkApplyFolders = useCallback(
    (folderIds: string[], mode: 'append' | 'replace') => {
      for (const id of selectedStreamIds) {
        const stream = streams.find((s) => s.id === id);
        if (!stream) continue;
        const nextFolders =
          mode === 'append'
            ? Array.from(new Set([...(stream.folderIds || []), ...folderIds]))
            : folderIds;
        onUpdateStream(id, { folderIds: nextFolders });
      }
      onNotify(`Updated folders for ${selectedStreamIds.size} streams`, 'success');
      setSelectedStreamIds(new Set());
      setBulkMode(false);
    },
    [selectedStreamIds, streams, onUpdateStream, onNotify]
  );

  const handleBulkFavorite = useCallback(() => {
    const allFav = Array.from(selectedStreamIds).every(
      (id) => streams.find((s) => s.id === id)?.favorite
    );
    for (const id of selectedStreamIds) {
      onUpdateStream(id, { favorite: !allFav });
    }
    onNotify(
      allFav
        ? `Unfavorited ${selectedStreamIds.size} streams`
        : `Favorited ${selectedStreamIds.size} streams`,
      'success'
    );
  }, [selectedStreamIds, streams, onUpdateStream, onNotify]);

  const handleBulkApplyRating = useCallback(
    (ratingVal: number) => {
      for (const id of selectedStreamIds) {
        onUpdateStream(id, { rating: ratingVal });
      }
      onNotify(`Updated rating for ${selectedStreamIds.size} streams`, 'success');
      setSelectedStreamIds(new Set());
      setBulkMode(false);
    },
    [selectedStreamIds, onUpdateStream, onNotify]
  );

  const handleBulkLoadToGrid = useCallback(() => {
    onLoadStreamsToGrid(Array.from(selectedStreamIds), 'replace', 'Selected Streams');
    onNotify(`Loaded ${selectedStreamIds.size} streams to Live Grid`, 'success');
  }, [selectedStreamIds, onLoadStreamsToGrid, onNotify]);

  const handleBulkStackToTab = useCallback(() => {
    const count = selectedStreamIds.size;
    onLoadStreamsToGrid(Array.from(selectedStreamIds), 'append', 'Selected Streams');
    setSelectedStreamIds(new Set());
    setBulkMode(false);
    onNotify(`Stacked ${count} ${count === 1 ? 'stream' : 'streams'} into active tab`, 'success');
  }, [selectedStreamIds, onLoadStreamsToGrid, onNotify]);

  const handleBulkConfirmDelete = useCallback(() => {
    const count = selectedStreamIds.size;
    for (const id of selectedStreamIds) {
      onDeleteStream(id);
    }
    setSelectedStreamIds(new Set());
    setBulkMode(false);
    onNotify(`Deleted ${count} streams`, 'success');
  }, [selectedStreamIds, onDeleteStream, onNotify]);

  const editingStream =
    drawerState.open && drawerState.mode === 'edit'
      ? streams.find((s) => s.id === drawerState.streamId) || null
      : null;

  const isCompactDensity = cardDensity === 'compact';

  const itemMetaCache = useMemo(() => {
    const cache = new Map<string, { folderNames: string; previewText: string }>();
    for (const item of renderedStreams) {
      const folderNames = (item.folderIds ?? [])
        .map((fid) => folderById.get(fid)?.name)
        .filter((n): n is string => Boolean(n))
        .join(', ');
      const previewText =
        stripHtmlToText(item.affirmations || '') ||
        stripHtmlToText(item.notes || '');
      cache.set(item.id, { folderNames, previewText });
    }
    return cache;
  }, [renderedStreams, folderById]);

  const handleOpenVaultCardContextMenu = useCallback(
    (streamId: string, e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setVaultCardContextMenu({ streamId, x: e.clientX, y: e.clientY });
    },
    [],
  );

  const handleCopyVaultStreamUrl = useCallback(
    async (item: StreamItem) => {
      const url = getYouTubeWatchUrl(item);
      if (!url) return;
      try {
        await navigator.clipboard?.writeText(url);
        onNotify('Copied stream URL', 'success');
      } catch {
        onNotify('Unable to copy URL', 'error');
      }
    },
    [onNotify],
  );

  const resolveAudioMetaForStream = useCallback(
    (item: StreamItem) => {
      if (!isAudioStreamItem(item)) {
        return {
          matchedTrack: null as AudioTrackRecord | null,
          isAudioFileAvailable: true,
          isPullingAudio: false,
        };
      }
      const matched = findMatchedAudioTrack(item, audioTracks, audioTrackById);
      const trackKey = matched?.id || item.audioTrackId || '';
      const isAvail =
        availableAudioTrackIds !== undefined
          ? Boolean(trackKey && availableAudioTrackIds.has(trackKey))
          : Boolean(matched);
      const isPulling = Boolean(
        downloadingAudioIds?.has(matched?.id || item.audioTrackId || item.id),
      );
      return {
        matchedTrack: matched,
        isAudioFileAvailable: isAvail,
        isPullingAudio: isPulling,
      };
    },
    [audioTracks, audioTrackById, availableAudioTrackIds, downloadingAudioIds],
  );

  const renderStreamCard = (item: StreamItem) => {
    const meta = itemMetaCache.get(item.id);
    const reorderPosition =
      activeDropTarget?.kind === 'stream-reorder' &&
      activeDropTarget.streamId === item.id
        ? activeDropTarget.position
        : null;
    const audioMeta = resolveAudioMetaForStream(item);

    return (
      <VaultStreamCard
        key={item.id}
        item={item}
        inGrid={activeIdSet.has(item.id)}
        isSelected={selectedStreamIds.has(item.id)}
        isBeingDragged={activeDragStreamIds.has(item.id)}
        reorderPosition={reorderPosition}
        isBrokenThumb={Boolean(brokenThumbs[item.id])}
        singleCol={isSingleGridCol}
        isCompactDensity={isCompactDensity}
        wrapTitle={wrapTitle}
        bulkMode={bulkMode}
        isDraggingStreams={isDraggingStreams}
        itemFolderNames={meta?.folderNames ?? ''}
        previewText={meta?.previewText ?? ''}
        inVaultPlayer={vaultPlayedIdSet.has(item.id)}
        onPlayInVault={handlePlayInVault}
        onContextMenu={handleOpenVaultCardContextMenu}
        onPointerDown={handleStreamPointerDown}
        shouldSuppressClick={shouldSuppressClick}
        onToggleSelect={toggleSelectStream}
        onOpenEdit={handleOpenEditDrawer}
        onUpdateStream={onUpdateStream}
        onOpenInlinePopover={handleOpenInlinePopover}
        onBrokenThumb={handleBrokenThumb}
        onToggleFavorite={handleToggleFavoriteStream}
        onSetRating={handleSetRatingStream}
        onIncrementListen={onIncrementListen}
        onToggleInGrid={onToggleStreamInGrid}
        onStackStream={onStackStream}
        matchedAudioTrack={audioMeta.matchedTrack}
        isAudioFileAvailable={audioMeta.isAudioFileAvailable}
        canPullCloudAudio={canPullCloudAudio}
        isPullingAudio={audioMeta.isPullingAudio}
        isOnline={isOnline}
        onPullAudio={onPullAudioStream}
        onRelinkAudio={onRelinkAudioStream}
      />
    );
  };

  const renderMobileCompactRow = (item: StreamItem) => {
    const meta = itemMetaCache.get(item.id);
    const reorderPosition =
      activeDropTarget?.kind === 'stream-reorder' &&
      activeDropTarget.streamId === item.id
        ? activeDropTarget.position
        : null;
    const audioMeta = resolveAudioMetaForStream(item);

    return (
      <VaultMobileCompactRow
        key={item.id}
        item={item}
        inGrid={activeIdSet.has(item.id)}
        isSelected={selectedStreamIds.has(item.id)}
        isBeingDragged={activeDragStreamIds.has(item.id)}
        reorderPosition={reorderPosition}
        isBrokenThumb={Boolean(brokenThumbs[item.id])}
        wrapTitle={wrapTitle}
        bulkMode={bulkMode}
        isDraggingStreams={isDraggingStreams}
        itemFolderNames={meta?.folderNames ?? ''}
        onPointerDown={handleStreamPointerDown}
        shouldSuppressClick={shouldSuppressClick}
        onToggleSelect={toggleSelectStream}
        onOpenEdit={handleOpenEditDrawer}
        onUpdateStream={onUpdateStream}
        onOpenInlinePopover={handleOpenInlinePopover}
        onBrokenThumb={handleBrokenThumb}
        onToggleInGrid={onToggleStreamInGrid}
        onStackStream={onStackStream}
        inVaultPlayer={vaultPlayedIdSet.has(item.id)}
        onPlayInVault={handlePlayInVault}
        onContextMenu={handleOpenVaultCardContextMenu}
        matchedAudioTrack={audioMeta.matchedTrack}
        isAudioFileAvailable={audioMeta.isAudioFileAvailable}
        canPullCloudAudio={canPullCloudAudio}
        isPullingAudio={audioMeta.isPullingAudio}
        isOnline={isOnline}
        onPullAudio={onPullAudioStream}
        onRelinkAudio={onRelinkAudioStream}
      />
    );
  };

  const renderDesktopTableRow = (item: StreamItem) => {
    const meta = itemMetaCache.get(item.id);
    const reorderPosition =
      activeDropTarget?.kind === 'stream-reorder' &&
      activeDropTarget.streamId === item.id
        ? activeDropTarget.position
        : null;
    const audioMeta = resolveAudioMetaForStream(item);

    return (
      <VaultDesktopTableRow
        key={item.id}
        item={item}
        inGrid={activeIdSet.has(item.id)}
        isSelected={selectedStreamIds.has(item.id)}
        isBeingDragged={activeDragStreamIds.has(item.id)}
        reorderPosition={reorderPosition}
        isBrokenThumb={Boolean(brokenThumbs[item.id])}
        wrapTitle={wrapTitle}
        bulkMode={bulkMode}
        isDraggingStreams={isDraggingStreams}
        itemFolderNames={meta?.folderNames ?? ''}
        previewText={meta?.previewText ?? ''}
        onPointerDown={handleStreamPointerDown}
        shouldSuppressClick={shouldSuppressClick}
        onToggleSelect={toggleSelectStream}
        onOpenEdit={handleOpenEditDrawer}
        onUpdateStream={onUpdateStream}
        onOpenInlinePopover={handleOpenInlinePopover}
        onBrokenThumb={handleBrokenThumb}
        onSelectChannel={handleSelectChannelScope}
        onSetRating={handleSetRatingStream}
        onIncrementListen={onIncrementListen}
        onToggleInGrid={onToggleStreamInGrid}
        onStackStream={onStackStream}
        onDeleteStream={onDeleteStream}
        inVaultPlayer={vaultPlayedIdSet.has(item.id)}
        onPlayInVault={handlePlayInVault}
        onContextMenu={handleOpenVaultCardContextMenu}
        matchedAudioTrack={audioMeta.matchedTrack}
        isAudioFileAvailable={audioMeta.isAudioFileAvailable}
        canPullCloudAudio={canPullCloudAudio}
        isPullingAudio={audioMeta.isPullingAudio}
        isOnline={isOnline}
        onPullAudio={onPullAudioStream}
        onRelinkAudio={onRelinkAudioStream}
      />
    );
  };

  const renderDesktopTableContainer = (items: StreamItem[]) => (
    <div
      className="rounded-xl border overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr
              className="border-b text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              {(
                [
                  { id: 'title', label: 'Stream', className: 'py-2.5 pl-3.5 pr-3' },
                  { id: 'channel', label: 'Channel', className: 'py-2.5 px-3' },
                ] as const
              ).map((col) => {
                const active = sortBy === col.id;
                return (
                  <th key={col.id} className={col.className}>
                    <button
                      type="button"
                      onClick={() => setSortBy(active ? 'recent' : col.id)}
                      className="inline-flex items-center gap-1 font-semibold hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      style={{ color: active ? 'var(--accent)' : undefined }}
                      title={active ? `Reset sort (currently ${col.label})` : `Sort by ${col.label}`}
                    >
                      <span>{col.label}</span>
                      {active && <ArrowUp className="w-3 h-3" />}
                    </button>
                  </th>
                );
              })}
              <th className="py-2.5 px-3">Topic & Tags</th>
              <th className="py-2.5 px-3 hidden xl:table-cell">Folders</th>
              <th className="py-2.5 px-3">
                <button
                  type="button"
                  onClick={() => setSortBy(sortBy === 'rating' ? 'recent' : 'rating')}
                  className="inline-flex items-center gap-1 font-semibold hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  style={{ color: sortBy === 'rating' ? 'var(--accent)' : undefined }}
                  title={sortBy === 'rating' ? 'Reset sort (currently Rating)' : 'Sort by Highest Rated'}
                >
                  <span>Rating</span>
                  {sortBy === 'rating' && <ArrowDown className="w-3 h-3" />}
                </button>
              </th>
              <th className="py-2.5 px-3 text-right">
                <button
                  type="button"
                  onClick={() => setSortBy(sortBy === 'listens' ? 'recent' : 'listens')}
                  className="inline-flex items-center justify-end gap-1 font-semibold hover:text-[var(--text-primary)] transition-colors cursor-pointer ml-auto"
                  style={{ color: sortBy === 'listens' ? 'var(--accent)' : undefined }}
                  title={sortBy === 'listens' ? 'Reset sort (currently Listens)' : 'Sort by Most Listened'}
                >
                  <span>Listens</span>
                  {sortBy === 'listens' && <ArrowDown className="w-3 h-3" />}
                </button>
              </th>
              <th className="py-2.5 pl-3 pr-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {items.map(renderDesktopTableRow)}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderMobileListContainer = (items: StreamItem[]) => (
    <div
      className="rounded-xl border divide-y overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {items.map(renderMobileCompactRow)}
    </div>
  );

  const renderGroupHeader = (group: {
    name: string;
    totalCount?: number;
    allItems?: StreamItem[];
    items: StreamItem[];
  }) => {
    const loadItems = group.allItems ?? group.items;
    const count = group.totalCount ?? group.items.length;
    return (
      <div className="flex items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-2 min-w-0">
          {groupBy === 'topic' ? (
            <DynamicIcon
              name={topicIcons[group.name.trim().toLowerCase()] || 'Tag'}
              className="w-4 h-4 shrink-0"
              style={{ color: 'var(--accent)' }}
            />
          ) : (
            <DynamicIcon
              name={channelConfigs[group.name]?.icon || 'Tv'}
              className="w-4 h-4 shrink-0"
              style={{ color: channelConfigs[group.name]?.color || 'var(--accent)' }}
            />
          )}
          <h3 className="font-display text-sm font-semibold truncate">{group.name}</h3>
          <span
            className="text-xs font-mono tabular-nums"
            style={{ color: 'var(--text-muted)' }}
          >
            {count}
          </span>
        </div>
        <button
          type="button"
          onClick={() =>
            onLoadStreamsToGrid(
              loadItems.map((s) => s.id),
              'replace',
              group.name,
            )
          }
          className="h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <Play className="w-3 h-3 fill-current" style={{ color: 'var(--accent)' }} />
          <span>Load Group</span>
        </button>
      </div>
    );
  };

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden relative">
      {/* Desktop Vault Sidebar (256px) */}
      <aside
        className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r h-full overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <StreamVaultSidebar
          streams={streams}
          folders={folders}
          topicIcons={topicIcons}
          topicOrder={topicOrder}
          savedTopics={savedTopics}
          savedTags={savedTags}
          activeIdSet={activeIdSet}
          scope={scope}
          selectedTags={selectedTags}
          scrollContainerRef={sidebarScrollRef}
          activePointerDropTarget={activeDropTarget}
          onSelectScope={setScope}
          onToggleTag={handleToggleTag}
          onAddFolder={(name, parentId) => onAddFolder(name, parentId)}
          onRenameFolder={onRenameFolder}
          onUpdateFolder={onUpdateFolder}
          onReorderFolders={onReorderFolders}
          onDeleteFolder={onDeleteFolder}
          onSetTopicIcon={onSetTopicIcon}
          onCreateTopic={onCreateTopic}
          onRenameTopic={onRenameTopic}
          onDeleteTopic={onDeleteTopic}
          onCreateTag={onCreateTag}
          onRenameTag={onRenameTag}
          onDeleteTag={onDeleteTag}
          onReorderTopics={onReorderTopics}
          onResetTopicOrder={onResetTopicOrder}
          onLoadFolderToGrid={handleLoadFolderToGrid}
          onLoadTopicToGrid={handleLoadTopicToGrid}
          onLoadChannelToGrid={handleLoadChannelToGrid}
        />
      </aside>

      {/* Mobile / Tablet Vault Sidebar Drawer */}
      {isActiveView && mobileSidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Vault navigation"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setMobileSidebarOpen(false)}
            aria-hidden="true"
          />
          <div
            className="relative z-10 w-72 max-w-[85vw] h-full border-r flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-popover)',
            }}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <span className="font-display text-sm font-bold">Browse Vault</span>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="h-8 w-8 rounded-lg flex items-center justify-center"
                style={{ color: 'var(--text-muted)' }}
                aria-label="Close vault menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <StreamVaultSidebar
                streams={streams}
                folders={folders}
                topicIcons={topicIcons}
                topicOrder={topicOrder}
                savedTopics={savedTopics}
                savedTags={savedTags}
                activeIdSet={activeIdSet}
                scope={scope}
                selectedTags={selectedTags}
                isMobileDrawer
                onSelectScope={setScope}
                onToggleTag={handleToggleTag}
                onAddFolder={(name, parentId) => onAddFolder(name, parentId)}
                onRenameFolder={onRenameFolder}
                onUpdateFolder={onUpdateFolder}
                onDeleteFolder={onDeleteFolder}
                onSetTopicIcon={onSetTopicIcon}
                onCreateTopic={onCreateTopic}
                onRenameTopic={onRenameTopic}
                onDeleteTopic={onDeleteTopic}
                onCreateTag={onCreateTag}
                onRenameTag={onRenameTag}
                onDeleteTag={onDeleteTag}
                onResetTopicOrder={onResetTopicOrder}
                onLoadFolderToGrid={handleLoadFolderToGrid}
                onLoadTopicToGrid={handleLoadTopicToGrid}
                onLoadChannelToGrid={handleLoadChannelToGrid}
                onCloseMobile={() => setMobileSidebarOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Vault Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Vault Context Header & Controls */}
        <div
          ref={toolbarPopoverRef}
          className="px-3 sm:px-6 pt-3 sm:pt-4 pb-3 sm:pb-3.5 border-b space-y-2.5 sm:space-y-3 shrink-0"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Row 1: Breadcrumb + Title + Contextual Stack Actions */}
          <div className="flex items-center sm:items-start justify-between gap-2 sm:gap-3">
            <div className="flex items-center sm:items-start gap-2 sm:gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden h-8 w-8 rounded-lg border flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
                aria-label="Open folders and channels sidebar"
              >
                <Menu className="w-4 h-4" />
              </button>

              <div className="min-w-0 flex-1">
                <div
                  className="text-[11px] font-medium truncate hidden sm:block"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {scopeMeta.breadcrumb}
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2 sm:mt-0.5 flex-wrap">
                  {scopeMeta.icon ? (
                    <DynamicIcon
                      name={scopeMeta.icon}
                      className="w-4 h-4 shrink-0"
                      style={{
                        color:
                          scope.kind === 'channel'
                            ? channelConfigs[scope.channel]?.color || 'var(--accent)'
                            : 'var(--accent)',
                      }}
                    />
                  ) : scope.kind === 'channel' ? (
                    <Tv
                      className="w-4 h-4 shrink-0"
                      style={{
                        color: channelConfigs[scope.channel]?.color || 'var(--accent)',
                      }}
                    />
                  ) : null}

                  {scope.kind === 'channel' && renamingSingleChannel ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const target = singleChannelRenameDraft;
                        setRenamingSingleChannel(false);
                        handleRequestRenameChannel(scope.channel, target);
                      }}
                      className="flex items-center gap-1.5 min-w-[180px] max-w-sm flex-1"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={singleChannelRenameDraft}
                        onChange={(e) => setSingleChannelRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.stopPropagation();
                            setRenamingSingleChannel(false);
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
                        onClick={() => setRenamingSingleChannel(false)}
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
                  ) : scope.kind === 'topic' && renamingTopic ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleCommitTopicRename(scope.topic, topicRenameDraft);
                      }}
                      className="flex items-center gap-1.5 min-w-[180px] max-w-sm flex-1"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={topicRenameDraft}
                        onChange={(e) => setTopicRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.stopPropagation();
                            setRenamingTopic(false);
                          }
                        }}
                        placeholder="Topic name (empty = Uncategorized)"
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
                        aria-label="Save topic rename"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingTopic(false)}
                        className="h-7 w-7 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-muted)',
                        }}
                        aria-label="Cancel topic rename"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  ) : (
                    <h2 className="font-display text-sm sm:text-base font-semibold tracking-tight truncate">
                      {scopeMeta.title}
                    </h2>
                  )}

                  {scope.kind === 'channel' &&
                    channelConfigs[scope.channel]?.defaultTopic && (
                      <span
                        className="text-[11px] sm:text-xs truncate"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {channelConfigs[scope.channel]?.defaultTopic}
                      </span>
                    )}
                </div>
              </div>
            </div>

            {/* Mobile Row 1 Right Actions: Load + Scope More Sheet + Add */}
            <div className="flex md:hidden items-center gap-1.5 shrink-0">
              {scopeMeta.canBatchLoad && visibleStreams.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onLoadStreamsToGrid(
                      visibleStreams.map((s) => s.id),
                      'replace',
                      scopeMeta.title,
                    )
                  }
                  className="h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Play className="w-3 h-3 fill-current" style={{ color: 'var(--accent)' }} />
                  <span>Load</span>
                </button>
              )}

              {(scopeMeta.canBatchLoad ||
                scope.kind === 'in-grid' ||
                scope.kind === 'folder' ||
                scope.kind === 'topic' ||
                scope.kind === 'channel' ||
                Boolean(onOpenAudioPicker)) && (
                <button
                  type="button"
                  onClick={() => setMobileScopeActionsOpen(true)}
                  className="h-8 w-8 rounded-lg border inline-flex items-center justify-center cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                  aria-label="More scope actions"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setDrawerState({ open: true, mode: 'create' })}
                className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
                aria-label="Add stream URL"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {/* Desktop Row 1 Right Actions: Live Controls / Load Stack Split / Scope Menu / Add Split */}
            <div className="hidden md:flex items-center gap-2 shrink-0">
              {scope.kind === 'in-grid' && activeStreams.length > 0 && (
                <div className="inline-flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onTogglePauseAll}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: isAllPaused ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      borderColor: isAllPaused ? 'var(--accent)' : 'var(--border-subtle)',
                      color: isAllPaused ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {isAllPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    <span>{isAllPaused ? 'Resume All' : 'Pause All'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleViewMute}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: allActiveMuted ? 'var(--bg-surface-subtle)' : 'var(--bg-surface)',
                      borderColor: allActiveMuted ? 'var(--danger)' : 'var(--border-subtle)',
                      color: allActiveMuted ? 'var(--danger)' : 'var(--text-secondary)',
                    }}
                  >
                    {allActiveMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>{allActiveMuted ? 'Unmute' : 'Mute'}</span>
                  </button>
                </div>
              )}

              {scopeMeta.canBatchLoad && visibleStreams.length > 0 && (
                <div className="relative">
                  <div
                    className="inline-flex items-center rounded-lg border overflow-hidden"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor:
                        openToolbarPopover === 'load'
                          ? 'var(--accent)'
                          : 'var(--border-subtle)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setOpenToolbarPopover(null);
                        onLoadStreamsToGrid(
                          visibleStreams.map((s) => s.id),
                          'replace',
                          scopeMeta.title,
                        );
                      }}
                      className="h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: 'var(--text-primary)' }}
                      title={`Replace Live Stack with these ${visibleStreams.length} streams`}
                    >
                      <Play className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                      <span>Load Stack</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenToolbarPopover((prev) => (prev === 'load' ? null : 'load'))
                      }
                      className="h-8 w-7 border-l inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color:
                          openToolbarPopover === 'load'
                            ? 'var(--accent)'
                            : 'var(--text-secondary)',
                      }}
                      aria-label="More load options"
                      aria-expanded={openToolbarPopover === 'load'}
                      aria-haspopup="menu"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {openToolbarPopover === 'load' && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-1.5 z-40 w-56 rounded-xl border p-1.5 shadow-xl space-y-0.5"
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
                          setOpenToolbarPopover(null);
                          onLoadStreamsToGrid(
                            visibleStreams.map((s) => s.id),
                            'append',
                            scopeMeta.title,
                          );
                        }}
                        className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                        <span>Layer onto Live Grid</span>
                      </button>

                      {scope.kind === 'channel' && singleChannelFavTopIds.length > 0 && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenToolbarPopover(null);
                            onLoadStreamsToGrid(
                              singleChannelFavTopIds,
                              'replace',
                              `${scope.channel} · Favorites & Top`,
                            );
                          }}
                          className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: 'var(--warning)' }}
                        >
                          <Star className="w-3.5 h-3.5 fill-current shrink-0" />
                          <span className="truncate">
                            Favorites & Top ({singleChannelFavTopIds.length})
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Consolidated Scope Actions ("...") Popover */}
              {((scope.kind === 'in-grid' && activeStreams.length > 0 && Boolean(onClearStack)) ||
                (scope.kind === 'folder' && Boolean(currentFolder)) ||
                (scope.kind === 'topic' && (Boolean(onRenameTopic) || Boolean(onSetTopicIcon))) ||
                scope.kind === 'channel' ||
                scope.kind === 'all' ||
                scope.kind === 'favorites' ||
                scope.kind === 'top-rated' ||
                scope.kind === 'channels') && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenToolbarPopover((prev) => (prev === 'scope' ? null : 'scope'))
                    }
                    className="h-8 w-8 rounded-lg border inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor:
                        openToolbarPopover === 'scope'
                          ? 'var(--accent-soft)'
                          : 'var(--bg-surface)',
                      borderColor:
                        openToolbarPopover === 'scope'
                          ? 'var(--accent)'
                          : 'var(--border-subtle)',
                      color:
                        openToolbarPopover === 'scope'
                          ? 'var(--accent)'
                          : 'var(--text-secondary)',
                    }}
                    title={`${scopeMeta.title} options`}
                    aria-label={`${scopeMeta.title} options`}
                    aria-expanded={openToolbarPopover === 'scope'}
                    aria-haspopup="menu"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>

                  {openToolbarPopover === 'scope' && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-1.5 z-40 w-60 rounded-xl border p-1.5 shadow-xl space-y-0.5"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-strong)',
                        boxShadow: 'var(--shadow-popover)',
                      }}
                    >
                      {scope.kind === 'folder' && currentFolder && (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenToolbarPopover(null);
                              setAddingStreamsToFolderId(currentFolder.id);
                            }}
                            className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <Plus className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                            <span>Add Existing Streams</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenToolbarPopover(null);
                              setCreatingSubfolder(true);
                              setSubfolderDraft('');
                            }}
                            className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <FolderPlus className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                            <span>New Subfolder</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenToolbarPopover(null);
                              setEditingFolderId(currentFolder.id);
                            }}
                            className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <Pencil className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                            <span>Edit Name & Icon</span>
                          </button>
                        </>
                      )}

                      {scope.kind === 'topic' && (
                        <>
                          {onRenameTopic && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenToolbarPopover(null);
                                setTopicRenameDraft(
                                  scope.topic === 'Uncategorized' ? '' : scope.topic,
                                );
                                setRenamingTopic(true);
                              }}
                              className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              <Pencil className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                              <span>Rename Topic</span>
                            </button>
                          )}
                          {onSetTopicIcon && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenToolbarPopover(null);
                                setTopicIconModalTarget(scope.topic);
                              }}
                              className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              <Smile className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                              <span>Change Topic Icon</span>
                            </button>
                          )}
                        </>
                      )}

                      {scope.kind === 'channel' && (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenToolbarPopover(null);
                              handleTogglePinChannel(scope.channel);
                            }}
                            className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{
                              color: channelConfigs[scope.channel]?.pinned
                                ? 'var(--accent)'
                                : 'var(--text-primary)',
                            }}
                          >
                            <Pin
                              className={`w-3.5 h-3.5 shrink-0 ${
                                channelConfigs[scope.channel]?.pinned ? 'fill-current' : ''
                              }`}
                            />
                            <span>
                              {channelConfigs[scope.channel]?.pinned
                                ? 'Unpin Channel'
                                : 'Pin Channel to Top'}
                            </span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenToolbarPopover(null);
                              setSingleChannelRenameDraft(
                                scope.channel === 'Unknown Channel' ? '' : scope.channel,
                              );
                              setRenamingSingleChannel(true);
                            }}
                            className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <Pencil className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                            <span>Rename or Merge Channel</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenToolbarPopover(null);
                              setChannelBatchTargets([scope.channel]);
                            }}
                            className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <Tag className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                            <span>Batch Edit Topic & Tags</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenToolbarPopover(null);
                              setChannelSettingsTarget(scope.channel);
                            }}
                            className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <Palette className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                            <span>Icon, Color & Default Topic</span>
                          </button>
                          <div
                            className="my-1 border-t"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          />
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenToolbarPopover(null);
                              const entry = allChannelsDirectory.find(
                                (c) => c.name === scope.channel,
                              );
                              setChannelDeleteTargets([
                                {
                                  name: scope.channel,
                                  count: entry?.count ?? visibleStreams.length,
                                },
                              ]);
                            }}
                            className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: 'var(--danger)' }}
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Delete Channel & Streams</span>
                          </button>
                        </>
                      )}

                      {scope.kind === 'in-grid' && activeStreams.length > 0 && onClearStack && (
                        confirmClearStackDesktop ? (
                          <div
                            className="p-1.5 rounded-lg border space-y-1.5"
                            style={{
                              backgroundColor: 'var(--bg-surface-subtle)',
                              borderColor: 'var(--danger)',
                            }}
                          >
                            <div
                              className="text-[11px] font-medium px-1"
                              style={{ color: 'var(--danger)' }}
                            >
                              Clear {activeStreams.length} active streams?
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmClearStackDesktop(false)}
                                className="flex-1 h-7 rounded-md border text-[11px] font-medium cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onClearStack();
                                  setConfirmClearStackDesktop(false);
                                  setOpenToolbarPopover(null);
                                }}
                                className="flex-1 h-7 rounded-md text-[11px] font-semibold text-white cursor-pointer"
                                style={{ backgroundColor: 'var(--danger)' }}
                              >
                                Clear
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => setConfirmClearStackDesktop(true)}
                            className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: 'var(--danger)' }}
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Clear Live Stack</span>
                          </button>
                        )
                      )}

                      {streams.length > 0 && (
                        <>
                          {((scope.kind === 'in-grid' && activeStreams.length > 0 && Boolean(onClearStack)) ||
                            (scope.kind === 'folder' && Boolean(currentFolder)) ||
                            (scope.kind === 'topic' && (Boolean(onRenameTopic) || Boolean(onSetTopicIcon))) ||
                            scope.kind === 'channel') && (
                            <div
                              className="my-1 border-t"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            />
                          )}
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenToolbarPopover(null);
                              setCleanupInitialTab('duplicates');
                              setCleanupModalOpen(true);
                            }}
                            className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                            <span>Cleanup Duplicates & Orphans</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenToolbarPopover(null);
                              setCleanupInitialTab('health');
                              setCleanupModalOpen(true);
                            }}
                            className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <Activity className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                            <span>Link Health & Refresh</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenToolbarPopover(null);
                              setRulesModalOpen(true);
                            }}
                            className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <Tag className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                            <span>Auto-Categorization Rules</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Primary + Add Split Button */}
              {onOpenAudioPicker ? (
                <div className="relative">
                  <div className="inline-flex items-center rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenToolbarPopover(null);
                        setDrawerState({ open: true, mode: 'create' });
                      }}
                      className="h-8 px-3 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-opacity hover:opacity-90"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenToolbarPopover((prev) => (prev === 'add' ? null : 'add'))
                      }
                      className="h-8 w-7 border-l border-white/20 inline-flex items-center justify-center cursor-pointer transition-opacity hover:opacity-90"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                      }}
                      aria-label="More add options"
                      aria-expanded={openToolbarPopover === 'add'}
                      aria-haspopup="menu"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {openToolbarPopover === 'add' && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-1.5 z-40 w-48 rounded-xl border p-1.5 shadow-xl space-y-0.5"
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
                          setOpenToolbarPopover(null);
                          setDrawerState({ open: true, mode: 'create' });
                        }}
                        className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                        <span>Add Stream URL</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenToolbarPopover(null);
                          onOpenAudioPicker();
                        }}
                        className="w-full h-8 px-2.5 rounded-lg text-xs font-medium text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <Headphones className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                        <span>Import Audio</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setDrawerState({ open: true, mode: 'create' })}
                  className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add URL</span>
                </button>
              )}
            </div>
          </div>

          {/* Folder Canvas Subfolder Chips & Inline New Subfolder Form */}
          {scope.kind === 'folder' &&
            currentFolder &&
            (currentFolder.parentId ||
              childFoldersInScope.length > 0 ||
              creatingSubfolder) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {currentFolder.parentId && folderById.has(currentFolder.parentId) && (
                  <button
                    type="button"
                    onClick={() =>
                      setScope({ kind: 'folder', folderId: currentFolder.parentId! })
                    }
                    className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <ChevronLeft className="w-3 h-3" />
                    <span>{folderById.get(currentFolder.parentId)?.name}</span>
                  </button>
                )}

                {childFoldersInScope.map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => setScope({ kind: 'folder', folderId: child.id })}
                    className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {child.icon ? (
                      <DynamicIcon
                        name={child.icon}
                        className="w-3 h-3 shrink-0"
                        style={{ color: 'var(--accent)' }}
                      />
                    ) : (
                      <FolderOpen
                        className="w-3 h-3 shrink-0"
                        style={{ color: 'var(--accent)' }}
                      />
                    )}
                    <span className="truncate max-w-[140px]">{child.name}</span>
                    <span
                      className="font-mono text-[10px] tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {folderStreamCountsMap.get(child.id) ?? 0}
                    </span>
                  </button>
                ))}

                {creatingSubfolder && (
                  <form
                    onSubmit={handleCreateSubfolderInline}
                    className="inline-flex items-center gap-1"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={subfolderDraft}
                      onChange={(e) => setSubfolderDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setCreatingSubfolder(false);
                        }
                      }}
                      placeholder="New subfolder name..."
                      className="h-7 w-44 px-2.5 rounded-lg border text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--accent)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button
                      type="submit"
                      className="h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                      }}
                      aria-label="Create subfolder"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreatingSubfolder(false)}
                      className="h-7 w-7 rounded-lg border flex items-center justify-center cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-muted)',
                      }}
                      aria-label="Cancel subfolder"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                )}
              </div>
            )}

          {/* Row 2: Search + Unified Display / Filters / Select Toolbar */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="relative flex-1 min-w-[130px]">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search titles, channels, topics, tags..."
                className="w-full h-8 pl-8 pr-7 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="h-6 w-6 rounded flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Mobile Row 2: Matching Display / Filters / Select Triggers */}
            <div className="flex md:hidden items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileControlsSection('display');
                  setMobileControlsOpen(true);
                }}
                className="relative h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 cursor-pointer"
                style={{
                  backgroundColor:
                    wrapTitle ||
                    isCustomSort ||
                    (scope.kind === 'channels' &&
                      (isCustomChannelSort || collapseUnpinnedChannels)) ||
                    (scope.kind !== 'channels' && groupBy !== 'none')
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface)',
                  borderColor:
                    wrapTitle ||
                    isCustomSort ||
                    (scope.kind === 'channels' &&
                      (isCustomChannelSort || collapseUnpinnedChannels)) ||
                    (scope.kind !== 'channels' && groupBy !== 'none')
                      ? 'var(--accent)'
                      : 'var(--border-subtle)',
                  color:
                    wrapTitle ||
                    isCustomSort ||
                    (scope.kind === 'channels' &&
                      (isCustomChannelSort || collapseUnpinnedChannels)) ||
                    (scope.kind !== 'channels' && groupBy !== 'none')
                      ? 'var(--accent)'
                      : 'var(--text-secondary)',
                }}
                title="Display & Sort"
                aria-label="Display and sort options"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileControlsSection('filters');
                  setMobileControlsOpen(true);
                }}
                className="relative h-8 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                style={{
                  backgroundColor:
                    activeSecondaryFilterCount > 0
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface)',
                  borderColor:
                    activeSecondaryFilterCount > 0
                      ? 'var(--accent)'
                      : 'var(--border-subtle)',
                  color:
                    activeSecondaryFilterCount > 0
                      ? 'var(--accent)'
                      : 'var(--text-secondary)',
                }}
                title="Filters & Tags"
                aria-label="Filters and tags"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {activeSecondaryFilterCount > 0 && (
                  <span
                    className="font-mono text-[10px] font-semibold px-1 rounded"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                    }}
                  >
                    {activeSecondaryFilterCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (scope.kind === 'channels') {
                    setChannelBulkMode((prev) => {
                      const next = !prev;
                      if (!next) setSelectedChannelNames(new Set());
                      else {
                        setBulkMode(false);
                        setSelectedStreamIds(new Set());
                      }
                      return next;
                    });
                  } else {
                    setBulkMode((prev) => {
                      if (prev) setSelectedStreamIds(new Set());
                      return !prev;
                    });
                  }
                }}
                className="h-8 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                style={{
                  backgroundColor: (
                    scope.kind === 'channels' ? channelBulkMode : bulkMode
                  )
                    ? 'var(--accent-soft)'
                    : 'var(--bg-surface)',
                  borderColor: (
                    scope.kind === 'channels' ? channelBulkMode : bulkMode
                  )
                    ? 'var(--accent)'
                    : 'var(--border-subtle)',
                  color: (scope.kind === 'channels' ? channelBulkMode : bulkMode)
                    ? 'var(--accent)'
                    : 'var(--text-secondary)',
                }}
                aria-pressed={scope.kind === 'channels' ? channelBulkMode : bulkMode}
                aria-label="Select items"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                {(scope.kind === 'channels'
                  ? selectedChannelNames.size
                  : selectedStreamIds.size) > 0 && (
                  <span
                    className="font-mono text-[10px] font-semibold px-1 rounded"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                    }}
                  >
                    {scope.kind === 'channels'
                      ? selectedChannelNames.size
                      : selectedStreamIds.size}
                  </span>
                )}
              </button>
            </div>

            {/* Desktop Row 2: Always predictable Display + Filters + Select */}
            <div className="hidden md:flex items-center gap-2 shrink-0">
              {/* Unified Display Popover (View + Density + Group + Sort + Channel Sections) */}
              <div className="relative">
                {(() => {
                  const hasDisplayCustomization =
                    cardDensity === 'compact' ||
                    wrapTitle ||
                    isCustomSort ||
                    (scope.kind === 'channels' &&
                      (isCustomChannelSort || collapseUnpinnedChannels)) ||
                    (scope.kind !== 'channels' && groupBy !== 'none');
                  return (
                    <button
                      type="button"
                      onClick={() =>
                        setOpenToolbarPopover((prev) =>
                          prev === 'display' ? null : 'display',
                        )
                      }
                      className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor:
                          openToolbarPopover === 'display' || hasDisplayCustomization
                            ? 'var(--accent-soft)'
                            : 'var(--bg-surface)',
                        borderColor:
                          openToolbarPopover === 'display' || hasDisplayCustomization
                            ? 'var(--accent)'
                            : 'var(--border-subtle)',
                        color:
                          openToolbarPopover === 'display' || hasDisplayCustomization
                            ? 'var(--accent)'
                            : 'var(--text-secondary)',
                      }}
                      aria-expanded={openToolbarPopover === 'display'}
                      aria-haspopup="menu"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>Display</span>
                      {hasDisplayCustomization && (
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: 'var(--accent)' }}
                        />
                      )}
                    </button>
                  );
                })()}

                {openToolbarPopover === 'display' && (
                  <div
                    className="absolute right-0 top-full mt-1.5 z-40 w-[300px] rounded-xl border p-3.5 shadow-xl space-y-3.5"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-strong)',
                      boxShadow: 'var(--shadow-popover)',
                    }}
                  >
                    {/* View Mode */}
                    <div className="space-y-1.5">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wider block"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Layout
                      </span>
                      {scope.kind === 'channels' ? (
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              ['carousels', 'Carousels', GalleryHorizontal],
                              ['directory', 'Directory', LayoutGrid],
                              ['split', 'Split', Columns2],
                            ] as const
                          ).map(([id, label, Icon]) => {
                            const active = channelsViewMode === id;
                            return (
                              <button
                                key={id}
                                type="button"
                                onClick={() => setChannelsViewMode(id)}
                                className="h-8 px-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                style={{
                                  backgroundColor: active
                                    ? 'var(--accent-soft)'
                                    : 'var(--bg-surface)',
                                  borderColor: active
                                    ? 'var(--accent)'
                                    : 'var(--border-subtle)',
                                  color: active
                                    ? 'var(--accent)'
                                    : 'var(--text-secondary)',
                                }}
                              >
                                <Icon className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{label}</span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              ['grid', 'Cards', LayoutGrid],
                              ['table', 'Table', List],
                            ] as const
                          ).map(([id, label, Icon]) => {
                            const active = viewMode === id;
                            return (
                              <button
                                key={id}
                                type="button"
                                onClick={() => setViewMode(id)}
                                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                style={{
                                  backgroundColor: active
                                    ? 'var(--accent-soft)'
                                    : 'var(--bg-surface)',
                                  borderColor: active
                                    ? 'var(--accent)'
                                    : 'var(--border-subtle)',
                                  color: active
                                    ? 'var(--accent)'
                                    : 'var(--text-secondary)',
                                }}
                              >
                                <Icon className="w-3.5 h-3.5 shrink-0" />
                                <span>{label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Card Density */}
                    {(scope.kind === 'channels'
                      ? channelsViewMode !== 'split'
                      : viewMode === 'grid') && (
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-xs font-medium"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          Card Density
                        </span>
                        <div
                          className="inline-flex items-center p-0.5 rounded-lg border"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          {(['standard', 'compact'] as const).map((d) => {
                            const active = cardDensity === d;
                            return (
                              <button
                                key={d}
                                type="button"
                                onClick={() => setCardDensity(d)}
                                className="h-6.5 px-2.5 rounded-md text-[11px] font-medium capitalize transition-colors cursor-pointer"
                                style={{
                                  backgroundColor: active
                                    ? 'var(--accent-soft)'
                                    : 'transparent',
                                  color: active ? 'var(--accent)' : 'var(--text-muted)',
                                }}
                              >
                                {d}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Stream Card Title Display (Truncate vs Wrap) */}
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-xs font-medium"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Card Titles
                      </span>
                      <div
                        className="inline-flex items-center p-0.5 rounded-lg border"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        {(
                          [
                            { id: false, label: 'Truncate' },
                            { id: true, label: 'Wrap' },
                          ] as const
                        ).map((opt) => {
                          const active = wrapTitle === opt.id;
                          return (
                            <button
                              key={opt.label}
                              type="button"
                              onClick={() => setWrapTitle(opt.id)}
                              className="h-6.5 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                              style={{
                                backgroundColor: active
                                  ? 'var(--accent-soft)'
                                  : 'transparent',
                                color: active ? 'var(--accent)' : 'var(--text-muted)',
                              }}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Group By (all non-channels scopes) */}
                    {scope.kind !== 'channels' && (
                      <div
                        className="pt-2.5 border-t space-y-1.5"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <span
                          className="text-[11px] font-semibold uppercase tracking-wider block"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Group By
                        </span>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              ['none', 'None'],
                              ['topic', 'Topic'],
                              ['channel', 'Channel'],
                            ] as const
                          ).map(([id, label]) => {
                            const active = groupBy === id;
                            return (
                              <button
                                key={id}
                                type="button"
                                onClick={() => setGroupBy(id)}
                                className="h-7 px-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer"
                                style={{
                                  backgroundColor: active
                                    ? 'var(--accent-soft)'
                                    : 'var(--bg-surface)',
                                  borderColor: active
                                    ? 'var(--accent)'
                                    : 'var(--border-subtle)',
                                  color: active
                                    ? 'var(--accent)'
                                    : 'var(--text-secondary)',
                                }}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Channels Collapse Unpinned Toggle */}
                    {scope.kind === 'channels' &&
                      channelsOverviewData.some((c) => c.meta.pinned) &&
                      channelsOverviewData.some((c) => !c.meta.pinned) && (
                        <div
                          className="pt-2.5 border-t flex items-center justify-between gap-2"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <span
                            className="text-xs font-medium"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            Unpinned Channels
                          </span>
                          <button
                            type="button"
                            onClick={() => setCollapseUnpinnedChannels((v) => !v)}
                            className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                            style={{
                              backgroundColor: collapseUnpinnedChannels
                                ? 'var(--accent-soft)'
                                : 'var(--bg-surface)',
                              borderColor: collapseUnpinnedChannels
                                ? 'var(--accent)'
                                : 'var(--border-subtle)',
                              color: collapseUnpinnedChannels
                                ? 'var(--accent)'
                                : 'var(--text-secondary)',
                            }}
                          >
                            <span>
                              {collapseUnpinnedChannels ? 'Collapsed' : 'Expanded'}
                            </span>
                          </button>
                        </div>
                      )}

                    {/* Sort Order */}
                    <div
                      className="pt-2.5 border-t space-y-2.5"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {scope.kind === 'channels' ? (
                        <>
                          <div className="space-y-1.5">
                            <span
                              className="text-[11px] font-semibold uppercase tracking-wider block"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              Channels Order
                            </span>
                            <div className="grid grid-cols-2 gap-1">
                              {(
                                [
                                  ['count-desc', 'Most Streams'],
                                  ['count-asc', 'Fewest'],
                                  ['listens', 'Total Listens'],
                                  ['recent', 'Latest Added'],
                                  ['title-asc', 'Title A–Z'],
                                  ['title-desc', 'Title Z–A'],
                                  ['custom', 'Custom Order'],
                                ] as const
                              ).map(([id, label]) => (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() => setChannelSortBy(id)}
                                  className="h-7 px-2 rounded-lg text-xs font-medium text-left flex items-center justify-between hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                  style={{
                                    backgroundColor:
                                      channelSortBy === id
                                        ? 'var(--accent-soft)'
                                        : 'transparent',
                                    color:
                                      channelSortBy === id
                                        ? 'var(--accent)'
                                        : 'var(--text-secondary)',
                                  }}
                                >
                                  <span className="truncate">{label}</span>
                                  {channelSortBy === id && (
                                    <Check className="w-3 h-3 shrink-0" />
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div
                            className="pt-2 border-t space-y-1.5"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <span
                              className="text-[11px] font-semibold uppercase tracking-wider block"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              In-Channel Streams
                            </span>
                            <div className="grid grid-cols-2 gap-1">
                              {(
                                [
                                  ['recent', 'Recently Added'],
                                  ['listens', 'Most Listened'],
                                  ['rating', 'Highest Rated'],
                                  ['title', 'Title (A–Z)'],
                                  ['custom', 'Custom Order'],
                                ] as const
                              ).map(([id, label]) => (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() => setSortBy(id)}
                                  className="h-7 px-2 rounded-lg text-xs font-medium text-left flex items-center justify-between hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                  style={{
                                    backgroundColor:
                                      sortBy === id ? 'var(--accent-soft)' : 'transparent',
                                    color:
                                      sortBy === id
                                        ? 'var(--accent)'
                                        : 'var(--text-secondary)',
                                  }}
                                >
                                  <span className="truncate">{label}</span>
                                  {sortBy === id && <Check className="w-3 h-3 shrink-0" />}
                                </button>
                              ))}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="space-y-1.5">
                          <span
                            className="text-[11px] font-semibold uppercase tracking-wider block"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            Sort Streams
                          </span>
                          <div className="grid grid-cols-2 gap-1">
                            {(
                              [
                                ['recent', 'Recently Added'],
                                ['listens', 'Most Listened'],
                                ['rating', 'Highest Rated'],
                                ['title', 'Title (A–Z)'],
                                ['channel', 'Channel (A–Z)'],
                                ['custom', 'Custom Order'],
                              ] as const
                            ).map(([id, label]) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => setSortBy(id)}
                                className="h-7 px-2 rounded-lg text-xs font-medium text-left flex items-center justify-between hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                style={{
                                  backgroundColor:
                                    sortBy === id ? 'var(--accent-soft)' : 'transparent',
                                  color:
                                    sortBy === id
                                      ? 'var(--accent)'
                                      : 'var(--text-secondary)',
                                }}
                              >
                                <span className="truncate">{label}</span>
                                {sortBy === id && <Check className="w-3 h-3 shrink-0" />}
                              </button>
                            ))}
                          </div>
                          {groupBy !== 'none' && sortBy === 'custom' && (
                            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              Set Group By to None to drag-reorder cards.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Filters Popover (Tags + Rating + Grid Status + Untagged + Pinned Channels) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setOpenToolbarPopover((prev) => (prev === 'filters' ? null : 'filters'))
                  }
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor:
                      openToolbarPopover === 'filters' || activeSecondaryFilterCount > 0
                        ? 'var(--accent-soft)'
                        : 'var(--bg-surface)',
                    borderColor:
                      openToolbarPopover === 'filters' || activeSecondaryFilterCount > 0
                        ? 'var(--accent)'
                        : 'var(--border-subtle)',
                    color:
                      openToolbarPopover === 'filters' || activeSecondaryFilterCount > 0
                        ? 'var(--accent)'
                        : 'var(--text-secondary)',
                  }}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Filters</span>
                  {activeSecondaryFilterCount > 0 && (
                    <span
                      className="font-mono text-[10px] font-semibold px-1 rounded"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                      }}
                    >
                      {activeSecondaryFilterCount}
                    </span>
                  )}
                </button>

                {openToolbarPopover === 'filters' && (
                  <div
                    className="absolute right-0 top-full mt-1.5 z-40 w-80 rounded-xl border p-3.5 shadow-xl space-y-3"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-strong)',
                      boxShadow: 'var(--shadow-popover)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Quick Filters
                      </span>
                      {activeSecondaryFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={resetSecondaryFilters}
                          className="text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          style={{ color: 'var(--accent)' }}
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {([0, 4, 5] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setMinRating(r)}
                          className="h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor:
                              minRating === r ? 'var(--accent-soft)' : 'var(--bg-surface)',
                            borderColor:
                              minRating === r ? 'var(--accent)' : 'var(--border-subtle)',
                            color:
                              minRating === r ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                        >
                          {r > 0 && <Star className="w-3 h-3 fill-current" />}
                          <span>{r === 0 ? 'Any Stars' : `${r}+ ★`}</span>
                        </button>
                      ))}

                      {scope.kind !== 'in-grid' && (
                        <button
                          type="button"
                          onClick={() =>
                            setGridStatusFilter((prev) =>
                              prev === 'all'
                                ? 'stacked'
                                : prev === 'stacked'
                                  ? 'unstacked'
                                  : 'all',
                            )
                          }
                          className="h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor:
                              gridStatusFilter !== 'all'
                                ? 'var(--accent-soft)'
                                : 'var(--bg-surface)',
                            borderColor:
                              gridStatusFilter !== 'all'
                                ? 'var(--accent)'
                                : 'var(--border-subtle)',
                            color:
                              gridStatusFilter !== 'all'
                                ? 'var(--accent)'
                                : 'var(--text-secondary)',
                          }}
                        >
                          <span>
                            {gridStatusFilter === 'all'
                              ? 'Grid: All'
                              : gridStatusFilter === 'stacked'
                                ? 'In Live Grid'
                                : 'Not In Grid'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setUntaggedOnly((v) => !v)}
                        className="h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          backgroundColor: untaggedOnly
                            ? 'var(--accent-soft)'
                            : 'var(--bg-surface)',
                          borderColor: untaggedOnly
                            ? 'var(--accent)'
                            : 'var(--border-subtle)',
                          color: untaggedOnly ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        <Hash className="w-3 h-3" />
                        <span>Untagged</span>
                      </button>

                      {scope.kind === 'channels' && (
                        <button
                          type="button"
                          onClick={() => setPinnedOnlyChannels((v) => !v)}
                          className="h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: pinnedOnlyChannels
                              ? 'var(--accent-soft)'
                              : 'var(--bg-surface)',
                            borderColor: pinnedOnlyChannels
                              ? 'var(--accent)'
                              : 'var(--border-subtle)',
                            color: pinnedOnlyChannels
                              ? 'var(--accent)'
                              : 'var(--text-secondary)',
                          }}
                        >
                          <Pin className={`w-3 h-3 ${pinnedOnlyChannels ? 'fill-current' : ''}`} />
                          <span>Pinned Only</span>
                        </button>
                      )}
                    </div>

                    {existingTags.length > 0 && (
                      <div
                        className="pt-2.5 border-t space-y-2"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <span
                          className="text-[11px] font-semibold uppercase tracking-wider block"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Tags ({existingTags.length})
                        </span>
                        <div className="flex flex-wrap gap-1 max-h-40 overflow-y-auto pr-0.5">
                          {existingTags.map((tag) => {
                            const active = selectedTags.includes(tag);
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => handleToggleTag(tag)}
                                className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                                style={{
                                  backgroundColor: active
                                    ? 'var(--accent-soft)'
                                    : 'var(--bg-surface)',
                                  borderColor: active
                                    ? 'var(--accent)'
                                    : 'var(--border-subtle)',
                                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                                }}
                              >
                                <Hash className="w-2.5 h-2.5 opacity-70" />
                                <span>{tag}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Select Toggle for Bulk Edit */}
              <button
                type="button"
                onClick={() => {
                  if (scope.kind === 'channels') {
                    setChannelBulkMode((prev) => {
                      const next = !prev;
                      if (!next) {
                        setSelectedChannelNames(new Set());
                      } else {
                        setBulkMode(false);
                        setSelectedStreamIds(new Set());
                      }
                      return next;
                    });
                  } else {
                    setBulkMode((prev) => {
                      if (prev) setSelectedStreamIds(new Set());
                      return !prev;
                    });
                  }
                }}
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: (
                    scope.kind === 'channels' ? channelBulkMode : bulkMode
                  )
                    ? 'var(--accent-soft)'
                    : 'var(--bg-surface)',
                  borderColor: (
                    scope.kind === 'channels' ? channelBulkMode : bulkMode
                  )
                    ? 'var(--accent)'
                    : 'var(--border-subtle)',
                  color: (scope.kind === 'channels' ? channelBulkMode : bulkMode)
                    ? 'var(--accent)'
                    : 'var(--text-secondary)',
                }}
                aria-pressed={scope.kind === 'channels' ? channelBulkMode : bulkMode}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>Select</span>
                {(scope.kind === 'channels'
                  ? selectedChannelNames.size
                  : selectedStreamIds.size) > 0 && (
                  <span
                    className="font-mono text-[11px] font-semibold px-1 rounded"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                    }}
                  >
                    {scope.kind === 'channels'
                      ? selectedChannelNames.size
                      : selectedStreamIds.size}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Active Filter & Tag Indicator Strip (single scrollable row) */}
          {activeSecondaryFilterCount > 0 && (
            <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5 pt-0.5">
              <span
                className="text-[11px] shrink-0 whitespace-nowrap"
                style={{ color: 'var(--text-muted)' }}
              >
                Filtered:
              </span>
              {minRating > 0 && (
                <button
                  type="button"
                  onClick={() => setMinRating(0)}
                  className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                  }}
                >
                  <span>{minRating}+ ★</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {scope.kind !== 'in-grid' && gridStatusFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setGridStatusFilter('all')}
                  className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                  }}
                >
                  <span>{gridStatusFilter === 'stacked' ? 'In Live Grid' : 'Not In Grid'}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {untaggedOnly && (
                <button
                  type="button"
                  onClick={() => setUntaggedOnly(false)}
                  className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                  }}
                >
                  <span>Untagged</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {scope.kind === 'channels' && pinnedOnlyChannels && (
                <button
                  type="button"
                  onClick={() => setPinnedOnlyChannels(false)}
                  className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                  }}
                >
                  <span>Pinned Only</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {selectedTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleToggleTag(tag)}
                  className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                  }}
                >
                  <span>#{tag}</span>
                  <X className="w-3 h-3" />
                </button>
              ))}
              <button
                type="button"
                onClick={resetSecondaryFilters}
                className="text-[11px] font-medium px-1.5 shrink-0 whitespace-nowrap cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                Clear all
              </button>
            </div>
          )}

          {/* Persistent Horizontal Vault Player Cards Section */}
          {validVaultPlayedSlots.length > 0 && (
            <VaultNowPlayingBar
              slots={validVaultPlayedSlots}
              streamById={vaultStreamById}
              isVaultActive={isActiveView}
              autoPlaySlotIds={autoPlaySlotIds}
              onUpdateSlot={handleUpdateVaultPlayerSlot}
              onUpdateAllSlots={handleUpdateAllVaultPlayerSlots}
              onRemoveSlot={handleRemoveVaultPlayerSlot}
              onClearAll={() => {
                setVaultPlayedSlots([]);
                onNotify('Cleared Now Playing cards');
              }}
              onSaveAsPlaylist={
                onSavePlayedAsPlaylist
                  ? (name, streamIds, slots) => {
                      onSavePlayedAsPlaylist(name, streamIds, slots);
                    }
                  : undefined
              }
              audioTracks={audioTracks}
              audioTrackById={audioTrackById}
              availableAudioTrackIds={availableAudioTrackIds}
              canPullCloudAudio={canPullCloudAudio}
              downloadingAudioIds={downloadingAudioIds}
              onPullAudioStream={onPullAudioStream}
              onRelinkAudioStream={onRelinkAudioStream}
              onNotify={(message, tone) => onNotify(message, tone)}
            />
          )}
        </div>

        {/* Main Scrollable Catalog Area + Floating Folder Drop Dock Wrapper */}
        <div className="flex-1 min-h-0 relative flex flex-col overflow-hidden">
        <div
          ref={mainScrollRef}
          className={
            isChannelsSplitMode
              ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
              : `flex-1 overflow-y-auto px-3 sm:px-6 py-4 ${
                  isDraggingStreams ? 'pb-40' : ''
                }`
          }
        >
          {scope.kind === 'history' ? (
            <StreamVaultHistoryPanel
              streams={streams}
              onPlayStream={(streamId) => handlePlayInVault(streamId)}
              onEditStream={(stream) => handleOpenEditDrawer(stream.id)}
              onRemoveFromHistory={(streamId) => {
                onUpdateStream(streamId, {
                  listenCount: 0,
                  lastListenedAt: null,
                  lastProgressPct: null,
                });
              }}
              onClearAllHistory={() => {
                streams.forEach((s) => {
                  if (
                    (s.listenCount ?? 0) > 0 ||
                    s.lastListenedAt ||
                    s.lastProgressPct != null
                  ) {
                    onUpdateStream(s.id, {
                      listenCount: 0,
                      lastListenedAt: null,
                      lastProgressPct: null,
                    });
                  }
                });
              }}
              onNotify={onNotify}
            />
          ) : scope.kind === 'channels' ? (
            <StreamChannelsOverview
              channels={channelsOverviewData}
              folders={folders}
              viewMode={channelsViewMode}
              cardDensity={cardDensity}
              wrapTitle={wrapTitle}
              onRegisterChannelSectionDrop={handleRegisterChannelSectionDrop}
              collapseUnpinned={collapseUnpinnedChannels}
              onToggleCollapseUnpinned={() => setCollapseUnpinnedChannels((v) => !v)}
              isCustomChannelSort={isCustomChannelSort}
              isCustomStreamSort={isCustomSort}
              searchQuery={searchQuery}
              activeIdSet={activeIdSet}
              bulkMode={bulkMode}
              selectedStreamIds={selectedStreamIds}
              channelBulkMode={channelBulkMode}
              selectedChannelNames={selectedChannelNames}
              brokenThumbs={brokenThumbs}
              onBrokenThumb={handleBrokenThumb}
              onOpenInlinePopover={handleOpenInlinePopover}
              activeStreamDropTarget={activeDropTarget}
              activeDragStreamIds={activeDragStreamIds}
              isDraggingStreams={isDraggingStreams}
              onStreamPointerDown={handleStreamPointerDown}
              shouldSuppressStreamClick={shouldSuppressClick}
              draggingChannelName={draggingChannelName}
              activeChannelDropTarget={activeChannelDropTarget}
              onChannelPointerDown={handleChannelPointerDown}
              shouldSuppressChannelClick={shouldSuppressChannelClick}
              mainScrollRef={mainScrollRef}
              splitListScrollRef={splitListScrollRef}
              splitDetailScrollRef={splitDetailScrollRef}
              onToggleSelectStream={toggleSelectStream}
              onToggleSelectChannel={toggleSelectChannel}
              onSelectAllChannels={() =>
                setSelectedChannelNames(new Set(channelsOverviewData.map((c) => c.name)))
              }
              onClearChannelSelection={() => setSelectedChannelNames(new Set())}
              onCloseChannelBulkMode={() => {
                setChannelBulkMode(false);
                setSelectedChannelNames(new Set());
              }}
              onBulkMergeSelectedChannels={() => {
                const selected = channelsOverviewData.filter((c) =>
                  selectedChannelNames.has(c.name),
                );
                if (selected.length < 2) return;
                setPendingChannelMerge({
                  mode: 'bulk-merge',
                  sourceChannels: selected.map((c) => ({
                    name: c.name,
                    count: c.streams.length,
                  })),
                  suggestedTargetName: selected[0].name,
                });
              }}
              onBulkBatchEditChannels={() => {
                const selected = Array.from(selectedChannelNames);
                if (selected.length === 0) return;
                setChannelBatchTargets(selected);
              }}
              onBulkTogglePinChannels={() => {
                if (!onUpdateChannelMeta) return;
                const selected = Array.from(selectedChannelNames);
                if (selected.length === 0) return;
                const allPinned = selected.every((n) => Boolean(channelConfigs[n]?.pinned));
                for (const ch of selected) {
                  onUpdateChannelMeta(ch, { pinned: !allPinned });
                }
                onNotify(
                  allPinned
                    ? `Unpinned ${selected.length} channels`
                    : `Pinned ${selected.length} channels to top`,
                  'success',
                );
              }}
              onBulkLoadSelectedChannels={() => {
                const set = selectedChannelNames;
                const ids = channelsOverviewData
                  .filter((c) => set.has(c.name))
                  .flatMap((c) => c.streams.map((s) => s.id));
                if (ids.length === 0) return;
                onLoadStreamsToGrid(ids, 'replace', `${set.size} Channels`);
              }}
              onBulkDeleteSelectedChannels={() => {
                const selected = Array.from(selectedChannelNames).map((name) => {
                  const entry = allChannelsDirectory.find((c) => c.name === name);
                  return { name, count: entry?.count ?? 0 };
                });
                if (selected.length === 0) return;
                setChannelDeleteTargets(selected);
              }}
              onOpenChannel={(channelName) =>
                setScope({ kind: 'channel', channel: channelName })
              }
              onEditStream={(streamId) =>
                setDrawerState({ open: true, mode: 'edit', streamId })
              }
              onAddStreamInChannel={(channelName, defaultTopic) =>
                setDrawerState({
                  open: true,
                  mode: 'create',
                  defaultChannel:
                    channelName === 'Unknown Channel' ? '' : channelName,
                  defaultTopic: defaultTopic || undefined,
                })
              }
              onStackStream={onStackStream}
              onToggleStreamInGrid={onToggleStreamInGrid}
              onUpdateStream={onUpdateStream}
              onIncrementListen={onIncrementListen}
              onLoadStreamsToGrid={(ids, mode, label) =>
                onLoadStreamsToGrid(ids, mode, label)
              }
              onTogglePinChannel={handleTogglePinChannel}
              onRequestRenameChannel={handleRequestRenameChannel}
              onOpenChannelSettings={(channelName) =>
                setChannelSettingsTarget(channelName)
              }
              onOpenChannelBatchEdit={(channelName) =>
                setChannelBatchTargets([channelName])
              }
              onOpenChannelDelete={(channelName) => {
                const entry = allChannelsDirectory.find((c) => c.name === channelName);
                setChannelDeleteTargets([
                  { name: channelName, count: entry?.count ?? 0 },
                ]);
              }}
              vaultPlayedIdSet={vaultPlayedIdSet}
              onPlayInVault={handlePlayInVault}
              onOpenStreamContextMenu={handleOpenVaultCardContextMenu}
              audioTracks={audioTracks}
              audioTrackById={audioTrackById}
              availableAudioTrackIds={availableAudioTrackIds}
              canPullCloudAudio={canPullCloudAudio}
              downloadingAudioIds={downloadingAudioIds}
              onPullAudioStream={onPullAudioStream}
              onRelinkAudioStream={onRelinkAudioStream}
            />
          ) : visibleStreams.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
              <div
                className="w-11 h-11 rounded-xl border flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <MonitorPlay className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-sm font-bold">
                  {streams.length === 0 ? 'Your Vault is empty' : 'No matching streams'}
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {streams.length === 0
                    ? 'Save YouTube subliminals, frequencies, and ambient videos here to organize them by folder, topic, and channel.'
                    : 'Try clearing your search or tag filters, or add a new URL to this view.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {(searchQuery ||
                  activeSecondaryFilterCount > 0 ||
                  groupBy !== 'none' ||
                  scope.kind !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      resetSecondaryFilters();
                      setGroupBy('none');
                      setScope({ kind: 'all' });
                    }}
                    className="h-9 px-3.5 rounded-lg border text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    Reset Filters
                  </button>
                )}
                {onOpenAudioPicker && (
                  <button
                    type="button"
                    onClick={onOpenAudioPicker}
                    className="h-9 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Headphones className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    <span>Import Audio</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDrawerState({ open: true, mode: 'create' })}
                  className="h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add URL</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {viewMode === 'grid' ? (
                /* GRID CARDS VIEW (Flat or Grouped, Standard or Compact Density) */
                renderedGroupedStreams ? (
                  <div className="space-y-6 max-w-[1800px]">
                    {renderedGroupedStreams.map((group, idx) => (
                      <section key={group.name} className="space-y-2.5">
                        {renderGroupHeader(group)}
                        <div
                          ref={idx === 0 ? gridRef : undefined}
                          className={
                            isCompactDensity
                              ? 'grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5'
                              : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4'
                          }
                        >
                          {group.items.map(renderStreamCard)}
                        </div>
                      </section>
                    ))}
                  </div>
                ) : (
                  <div
                    ref={gridRef}
                    className={
                      isCompactDensity
                        ? 'grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 max-w-[1800px]'
                        : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 max-w-[1800px]'
                    }
                  >
                    {renderedStreams.map(renderStreamCard)}
                  </div>
                )
              ) : /* ACTIVE VIEWPORT ONLY: MOBILE COMPACT LIST OR DESKTOP DENSE TABLE */
              renderedGroupedStreams ? (
                <div className="space-y-6 max-w-[1800px]">
                  {renderedGroupedStreams.map((group) => (
                    <section key={group.name} className="space-y-2">
                      {renderGroupHeader(group)}
                      {isDesktopViewport
                        ? renderDesktopTableContainer(group.items)
                        : renderMobileListContainer(group.items)}
                    </section>
                  ))}
                </div>
              ) : isDesktopViewport ? (
                renderDesktopTableContainer(renderedStreams)
              ) : (
                renderMobileListContainer(renderedStreams)
              )}

              {hasMoreStreams && (
                <div
                  ref={loadMoreSentinelRef}
                  className="py-5 flex items-center justify-center"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleLimit((prev) =>
                        Math.min(visibleStreams.length, prev + STREAM_BATCH_SIZE),
                      )
                    }
                    className="h-8 px-3.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    Load more ({visibleStreams.length - visibleLimit} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Floating Folder & "More" Drag-and-Drop Dock */}
        <FloatingStreamFolderDropDock
          visible={isDraggingStreams}
          folders={folders}
          memberFolderIds={trayMemberFolderIds}
          dockScrollRef={dockScrollRef}
          activePointerDropTarget={activeDropTarget}
        />
        </div>
      </div>

      {/* Add / Edit Stream Modal (desktop) / Sheet (mobile) */}
      {isActiveView && drawerState.open && (
        <StreamItemQuickEditModal
          mode={drawerState.mode}
          stream={editingStream}
          allStreams={streams}
          folders={folders}
          inGrid={editingStream ? activeIdSet.has(editingStream.id) : false}
          defaultFolderId={scope.kind === 'folder' ? scope.folderId : null}
          defaultTopic={
            drawerState.mode === 'create' && drawerState.defaultTopic !== undefined
              ? drawerState.defaultTopic
              : scope.kind === 'topic'
                ? scope.topic
                : scope.kind === 'channel'
                  ? channelConfigs[scope.channel]?.defaultTopic
                  : undefined
          }
          defaultChannel={
            drawerState.mode === 'create' && drawerState.defaultChannel !== undefined
              ? drawerState.defaultChannel
              : scope.kind === 'channel' && scope.channel !== 'Unknown Channel'
                ? scope.channel
                : undefined
          }
          audioTrack={
            editingStream
              ? resolveAudioMetaForStream(editingStream).matchedTrack
              : null
          }
          isAudioAvailable={
            editingStream
              ? resolveAudioMetaForStream(editingStream).isAudioFileAvailable
              : true
          }
          canPullCloudAudio={canPullCloudAudio}
          isPullingAudio={
            editingStream
              ? resolveAudioMetaForStream(editingStream).isPullingAudio
              : false
          }
          onPullAudio={
            editingStream && onPullAudioStream
              ? () => onPullAudioStream(editingStream)
              : undefined
          }
          onRelinkAudio={
            editingStream && onRelinkAudioStream
              ? () => onRelinkAudioStream(editingStream)
              : undefined
          }
          onClose={() => setDrawerState({ open: false })}
          onCreate={onAddStream}
          onUpdate={onUpdateStream}
          onDelete={onDeleteStream}
          onToggleInGrid={onToggleStreamInGrid}
          onAddFolder={(name, parentId) => onAddFolder(name, parentId ?? null)}
          onNotify={onNotify}
        />
      )}

      {/* Floating Bottom Action Bar for Bulk Edit */}
      {bulkMode && selectedStreamIds.size > 0 && !isDraggingStreams && (
        <StreamVaultBulkBar
          selectedCount={selectedStreamIds.size}
          totalVisibleCount={visibleStreams.length}
          onSelectAll={() => setSelectedStreamIds(new Set(visibleStreams.map((s) => s.id)))}
          onClearSelection={() => setSelectedStreamIds(new Set())}
          onOpenBulkEditAll={() => setBulkModalType('edit-all')}
          onOpenBulkChannel={() => setBulkModalType('channel')}
          onOpenBulkTopic={() => setBulkModalType('topic')}
          onOpenBulkTags={() => setBulkModalType('tags')}
          onOpenBulkFolders={() => setBulkModalType('folders')}
          onBulkFavorite={handleBulkFavorite}
          onOpenBulkRating={() => setBulkModalType('rating')}
          onBulkLoadToGrid={handleBulkLoadToGrid}
          onBulkStackToTab={handleBulkStackToTab}
          onBulkDelete={() => setBulkModalType('delete')}
          onCloseBulkMode={() => {
            setBulkMode(false);
            setSelectedStreamIds(new Set());
          }}
        />
      )}

      {/* Bulk Edit Modal */}
      <StreamVaultBulkModal
        type={bulkModalType}
        selectedCount={selectedStreamIds.size}
        folders={folders}
        existingChannels={existingChannels}
        existingTopics={existingTopics}
        existingTags={existingTags}
        onClose={() => setBulkModalType(null)}
        onApplyChannel={handleBulkApplyChannel}
        onApplyTopic={handleBulkApplyTopic}
        onApplyTags={handleBulkApplyTags}
        onApplyFolders={handleBulkApplyFolders}
        onApplyRating={handleBulkApplyRating}
        onApplyBulkEdit={handleBulkApplyEditAll}
        onConfirmDelete={handleBulkConfirmDelete}
      />

      {/* Folder Drop Add/Move/Remove Modal */}
      <StreamFolderDropActionModal
        pendingDrop={pendingFolderDrop}
        onAdd={handleConfirmDropAdd}
        onMove={handleConfirmDropMove}
        onRemove={handleConfirmDropRemove}
        onCancel={() => setPendingFolderDrop(null)}
      />

      {/* "More" Folder Picker Modal */}
      <StreamFolderPickerModal
        streamIds={folderPickerStreamIds}
        streams={streams}
        folders={folders}
        onAddFolder={(name, parentId) => onAddFolder(name, parentId ?? null)}
        onApply={handleApplyFolderPicker}
        onClose={() => setFolderPickerStreamIds(null)}
      />

      {/* Edit Folder Name & Expanded Icon Picker Modal */}
      <StreamFolderEditModal
        folder={editingFolderId ? folderById.get(editingFolderId) ?? null : null}
        onClose={() => setEditingFolderId(null)}
        onSave={(folderId, patch) => {
          if (onUpdateFolder) {
            onUpdateFolder(folderId, patch);
          } else {
            onRenameFolder(folderId, patch.name);
          }
        }}
      />

      {/* Channel Management Modals */}
      <ChannelSettingsModal
        channelName={channelSettingsTarget}
        meta={channelSettingsTarget ? channelConfigs[channelSettingsTarget] : undefined}
        existingTopics={existingTopics}
        onClose={() => setChannelSettingsTarget(null)}
        onSave={(channelName, patch, nextTitle) => {
          if (!onUpdateChannelMeta) return;
          if (nextTitle && nextTitle !== channelName) {
            if (onRenameOrMergeChannels) {
              onRenameOrMergeChannels([channelName], nextTitle);
            }
            onUpdateChannelMeta(nextTitle, patch);
            if (scope.kind === 'channel' && scope.channel === channelName) {
              setScope({ kind: 'channel', channel: nextTitle });
            }
            onNotify(`Saved channel “${nextTitle}”`, 'success');
          } else {
            onUpdateChannelMeta(channelName, patch);
            onNotify(`Saved channel settings for “${channelName}”`, 'success');
          }
        }}
      />

      <ChannelRenameMergeModal
        pending={pendingChannelMerge}
        existingChannels={allChannelsDirectory.map((c) => ({
          name: c.name,
          count: c.count,
        }))}
        onClose={() => setPendingChannelMerge(null)}
        onConfirm={executeRenameOrMergeChannels}
      />

      <ChannelBatchEditModal
        channelNames={channelBatchTargets}
        affectedStreamCount={channelBatchAffectedCount}
        existingTopics={existingTopics}
        existingTags={existingTags}
        onClose={() => setChannelBatchTargets(null)}
        onApply={handleBatchUpdateChannelsApply}
      />

      <ChannelDeleteModal
        targets={channelDeleteTargets}
        onClose={() => setChannelDeleteTargets(null)}
        onConfirm={handleDeleteChannelsConfirm}
      />

      {/* Mobile Controls & Scope Actions Bottom Sheets */}
      <StreamVaultControlsSheet
        open={mobileControlsOpen}
        onClose={() => setMobileControlsOpen(false)}
        section={mobileControlsSection}
        scope={scope}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        cardDensity={cardDensity}
        onChangeCardDensity={setCardDensity}
        wrapTitle={wrapTitle}
        onChangeWrapTitle={setWrapTitle}
        sortBy={sortBy}
        onChangeSortBy={setSortBy}
        groupBy={groupBy}
        onChangeGroupBy={setGroupBy}
        channelsViewMode={channelsViewMode}
        onChangeChannelsViewMode={setChannelsViewMode}
        channelSortBy={channelSortBy}
        onChangeChannelSortBy={setChannelSortBy}
        pinnedOnlyChannels={pinnedOnlyChannels}
        onTogglePinnedOnlyChannels={() => setPinnedOnlyChannels((v) => !v)}
        collapseUnpinnedChannels={collapseUnpinnedChannels}
        onToggleCollapseUnpinnedChannels={() => setCollapseUnpinnedChannels((v) => !v)}
        existingTags={existingTags}
        selectedTags={selectedTags}
        onToggleTag={handleToggleTag}
        minRating={minRating}
        onChangeMinRating={setMinRating}
        gridStatusFilter={gridStatusFilter}
        onChangeGridStatusFilter={setGridStatusFilter}
        untaggedOnly={untaggedOnly}
        onToggleUntaggedOnly={() => setUntaggedOnly((v) => !v)}
        onResetFilters={resetSecondaryFilters}
      />

      <StreamVaultScopeActionsSheet
        open={mobileScopeActionsOpen}
        onClose={() => setMobileScopeActionsOpen(false)}
        scope={scope}
        scopeTitle={scopeMeta.title}
        visibleCount={visibleStreams.length}
        canBatchLoad={scopeMeta.canBatchLoad}
        onLoadStack={() =>
          onLoadStreamsToGrid(
            visibleStreams.map((s) => s.id),
            'replace',
            scopeMeta.title,
          )
        }
        onLayerStack={() =>
          onLoadStreamsToGrid(
            visibleStreams.map((s) => s.id),
            'append',
            scopeMeta.title,
          )
        }
        activeStreamsCount={activeStreams.length}
        isAllPaused={isAllPaused}
        allActiveMuted={allActiveMuted}
        onTogglePauseAll={onTogglePauseAll}
        onToggleViewMute={onToggleViewMute}
        onClearStack={onClearStack}
        onEditFolder={
          scope.kind === 'folder' && currentFolder
            ? () => setEditingFolderId(currentFolder.id)
            : undefined
        }
        onStartNewSubfolder={
          scope.kind === 'folder' && currentFolder
            ? () => {
                setCreatingSubfolder(true);
                setSubfolderDraft('');
              }
            : undefined
        }
        onOpenAddStreamsToFolder={
          scope.kind === 'folder' && currentFolder
            ? () => setAddingStreamsToFolderId(currentFolder.id)
            : undefined
        }
        onStartRenameTopic={
          scope.kind === 'topic' && onRenameTopic
            ? () => {
                setTopicRenameDraft(
                  scope.topic === 'Uncategorized' ? '' : scope.topic,
                );
                setRenamingTopic(true);
              }
            : undefined
        }
        onOpenTopicIconModal={
          scope.kind === 'topic' && onSetTopicIcon
            ? () => setTopicIconModalTarget(scope.topic)
            : undefined
        }
        channelPinned={
          scope.kind === 'channel'
            ? Boolean(channelConfigs[scope.channel]?.pinned)
            : false
        }
        channelFavTopCount={singleChannelFavTopIds.length}
        onLoadChannelFavTop={
          scope.kind === 'channel' && singleChannelFavTopIds.length > 0
            ? () =>
                onLoadStreamsToGrid(
                  singleChannelFavTopIds,
                  'replace',
                  `${scope.channel} · Favorites & Top`,
                )
            : undefined
        }
        onTogglePinChannel={
          scope.kind === 'channel'
            ? () => handleTogglePinChannel(scope.channel)
            : undefined
        }
        onStartRenameChannel={
          scope.kind === 'channel'
            ? () => {
                setSingleChannelRenameDraft(
                  scope.channel === 'Unknown Channel' ? '' : scope.channel,
                );
                setRenamingSingleChannel(true);
              }
            : undefined
        }
        onBatchEditChannel={
          scope.kind === 'channel'
            ? () => setChannelBatchTargets([scope.channel])
            : undefined
        }
        onOpenChannelSettings={
          scope.kind === 'channel'
            ? () => setChannelSettingsTarget(scope.channel)
            : undefined
        }
        onDeleteChannel={
          scope.kind === 'channel'
            ? () => {
                const entry = allChannelsDirectory.find(
                  (c) => c.name === scope.channel,
                );
                setChannelDeleteTargets([
                  {
                    name: scope.channel,
                    count: entry?.count ?? visibleStreams.length,
                  },
                ]);
              }
            : undefined
        }
        onOpenCreateDrawer={() => setDrawerState({ open: true, mode: 'create' })}
        onOpenAudioPicker={onOpenAudioPicker}
        onOpenCleanup={
          streams.length > 0
            ? () => {
                setCleanupInitialTab('duplicates');
                setCleanupModalOpen(true);
              }
            : undefined
        }
        onOpenLinkHealth={
          streams.length > 0
            ? () => {
                setCleanupInitialTab('health');
                setCleanupModalOpen(true);
              }
            : undefined
        }
        onOpenRules={() => setRulesModalOpen(true)}
      />

      {/* Duplicate, Orphan & Link Health Cleanup Helper Modal */}
      <StreamVaultCleanupModal
        open={cleanupModalOpen}
        onClose={() => setCleanupModalOpen(false)}
        initialTab={cleanupInitialTab}
        streams={streams}
        folders={folders}
        availableAudioTrackIds={availableAudioTrackIds}
        onUpdateStream={onUpdateStream}
        onDeleteStream={onDeleteStream}
        onToast={(msg) => onNotify(msg, 'success')}
      />

      {/* Auto-Categorization Rules Modal */}
      <StreamVaultRulesModal
        open={rulesModalOpen}
        onClose={() => setRulesModalOpen(false)}
        streams={streams}
        folders={folders}
        existingTopics={existingTopics}
        existingTags={existingTags}
        onUpdateStream={onUpdateStream}
        onNotify={onNotify}
      />

      {/* Split Mode Drop-to-New-Channel Prompt Modal */}
      {pendingNewChannelDropIds &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Create new channel"
          >
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
              onClick={() => setPendingNewChannelDropIds(null)}
              aria-hidden="true"
            />
            <div
              className="relative z-10 w-full max-w-sm rounded-2xl border p-5 shadow-2xl space-y-4"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-strong)',
                boxShadow: 'var(--shadow-popover)',
              }}
            >
              <div className="space-y-1">
                <h3 className="font-display text-sm font-bold">New Channel</h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Move {pendingNewChannelDropIds.length}{' '}
                  {pendingNewChannelDropIds.length === 1 ? 'stream' : 'streams'} into a new channel.
                </p>
              </div>
              <input
                type="text"
                autoFocus
                value={newChannelDropDraft}
                onChange={(e) => setNewChannelDropDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newChannelDropDraft.trim()) {
                    const target = newChannelDropDraft.trim();
                    for (const id of pendingNewChannelDropIds) {
                      onUpdateStream(id, { channel: target });
                    }
                    onNotify(
                      `Moved ${pendingNewChannelDropIds.length} ${pendingNewChannelDropIds.length === 1 ? 'stream' : 'streams'} to “${target}”`,
                      'success',
                    );
                    if (bulkMode && pendingNewChannelDropIds.length > 1) {
                      setSelectedStreamIds(new Set());
                      setBulkMode(false);
                    }
                    setPendingNewChannelDropIds(null);
                  }
                  if (e.key === 'Escape') {
                    setPendingNewChannelDropIds(null);
                  }
                }}
                placeholder="e.g. Deep Ambient"
                className="w-full h-9 px-3 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingNewChannelDropIds(null)}
                  className="h-8 px-3 rounded-lg text-xs cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!newChannelDropDraft.trim()}
                  onClick={() => {
                    const target = newChannelDropDraft.trim();
                    if (!target) return;
                    for (const id of pendingNewChannelDropIds) {
                      onUpdateStream(id, { channel: target });
                    }
                    onNotify(
                      `Moved ${pendingNewChannelDropIds.length} ${pendingNewChannelDropIds.length === 1 ? 'stream' : 'streams'} to “${target}”`,
                      'success',
                    );
                    if (bulkMode && pendingNewChannelDropIds.length > 1) {
                      setSelectedStreamIds(new Set());
                      setBulkMode(false);
                    }
                    setPendingNewChannelDropIds(null);
                  }}
                  className="h-8 px-4 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  Move Streams
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Folder Add Existing Streams Modal */}
      <StreamFolderAddStreamsModal
        folder={
          addingStreamsToFolderId
            ? folderById.get(addingStreamsToFolderId) ?? null
            : null
        }
        streams={streams}
        onClose={() => setAddingStreamsToFolderId(null)}
        onAddStreams={handleAddExistingStreamsToFolder}
      />

      {/* Topic Icon Picker Modal */}
      <StreamTopicIconModal
        topicName={topicIconModalTarget}
        currentIcon={
          topicIconModalTarget
            ? topicIcons[topicIconModalTarget.trim().toLowerCase()]
            : undefined
        }
        onClose={() => setTopicIconModalTarget(null)}
        onSelectIcon={(topic, icon) => {
          if (onSetTopicIcon) onSetTopicIcon(topic, icon);
        }}
      />

      <StreamInlinePopover
        state={inlinePopover}
        stream={
          inlinePopover
            ? streams.find((s) => s.id === inlinePopover.streamId) ?? null
            : null
        }
        allChannels={allChannelsDirectory.map((c) => ({
          name: c.name,
          count: c.count,
        }))}
        existingTopics={existingTopics}
        existingTags={existingTags}
        folders={folders}
        onUpdateStream={onUpdateStream}
        onAddFolder={(name, parentId) => onAddFolder(name, parentId ?? null)}
        onClose={() => setInlinePopover(null)}
      />

      {isActiveView &&
        vaultCardContextMenu &&
        (() => {
          const targetStream = vaultStreamById.get(vaultCardContextMenu.streamId);
          if (!targetStream) return null;
          const targetAudioMeta = resolveAudioMetaForStream(targetStream);
          return (
            <VaultCardContextMenu
              x={vaultCardContextMenu.x}
              y={vaultCardContextMenu.y}
              stream={targetStream}
              folders={folders}
              inGrid={activeIdSet.has(targetStream.id)}
              inVaultPlayer={vaultPlayedIdSet.has(targetStream.id)}
              isAudioFileAvailable={targetAudioMeta.isAudioFileAvailable}
              canPullCloudAudio={canPullCloudAudio}
              isPullingAudio={targetAudioMeta.isPullingAudio}
              onPullAudio={
                onPullAudioStream
                  ? () => onPullAudioStream(targetStream)
                  : undefined
              }
              onRelinkAudio={
                onRelinkAudioStream
                  ? () => onRelinkAudioStream(targetStream)
                  : undefined
              }
              onOpenInAudio={
                targetAudioMeta.matchedTrack?.id || targetStream.audioTrackId
                  ? () =>
                      emitDomainJump({
                        sourceKind: 'audio',
                        sourceId:
                          targetAudioMeta.matchedTrack?.id ||
                          targetStream.audioTrackId ||
                          '',
                        viewId: 'audio',
                      })
                  : undefined
              }
              onClose={() => setVaultCardContextMenu(null)}
              onPlayInVault={() => handlePlayInVault(targetStream.id)}
              onEditDetails={() => handleOpenEditDrawer(targetStream.id)}
              onToggleInGrid={() => onToggleStreamInGrid(targetStream.id)}
              onLayerStream={() => onStackStream(targetStream.id)}
              onToggleFavorite={() =>
                handleToggleFavoriteStream(targetStream.id, !targetStream.favorite)
              }
              onSetRating={(nextRating) => handleSetRatingStream(targetStream.id, nextRating)}
              onToggleFolder={(folderId) => {
                const current = targetStream.folderIds ?? [];
                const nextFolders = current.includes(folderId)
                  ? current.filter((id) => id !== folderId)
                  : [...current, folderId];
                onUpdateStream(targetStream.id, { folderIds: nextFolders });
              }}
              onCopyUrl={() => {
                void handleCopyVaultStreamUrl(targetStream);
              }}
              onDeleteStream={() => {
                onDeleteStream(targetStream.id);
                onNotify(
                  `Deleted “${targetStream.customLabel || targetStream.title}”`,
                  'success',
                );
              }}
            />
          );
        })()}

      {renderDragPreview()}
      {renderChannelDragPreview()}
    </div>
  );
};
