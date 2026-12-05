import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Folder, FolderPlus, Hash, Plus, Search, Tag, Tv, X } from 'lucide-react';
import type { StreamFolder, StreamItem } from '../../types';
import { compareStreamFolders } from './StreamVaultSidebar';

export type InlineEditField = 'channel' | 'topic' | 'tags' | 'folders';

export interface ActiveInlinePopoverState {
  streamId: string;
  field: InlineEditField;
  anchorRect: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
  };
}

interface InlineStreamTitleProps {
  item: StreamItem;
  bulkMode: boolean;
  shouldSuppressClick: () => boolean;
  onToggleSelect: (streamId: string) => void;
  onUpdateStream: (streamId: string, patch: Partial<StreamItem>) => void;
  className?: string;
  inputClassName?: string;
  singleLine?: boolean;
}

export const InlineStreamTitle: React.FC<InlineStreamTitleProps> = React.memo(
  ({
    item,
    bulkMode,
    shouldSuppressClick,
    onToggleSelect,
    onUpdateStream,
    className = 'text-sm font-medium leading-snug line-clamp-2',
    inputClassName,
    singleLine = false,
  }) => {
    const hasCustomLabel = Boolean(item.customLabel?.trim());
    const displayedTitle = hasCustomLabel ? item.customLabel : item.title;
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(displayedTitle);
    const inputRef = useRef<HTMLInputElement | null>(null);
    const cancelledRef = useRef(false);

    useEffect(() => {
      if (!editing) {
        setDraft(displayedTitle);
      }
    }, [displayedTitle, editing]);

    useEffect(() => {
      if (!editing) return;
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.select();
      }
    }, [editing]);

    const commit = () => {
      if (cancelledRef.current) {
        cancelledRef.current = false;
        return;
      }
      const trimmed = draft.trim();
      setEditing(false);
      if (hasCustomLabel) {
        if (trimmed !== item.customLabel) {
          onUpdateStream(item.id, { customLabel: trimmed });
        }
      } else {
        if (trimmed && trimmed !== item.title) {
          onUpdateStream(item.id, { title: trimmed });
        }
      }
    };

    if (editing) {
      return (
        <input
          ref={inputRef}
          type="text"
          value={draft}
          data-no-stream-drag="true"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              cancelledRef.current = true;
              setDraft(displayedTitle);
              setEditing(false);
            }
          }}
          aria-label="Edit stream title"
          className={`w-full min-w-0 bg-transparent border-0 outline-none focus:outline-none focus:ring-0 p-0 m-0 text-[var(--text-primary)] ${
            inputClassName || className
          }`}
        />
      );
    }

    return (
      <button
        type="button"
        onClick={(e) => {
          if (shouldSuppressClick()) return;
          e.stopPropagation();
          if (bulkMode) {
            onToggleSelect(item.id);
            return;
          }
          cancelledRef.current = false;
          setDraft(displayedTitle);
          setEditing(true);
        }}
        title="Click to edit title inline"
        className={`text-left min-w-0 cursor-text hover:text-[var(--accent)] transition-colors ${
          singleLine ? 'truncate block max-w-full' : 'w-full'
        } ${className}`}
      >
        {displayedTitle}
      </button>
    );
  },
);

interface StreamInlinePopoverProps {
  state: ActiveInlinePopoverState | null;
  stream: StreamItem | null;
  allChannels: { name: string; count: number }[];
  existingTopics: string[];
  existingTags: string[];
  folders: StreamFolder[];
  onUpdateStream: (id: string, patch: Partial<StreamItem>) => void;
  onAddFolder: (name: string, parentId?: string | null) => StreamFolder;
  onClose: () => void;
}

interface FlattenedFolder {
  folder: StreamFolder;
  depth: number;
}

function flattenFolders(folders: StreamFolder[]): FlattenedFolder[] {
  const validIds = new Set(folders.map((f) => f.id));
  const byParent = new Map<string | null, StreamFolder[]>();
  for (const f of folders) {
    const key = f.parentId && validIds.has(f.parentId) ? f.parentId : null;
    const list = byParent.get(key) || [];
    list.push(f);
    byParent.set(key, list);
  }
  for (const list of byParent.values()) {
    list.sort(compareStreamFolders);
  }

  const out: FlattenedFolder[] = [];
  const walk = (parentId: string | null, depth: number) => {
    const children = byParent.get(parentId) || [];
    for (const child of children) {
      out.push({ folder: child, depth });
      walk(child.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export const StreamInlinePopover: React.FC<StreamInlinePopoverProps> = ({
  state,
  stream,
  allChannels,
  existingTopics,
  existingTags,
  folders,
  onUpdateStream,
  onAddFolder,
  onClose,
}) => {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 268,
  });

  useEffect(() => {
    setQuery('');
  }, [state?.streamId, state?.field]);

  useEffect(() => {
    if (!state || !stream) return;
    const raf = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [state, stream]);

  useLayoutEffect(() => {
    if (!state || typeof window === 'undefined') return;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const desiredWidth = Math.min(280, viewportW - 16);
    const estHeight = popoverRef.current?.offsetHeight || 290;

    let left = state.anchorRect.left;
    if (left + desiredWidth > viewportW - 8) {
      left = Math.max(8, viewportW - desiredWidth - 8);
    }
    if (left < 8) left = 8;

    let top = state.anchorRect.bottom + 6;
    if (top + estHeight > viewportH - 12 && state.anchorRect.top - estHeight - 6 > 8) {
      top = state.anchorRect.top - estHeight - 6;
    } else if (top + estHeight > viewportH - 12) {
      top = Math.max(8, viewportH - estHeight - 12);
    }

    setCoords({ top, left, width: desiredWidth });
  }, [state, query, folders.length, allChannels.length, existingTopics.length, existingTags.length]);

  useEffect(() => {
    if (!state) return;
    const onPointerDown = (e: PointerEvent) => {
      if (popoverRef.current && e.target instanceof Node && popoverRef.current.contains(e.target)) {
        return;
      }
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const onScrollCapture = (e: Event) => {
      if (popoverRef.current && e.target instanceof Node && popoverRef.current.contains(e.target)) {
        return;
      }
      onClose();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScrollCapture, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScrollCapture, true);
    };
  }, [state, onClose]);

  const flatFolders = useMemo(() => flattenFolders(folders), [folders]);

  if (!state || !stream || typeof document === 'undefined') return null;

  const trimmedQuery = query.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();

  const renderChannelBody = () => {
    const filtered = allChannels.filter((c) =>
      !normalizedQuery ? true : c.name.toLowerCase().includes(normalizedQuery),
    );
    const hasExact =
      Boolean(trimmedQuery) &&
      allChannels.some((c) => c.name.toLowerCase() === normalizedQuery);

    const applyChannel = (nextName: string) => {
      const cleaned = nextName === 'Unknown Channel' ? '' : nextName.trim();
      onUpdateStream(stream.id, { channel: cleaned });
      onClose();
    };

    return (
      <>
        <div className="px-2.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2">
          <span
            className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1"
            style={{ color: 'var(--text-muted)' }}
          >
            <Tv className="w-3 h-3" />
            <span>Channel</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Close channel editor"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="px-2.5 pb-2">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && trimmedQuery) {
                  e.preventDefault();
                  const exactMatch = allChannels.find(
                    (c) => c.name.toLowerCase() === normalizedQuery,
                  );
                  applyChannel(exactMatch ? exactMatch.name : trimmedQuery);
                }
              }}
              placeholder="Search or new channel..."
              className="w-full h-8 pl-8 pr-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        <div className="max-h-56 overflow-y-auto px-1.5 pb-2 space-y-0.5">
          {trimmedQuery && !hasExact && (
            <button
              type="button"
              onClick={() => applyChannel(trimmedQuery)}
              className="w-full px-2.5 py-2 rounded-lg text-xs font-medium text-left flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Create & set “{trimmedQuery}”</span>
            </button>
          )}
          {filtered.map((ch) => {
            const currentName = stream.channel.trim() || 'Unknown Channel';
            const active = currentName === ch.name;
            return (
              <button
                key={ch.name}
                type="button"
                onClick={() => applyChannel(ch.name)}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs text-left flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-primary)',
                  fontWeight: active ? 600 : 400,
                }}
              >
                <span className="truncate">{ch.name}</span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span
                    className="text-[10px] font-mono tabular-nums"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {ch.count}
                  </span>
                  {active && <Check className="w-3.5 h-3.5" />}
                </span>
              </button>
            );
          })}
          {filtered.length === 0 && !trimmedQuery && (
            <p className="py-3 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Type a channel name above.
            </p>
          )}
        </div>
      </>
    );
  };

  const renderTopicBody = () => {
    const baseTopics = Array.from(
      new Set([
        ...existingTopics,
        'Subliminals',
        'Frequencies',
        'Deep Focus',
        'Sleep & Calm',
      ]),
    ).sort((a, b) => a.localeCompare(b));

    const filtered = baseTopics.filter((t) =>
      !normalizedQuery ? true : t.toLowerCase().includes(normalizedQuery),
    );
    const hasExact =
      Boolean(trimmedQuery) &&
      baseTopics.some((t) => t.toLowerCase() === normalizedQuery);

    const applyTopic = (nextTopic: string) => {
      onUpdateStream(stream.id, { category: nextTopic.trim() });
      onClose();
    };

    return (
      <>
        <div className="px-2.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2">
          <span
            className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1"
            style={{ color: 'var(--text-muted)' }}
          >
            <Tag className="w-3 h-3" />
            <span>Topic</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Close topic editor"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="px-2.5 pb-2">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && trimmedQuery) {
                  e.preventDefault();
                  const exactMatch = baseTopics.find(
                    (t) => t.toLowerCase() === normalizedQuery,
                  );
                  applyTopic(exactMatch || trimmedQuery);
                }
              }}
              placeholder="Search or create topic..."
              className="w-full h-8 pl-8 pr-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        <div className="max-h-56 overflow-y-auto px-1.5 pb-2 space-y-0.5">
          {trimmedQuery && !hasExact && (
            <button
              type="button"
              onClick={() => applyTopic(trimmedQuery)}
              className="w-full px-2.5 py-2 rounded-lg text-xs font-medium text-left flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Create topic “{trimmedQuery}”</span>
            </button>
          )}
          {filtered.map((topic) => {
            const active = (stream.category || '').trim() === topic;
            return (
              <button
                key={topic}
                type="button"
                onClick={() => applyTopic(topic)}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs text-left flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-primary)',
                  fontWeight: active ? 600 : 400,
                }}
              >
                <span className="truncate">{topic}</span>
                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
          {stream.category?.trim() && (
            <button
              type="button"
              onClick={() => applyTopic('')}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs text-left flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-3 h-3 shrink-0" />
              <span>Clear topic</span>
            </button>
          )}
        </div>
      </>
    );
  };

  const renderTagsBody = () => {
    const cleanInputTag = trimmedQuery.replace(/^#+/, '').toLowerCase();
    const currentSet = new Set(stream.tags.map((t) => t.trim().toLowerCase()).filter(Boolean));
    const mergedTags = Array.from(new Set([...existingTags, ...Array.from(currentSet)])).sort(
      (a, b) => a.localeCompare(b),
    );
    const filtered = mergedTags.filter((t) =>
      !cleanInputTag ? true : t.includes(cleanInputTag),
    );
    const hasExact = Boolean(cleanInputTag) && mergedTags.includes(cleanInputTag);

    const toggleTag = (tag: string) => {
      const normalized = tag.trim().toLowerCase();
      if (!normalized) return;
      const next = currentSet.has(normalized)
        ? stream.tags.filter((t) => t.trim().toLowerCase() !== normalized)
        : [...stream.tags, normalized];
      onUpdateStream(stream.id, { tags: next });
    };

    const addNewTag = (tag: string) => {
      const normalized = tag.replace(/^#+/, '').trim().toLowerCase();
      if (!normalized) return;
      if (!currentSet.has(normalized)) {
        onUpdateStream(stream.id, { tags: [...stream.tags, normalized] });
      }
      setQuery('');
    };

    return (
      <>
        <div className="px-2.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2">
          <span
            className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1"
            style={{ color: 'var(--text-muted)' }}
          >
            <Hash className="w-3 h-3" />
            <span>Tags</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Close tags editor"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="px-2.5 pb-2">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && cleanInputTag) {
                  e.preventDefault();
                  addNewTag(cleanInputTag);
                }
              }}
              placeholder="Search or add tag..."
              className="w-full h-8 pl-8 pr-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        <div className="max-h-56 overflow-y-auto px-1.5 pb-2 space-y-0.5">
          {cleanInputTag && !hasExact && (
            <button
              type="button"
              onClick={() => addNewTag(cleanInputTag)}
              className="w-full px-2.5 py-2 rounded-lg text-xs font-medium text-left flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Add #{cleanInputTag}</span>
            </button>
          )}
          {filtered.map((tag) => {
            const checked = currentSet.has(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: checked ? 'var(--accent-soft)' : 'transparent',
                  color: checked ? 'var(--accent)' : 'var(--text-primary)',
                  fontWeight: checked ? 600 : 400,
                }}
              >
                <span
                  className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: checked ? 'var(--accent)' : 'var(--bg-surface)',
                    borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
                <span className="truncate">#{tag}</span>
              </button>
            );
          })}
          {filtered.length === 0 && !cleanInputTag && (
            <p className="py-3 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Type above to create your first tag.
            </p>
          )}
        </div>
      </>
    );
  };

  const renderFoldersBody = () => {
    const memberSet = new Set(stream.folderIds ?? []);
    const filtered = normalizedQuery
      ? flatFolders.filter(({ folder }) =>
          folder.name.toLowerCase().includes(normalizedQuery),
        )
      : flatFolders;
    const hasExact =
      Boolean(trimmedQuery) &&
      folders.some((f) => f.name.trim().toLowerCase() === normalizedQuery);

    const toggleFolder = (folderId: string) => {
      const next = memberSet.has(folderId)
        ? (stream.folderIds ?? []).filter((fid) => fid !== folderId)
        : Array.from(new Set([...(stream.folderIds ?? []), folderId]));
      onUpdateStream(stream.id, { folderIds: next });
    };

    const createAndAssignFolder = (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const created = onAddFolder(trimmed, null);
      const next = Array.from(new Set([...(stream.folderIds ?? []), created.id]));
      onUpdateStream(stream.id, { folderIds: next });
      setQuery('');
    };

    return (
      <>
        <div className="px-2.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2">
          <span
            className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1"
            style={{ color: 'var(--text-muted)' }}
          >
            <Folder className="w-3 h-3" />
            <span>Folders</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Close folders editor"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="px-2.5 pb-2">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && trimmedQuery && !hasExact) {
                  e.preventDefault();
                  createAndAssignFolder(trimmedQuery);
                }
              }}
              placeholder="Search or create folder..."
              className="w-full h-8 pl-8 pr-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        <div className="max-h-56 overflow-y-auto px-1.5 pb-2 space-y-0.5">
          {trimmedQuery && !hasExact && (
            <button
              type="button"
              onClick={() => createAndAssignFolder(trimmedQuery)}
              className="w-full px-2.5 py-2 rounded-lg text-xs font-medium text-left flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              <FolderPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Create & add “{trimmedQuery}”</span>
            </button>
          )}
          {filtered.map(({ folder, depth }) => {
            const checked = memberSet.has(folder.id);
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => toggleFolder(folder.id)}
                className="w-full py-1.5 pr-2.5 rounded-lg text-xs text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  paddingLeft: `${10 + (normalizedQuery ? 0 : Math.min(depth, 4) * 14)}px`,
                  backgroundColor: checked ? 'var(--accent-soft)' : 'transparent',
                  color: checked ? 'var(--accent)' : 'var(--text-primary)',
                  fontWeight: checked ? 600 : 400,
                }}
              >
                <span
                  className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: checked ? 'var(--accent)' : 'var(--bg-surface)',
                    borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
                <span className="truncate">{folder.name}</span>
              </button>
            );
          })}
          {filtered.length === 0 && !trimmedQuery && (
            <p className="py-3 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Type above to create a folder.
            </p>
          )}
        </div>
      </>
    );
  };

  return createPortal(
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={`Edit ${state.field}`}
      data-no-stream-drag="true"
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed z-[90] rounded-xl border shadow-2xl overflow-hidden"
      style={{
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: `${coords.width}px`,
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        boxShadow: 'var(--shadow-popover)',
      }}
    >
      {state.field === 'channel' && renderChannelBody()}
      {state.field === 'topic' && renderTopicBody()}
      {state.field === 'tags' && renderTagsBody()}
      {state.field === 'folders' && renderFoldersBody()}
    </div>,
    document.body,
  );
};
