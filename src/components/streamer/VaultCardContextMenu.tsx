import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CloudDownload,
  Copy,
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
import type { StreamItem } from '../../types';
import { isAudioStreamItem } from '../../utils/streamerAudio';
import { getYouTubeWatchUrl } from '../../utils/youtube';

interface VaultCardContextMenuProps {
  x: number;
  y: number;
  stream: StreamItem;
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
  onCopyUrl: () => void;
  onDeleteStream: () => void;
}

export const VaultCardContextMenu: React.FC<VaultCardContextMenuProps> = ({
  x,
  y,
  stream,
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
  onCopyUrl,
  onDeleteStream,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [stream.id]);

  const displayTitle = stream.customLabel || stream.title;
  const isAudio = isAudioStreamItem(stream);
  const watchUrl = getYouTubeWatchUrl(stream);

  const menuWidth = 224;
  const approxMenuHeight = inGrid ? 328 : 292;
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
  }, [onClose]);

  const itemCls =
    'w-full h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-2 text-left transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]';

  if (typeof document === 'undefined') return null;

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
      {/* Header */}
      <div
        className="px-2.5 py-1.5 border-b mb-1"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="text-xs font-semibold truncate"
          style={{ color: 'var(--text-primary)' }}
          title={displayTitle}
        >
          {displayTitle}
        </div>
        <div
          className="text-[10px] truncate font-mono tabular-nums"
          style={{ color: 'var(--text-muted)' }}
        >
          {stream.channel || (isAudio ? 'Audio Studio' : 'YouTube')}
          {inGrid ? ' · In Active Tab' : ''}
        </div>
      </div>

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

      <div
        className="my-1 border-t"
        style={{ borderColor: 'var(--border-subtle)' }}
      />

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
    </div>,
    document.body,
  );
};
