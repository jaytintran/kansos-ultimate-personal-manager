import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  FolderMinus,
  Merge,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { StreamFolder, StreamItem } from '../../types';
import { parseYouTubeUrl } from '../../utils/youtube';

interface StreamVaultCleanupModalProps {
  open: boolean;
  onClose: () => void;
  streams: StreamItem[];
  folders: StreamFolder[];
  availableAudioTrackIds?: Set<string>;
  onUpdateStream: (id: string, patch: Partial<StreamItem>) => void;
  onDeleteStream: (id: string) => void;
  onToast?: (message: string) => void;
}

type CleanupTab = 'duplicates' | 'orphans';
type OrphanFilter = 'no-folder' | 'uncategorized' | 'missing-audio';

function getDuplicateKey(item: StreamItem): string | null {
  if (item.sourceType === 'audio') {
    const hash = (item.audioFileHash || '').trim();
    if (hash) return `audio:${hash}`;
    const trackId = (item.audioTrackId || '').trim();
    if (trackId) return `audio-track:${trackId}`;
    return null;
  }
  const vid = (item.videoId || '').trim();
  if (vid) return `yt:${vid}`;
  const url = (item.url || '').trim();
  if (!url) return null;
  const parsedYt = parseYouTubeUrl(url);
  if (parsedYt?.videoId) return `yt:${parsedYt.videoId}`;
  try {
    const parsed = new URL(url);
    parsed.hash = '';
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, '');
    return `url:${host}${path}${parsed.search}`;
  } catch {
    return `raw:${url.toLowerCase().replace(/\/+$/, '')}`;
  }
}

export const StreamVaultCleanupModal: React.FC<StreamVaultCleanupModalProps> = ({
  open,
  onClose,
  streams,
  folders,
  availableAudioTrackIds,
  onUpdateStream,
  onDeleteStream,
  onToast,
}) => {
  const [tab, setTab] = useState<CleanupTab>('duplicates');
  const [orphanFilter, setOrphanFilter] = useState<OrphanFilter>('no-folder');
  const [keepChoice, setKeepChoice] = useState<Record<string, string>>({});
  const [mergeMetadata, setMergeMetadata] = useState(true);
  const [selectedOrphanIds, setSelectedOrphanIds] = useState<Set<string>>(new Set());
  const [confirmDeleteOrphans, setConfirmDeleteOrphans] = useState(false);

  const validFolderIds = useMemo(() => new Set(folders.map((f) => f.id)), [folders]);

  const duplicateGroups = useMemo(() => {
    const map = new Map<string, StreamItem[]>();
    for (const s of streams) {
      const key = getDuplicateKey(s);
      if (!key) continue;
      const arr = map.get(key);
      if (arr) arr.push(s);
      else map.set(key, [s]);
    }
    const groups: { key: string; items: StreamItem[] }[] = [];
    for (const [key, items] of map.entries()) {
      if (items.length > 1) {
        items.sort((a, b) => {
          const rDiff = (b.rating || 0) - (a.rating || 0);
          if (rDiff !== 0) return rDiff;
          const lDiff = (b.listenCount || 0) - (a.listenCount || 0);
          if (lDiff !== 0) return lDiff;
          return (a.addedAt || '').localeCompare(b.addedAt || '');
        });
        groups.push({ key, items });
      }
    }
    return groups;
  }, [streams]);

  const orphansNoFolder = useMemo(
    () =>
      streams.filter((s) => {
        const ids = (s.folderIds || []).filter((id) => validFolderIds.has(id));
        return ids.length === 0;
      }),
    [streams, validFolderIds],
  );

  const orphansUncategorized = useMemo(
    () => streams.filter((s) => !(s.category || '').trim()),
    [streams],
  );

  const orphansMissingAudio = useMemo(
    () =>
      streams.filter((s) => {
        if (s.sourceType !== 'audio') return false;
        const trackId = (s.audioTrackId || '').trim();
        if (!trackId) return true;
        if (availableAudioTrackIds && !availableAudioTrackIds.has(trackId)) return true;
        return false;
      }),
    [streams, availableAudioTrackIds],
  );

  const currentOrphans =
    orphanFilter === 'no-folder'
      ? orphansNoFolder
      : orphanFilter === 'uncategorized'
        ? orphansUncategorized
        : orphansMissingAudio;

  if (!open) return null;

  const mergeAndCleanGroup = (key: string, items: StreamItem[]) => {
    const keepId =
      keepChoice[key] && items.some((i) => i.id === keepChoice[key])
        ? keepChoice[key]
        : items[0].id;
    const keeper = items.find((i) => i.id === keepId);
    const dupes = items.filter((i) => i.id !== keepId);
    if (!keeper || dupes.length === 0) return;

    if (mergeMetadata) {
      const mergedFolderIds = Array.from(
        new Set([
          ...(keeper.folderIds || []),
          ...dupes.flatMap((d) => d.folderIds || []),
        ]),
      );
      const mergedTags = Array.from(
        new Set(
          [...(keeper.tags || []), ...dupes.flatMap((d) => d.tags || [])]
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean),
        ),
      );
      const maxRating = Math.max(keeper.rating || 0, ...dupes.map((d) => d.rating || 0));
      const sumListens =
        (keeper.listenCount || 0) + dupes.reduce((acc, d) => acc + (d.listenCount || 0), 0);
      const isFav = Boolean(keeper.favorite || dupes.some((d) => d.favorite));
      const category =
        (keeper.category || '').trim() ||
        dupes.find((d) => (d.category || '').trim())?.category ||
        '';
      const channel =
        (keeper.channel || '').trim() ||
        dupes.find((d) => (d.channel || '').trim())?.channel ||
        '';

      onUpdateStream(keeper.id, {
        folderIds: mergedFolderIds,
        tags: mergedTags,
        rating: maxRating || undefined,
        listenCount: sumListens,
        favorite: isFav,
        category,
        channel,
      });
    }

    for (const d of dupes) {
      onDeleteStream(d.id);
    }
    onToast?.(
      mergeMetadata
        ? `Merged & removed ${dupes.length} duplicate${dupes.length === 1 ? '' : 's'}`
        : `Removed ${dupes.length} duplicate${dupes.length === 1 ? '' : 's'}`,
    );
  };

  const handleCleanAllDuplicates = () => {
    let removed = 0;
    for (const g of duplicateGroups) {
      mergeAndCleanGroup(g.key, g.items);
      removed += g.items.length - 1;
    }
    onToast?.(`Cleaned up ${removed} duplicate stream${removed === 1 ? '' : 's'}`);
  };

  const toggleOrphan = (id: string) => {
    setSelectedOrphanIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDeleteSelectedOrphans = () => {
    const ids = Array.from(selectedOrphanIds);
    for (const id of ids) {
      onDeleteStream(id);
    }
    setSelectedOrphanIds(new Set());
    setConfirmDeleteOrphans(false);
    onToast?.(`Deleted ${ids.length} stream${ids.length === 1 ? '' : 's'}`);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cleanup Duplicates and Orphans"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full max-w-2xl rounded-2xl border p-5 shadow-2xl flex flex-col gap-4 max-h-[85vh] overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-popover)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 pb-3 border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold">Vault Cleanup Helper</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Find duplicate stream URLs and unassigned or missing audio streams.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Close cleanup helper"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <div
            className="inline-flex items-center p-1 rounded-xl border gap-1"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setTab('duplicates');
                setConfirmDeleteOrphans(false);
              }}
              className="h-7 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: tab === 'duplicates' ? 'var(--accent-soft)' : 'transparent',
                color: tab === 'duplicates' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Duplicates ({duplicateGroups.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('orphans')}
              className="h-7 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: tab === 'orphans' ? 'var(--accent-soft)' : 'transparent',
                color: tab === 'orphans' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <FolderMinus className="w-3.5 h-3.5" />
              <span>Orphans ({orphansNoFolder.length + orphansMissingAudio.length})</span>
            </button>
          </div>

          {tab === 'duplicates' && duplicateGroups.length > 0 && (
            <label
              className="flex items-center gap-1.5 text-[11px] font-medium cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <input
                type="checkbox"
                checked={mergeMetadata}
                onChange={(e) => setMergeMetadata(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Merge folders, tags, rating & listens</span>
            </label>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-0">
          {tab === 'duplicates' ? (
            duplicateGroups.length === 0 ? (
              <div
                className="rounded-xl border p-8 text-center space-y-1.5"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <Check className="w-6 h-6 mx-auto" style={{ color: 'var(--accent)' }} />
                <p className="text-xs font-semibold">No duplicate stream URLs found</p>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Every stream in your Vault has a unique URL, video ID, or audio file.
                </p>
              </div>
            ) : (
              duplicateGroups.map(({ key, items }) => {
                const keepId =
                  keepChoice[key] && items.some((i) => i.id === keepChoice[key])
                    ? keepChoice[key]
                    : items[0].id;
                return (
                  <div
                    key={key}
                    className="rounded-xl border p-3 space-y-2"
                    style={{
                      backgroundColor: 'var(--bg-surface-subtle)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[11px] font-mono truncate"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {items.length} copies · {key}
                      </span>
                      <button
                        type="button"
                        onClick={() => mergeAndCleanGroup(key, items)}
                        className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--accent-fg)',
                        }}
                      >
                        <Merge className="w-3 h-3" />
                        <span>{mergeMetadata ? 'Merge & Remove' : 'Keep Selected'}</span>
                      </button>
                    </div>
                    <div className="space-y-1">
                      {items.map((item) => {
                        const isKeep = item.id === keepId;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setKeepChoice((prev) => ({ ...prev, [key]: item.id }))}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left cursor-pointer"
                            style={{
                              backgroundColor: isKeep ? 'var(--accent-soft)' : 'var(--bg-surface)',
                              borderColor: isKeep ? 'var(--accent)' : 'var(--border-subtle)',
                            }}
                          >
                            <div className="min-w-0 flex items-center gap-2">
                              <span
                                className="w-4 h-4 rounded-full border flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: isKeep ? 'var(--accent)' : 'transparent',
                                  borderColor: isKeep ? 'var(--accent)' : 'var(--border-strong)',
                                  color: 'var(--accent-fg)',
                                }}
                              >
                                {isKeep && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-medium truncate">
                                  {item.customLabel || item.title || item.url}
                                </div>
                                <div
                                  className="text-[10px] truncate"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  {item.channel || 'No channel'} · {item.category || 'Uncategorized'} ·{' '}
                                  {(item.folderIds || []).length} folders · {item.listenCount || 0}{' '}
                                  listens
                                </div>
                              </div>
                            </div>
                            <span
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0"
                              style={{
                                backgroundColor: isKeep
                                  ? 'var(--accent)'
                                  : 'var(--bg-surface-subtle)',
                                color: isKeep ? 'var(--accent-fg)' : 'var(--text-muted)',
                              }}
                            >
                              {isKeep ? 'Keep' : 'Remove'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { id: 'no-folder', label: `No Folder (${orphansNoFolder.length})` },
                      {
                        id: 'uncategorized',
                        label: `Uncategorized (${orphansUncategorized.length})`,
                      },
                      {
                        id: 'missing-audio',
                        label: `Missing Audio (${orphansMissingAudio.length})`,
                      },
                    ] as const
                  ).map((f) => {
                    const active = orphanFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setOrphanFilter(f.id);
                          setSelectedOrphanIds(new Set());
                          setConfirmDeleteOrphans(false);
                        }}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                          color: active ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
                {currentOrphans.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      selectedOrphanIds.size === currentOrphans.length
                        ? setSelectedOrphanIds(new Set())
                        : setSelectedOrphanIds(new Set(currentOrphans.map((o) => o.id)))
                    }
                    className="text-[11px] font-semibold cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    {selectedOrphanIds.size === currentOrphans.length
                      ? 'Deselect All'
                      : 'Select All'}
                  </button>
                )}
              </div>

              {currentOrphans.length === 0 ? (
                <div
                  className="rounded-xl border p-8 text-center space-y-1.5"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <Check className="w-6 h-6 mx-auto" style={{ color: 'var(--accent)' }} />
                  <p className="text-xs font-semibold">All clean in this category</p>
                </div>
              ) : (
                <div className="space-y-1">
                  {currentOrphans.map((item) => {
                    const checked = selectedOrphanIds.has(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleOrphan(item.id)}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left cursor-pointer"
                        style={{
                          backgroundColor: checked ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          borderColor: checked ? 'var(--accent)' : 'var(--border-subtle)',
                        }}
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span
                            className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: checked ? 'var(--accent)' : 'transparent',
                              borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
                              color: 'var(--accent-fg)',
                            }}
                          >
                            {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate">
                              {item.customLabel || item.title || item.url || 'Untitled stream'}
                            </div>
                            <div
                              className="text-[10px] truncate"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {item.channel || 'No channel'} · {item.category || 'Uncategorized'}
                            </div>
                          </div>
                        </div>
                        {orphanFilter === 'missing-audio' && (
                          <AlertTriangle
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: 'var(--warning)' }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between gap-2 pt-3 border-t shrink-0 flex-wrap"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            {tab === 'orphans' && selectedOrphanIds.size > 0 && (
              confirmDeleteOrphans ? (
                <div className="inline-flex items-center gap-2">
                  <span className="text-xs font-medium" style={{ color: 'var(--danger)' }}>
                    Delete {selectedOrphanIds.size} selected?
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOrphans(false)}
                    className="h-7 px-2.5 rounded-lg border text-xs cursor-pointer"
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
                    onClick={handleDeleteSelectedOrphans}
                    className="h-7 px-3 rounded-lg text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--danger)' }}
                  >
                    Confirm Delete
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOrphans(true)}
                  className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--danger)',
                    color: '#ffffff',
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected ({selectedOrphanIds.size})</span>
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2">
            {tab === 'duplicates' && duplicateGroups.length > 0 && (
              <button
                type="button"
                onClick={handleCleanAllDuplicates}
                className="h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                <Merge className="w-3.5 h-3.5" />
                <span>Clean All Groups ({duplicateGroups.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-lg border text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
