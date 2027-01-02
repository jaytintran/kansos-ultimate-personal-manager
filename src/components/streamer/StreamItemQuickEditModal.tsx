import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  Clock,
  CloudDownload,
  Copy,
  ExternalLink,
  Folder,
  FolderPlus,
  Hash,
  Headphones,
  Layers,
  Link2,
  Loader2,
  Minus,
  MonitorPlay,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { formatAudioDuration } from '../../lib/audioFormatters';
import { emitDomainJump } from '../../lib/crossViewBacklinks';
import { StreamFolder, StreamItem } from '../../types';
import type { AudioTrackRecord } from '../../types/audio';
import { ensureRichHtml, isEmptyRichHtml } from '../../utils/noteMarkdown';
import { isAudioStreamItem } from '../../utils/streamerAudio';
import {
  fetchYouTubeMetadata,
  formatMediaTimestamp,
  getYouTubeWatchUrl,
  parseBatchYouTubeUrls,
  parseYouTubeUrl,
} from '../../utils/youtube';
import { AudioArtwork } from '../audio/AudioArtwork';
import { TiptapEditor } from '../TiptapEditor';
import { compareStreamFolders } from './StreamVaultSidebar';

export interface StreamItemQuickEditModalProps {
  mode: 'create' | 'edit';
  stream: StreamItem | null;
  allStreams: StreamItem[];
  folders: StreamFolder[];
  inGrid: boolean;
  defaultFolderId?: string | null;
  defaultTopic?: string;
  defaultChannel?: string;
  audioTrack?: AudioTrackRecord | null;
  isAudioAvailable?: boolean;
  canPullCloudAudio?: boolean;
  isPullingAudio?: boolean;
  onPullAudio?: () => void;
  onRelinkAudio?: () => void;
  onClose: () => void;
  onCreate: (stream: Omit<StreamItem, 'id' | 'addedAt'>, addToGrid: boolean) => void;
  onUpdate: (id: string, patch: Partial<StreamItem>) => void;
  onDelete: (id: string) => void;
  onToggleInGrid: (id: string) => void;
  onAddFolder: (name: string, parentId?: string | null) => StreamFolder;
  onNotify: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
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

const PaneSectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3
    className="text-[10.5px] font-semibold uppercase tracking-[0.08em] pb-1.5 select-none"
    style={{ color: 'var(--text-muted)' }}
  >
    {children}
  </h3>
);

const RailRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  alignTop?: boolean;
}> = ({ icon, label, children, alignTop = false }) => (
  <div
    className={`flex ${
      alignTop ? 'items-start' : 'items-center'
    } gap-2.5 py-1 min-h-[32px] text-xs`}
  >
    <div
      className={`w-[84px] shrink-0 flex items-center gap-1.5 select-none ${
        alignTop ? 'pt-1.5' : ''
      }`}
      style={{ color: 'var(--text-muted)' }}
    >
      <span className="shrink-0 opacity-75">{icon}</span>
      <span className="truncate font-medium">{label}</span>
    </div>
    <div className="flex-1 min-w-0">{children}</div>
  </div>
);

export const StreamItemQuickEditModal: React.FC<StreamItemQuickEditModalProps> = ({
  mode,
  stream,
  allStreams,
  folders,
  inGrid,
  defaultFolderId,
  defaultTopic,
  defaultChannel,
  audioTrack = null,
  isAudioAvailable = true,
  canPullCloudAudio = false,
  isPullingAudio = false,
  onPullAudio,
  onRelinkAudio,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
  onToggleInGrid,
  onAddFolder,
  onNotify,
}) => {
  const isAudioStream =
    mode === 'edit' && Boolean(stream && isAudioStreamItem(stream));
  const titleRef = useRef<HTMLTextAreaElement | null>(null);

  const [url, setUrl] = useState('');
  const [startOffsetText, setStartOffsetText] = useState('');
  const [title, setTitle] = useState('');
  const [channel, setChannel] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [category, setCategory] = useState('General');
  const [tagsText, setTagsText] = useState('');
  const [affirmations, setAffirmations] = useState('');
  const [notes, setNotes] = useState('');
  const [folderIds, setFolderIds] = useState<string[]>([]);
  const [rating, setRating] = useState<number>(0);
  const [listenCount, setListenCount] = useState<number>(0);
  const [favorite, setFavorite] = useState(false);
  const [addToGridOnSave, setAddToGridOnSave] = useState(true);

  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [fetching, setFetching] = useState(false);
  const [thumbBroken, setThumbBroken] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [quickFolderName, setQuickFolderName] = useState('');
  const [showQuickFolder, setShowQuickFolder] = useState(false);

  // Sync form state when switching target stream / mode
  useEffect(() => {
    setThumbBroken(false);
    setCopiedUrl(false);
    if (mode === 'edit' && stream) {
      setUrl(stream.url);
      setStartOffsetText(
        typeof stream.startSeconds === 'number' && stream.startSeconds > 0
          ? String(stream.startSeconds)
          : '',
      );
      setTitle(stream.title);
      setChannel(stream.channel);
      setCustomLabel(stream.customLabel);
      setCategory(stream.category || 'General');
      setTagsText(stream.tags.join(', '));
      setAffirmations(ensureRichHtml(stream.affirmations ?? ''));
      setNotes(ensureRichHtml(stream.notes ?? ''));
      setFolderIds(stream.folderIds ?? []);
      setRating(stream.rating ?? 0);
      setListenCount(stream.listenCount ?? 0);
      setFavorite(stream.favorite);
      setThumbnailUrl(stream.thumbnailUrl || '');
    } else {
      setUrl('');
      setStartOffsetText('');
      setTitle('');
      setChannel(defaultChannel || '');
      setCustomLabel('');
      setCategory(defaultTopic || 'Subliminals');
      setTagsText('');
      setAffirmations('');
      setNotes('');
      setFolderIds(defaultFolderId ? [defaultFolderId] : []);
      setRating(0);
      setListenCount(0);
      setFavorite(false);
      setAddToGridOnSave(true);
      setThumbnailUrl('');
    }
  }, [mode, stream, defaultFolderId, defaultTopic, defaultChannel]);

  // Auto-resize title textarea
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [title]);

  // Escape closes modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const batchParsedUrls = useMemo(
    () => (mode === 'create' ? parseBatchYouTubeUrls(url) : []),
    [mode, url],
  );
  const isBatchMode = mode === 'create' && batchParsedUrls.length > 1;
  const parsedUrl = useMemo(
    () => (isBatchMode || isAudioStream ? null : parseYouTubeUrl(url)),
    [isBatchMode, isAudioStream, url],
  );

  const parsedStartSeconds = useMemo(() => {
    const trimmed = startOffsetText.trim();
    if (!trimmed) return undefined;
    if (/^\d+:\d{1,2}(:\d{1,2})?$/.test(trimmed)) {
      const parts = trimmed.split(':').map((n) => parseInt(n, 10));
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    const num = parseInt(trimmed, 10);
    return Number.isFinite(num) && num > 0 ? num : undefined;
  }, [startOffsetText]);

  const duplicateStream = useMemo(() => {
    if (!parsedUrl) return null;
    return (
      allStreams.find(
        (s) =>
          (s.videoId === parsedUrl.videoId ||
            getYouTubeWatchUrl(s).toLowerCase() ===
              parsedUrl.normalizedUrl.toLowerCase()) &&
          (mode === 'create' || s.id !== stream?.id),
      ) || null
    );
  }, [parsedUrl, allStreams, mode, stream?.id]);

  const existingTopics = useMemo(() => {
    const set = new Set<string>();
    for (const s of allStreams) {
      const cat = s.category?.trim();
      if (cat) set.add(cat);
    }
    if (set.size === 0) {
      ['Subliminals', 'Frequencies', 'Deep Focus', 'Sleep & Calm'].forEach((t) =>
        set.add(t),
      );
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allStreams]);

  const existingChannels = useMemo(() => {
    const set = new Set<string>();
    for (const s of allStreams) {
      if (s.channel.trim()) set.add(s.channel.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allStreams]);

  const existingTags = useMemo(() => {
    const set = new Set<string>();
    for (const s of allStreams) {
      for (const t of s.tags) {
        if (t.trim()) set.add(t.trim().toLowerCase());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b)).slice(0, 16);
  }, [allStreams]);

  const currentTagList = useMemo(
    () =>
      tagsText
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    [tagsText],
  );

  const flatFolders = useMemo(() => flattenFolders(folders), [folders]);

  const handleFetchMetadata = async () => {
    const parsed = parseYouTubeUrl(url);
    if (!parsed) {
      onNotify('Enter a valid YouTube URL', 'error');
      return;
    }
    setFetching(true);
    setThumbBroken(false);
    try {
      const meta = await fetchYouTubeMetadata(url);
      if (meta) {
        setTitle(meta.title);
        if (meta.channel) setChannel(meta.channel);
        if (meta.thumbnailUrl) setThumbnailUrl(meta.thumbnailUrl);
        if (parsed.startSeconds && !startOffsetText.trim()) {
          setStartOffsetText(String(parsed.startSeconds));
        }
        if (!meta.fetchedOnline) {
          onNotify('Offline mode: edit title & channel manually');
        } else {
          onNotify('Fetched YouTube title, channel & thumbnail', 'success');
        }
      }
    } finally {
      setFetching(false);
    }
  };

  const handleToggleTagSuggestion = (tag: string) => {
    const set = new Set(currentTagList);
    if (set.has(tag)) {
      set.delete(tag);
    } else {
      set.add(tag);
    }
    setTagsText(Array.from(set).join(', '));
  };

  const handleToggleFolder = (fid: string) => {
    setFolderIds((prev) =>
      prev.includes(fid) ? prev.filter((id) => id !== fid) : [...prev, fid],
    );
  };

  const handleQuickCreateFolder = () => {
    const trimmed = quickFolderName.trim();
    if (!trimmed) return;
    const created = onAddFolder(trimmed, null);
    setFolderIds((prev) => [...prev, created.id]);
    setQuickFolderName('');
    setShowQuickFolder(false);
  };

  const handleCopyUrl = async () => {
    const target = parsedUrl?.normalizedUrl || url.trim();
    if (!target) return;
    try {
      await navigator.clipboard.writeText(target);
      setCopiedUrl(true);
      onNotify('YouTube URL copied', 'success');
      window.setTimeout(() => setCopiedUrl(false), 1600);
    } catch {
      onNotify('Could not copy URL', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
      ),
    );

    if (mode === 'create' && batchParsedUrls.length > 1) {
      setFetching(true);
      try {
        const existingIds = new Set(allStreams.map((s) => s.videoId));
        let addedCount = 0;
        let skippedDuplicates = 0;
        for (const item of batchParsedUrls) {
          if (existingIds.has(item.videoId)) {
            skippedDuplicates += 1;
            continue;
          }
          existingIds.add(item.videoId);
          const meta = await fetchYouTubeMetadata(item.normalizedUrl);
          onCreate(
            {
              url: item.normalizedUrl,
              videoId: item.videoId,
              title: meta?.title || `YouTube Stream (${item.videoId})`,
              channel: channel.trim() || meta?.channel || '',
              customLabel: '',
              thumbnailUrl: meta?.thumbnailUrl || item.thumbnailUrl,
              category: category.trim() || 'General',
              tags: cleanedTags,
              favorite,
              notes: isEmptyRichHtml(notes) ? '' : notes,
              affirmations: isEmptyRichHtml(affirmations) ? '' : affirmations,
              folderIds,
              rating,
              listenCount,
              lastListenedAt: addToGridOnSave ? new Date().toISOString() : null,
              startSeconds: item.startSeconds,
            },
            addToGridOnSave,
          );
          addedCount += 1;
        }
        if (addedCount > 0) {
          onNotify(
            skippedDuplicates > 0
              ? `Added ${addedCount} YouTube streams (${skippedDuplicates} already in Vault)`
              : `Added ${addedCount} YouTube streams`,
            'success',
          );
        } else {
          onNotify('All pasted URLs are already in your Vault');
        }
        onClose();
      } finally {
        setFetching(false);
      }
      return;
    }

    if (isAudioStream && stream) {
      onUpdate(stream.id, {
        title: title.trim() || stream.title,
        channel: channel.trim(),
        customLabel: customLabel.trim(),
        category: category.trim() || 'Audio',
        tags: cleanedTags,
        favorite,
        notes: isEmptyRichHtml(notes) ? '' : notes,
        affirmations: isEmptyRichHtml(affirmations) ? '' : affirmations,
        folderIds,
        rating,
        listenCount: Math.max(0, listenCount),
        startSeconds: parsedStartSeconds,
      });
      onNotify('Saved audio stream details', 'success');
      onClose();
      return;
    }

    const parsed = parseYouTubeUrl(url);
    if (!parsed) {
      onNotify(
        'Paste a valid YouTube URL (watch, shorts, live, or youtu.be)',
        'error',
      );
      return;
    }

    let resolvedTitle = title.trim();
    let resolvedChannel = channel.trim();
    let resolvedThumb = thumbnailUrl.trim() || parsed.thumbnailUrl;
    let nextNormalizedUrl = parsed.normalizedUrl;
    let nextVideoId = parsed.videoId;

    if (!resolvedTitle) {
      setFetching(true);
      try {
        const meta = await fetchYouTubeMetadata(url);
        if (meta) {
          resolvedTitle = resolvedTitle || meta.title;
          resolvedChannel = resolvedChannel || meta.channel;
          resolvedThumb = resolvedThumb || meta.thumbnailUrl;
          if (meta.normalizedUrl) nextNormalizedUrl = meta.normalizedUrl;
          if (meta.videoId) nextVideoId = meta.videoId;
        }
      } finally {
        setFetching(false);
      }
    }

    const effectiveStartSeconds = parsedStartSeconds ?? parsed.startSeconds;

    if (mode === 'create') {
      onCreate(
        {
          url: nextNormalizedUrl,
          videoId: nextVideoId,
          title: resolvedTitle || `YouTube Stream (${parsed.videoId})`,
          channel: resolvedChannel,
          customLabel: customLabel.trim(),
          thumbnailUrl: resolvedThumb,
          category: category.trim() || 'General',
          tags: cleanedTags,
          favorite,
          notes: isEmptyRichHtml(notes) ? '' : notes,
          affirmations: isEmptyRichHtml(affirmations) ? '' : affirmations,
          folderIds,
          rating,
          listenCount,
          lastListenedAt: addToGridOnSave ? new Date().toISOString() : null,
          startSeconds: effectiveStartSeconds,
        },
        addToGridOnSave,
      );
      onClose();
      return;
    }

    if (stream) {
      onUpdate(stream.id, {
        url: nextNormalizedUrl,
        videoId: nextVideoId,
        thumbnailUrl: resolvedThumb,
        title: resolvedTitle || stream.title,
        channel: resolvedChannel,
        customLabel: customLabel.trim(),
        category: category.trim() || 'General',
        tags: cleanedTags,
        favorite,
        notes: isEmptyRichHtml(notes) ? '' : notes,
        affirmations: isEmptyRichHtml(affirmations) ? '' : affirmations,
        folderIds,
        rating,
        listenCount: Math.max(0, listenCount),
        startSeconds: effectiveStartSeconds,
      });
      onNotify('Saved stream details', 'success');
      onClose();
    }
  };

  const previewThumb =
    thumbnailUrl || parsedUrl?.thumbnailUrl || stream?.thumbnailUrl || '';

  const breadcrumbLabel =
    mode === 'create'
      ? 'New Stream'
      : channel.trim() ||
        stream?.channel ||
        (isAudioStream ? 'Audio Studio' : 'Stream Vault');

  const modalNode = (
    <div
      className="fixed inset-0 z-[120] flex items-end md:items-center justify-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === 'create' ? 'Save YouTube URL to Vault' : 'Stream Details & Notes'
      }
    >
      {/* Dim backdrop */}
      <div
        className="fixed inset-0 bg-black/50"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Mobile bottom sheet / Desktop centered two-column modal */}
      <div
        className="relative z-10 w-full h-[94dvh] md:h-[88vh] md:w-[1080px] md:max-w-[calc(100vw-3rem)] rounded-t-2xl md:rounded-2xl border-t md:border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-popover)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile sheet drag handle */}
        <div
          className="md:hidden pt-2 pb-0.5 flex justify-center shrink-0"
          style={{ backgroundColor: 'var(--bg-surface)' }}
          aria-hidden="true"
        >
          <div
            className="w-9 h-1 rounded-full opacity-35"
            style={{ backgroundColor: 'var(--text-muted)' }}
          />
        </div>

        {/* Sticky Top Header */}
        <header
          className="h-12 px-3.5 sm:px-4 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          {/* Left: Context breadcrumb + mode badge */}
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="flex items-center gap-1.5 min-w-0 text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              {isAudioStream ? (
                <Headphones
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: 'var(--accent)' }}
                />
              ) : (
                <MonitorPlay
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: 'var(--accent)' }}
                />
              )}
              <span className="truncate max-w-[180px] sm:max-w-[280px]">
                {breadcrumbLabel}
              </span>
            </div>
            <span
              className="hidden sm:inline text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded shrink-0"
              style={{
                color: 'var(--text-muted)',
                backgroundColor: 'var(--bg-surface-subtle)',
              }}
            >
              {mode === 'create'
                ? isBatchMode
                  ? `${batchParsedUrls.length} URLs`
                  : 'Create'
                : isAudioStream
                  ? 'Audio'
                  : 'Stream'}
            </span>
          </div>

          {/* Right: Favorite, Grid Toggle (desktop quick), Delete, Close */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setFavorite((prev) => !prev)}
              title={favorite ? 'Remove from favorites' : 'Mark as favorite'}
              aria-label={favorite ? 'Remove from favorites' : 'Mark as favorite'}
              className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: favorite ? '#f59e0b' : 'var(--text-muted)' }}
            >
              <Star className={`w-4 h-4 ${favorite ? 'fill-current' : ''}`} />
            </button>

            {mode === 'edit' && stream && (
              <>
                <button
                  type="button"
                  onClick={() => onToggleInGrid(stream.id)}
                  title={inGrid ? 'Remove from Live Grid' : 'Add to Live Grid'}
                  className="hidden sm:inline-flex h-8 px-2.5 rounded-lg border text-xs font-medium items-center gap-1.5 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: inGrid
                      ? 'var(--accent-soft)'
                      : 'var(--bg-canvas)',
                    borderColor: inGrid
                      ? 'var(--accent)'
                      : 'var(--border-subtle)',
                    color: inGrid ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {inGrid ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>{inGrid ? 'In Grid' : 'Add to Grid'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDelete(stream.id);
                    onClose();
                  }}
                  title="Delete from vault"
                  aria-label="Delete stream from vault"
                  className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--danger)]/10 cursor-pointer"
                  style={{ color: 'var(--danger)' }}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              title="Close (Esc)"
              aria-label="Close modal"
              className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body: Two columns on desktop (md+), single scrollable sheet stack on mobile */}
        <form
          id="stream-editor-form"
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden"
        >
          {/* LEFT COLUMN: Preview Banner + Title + Short Label + Rich Notes & Affirmations */}
          <div className="flex-1 min-w-0 md:overflow-y-auto overscroll-none px-4 sm:px-6 py-5 space-y-5">
            {/* Media Preview Banner */}
            {isAudioStream && stream ? (
              <div
                className="relative aspect-video w-full max-h-[260px] rounded-xl overflow-hidden border"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <AudioArtwork
                  title={audioTrack?.title || customLabel || title || stream.title}
                  artist={audioTrack?.artist || channel || 'Audio Studio'}
                  format={audioTrack?.format || stream.audioFormat || 'mp3'}
                  coverDataUrl={audioTrack?.coverDataUrl ?? null}
                  paletteIndex={audioTrack?.coverPaletteIndex ?? 0}
                  aspect="video"
                  size="lg"
                  className="w-full h-full rounded-none border-0"
                />
                {(audioTrack?.id || stream.audioTrackId) && (
                  <div className="absolute bottom-2.5 right-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        emitDomainJump({
                          sourceKind: 'audio',
                          sourceId: audioTrack?.id || stream.audioTrackId || '',
                          viewId: 'audio',
                        });
                        onClose();
                      }}
                      className="h-7 px-2.5 rounded-lg bg-black/75 text-white text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-black/90 cursor-pointer"
                    >
                      <Headphones className="w-3 h-3" />
                      <span>Open in Audio Studio</span>
                    </button>
                  </div>
                )}
              </div>
            ) : previewThumb && !isBatchMode ? (
              <div
                className="relative aspect-video w-full max-h-[260px] rounded-xl overflow-hidden border"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {!thumbBroken ? (
                  <img
                    src={previewThumb}
                    alt={customLabel || title || 'Stream preview'}
                    referrerPolicy="no-referrer"
                    onError={() => setThumbBroken(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className="w-full h-full flex flex-col items-center justify-center gap-1.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <MonitorPlay className="w-6 h-6" />
                    <span className="text-xs font-medium">Preview unavailable</span>
                  </div>
                )}

                {parsedUrl && (
                  <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="h-7 px-2.5 rounded-lg bg-black/75 text-white text-[11px] font-medium inline-flex items-center gap-1 hover:bg-black/90 cursor-pointer"
                    >
                      {copiedUrl ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedUrl ? 'Copied' : 'Copy URL'}</span>
                    </button>
                    <a
                      href={parsedUrl.normalizedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-7 px-2.5 rounded-lg bg-black/75 text-white text-[11px] font-medium inline-flex items-center gap-1 hover:bg-black/90"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>YouTube</span>
                    </a>
                  </div>
                )}
              </div>
            ) : null}

            {/* Directly Editable Title & Custom Short Label */}
            <div className="space-y-2">
              <textarea
                ref={titleRef}
                rows={1}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  mode === 'create'
                    ? 'Title (auto-fetched on save if blank)'
                    : 'Untitled Stream'
                }
                className="w-full bg-transparent font-display text-lg font-bold tracking-tight leading-snug resize-none outline-none overflow-hidden placeholder:opacity-40"
                style={{ color: 'var(--text-primary)' }}
              />
              <input
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="Add short custom label (e.g. 528Hz Deep Clarity)..."
                className="w-full bg-transparent text-xs outline-none placeholder:opacity-45"
                style={{ color: 'var(--text-secondary)' }}
              />
            </div>

            {/* Affirmations & Benefits Rich Editor */}
            <div
              className="border-t pt-4 space-y-2"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <PaneSectionLabel>Affirmations & Benefits</PaneSectionLabel>
              <div
                className="rounded-xl border px-3 py-2"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <TiptapEditor
                  docId={`stream-affirm-${stream?.id ?? 'new'}-${mode}`}
                  content={affirmations}
                  onChange={setAffirmations}
                  variant="borderless"
                  compact
                  minHeight={150}
                  placeholder="Paste listed affirmations, key benefits, formulas, or link [[Notes]]..."
                />
              </div>
            </div>

            {/* Listening Notes Rich Editor */}
            <div
              className="border-t pt-4 space-y-2"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <PaneSectionLabel>Listening Notes</PaneSectionLabel>
              <div
                className="rounded-xl border px-3 py-2"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <TiptapEditor
                  docId={`stream-notes-${stream?.id ?? 'new'}-${mode}`}
                  content={notes}
                  onChange={setNotes}
                  variant="borderless"
                  compact
                  minHeight={150}
                  placeholder="Personal results, pairing ideas, schedule notes, or [[WikiLinks]]..."
                />
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Cohesive Grouped Source, Properties & Organization Rail */}
          <aside
            className="w-full md:w-[370px] shrink-0 border-t md:border-t-0 md:border-l md:overflow-y-auto overscroll-none flex flex-col divide-y"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            {/* GROUP 1: SOURCE & LINK */}
            <section
              className="px-5 py-4 space-y-2"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <PaneSectionLabel>Source & Link</PaneSectionLabel>

              {isAudioStream && stream ? (
                <div className="space-y-2.5">
                  <div
                    className="p-3 rounded-xl border space-y-2"
                    style={{
                      backgroundColor: !isAudioAvailable
                        ? 'color-mix(in srgb, var(--warning) 8%, var(--bg-canvas))'
                        : 'var(--bg-canvas)',
                      borderColor: !isAudioAvailable
                        ? 'var(--warning)'
                        : 'var(--border-subtle)',
                    }}
                  >
                    <div
                      className="text-xs font-semibold flex items-center gap-1.5"
                      style={{
                        color: isAudioAvailable
                          ? 'var(--text-primary)'
                          : 'var(--warning)',
                      }}
                    >
                      {isAudioAvailable ? (
                        <Check
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: 'var(--accent)' }}
                        />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {isAudioAvailable
                          ? 'Audio file ready on this device'
                          : 'Missing audio file on this device'}
                      </span>
                    </div>
                    <div
                      className="text-[11px] truncate font-mono tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {audioTrack?.fileName || stream.audioFileName || 'Audio track'}
                      {' · '}
                      {(
                        audioTrack?.format ||
                        stream.audioFormat ||
                        'mp3'
                      ).toUpperCase()}
                      {(audioTrack?.durationSeconds || stream.durationSeconds || 0) >
                      0
                        ? ` · ${formatAudioDuration(
                            audioTrack?.durationSeconds ||
                              stream.durationSeconds ||
                              0,
                          )}`
                        : ''}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {!isAudioAvailable && canPullCloudAudio && onPullAudio && (
                        <button
                          type="button"
                          onClick={onPullAudio}
                          disabled={isPullingAudio}
                          className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-55 cursor-pointer"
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
                          <span>{isPullingAudio ? 'Pulling…' : 'Pull from R2'}</span>
                        </button>
                      )}
                      {onRelinkAudio && (
                        <button
                          type="button"
                          onClick={onRelinkAudio}
                          className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <Link2 className="w-3 h-3" />
                          <span>
                            {isAudioAvailable
                              ? 'Replace Local File…'
                              : 'Relink Audio File…'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  <RailRow icon={<Clock className="w-3.5 h-3.5" />} label="Start at">
                    <input
                      type="text"
                      value={startOffsetText}
                      onChange={(e) => setStartOffsetText(e.target.value)}
                      placeholder="0:00 (sec or mm:ss)"
                      className="w-full max-w-[180px] h-8 px-2.5 rounded-lg border text-xs font-mono tabular-nums outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                      style={{
                        backgroundColor: 'var(--bg-surface-subtle)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </RailRow>
                </div>
              ) : (
                <div className="space-y-2">
                  <RailRow
                    icon={<Link2 className="w-3.5 h-3.5" />}
                    label={mode === 'create' ? 'URL(s)' : 'URL'}
                    alignTop={mode === 'create'}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start gap-1.5">
                        {mode === 'create' ? (
                          <textarea
                            rows={url.includes('\n') || isBatchMode ? 3 : 2}
                            value={url}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setUrl(nextVal);
                              setThumbBroken(false);
                              setThumbnailUrl('');
                              const parsedNext = parseYouTubeUrl(nextVal);
                              if (parsedNext?.startSeconds) {
                                setStartOffsetText(String(parsedNext.startSeconds));
                              }
                            }}
                            placeholder="https://youtube.com/watch?v=... (one or multiple lines)"
                            autoFocus
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono outline-none resize-y leading-snug transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: 'var(--bg-surface-subtle)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-primary)',
                            }}
                          />
                        ) : (
                          <input
                            type="text"
                            value={url}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setUrl(nextVal);
                              setThumbBroken(false);
                              if (nextVal.trim() !== stream?.url) {
                                setThumbnailUrl('');
                              }
                              const parsedNext = parseYouTubeUrl(nextVal);
                              if (
                                parsedNext?.startSeconds &&
                                !startOffsetText.trim()
                              ) {
                                setStartOffsetText(String(parsedNext.startSeconds));
                              }
                            }}
                            placeholder="https://youtube.com/watch?v=..."
                            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-[11px] font-mono outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: 'var(--bg-surface-subtle)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-primary)',
                            }}
                          />
                        )}
                        {!isBatchMode && (
                          <button
                            type="button"
                            disabled={fetching || !url.trim()}
                            onClick={handleFetchMetadata}
                            title="Fetch YouTube metadata"
                            className="h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 disabled:opacity-45 transition-colors hover:border-[var(--border-strong)] cursor-pointer"
                            style={{
                              backgroundColor: 'var(--bg-surface-subtle)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            {fetching ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3 h-3" />
                            )}
                            <span>Fetch</span>
                          </button>
                        )}
                      </div>

                      {isBatchMode && (
                        <p
                          className="text-[11px] font-medium"
                          style={{ color: 'var(--accent)' }}
                        >
                          Detected {batchParsedUrls.length} YouTube URLs — each will
                          be added with its title, channel &amp; ?t= timestamp.
                        </p>
                      )}

                      {duplicateStream && !isBatchMode && (
                        <p
                          className="text-[11px]"
                          style={{ color: 'var(--warning)' }}
                        >
                          Already saved as &ldquo;
                          {duplicateStream.customLabel || duplicateStream.title}
                          &rdquo;.
                        </p>
                      )}

                      {parsedUrl?.startSeconds && !isBatchMode ? (
                        <p
                          className="text-[10.5px] font-mono tabular-nums"
                          style={{ color: 'var(--accent)' }}
                        >
                          Starts at {formatMediaTimestamp(parsedUrl.startSeconds)}
                        </p>
                      ) : null}
                    </div>
                  </RailRow>

                  {!isBatchMode && (
                    <RailRow icon={<Clock className="w-3.5 h-3.5" />} label="Start at">
                      <input
                        type="text"
                        value={startOffsetText}
                        onChange={(e) => setStartOffsetText(e.target.value)}
                        placeholder="0:00 (sec or mm:ss)"
                        className="w-full max-w-[180px] h-8 px-2.5 rounded-lg border text-xs font-mono tabular-nums outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: 'var(--bg-surface-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </RailRow>
                  )}
                </div>
              )}
            </section>

            {/* GROUP 2: PROPERTIES */}
            <section
              className="px-5 py-4 space-y-1.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <PaneSectionLabel>Properties</PaneSectionLabel>

              <RailRow icon={<UserRound className="w-3.5 h-3.5" />} label="Channel">
                <input
                  type="text"
                  list="vault-channel-suggestions"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  placeholder="Creator or channel..."
                  className="w-full max-w-[220px] h-8 px-2.5 rounded-lg border text-xs outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                <datalist id="vault-channel-suggestions">
                  {existingChannels.map((ch) => (
                    <option key={ch} value={ch} />
                  ))}
                </datalist>
              </RailRow>

              <RailRow icon={<Star className="w-3.5 h-3.5" />} label="Rating">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(rating === star ? 0 : star)}
                        aria-label={`Rate ${star} out of 5`}
                        className="h-6 w-6 rounded-md flex items-center justify-center hover:opacity-80 cursor-pointer transition-opacity"
                        style={{
                          backgroundColor: 'transparent',
                          color: star <= rating ? '#fbbf24' : 'var(--text-muted)',
                        }}
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            star <= rating ? 'fill-current' : ''
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  {rating > 0 && (
                    <button
                      type="button"
                      onClick={() => setRating(0)}
                      className="text-[10.5px] hover:underline cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </RailRow>

              <RailRow icon={<Headphones className="w-3.5 h-3.5" />} label="Listens">
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setListenCount((c) => Math.max(0, c - 1))}
                    aria-label="Decrease listen count"
                    className="h-8 w-8 rounded-lg border flex items-center justify-center transition-colors hover:border-[var(--border-strong)] cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <div
                    className="min-w-[44px] h-8 px-2.5 rounded-lg border flex items-center justify-center gap-1.5 text-xs font-mono tabular-nums font-semibold"
                    style={{
                      backgroundColor: 'var(--bg-surface-subtle)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <span>{listenCount}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setListenCount((c) => c + 1)}
                    aria-label="Increment listen count"
                    className="h-8 w-8 rounded-lg border flex items-center justify-center transition-colors hover:border-[var(--border-strong)] cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </RailRow>
            </section>

            {/* GROUP 3: ORGANIZATION */}
            <section
              className="px-5 py-4 space-y-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <PaneSectionLabel>Organization</PaneSectionLabel>

              <RailRow
                icon={<Layers className="w-3.5 h-3.5" />}
                label="Topic"
                alignTop
              >
                <div className="space-y-1.5">
                  <input
                    type="text"
                    list="vault-topic-suggestions"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Abundance, Confidence, Sleep..."
                    className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: 'var(--bg-surface-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <datalist id="vault-topic-suggestions">
                    {existingTopics.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                  {existingTopics.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {existingTopics.map((top) => {
                        const active =
                          category.trim().toLowerCase() === top.toLowerCase();
                        return (
                          <button
                            key={top}
                            type="button"
                            onClick={() => setCategory(top)}
                            className="h-6 px-2 rounded-md border text-[10.5px] font-medium transition-colors cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? 'var(--accent-soft)'
                                : 'var(--bg-canvas)',
                              borderColor: active
                                ? 'var(--accent)'
                                : 'var(--border-subtle)',
                              color: active
                                ? 'var(--accent)'
                                : 'var(--text-muted)',
                            }}
                          >
                            {top}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </RailRow>

              <RailRow icon={<Hash className="w-3.5 h-3.5" />} label="Tags" alignTop>
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="528hz, silent, overnight..."
                    className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: 'var(--bg-surface-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  {existingTags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {existingTags.map((tag) => {
                        const active = currentTagList.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleToggleTagSuggestion(tag)}
                            className="h-6 px-2 rounded-md border text-[10.5px] font-medium transition-colors cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? 'var(--accent-soft)'
                                : 'var(--bg-canvas)',
                              borderColor: active
                                ? 'var(--accent)'
                                : 'var(--border-subtle)',
                              color: active
                                ? 'var(--accent)'
                                : 'var(--text-muted)',
                            }}
                          >
                            #{tag}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </RailRow>

              {/* Folders & Listening Stacks */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span
                    className="text-xs font-medium inline-flex items-center gap-1.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Folder className="w-3.5 h-3.5 opacity-75" />
                    <span>Stacks & Folders</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowQuickFolder((prev) => !prev)}
                    className="text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>New</span>
                  </button>
                </div>

                {showQuickFolder && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={quickFolderName}
                      onChange={(e) => setQuickFolderName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleQuickCreateFolder();
                        }
                      }}
                      placeholder="Folder name..."
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface-subtle)',
                        borderColor: 'var(--accent)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleQuickCreateFolder}
                      className="h-8 px-2.5 rounded-lg text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                      }}
                    >
                      Add
                    </button>
                  </div>
                )}

                <div
                  className="rounded-lg border divide-y max-h-44 overflow-y-auto"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {flatFolders.length === 0 ? (
                    <div
                      className="px-3 py-3 text-xs"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      No folders yet. Create one above to organize stacks.
                    </div>
                  ) : (
                    flatFolders.map(({ folder, depth }) => {
                      const checked = folderIds.includes(folder.id);
                      return (
                        <label
                          key={folder.id}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                          style={{
                            paddingLeft: `${12 + depth * 16}px`,
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleFolder(folder.id)}
                            className="rounded"
                            style={{ accentColor: 'var(--accent)' }}
                          />
                          <Folder
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: 'var(--text-muted)' }}
                          />
                          <span className="truncate font-medium">
                            {folder.name}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            </section>
          </aside>
        </form>

        {/* Footer */}
        <footer
          className="px-4 sm:px-5 py-3 border-t flex items-center justify-between gap-2 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="min-w-0 flex items-center gap-2">
            {mode === 'create' ? (
              <label
                className="flex items-center gap-2 text-xs cursor-pointer select-none truncate"
                style={{ color: 'var(--text-secondary)' }}
              >
                <input
                  type="checkbox"
                  checked={addToGridOnSave}
                  onChange={(e) => setAddToGridOnSave(e.target.checked)}
                  style={{ accentColor: 'var(--accent)' }}
                />
                <span className="truncate">Add to Live Grid after saving</span>
              </label>
            ) : (
              stream && (
                <button
                  type="button"
                  onClick={() => onToggleInGrid(stream.id)}
                  className="sm:hidden h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: inGrid
                      ? 'var(--accent-soft)'
                      : 'var(--bg-canvas)',
                    borderColor: inGrid
                      ? 'var(--accent)'
                      : 'var(--border-subtle)',
                    color: inGrid ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  {inGrid ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>{inGrid ? 'In Grid' : 'Add to Grid'}</span>
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="stream-editor-form"
              disabled={fetching || (!isAudioStream && !url.trim())}
              className="h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
              }}
            >
              {fetching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{mode === 'create' ? 'Save URL' : 'Save Changes'}</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
};
