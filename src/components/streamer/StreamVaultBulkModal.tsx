import React, { useEffect, useState } from 'react';
import { Check, Folder, Heart, Star, Trash2, X } from 'lucide-react';
import { StreamFolder } from '../../types';

export type BulkModalType =
  | 'channel'
  | 'topic'
  | 'tags'
  | 'folders'
  | 'rating'
  | 'edit-all'
  | 'delete'
  | null;

export interface BulkEditPatch {
  channel?: string;
  topic?: string;
  tags?: string[];
  tagsMode?: 'append' | 'replace';
  folderIds?: string[];
  foldersMode?: 'append' | 'replace';
  favorite?: 'keep' | 'yes' | 'no';
  rating?: number | null;
}

interface StreamVaultBulkModalProps {
  type: BulkModalType;
  selectedCount: number;
  folders: StreamFolder[];
  existingChannels?: string[];
  existingTopics: string[];
  existingTags: string[];
  onClose: () => void;
  onApplyChannel?: (channel: string) => void;
  onApplyTopic: (topic: string) => void;
  onApplyTags: (tags: string[], mode: 'append' | 'replace') => void;
  onApplyFolders: (folderIds: string[], mode: 'append' | 'replace') => void;
  onApplyRating: (rating: number) => void;
  onApplyBulkEdit?: (patch: BulkEditPatch) => void;
  onConfirmDelete: () => void;
}

export const StreamVaultBulkModal: React.FC<StreamVaultBulkModalProps> = ({
  type,
  selectedCount,
  folders,
  existingChannels = [],
  existingTopics,
  existingTags,
  onClose,
  onApplyChannel,
  onApplyTopic,
  onApplyTags,
  onApplyFolders,
  onApplyRating,
  onApplyBulkEdit,
  onConfirmDelete,
}) => {
  // Single-field state
  const [channelInput, setChannelInput] = useState('');
  const [topicInput, setTopicInput] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [tagMode, setTagMode] = useState<'append' | 'replace'>('append');
  const [selectedFolderIds, setSelectedFolderIds] = useState<string[]>([]);
  const [folderMode, setFolderMode] = useState<'append' | 'replace'>('append');
  const [selectedRating, setSelectedRating] = useState<number>(5);

  // Unified edit-all state
  const [editChannel, setEditChannel] = useState('');
  const [applyChannelFlag, setApplyChannelFlag] = useState(false);
  const [editTopic, setEditTopic] = useState('');
  const [applyTopicFlag, setApplyTopicFlag] = useState(false);
  const [editTags, setEditTags] = useState('');
  const [applyTagsFlag, setApplyTagsFlag] = useState(false);
  const [editTagsMode, setEditTagsMode] = useState<'append' | 'replace'>('append');
  const [editFolderIds, setEditFolderIds] = useState<string[]>([]);
  const [applyFoldersFlag, setApplyFoldersFlag] = useState(false);
  const [editFoldersMode, setEditFoldersMode] = useState<'append' | 'replace'>('append');
  const [editFavorite, setEditFavorite] = useState<'keep' | 'yes' | 'no'>('keep');
  const [editRating, setEditRating] = useState<number | null>(null);

  useEffect(() => {
    if (!type) return;
    setChannelInput('');
    setTopicInput('');
    setTagsInput('');
    setTagMode('append');
    setSelectedFolderIds([]);
    setFolderMode('append');
    setSelectedRating(5);

    setEditChannel('');
    setApplyChannelFlag(false);
    setEditTopic('');
    setApplyTopicFlag(false);
    setEditTags('');
    setApplyTagsFlag(false);
    setEditTagsMode('append');
    setEditFolderIds([]);
    setApplyFoldersFlag(false);
    setEditFoldersMode('append');
    setEditFavorite('keep');
    setEditRating(null);
  }, [type]);

  if (!type) return null;

  const hasAnyEditAllChange =
    applyChannelFlag ||
    applyTopicFlag ||
    applyTagsFlag ||
    applyFoldersFlag ||
    editFavorite !== 'keep' ||
    editRating !== null;

  const handleSubmitEditAll = () => {
    if (!onApplyBulkEdit || !hasAnyEditAllChange) return;
    const patch: BulkEditPatch = {};
    if (applyChannelFlag) patch.channel = editChannel.trim();
    if (applyTopicFlag) patch.topic = editTopic.trim();
    if (applyTagsFlag) {
      patch.tags = editTags
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      patch.tagsMode = editTagsMode;
    }
    if (applyFoldersFlag) {
      patch.folderIds = editFolderIds;
      patch.foldersMode = editFoldersMode;
    }
    if (editFavorite !== 'keep') patch.favorite = editFavorite;
    if (editRating !== null) patch.rating = editRating;
    onApplyBulkEdit(patch);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className={`relative z-10 w-full rounded-2xl border p-5 shadow-2xl flex flex-col gap-4 max-h-[90vh] overflow-hidden ${
          type === 'edit-all' ? 'max-w-lg' : 'max-w-md'
        }`}
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-popover)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 pb-2 border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h3 className="font-display text-sm font-bold">
              {type === 'channel' && `Change Channel for ${selectedCount} Streams`}
              {type === 'topic' && `Change Topic for ${selectedCount} Streams`}
              {type === 'tags' && `Edit Tags for ${selectedCount} Streams`}
              {type === 'folders' && `Assign Folders for ${selectedCount} Streams`}
              {type === 'rating' && `Set Rating for ${selectedCount} Streams`}
              {type === 'edit-all' && `Edit ${selectedCount} Selected Streams`}
              {type === 'delete' && `Delete ${selectedCount} Streams`}
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {type === 'edit-all'
                ? 'Only enabled fields will be updated across selected streams.'
                : `${selectedCount} ${selectedCount === 1 ? 'stream' : 'streams'} selected`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* CHANNEL MODAL */}
        {type === 'channel' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <label
                className="text-xs font-medium block"
                style={{ color: 'var(--text-secondary)' }}
              >
                Channel Name (pick existing or type new)
              </label>
              <input
                type="text"
                value={channelInput}
                onChange={(e) => setChannelInput(e.target.value)}
                placeholder="e.g. Lofi Girl, Ambient Hub"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && channelInput.trim() && onApplyChannel) {
                    onApplyChannel(channelInput.trim());
                    onClose();
                  }
                }}
                className="w-full h-9 px-3 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {existingChannels.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                  Or pick an existing channel:
                </span>
                <div className="flex flex-wrap gap-1 max-h-40 overflow-y-auto">
                  {existingChannels.map((ch) => {
                    const active = channelInput.trim().toLowerCase() === ch.toLowerCase();
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setChannelInput(ch)}
                        className="h-6 px-2 rounded-md border text-[11px] font-medium transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                          color: active ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        {ch}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div
              className="flex items-center justify-between gap-2 pt-2 border-t"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => {
                  onApplyChannel?.('');
                  onClose();
                }}
                className="h-8 px-2.5 rounded-lg text-xs cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{ color: 'var(--text-muted)' }}
              >
                Clear Channel
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 px-3 rounded-lg text-xs cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (channelInput.trim() && onApplyChannel) {
                      onApplyChannel(channelInput.trim());
                      onClose();
                    }
                  }}
                  disabled={!channelInput.trim()}
                  className="h-8 px-4 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  Apply Channel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* UNIFIED EDIT SELECTED MODAL */}
        {type === 'edit-all' && (
          <div className="flex flex-col gap-4 min-h-0">
            <div className="overflow-y-auto space-y-4 pr-1 max-h-[62vh]">
              {/* Channel */}
              <div
                className="rounded-xl border p-3 space-y-2"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: applyChannelFlag ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={applyChannelFlag}
                    onChange={(e) => setApplyChannelFlag(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <span>Channel</span>
                </label>
                {applyChannelFlag && (
                  <div className="space-y-1.5 pl-5">
                    <input
                      type="text"
                      value={editChannel}
                      onChange={(e) => setEditChannel(e.target.value)}
                      placeholder="Pick below, type new, or leave empty to clear"
                      className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    {existingChannels.length > 0 && (
                      <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                        {existingChannels.map((ch) => {
                          const active = editChannel.trim().toLowerCase() === ch.toLowerCase();
                          return (
                            <button
                              key={ch}
                              type="button"
                              onClick={() => setEditChannel(ch)}
                              className="h-6 px-2 rounded-md border text-[11px] font-medium cursor-pointer"
                              style={{
                                backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                                color: active ? 'var(--accent)' : 'var(--text-secondary)',
                              }}
                            >
                              {ch}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Topic */}
              <div
                className="rounded-xl border p-3 space-y-2"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: applyTopicFlag ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={applyTopicFlag}
                    onChange={(e) => setApplyTopicFlag(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <span>Topic / Theme</span>
                </label>
                {applyTopicFlag && (
                  <div className="space-y-1.5 pl-5">
                    <input
                      type="text"
                      value={editTopic}
                      onChange={(e) => setEditTopic(e.target.value)}
                      placeholder="Pick below, type new, or leave empty for Uncategorized"
                      className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    {existingTopics.length > 0 && (
                      <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                        {existingTopics.map((top) => {
                          const active = editTopic.trim().toLowerCase() === top.toLowerCase();
                          return (
                            <button
                              key={top}
                              type="button"
                              onClick={() => setEditTopic(top)}
                              className="h-6 px-2 rounded-md border text-[11px] font-medium cursor-pointer"
                              style={{
                                backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                                color: active ? 'var(--accent)' : 'var(--text-secondary)',
                              }}
                            >
                              {top}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Tags */}
              <div
                className="rounded-xl border p-3 space-y-2"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: applyTagsFlag ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={applyTagsFlag}
                      onChange={(e) => setApplyTagsFlag(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <span>Tags</span>
                  </label>
                  {applyTagsFlag && (
                    <div className="inline-flex items-center rounded-md border p-0.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                      {(['append', 'replace'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setEditTagsMode(m)}
                          className="h-5 px-2 rounded text-[10px] font-semibold capitalize cursor-pointer"
                          style={{
                            backgroundColor: editTagsMode === m ? 'var(--accent-soft)' : 'transparent',
                            color: editTagsMode === m ? 'var(--accent)' : 'var(--text-muted)',
                          }}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {applyTagsFlag && (
                  <div className="space-y-1.5 pl-5">
                    <input
                      type="text"
                      value={editTags}
                      onChange={(e) => setEditTags(e.target.value)}
                      placeholder="comma-separated tags"
                      className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    {existingTags.length > 0 && (
                      <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                        {existingTags.map((tag) => {
                          const current = editTags.split(',').map((t) => t.trim().toLowerCase());
                          const active = current.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => {
                                const set = new Set(current.filter(Boolean));
                                if (set.has(tag)) set.delete(tag);
                                else set.add(tag);
                                setEditTags(Array.from(set).join(', '));
                              }}
                              className="h-6 px-2 rounded-md border text-[11px] font-medium cursor-pointer"
                              style={{
                                backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                                color: active ? 'var(--accent)' : 'var(--text-secondary)',
                              }}
                            >
                              #{tag}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Folders */}
              <div
                className="rounded-xl border p-3 space-y-2"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: applyFoldersFlag ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={applyFoldersFlag}
                      onChange={(e) => setApplyFoldersFlag(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <span>Folders</span>
                  </label>
                  {applyFoldersFlag && (
                    <div className="inline-flex items-center rounded-md border p-0.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                      {(['append', 'replace'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setEditFoldersMode(m)}
                          className="h-5 px-2 rounded text-[10px] font-semibold capitalize cursor-pointer"
                          style={{
                            backgroundColor: editFoldersMode === m ? 'var(--accent-soft)' : 'transparent',
                            color: editFoldersMode === m ? 'var(--accent)' : 'var(--text-muted)',
                          }}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {applyFoldersFlag && (
                  <div className="pl-5 max-h-28 overflow-y-auto space-y-1">
                    {folders.length === 0 ? (
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        No folders created yet.
                      </p>
                    ) : (
                      folders.map((f) => {
                        const checked = editFolderIds.includes(f.id);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() =>
                              setEditFolderIds((prev) =>
                                prev.includes(f.id)
                                  ? prev.filter((id) => id !== f.id)
                                  : [...prev, f.id]
                              )
                            }
                            className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-xs hover:bg-[var(--bg-surface-hover)] text-left cursor-pointer"
                          >
                            <div
                              className="w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: checked ? 'var(--accent)' : 'transparent',
                                borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
                                color: 'var(--accent-fg)',
                              }}
                            >
                              {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </div>
                            <Folder className="w-3.5 h-3.5 opacity-75 shrink-0" />
                            <span className="truncate">{f.name}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Favorite & Rating */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  className="rounded-xl border p-3 space-y-2"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    borderColor: editFavorite !== 'keep' ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Heart className="w-3.5 h-3.5" style={{ color: 'var(--warning)' }} />
                    <span>Favorite</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'keep', label: 'Keep' },
                        { id: 'yes', label: 'Yes' },
                        { id: 'no', label: 'No' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setEditFavorite(opt.id)}
                        className="h-7 rounded-lg border text-[11px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: editFavorite === opt.id ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          borderColor: editFavorite === opt.id ? 'var(--accent)' : 'var(--border-subtle)',
                          color: editFavorite === opt.id ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className="rounded-xl border p-3 space-y-2"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    borderColor: editRating !== null ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5" style={{ color: 'var(--warning)' }} />
                      <span>Rating</span>
                    </span>
                    {editRating !== null && (
                      <button
                        type="button"
                        onClick={() => setEditRating(null)}
                        className="text-[10px] font-medium cursor-pointer"
                        style={{ color: 'var(--accent)' }}
                      >
                        Keep
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => setEditRating(0)}
                      className="h-7 px-2 rounded-lg border text-[10px] font-medium cursor-pointer"
                      style={{
                        backgroundColor: editRating === 0 ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        borderColor: editRating === 0 ? 'var(--accent)' : 'var(--border-subtle)',
                        color: editRating === 0 ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      0
                    </button>
                    {[1, 2, 3, 4, 5].map((star) => {
                      const filled = editRating !== null && star <= editRating;
                      return (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setEditRating(star)}
                          className="h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                          style={{
                            color: filled ? 'var(--warning)' : 'var(--border-strong)',
                          }}
                          aria-label={`${star} stars`}
                        >
                          <Star className={`w-4 h-4 ${filled ? 'fill-current' : ''}`} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div
              className="flex justify-end gap-2 pt-2 border-t shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-lg text-xs cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!hasAnyEditAllChange}
                onClick={handleSubmitEditAll}
                className="h-8 px-4 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                Apply Changes
              </button>
            </div>
          </div>
        )}

        {/* TOPIC MODAL */}
        {type === 'topic' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium block" style={{ color: 'var(--text-secondary)' }}>
                New Topic / Theme
              </label>
              <input
                type="text"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder="e.g. Subliminals, Deep Focus, Sleep"
                autoFocus
                className="w-full h-9 px-3 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {existingTopics.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                  Or pick an existing topic:
                </span>
                <div className="flex flex-wrap gap-1 max-h-36 overflow-y-auto">
                  {existingTopics.map((top) => {
                    const active = topicInput.trim().toLowerCase() === top.toLowerCase();
                    return (
                      <button
                        key={top}
                        type="button"
                        onClick={() => setTopicInput(top)}
                        className="h-6 px-2 rounded-md border text-[11px] font-medium transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                          color: active ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        {top}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-lg text-xs cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (topicInput.trim()) {
                    onApplyTopic(topicInput.trim());
                    onClose();
                  }
                }}
                disabled={!topicInput.trim()}
                className="h-8 px-4 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                Apply Topic
              </button>
            </div>
          </div>
        )}

        {/* TAGS MODAL */}
        {type === 'tags' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium block" style={{ color: 'var(--text-secondary)' }}>
                Tags (comma-separated)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="528hz, binaural, focus, ambient"
                autoFocus
                className="w-full h-9 px-3 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {existingTags.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                  Suggestions:
                </span>
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                  {existingTags.map((tag) => {
                    const currentTags = tagsInput.split(',').map((t) => t.trim().toLowerCase());
                    const active = currentTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          const set = new Set(currentTags.filter(Boolean));
                          if (set.has(tag)) set.delete(tag);
                          else set.add(tag);
                          setTagsInput(Array.from(set).join(', '));
                        }}
                        className="h-6 px-2 rounded-md border text-[11px] font-medium transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                          color: active ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        #{tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1.5 pt-1">
              <span className="text-xs font-medium block" style={{ color: 'var(--text-secondary)' }}>
                Update Mode
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTagMode('append')}
                  className="h-8 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: tagMode === 'append' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: tagMode === 'append' ? 'var(--accent)' : 'var(--border-subtle)',
                    color: tagMode === 'append' ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  Append to existing tags
                </button>
                <button
                  type="button"
                  onClick={() => setTagMode('replace')}
                  className="h-8 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: tagMode === 'replace' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: tagMode === 'replace' ? 'var(--accent)' : 'var(--border-subtle)',
                    color: tagMode === 'replace' ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  Replace all tags
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-lg text-xs cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const cleaned = tagsInput
                    .split(',')
                    .map((t) => t.trim().toLowerCase())
                    .filter(Boolean);
                  onApplyTags(cleaned, tagMode);
                  onClose();
                }}
                className="h-8 px-4 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                Apply Tags
              </button>
            </div>
          </div>
        )}

        {/* FOLDERS MODAL */}
        {type === 'folders' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium block" style={{ color: 'var(--text-secondary)' }}>
                Select Folders & Stacks
              </label>
              {folders.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  No folders created yet.
                </p>
              ) : (
                <div
                  className="max-h-48 overflow-y-auto space-y-1 rounded-lg border p-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                >
                  {folders.map((f) => {
                    const checked = selectedFolderIds.includes(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setSelectedFolderIds((prev) =>
                            prev.includes(f.id)
                              ? prev.filter((id) => id !== f.id)
                              : [...prev, f.id]
                          );
                        }}
                        className="w-full flex items-center gap-2 p-1.5 rounded-md text-xs font-medium hover:bg-[var(--bg-surface-hover)] transition-colors text-left cursor-pointer"
                      >
                        <div
                          className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: checked ? 'var(--accent)' : 'transparent',
                            borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
                            color: 'var(--accent-fg)',
                          }}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <Folder className="w-3.5 h-3.5 opacity-75 shrink-0" />
                        <span className="truncate">{f.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1.5 pt-1">
              <span className="text-xs font-medium block" style={{ color: 'var(--text-secondary)' }}>
                Update Mode
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFolderMode('append')}
                  className="h-8 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: folderMode === 'append' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: folderMode === 'append' ? 'var(--accent)' : 'var(--border-subtle)',
                    color: folderMode === 'append' ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  Append to existing folders
                </button>
                <button
                  type="button"
                  onClick={() => setFolderMode('replace')}
                  className="h-8 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: folderMode === 'replace' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: folderMode === 'replace' ? 'var(--accent)' : 'var(--border-subtle)',
                    color: folderMode === 'replace' ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  Replace all folders
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-lg text-xs cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyFolders(selectedFolderIds, folderMode);
                  onClose();
                }}
                className="h-8 px-4 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                Apply Folders
              </button>
            </div>
          </div>
        )}

        {/* RATING MODAL */}
        {type === 'rating' && (
          <div className="space-y-4">
            <div className="space-y-2 text-center">
              <label className="text-xs font-medium block" style={{ color: 'var(--text-secondary)' }}>
                Choose Star Rating (0 to 5)
              </label>
              <div className="flex items-center justify-center gap-1.5 py-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setSelectedRating(selectedRating === star ? 0 : star)}
                    className="p-1 hover:scale-110 transition-transform cursor-pointer"
                    style={{
                      color: star <= selectedRating ? 'var(--warning)' : 'var(--border-strong)',
                    }}
                    aria-label={`${star} stars`}
                  >
                    <Star className={`w-7 h-7 ${star <= selectedRating ? 'fill-current' : ''}`} />
                  </button>
                ))}
              </div>
              <p className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                {selectedRating === 0 ? 'Clear rating' : `${selectedRating} of 5 Stars`}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-lg text-xs cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyRating(selectedRating);
                  onClose();
                }}
                className="h-8 px-4 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                Apply Rating
              </button>
            </div>
          </div>
        )}

        {/* DELETE CONFIRMATION MODAL */}
        {type === 'delete' && (
          <div className="space-y-4">
            <div
              className="rounded-xl border p-3.5 space-y-1"
              style={{ backgroundColor: 'var(--bg-surface-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <p className="text-xs font-medium" style={{ color: 'var(--danger)' }}>
                Warning: This action cannot be undone.
              </p>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Are you sure you want to delete {selectedCount} {selectedCount === 1 ? 'stream' : 'streams'} from your Vault?
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-lg text-xs cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onConfirmDelete();
                  onClose();
                }}
                className="h-8 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: 'var(--danger)',
                  color: '#ffffff',
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete {selectedCount} Streams</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
