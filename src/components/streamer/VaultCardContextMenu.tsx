import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronRight,
  CloudDownload,
  Copy,
  Folder,
  Headphones,
  Layers,
  Link2,
  Pencil,
  Play,
  Plus,
  Square,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { StreamFolder, StreamItem } from '../../types';
import { isAudioStreamItem } from '../../utils/streamerAudio';
import { getYouTubeWatchUrl } from '../../utils/youtube';

interface VaultCardContextMenuProps {
  x: number;
  y: number;
  stream: StreamItem;
  folders?: StreamFolder[];
  inGrid: boolean;
  inVaultPlayer: boolean;
  isAudioFileAvailable?: boolean;
  canPullCloudAudio?: boolean;
  isPullingAudio?: boolean;
  onPullAudio?: () => void;
  onRelinkAudio?: () => void;
  onOpenInAudio?: () => void;
  onClose: () => void;
  onPlayInVault: () => void;
  onEditDetails: () => void;
  onToggleInGrid: () => void;
  onLayerStream: () => void;
  onToggleFavorite: () => void;
  onSetRating?: (rating: number) => void;
  onToggleFolder?: (folderId: string) => void;
  onCopyUrl: () => void;
  onDeleteStream: () => void;
}

export const VaultCardContextMenu: React.FC<VaultCardContextMenuProps> = ({
  x,
  y,
  stream,
  folders = [],
  inGrid,
  inVaultPlayer,
  isAudioFileAvailable = true,
  canPullCloudAudio = false,
  isPullingAudio = false,
  onPullAudio,
  onRelinkAudio,
  onOpenInAudio,
  onClose,
  onPlayInVault,
  onEditDetails,
  onToggleInGrid,
  onLayerStream,
  onToggleFavorite,
  onSetRating,
  onToggleFolder,
  onCopyUrl,
  onDeleteStream,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [foldersExpanded, setFoldersExpanded] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    setConfirmDelete(false);
    setFoldersExpanded(false);
  }, [stream.id]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const displayTitle = stream.customLabel || stream.title;
  const isAudio = isAudioStreamItem(stream);
  const watchUrl = getYouTubeWatchUrl(stream);
  const rating = stream.rating ?? 0;
  const listens = stream.listenCount ?? 0;
  const streamFolderIds = stream.folderIds ?? [];

  const menuWidth = 248;
  const approxMenuHeight = inGrid ? 420 : 388;
  const safeX =
    typeof window !== 'undefined'
      ? Math.min(Math.max(8, x), Math.max(8, window.innerWidth - menuWidth - 8))
      : x;
  const safeY =
    typeof window !== 'undefined'
      ? Math.min(
          Math.max(8, y),
          Math.max(8, window.innerHeight - approxMenuHeight - 8),
        )
      : y;

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    const handleScrollOrResize = (e: Event) => {
      if (isMobile) return;
      if (
        e.type === 'scroll' &&
        e.target instanceof Node &&
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      onClose();
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [onClose, isMobile]);

  const itemCls = isMobile
    ? 'w-full h-11 px-3 rounded-xl text-[13px] font-medium flex items-center gap-2.5 text-left transition-colors cursor-pointer active:bg-[var(--bg-surface-hover)]'
    : 'w-full h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-2 text-left transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]';

  if (typeof document === 'undefined') return null;

  const menuContent = (
    <>
      {/* Mobile drag handle */}
      {isMobile && (
        <div className="flex justify-center pt-2 pb-1 shrink-0">
          <div
            className="w-9 h-1 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
        </div>
      )}

      {/* Header */}
      <div
        className={`border-b flex items-start justify-between gap-2 ${
          isMobile ? 'px-4 py-2.5 mb-1' : 'px-2.5 py-1.5 mb-1'
        }`}
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="min-w-0 flex-1">
          <div
            className={`font-semibold truncate ${isMobile ? 'text-sm' : 'text-xs'}`}
            style={{ color: 'var(--text-primary)' }}
            title={displayTitle}
          >
            {displayTitle}
          </div>
          <div
            className="text-[10px] truncate font-mono tabular-nums flex items-center gap-1.5 mt-0.5"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="truncate">
              {stream.channel || (isAudio ? 'Audio Studio' : 'YouTube')}
            </span>
            {inGrid && <span>· Stacked</span>}
            {listens > 0 && (
              <span className="inline-flex items-center gap-0.5 shrink-0">
                · <Headphones className="w-2.5 h-2.5" /> {listens}
              </span>
            )}
          </div>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scrollable body */}
      <div className={`overflow-y-auto space-y-0.5 ${isMobile ? 'px-2 pb-4 max-h-[70dvh]' : ''}`}>
        {/* Play in Vault / Stop in Vault */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onPlayInVault();
            onClose();
          }}
          className={itemCls}
          style={{
            color: inVaultPlayer ? 'var(--accent)' : 'var(--text-primary)',
            backgroundColor: inVaultPlayer ? 'var(--accent-soft)' : undefined,
          }}
        >
          {inVaultPlayer ? (
            <Square
              className="w-3.5 h-3.5 shrink-0 fill-current"
              style={{ color: 'var(--accent)' }}
            />
          ) : (
            <Play
              className="w-3.5 h-3.5 shrink-0 fill-current"
              style={{ color: 'var(--accent)' }}
            />
          )}
          <span>{inVaultPlayer ? 'Stop in Vault' : 'Play in Vault'}</span>
        </button>

        {/* Stack / Unstack */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onToggleInGrid();
            onClose();
          }}
          className={itemCls}
          style={{ color: 'var(--text-primary)' }}
        >
          {inGrid ? (
            <X
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: 'var(--text-secondary)' }}
            />
          ) : (
            <Plus
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: 'var(--accent)' }}
            />
          )}
          <span>{inGrid ? 'Unstack' : 'Stack'}</span>
        </button>

        {/* + Layer (only when already stacked) */}
        {inGrid && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onLayerStream();
              onClose();
            }}
            className={itemCls}
            style={{ color: 'var(--accent)' }}
          >
            <Layers
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: 'var(--accent)' }}
            />
            <span>+ Layer</span>
          </button>
        )}

        {/* Edit Details */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onEditDetails();
            onClose();
          }}
          className={itemCls}
          style={{ color: 'var(--text-primary)' }}
        >
          <Pencil
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: 'var(--text-secondary)' }}
          />
          <span>Edit Details</span>
        </button>

        <div
          className="my-1 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        />

        {/* Rate 1–5 Stars */}
        {onSetRating && (
          <div className={isMobile ? 'px-3 py-2 flex items-center justify-between gap-2' : 'px-2.5 py-1.5 flex items-center justify-between gap-2'}>
            <span className={isMobile ? 'text-xs font-medium' : 'text-[11px] font-medium'} style={{ color: 'var(--text-secondary)' }}>
              Rate
            </span>
            <div className="flex items-center gap-0.5" role="group" aria-label="Rate stream">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => onSetRating(rating === star ? 0 : star)}
                  className={`${isMobile ? 'w-8 h-8' : 'w-6 h-6'} rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors`}
                  style={{
                    color: star <= rating ? 'var(--warning)' : 'var(--border-strong)',
                  }}
                  aria-label={`Set rating to ${star}`}
                >
                  <Star
                    className={`${isMobile ? 'w-4 h-4' : 'w-3.5 h-3.5'} ${star <= rating ? 'fill-current' : ''}`}
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Folders expandable section */}
        {onToggleFolder && (
          <div>
            <button
              type="button"
              onClick={() => setFoldersExpanded((prev) => !prev)}
              className={itemCls}
              style={{ color: 'var(--text-primary)' }}
              aria-expanded={foldersExpanded}
            >
              <Folder
                className="w-3.5 h-3.5 shrink-0"
                style={{
                  color: streamFolderIds.length > 0 ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              />
              <span className="flex-1 truncate">
                Folders{streamFolderIds.length > 0 ? ` (${streamFolderIds.length})` : ''}
              </span>
              {foldersExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              )}
            </button>
            {foldersExpanded && (
              <div
                className={`mt-0.5 mb-1 rounded-lg border p-1 space-y-0.5 max-h-40 overflow-y-auto ${
                  isMobile ? 'mx-2' : 'mx-1'
                }`}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {folders.length === 0 ? (
                  <div className="px-2 py-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    No folders yet
                  </div>
                ) : (
                  folders.map((folder) => {
                    const checked = streamFolderIds.includes(folder.id);
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => onToggleFolder(folder.id)}
                        className={`w-full px-2 rounded-md flex items-center gap-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                          isMobile ? 'h-9 text-xs' : 'h-7 text-[11px]'
                        }`}
                        style={{
                          color: checked ? 'var(--accent)' : 'var(--text-primary)',
                        }}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: checked ? 'var(--accent)' : 'transparent',
                            borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
                            color: 'var(--accent-fg)',
                          }}
                        >
                          {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </span>
                        <span className="truncate">{folder.name}</span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* Favorite / Unfavorite */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onToggleFavorite();
            onClose();
          }}
          className={itemCls}
          style={{ color: 'var(--text-primary)' }}
        >
          <Star
            className={`w-3.5 h-3.5 shrink-0 ${stream.favorite ? 'fill-current' : ''}`}
            style={{
              color: stream.favorite ? 'var(--warning)' : 'var(--text-secondary)',
            }}
          />
          <span>{stream.favorite ? 'Unfavorite' : 'Favorite'}</span>
        </button>

        {/* Audio-specific Pull / Relink / Open in Audio Studio */}
        {isAudio && !isAudioFileAvailable && canPullCloudAudio && onPullAudio && (
          <button
            type="button"
            role="menuitem"
            disabled={isPullingAudio}
            onClick={() => {
              onPullAudio();
              onClose();
            }}
            className={`${itemCls} disabled:opacity-45`}
            style={{ color: 'var(--warning)' }}
          >
            <CloudDownload className="w-3.5 h-3.5 shrink-0" />
            <span>{isPullingAudio ? 'Pulling Audio…' : 'Pull Audio from R2'}</span>
          </button>
        )}

        {isAudio && onRelinkAudio && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onRelinkAudio();
              onClose();
            }}
            className={itemCls}
            style={{
              color: !isAudioFileAvailable ? 'var(--warning)' : 'var(--text-primary)',
            }}
          >
            <Link2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isAudioFileAvailable ? 'Replace Audio File…' : 'Relink Audio File…'}
            </span>
          </button>
        )}

        {isAudio && onOpenInAudio && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onOpenInAudio();
              onClose();
            }}
            className={itemCls}
            style={{ color: 'var(--text-primary)' }}
          >
            <Headphones
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: 'var(--accent)' }}
            />
            <span>Open in Audio Studio</span>
          </button>
        )}

        {/* Copy URL (YouTube only) */}
        {!isAudio && (
          <button
            type="button"
            role="menuitem"
            disabled={!watchUrl}
            onClick={() => {
              onCopyUrl();
              onClose();
            }}
            className={`${itemCls} disabled:opacity-40 disabled:cursor-not-allowed`}
            style={{ color: 'var(--text-primary)' }}
          >
            <Copy
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: 'var(--text-secondary)' }}
            />
            <span>Copy URL</span>
          </button>
        )}

        <div
          className="my-1 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        />

        {/* Delete */}
        {confirmDelete ? (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onDeleteStream();
              onClose();
            }}
            className={itemCls}
            style={{
              backgroundColor: 'var(--danger)',
              color: '#ffffff',
            }}
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>Confirm Delete</span>
          </button>
        ) : (
          <button
            type="button"
            role="menuitem"
            onClick={() => setConfirmDelete(true)}
            className={itemCls}
            style={{ color: 'var(--danger)' }}
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Delete</span>
          </button>
        )}
      </div>
    </>
  );

  if (isMobile) {
    return createPortal(
      <div className="fixed inset-0 z-[80] flex flex-col justify-end bg-black/50 backdrop-blur-[2px]">
        <div
          ref={menuRef}
          role="menu"
          aria-label={`Vault actions for ${displayTitle}`}
          onContextMenu={(e) => e.preventDefault()}
          className="w-full rounded-t-2xl border-t shadow-2xl select-none pb-[env(safe-area-inset-bottom)]"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-popover)',
          }}
        >
          {menuContent}
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Vault actions for ${displayTitle}`}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-[80] rounded-xl border p-1.5 space-y-0.5 select-none"
      style={{
        width: menuWidth,
        left: safeX,
        top: safeY,
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        boxShadow: 'var(--shadow-popover)',
      }}
    >
      {menuContent}
    </div>,
    document.body,
  );
};
