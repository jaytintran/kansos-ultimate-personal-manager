import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Editor } from "@tiptap/react";
import {
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Calendar,
  ChevronDown,
  ExternalLink,
  FolderKanban,
  Hash,
  Image as ImageIcon,
  Layers,
  Link2,
  ListChecks,
  Loader2,
  Maximize2,
  Monitor,
  Play,
  RefreshCw,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useBodyDraftSync } from "../../hooks/useBodyDraftSync";
import { useListItemContent } from "../../lib/bodyStore";
import type {
  BookNoteLink,
  ListCollection,
  ListCollectionType,
  ListItem,
  ListItemStatus,
} from "../../types";
import {
  getListItemBookLink,
  normalizeExternalUrl,
  openExternalUrlSafely,
  setListItemBookLink,
} from "../../utils/listBookLinks";
import {
  getEffectiveCoverSourceUrl,
  useListItemCover,
} from "../../utils/listItemCovers";
import { countLinkedNotesForListItems } from "../../utils/listItemLinks";
import {
  fetchYouTubeCourseMetadata,
  parseYouTubeCourseUrl,
} from "../../utils/youtube";
import { removeCoursePlaybackProgress } from "../../utils/coursePlaybackProgress";
import { TiptapEditor } from "../TiptapEditor";
import { KansoDatePopover } from "../ui/KansoDatePicker";
import { DeleteListItemsConfirmModal } from "./DeleteListItemsConfirmModal";
import { ListItemLinkedNotesSection } from "./ListItemLinkedNotesSection";
import { BookLinkPicker, buildBookNoteLink } from "../library/BookLinkPicker";
import { flattenListTree, formatIndentedListOptionLabel } from "../../lib/listTree";
import { isReferenceList, normalizeListCollectionType } from "../../lib/listSpaceUtils";
import {
  buildPlatformDirectory,
  buildProviderDirectory,
  buildTagsDirectory,
  buildTopicsDirectory,
  getListItemPlatform,
  getListItemProvider,
  getListItemTags,
  getListItemTopics,
} from "../../utils/listTaxonomy";
import { CourseYouTubePlayer } from "./CourseYouTubePlayer";
import { ListProviderInput, ListTaxonomyMultiPicker } from "./ListTaxonomyPicker";

const STATUS_OPTIONS: { id: ListItemStatus; label: string }[] = [
  { id: "inbox", label: "Inbox" },
  { id: "processing", label: "In Progress" },
  { id: "done", label: "Completed" },
  { id: "evergreen", label: "Evergreen" },
  { id: "maybe-later", label: "Maybe Later" },
  { id: "dropped", label: "Dropped" },
];

const ITEM_META: Record<
  ListCollectionType,
  { subtitleLabel: string; subtitlePlaceholder: string; dueLabel: string }
> = {
  checklist: {
    subtitleLabel: "Provider",
    subtitlePlaceholder: "e.g. MDN, Martin Kleppmann, MIT...",
    dueLabel: "Due Date",
  },
  reference: {
    subtitleLabel: "Source / Creator",
    subtitlePlaceholder: "e.g. MDN / Martin Kleppmann / Docs",
    dueLabel: "Review Date",
  },
  bookmark: {
    subtitleLabel: "Site / Weblinks",
    subtitlePlaceholder: "e.g. github.com / newsletter.com",
    dueLabel: "Read Date",
  },
};

const RESOURCE_TYPE_SUGGESTIONS = [
  "Article",
  "Documentation",
  "Video",
  "Tool",
  "Paper",
  "Podcast",
  "Guide",
  "Template",
  "Reference",
];

const InspectorRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  alignTop?: boolean;
}> = ({ icon, label, children, alignTop = false }) => (
  <div
    className={`flex ${
      alignTop ? "items-start" : "items-center"
    } gap-2 py-0.5 min-h-[28px] text-xs`}
  >
    <div
      className={`w-[90px] shrink-0 flex items-center gap-1.5 select-none ${
        alignTop ? "pt-1" : ""
      }`}
      style={{ color: "var(--text-muted)" }}
    >
      <span className="shrink-0 opacity-80">{icon}</span>
      <span className="truncate font-medium">{label}</span>
    </div>
    <div className="flex-1 min-w-0">{children}</div>
  </div>
);

interface ListItemInspectorProps {
  item: ListItem;
  lists: ListCollection[];
  sameListTags: string[];
  onClose: () => void;
  onOpenAsTab: (itemId: string) => void;
  onJumpToBookLocation?: (bookLink: BookNoteLink) => void;
  onJumpToNote?: (noteId: string) => void;
  onPlayYouTubeItem?: (itemId: string) => void;
}

function buildMetaSnapshot(src: {
  title: string;
  provider: string;
  platform: string;
  resourceType: string;
  status: ListItemStatus;
  listId: string;
  topics: string[];
  tags: string[];
  url: string;
  coverUrl: string;
  dueDate: string;
}): string {
  return JSON.stringify(src);
}

export const ListItemInspector: React.FC<ListItemInspectorProps> = ({
  item,
  lists,
  sameListTags,
  onClose,
  onOpenAsTab,
  onJumpToBookLocation,
  onJumpToNote,
  onPlayYouTubeItem,
}) => {
  const { workspace, updateListItem, deleteListItem, pushToast } =
    useWorkspace();
  const { content: resolvedContent, isLoading: isBodyLoading } =
    useListItemContent(item);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const [title, setTitle] = useState(() => item.title ?? "");
  const [provider, setProvider] = useState(() => getListItemProvider(item));
  const [platform, setPlatform] = useState(() => getListItemPlatform(item));
  const [resourceType, setResourceType] = useState(
    () => item.resourceType ?? "",
  );
  const [status, setStatus] = useState<ListItemStatus>(
    () => item.status ?? "inbox",
  );
  const [listId, setListId] = useState(() => item.listId);
  const [topics, setTopics] = useState<string[]>(() => getListItemTopics(item));
  const [tags, setTags] = useState<string[]>(() => getListItemTags(item));
  const commitInspectorBody = useCallback(
    (id: string, nextContent: string) => {
      updateListItem(id, { content: nextContent });
      setSaveState("saved");
    },
    [updateListItem],
  );

  const {
    draft: content,
    setDraft: setBodyDraft,
    flushNow: flushBodySave,
  } = useBodyDraftSync({
    entityId: item.id,
    persistedContent: resolvedContent,
    isLoading: isBodyLoading,
    debounceMs: 350,
    onCommit: commitInspectorBody,
  });

  const handleBodyChange = useCallback(
    (nextHtml: string) => {
      setSaveState("saving");
      setBodyDraft(nextHtml);
    },
    [setBodyDraft],
  );

  const [url, setUrl] = useState(() => item.url ?? "");
  const [coverUrl, setCoverUrl] = useState(() => item.coverUrl ?? "");
  const [coverImgErrorSrc, setCoverImgErrorSrc] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState(() =>
    item.scheduledAt ? item.scheduledAt.slice(0, 10) : "",
  );
  const [bookLink, setBookLink] = useState<BookNoteLink | null>(() =>
    getListItemBookLink(item.id),
  );
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const [fetchingYt, setFetchingYt] = useState(false);
  const [videoActive, setVideoActive] = useState(false);
  const [editorInstance, setEditorInstance] = useState<Editor | null>(null);

  const titleRef = useRef<HTMLTextAreaElement | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const isComposingRef = useRef(false);
  const lastAutoFetchedUrlRef = useRef<string>(item.url ?? "");

  const lastSavedSnapRef = useRef<string>(
    buildMetaSnapshot({
      title: item.title ?? "",
      provider: getListItemProvider(item),
      platform: getListItemPlatform(item),
      resourceType: item.resourceType ?? "",
      status: item.status ?? "inbox",
      listId: item.listId,
      topics: getListItemTopics(item),
      tags: getListItemTags(item),
      url: item.url ?? "",
      coverUrl: item.coverUrl ?? "",
      dueDate: item.scheduledAt ? item.scheduledAt.slice(0, 10) : "",
    }),
  );

  const latestDraftRef = useRef({
    itemId: item.id,
    title,
    provider,
    platform,
    resourceType,
    status,
    listId,
    topics,
    tags,
    url,
    coverUrl,
    dueDate,
  });

  latestDraftRef.current = {
    itemId: item.id,
    title,
    provider,
    platform,
    resourceType,
    status,
    listId,
    topics,
    tags,
    url,
    coverUrl,
    dueDate,
  };

  useEffect(() => {
    editorRef.current = editorInstance;
  }, [editorInstance]);

  // Auto-resize title textarea
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [title, item.id]);

  // Sync external metadata mutations
  useEffect(() => {
    const incomingSnap = buildMetaSnapshot({
      title: item.title ?? "",
      provider: getListItemProvider(item),
      platform: getListItemPlatform(item),
      resourceType: item.resourceType ?? "",
      status: item.status ?? "inbox",
      listId: item.listId,
      topics: getListItemTopics(item),
      tags: getListItemTags(item),
      url: item.url ?? "",
      coverUrl: item.coverUrl ?? "",
      dueDate: item.scheduledAt ? item.scheduledAt.slice(0, 10) : "",
    });

    if (incomingSnap === lastSavedSnapRef.current) return;

    const currentLocalSnap = buildMetaSnapshot({
      title: latestDraftRef.current.title,
      provider: latestDraftRef.current.provider,
      platform: latestDraftRef.current.platform,
      resourceType: latestDraftRef.current.resourceType,
      status: latestDraftRef.current.status,
      listId: latestDraftRef.current.listId,
      topics: latestDraftRef.current.topics,
      tags: latestDraftRef.current.tags,
      url: latestDraftRef.current.url,
      coverUrl: latestDraftRef.current.coverUrl,
      dueDate: latestDraftRef.current.dueDate,
    });

    if (currentLocalSnap === lastSavedSnapRef.current) {
      setTitle(item.title ?? "");
      setProvider(getListItemProvider(item));
      setPlatform(getListItemPlatform(item));
      setResourceType(item.resourceType ?? "");
      setStatus(item.status ?? "inbox");
      setListId(item.listId);
      setTopics(getListItemTopics(item));
      setTags(getListItemTags(item));
      setUrl(item.url ?? "");
      setCoverUrl(item.coverUrl ?? "");
      setDueDate(item.scheduledAt ? item.scheduledAt.slice(0, 10) : "");
      lastSavedSnapRef.current = incomingSnap;
    }
  }, [
    item.id,
    item.title,
    item.provider,
    item.subtitle,
    item.platform,
    item.resourceType,
    item.status,
    item.listId,
    item.topics,
    item.tags,
    item.url,
    item.coverUrl,
    item.scheduledAt,
  ]);

  const flushSave = useCallback(() => {
    const ed = editorRef.current;
    if (ed && !ed.isDestroyed) {
      const liveHtml = ed.getHTML();
      const normalized = liveHtml === "<p></p>" ? "" : liveHtml;
      setBodyDraft(normalized);
    }
    flushBodySave();

    const draft = latestDraftRef.current;
    const snap = buildMetaSnapshot({
      title: draft.title,
      provider: draft.provider,
      platform: draft.platform,
      resourceType: draft.resourceType,
      status: draft.status,
      listId: draft.listId,
      topics: draft.topics,
      tags: draft.tags,
      url: draft.url,
      coverUrl: draft.coverUrl,
      dueDate: draft.dueDate,
    });
    if (snap === lastSavedSnapRef.current) {
      setSaveState("saved");
      return;
    }

    const trimmedUrl = draft.url.trim();
    const normalizedUrl = trimmedUrl
      ? normalizeExternalUrl(trimmedUrl) || trimmedUrl
      : undefined;
    const trimmedCoverUrl = draft.coverUrl.trim();
    const normalizedCoverUrl = trimmedCoverUrl
      ? normalizeExternalUrl(trimmedCoverUrl) || trimmedCoverUrl
      : undefined;
    const scheduledAt = draft.dueDate
      ? new Date(`${draft.dueDate}T12:00:00`).toISOString()
      : null;

    updateListItem(draft.itemId, {
      title: draft.title.trim() || "Untitled Item",
      provider: draft.provider.trim(),
      platform: draft.platform.trim() || undefined,
      subtitle: undefined,
      resourceType: draft.resourceType.trim() || undefined,
      status: draft.status,
      listId: draft.listId,
      topics: draft.topics,
      tags: draft.tags,
      url: normalizedUrl,
      coverUrl: normalizedCoverUrl,
      scheduledAt,
    });
    lastSavedSnapRef.current = snap;
    setSaveState("saved");
  }, [updateListItem, setBodyDraft, flushBodySave]);

  // Live 350ms metadata autosave (body autosave handled by useBodyDraftSync)
  useEffect(() => {
    const currentSnap = buildMetaSnapshot({
      title,
      provider,
      platform,
      resourceType,
      status,
      listId,
      topics,
      tags,
      url,
      coverUrl,
      dueDate,
    });
    if (currentSnap === lastSavedSnapRef.current) return;

    setSaveState("saving");
    if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = window.setTimeout(() => {
      if (!isComposingRef.current) flushSave();
    }, 350);

    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [
    title,
    provider,
    platform,
    resourceType,
    status,
    listId,
    topics,
    tags,
    url,
    coverUrl,
    dueDate,
    flushSave,
  ]);

  // Flush unsaved edits cleanly on item switch / unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
      flushSave();
    };
  }, [flushSave]);

  const flattenedLists = useMemo(() => flattenListTree(lists), [lists]);

  const currentListCollection = useMemo(
    () => lists.find((l) => l.id === listId) || null,
    [lists, listId],
  );
  const isResourcesList = isReferenceList(currentListCollection);
  const itemMeta =
    ITEM_META[normalizeListCollectionType(currentListCollection?.listType)];
  const linkedBook = useMemo(
    () =>
      bookLink?.bookId
        ? workspace.books.find((b) => b.id === bookLink.bookId) || null
        : null,
    [bookLink?.bookId, workspace.books],
  );

  const providerSuggestions = useMemo(
    () => buildProviderDirectory(workspace.listItems),
    [workspace.listItems],
  );
  const platformSuggestions = useMemo(
    () => buildPlatformDirectory(workspace.listItems),
    [workspace.listItems],
  );
  const topicSuggestions = useMemo(
    () => buildTopicsDirectory(workspace.listItems),
    [workspace.listItems],
  );
  const tagSuggestions = useMemo(() => {
    const base = buildTagsDirectory(workspace.listItems);
    if (!sameListTags.length) return base;
    const seen = new Set(base.map((b) => b.key));
    const extras = sameListTags
      .map((t) => t.trim())
      .filter((t) => t && !seen.has(t.toLowerCase()))
      .map((label) => ({ key: label.toLowerCase(), label, count: 0 }));
    return [...base, ...extras];
  }, [workspace.listItems, sameListTags]);

  const validOpenUrl = normalizeExternalUrl(url);
  const validCoverUrl = normalizeExternalUrl(coverUrl);
  const ytCourseInfo = useMemo(() => parseYouTubeCourseUrl(url), [url]);
  const coverSourceItem = useMemo(
    () => ({ id: item.id, url, coverUrl }),
    [item.id, url, coverUrl],
  );
  const hasCoverSource = Boolean(getEffectiveCoverSourceUrl(coverSourceItem));
  const {
    src: coverSrc,
    loading: coverLoading,
    refresh: refreshCover,
  } = useListItemCover(coverSourceItem);

  useEffect(() => {
    setVideoActive(false);
  }, [item.id]);

  useEffect(() => {
    if (!ytCourseInfo && videoActive) setVideoActive(false);
  }, [ytCourseInfo, videoActive]);

  void onPlayYouTubeItem;

  const handleFetchYouTubeInfo = useCallback(
    async (forceOverwrite = false) => {
      if (!ytCourseInfo) return;
      setFetchingYt(true);
      try {
        const meta = await fetchYouTubeCourseMetadata(url);
        if (!meta || !meta.fetchedOnline) {
          if (forceOverwrite) {
            pushToast("Couldn't fetch YouTube info right now — URL kept", "neutral");
          }
          return;
        }
        const isBlankTitle =
          !latestDraftRef.current.title.trim() ||
          latestDraftRef.current.title.trim() === "Untitled Item" ||
          latestDraftRef.current.title.trim() === url.trim();
        const isBlankProvider = !latestDraftRef.current.provider.trim();

        if ((forceOverwrite || isBlankTitle) && meta.title) {
          setTitle(meta.title);
        }
        if ((forceOverwrite || isBlankProvider) && meta.channel) {
          setProvider(meta.channel);
        }
        if (forceOverwrite) {
          pushToast("Fetched YouTube course details", "success");
        }
      } finally {
        setFetchingYt(false);
      }
    },
    [ytCourseInfo, url, pushToast],
  );

  // Auto-fill blank title or Provider when pasting a YouTube URL
  useEffect(() => {
    const normalized = ytCourseInfo?.normalizedUrl;
    if (!normalized || normalized === lastAutoFetchedUrlRef.current) return;
    lastAutoFetchedUrlRef.current = normalized;
    const needsTitle =
      !title.trim() ||
      title.trim() === "Untitled Item" ||
      title.trim() === url.trim();
    const needsProvider = !provider.trim();
    if (needsTitle || needsProvider) {
      void handleFetchYouTubeInfo(false);
    }
  }, [ytCourseInfo?.normalizedUrl, title, provider, url, handleFetchYouTubeInfo]);

  const linkedNotesCounts = useMemo(
    () => countLinkedNotesForListItems(workspace.entries, [item.id]),
    [workspace.entries, item.id],
  );

  return (
    <div
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
      onCompositionStart={() => {
        isComposingRef.current = true;
      }}
      onCompositionEnd={() => {
        isComposingRef.current = false;
      }}
    >
      {/* Inspector Action Bar */}
      <div
        className="px-4 py-2 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <span
          className="text-[11px] font-mono tabular-nums"
          style={{ color: "var(--text-muted)" }}
        >
          {saveState === "saving" ? "Saving..." : "Autosaved"}
        </span>

        <div className="flex items-center gap-1">
          {ytCourseInfo && videoActive && (
            <button
              type="button"
              onClick={() => setVideoActive(false)}
              title="Close video and show thumbnail"
              aria-label="Close video and show thumbnail"
              className="h-7 w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <ImageIcon className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              flushSave();
              onOpenAsTab(item.id);
            }}
            title="Open as Tab"
            aria-label="Open as Tab"
            className="h-7 w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (linkedNotesCounts.totalAffectedNotes > 0) {
                setDeleteConfirmOpen(true);
                return;
              }
              deleteListItem(item.id);
              pushToast("List item deleted");
              onClose();
            }}
            title="Delete item"
            aria-label="Delete item"
            className="h-7 w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              flushSave();
              onClose();
            }}
            title="Close inspector"
            aria-label="Close inspector"
            className="h-7 w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-none px-4 py-4 space-y-4">
        {/* Inline YouTube Player OR 16:9 Cover Image Thumbnail with Play overlay */}
        {ytCourseInfo && videoActive ? (
          <CourseYouTubePlayer
            item={{
              ...item,
              title: title.trim() || item.title,
              provider: provider.trim(),
              subtitle: undefined,
              status,
              url: validOpenUrl || url,
            }}
            mode="theater"
            autoplay
            maxHeightClass="max-h-[260px]"
            hideHeader
            hideControlsBar
            onClose={() => setVideoActive(false)}
            onOpenStudyTab={() => {
              flushSave();
              onOpenAsTab(item.id);
            }}
            onMarkCompleted={() => {
              setStatus("done");
              pushToast("Video marked completed", "success");
            }}
          />
        ) : coverSrc && coverImgErrorSrc !== coverSrc ? (
          <div
            className="relative aspect-video w-full rounded-xl overflow-hidden border"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <img
              src={coverSrc}
              alt={title.trim() || item.title || "Item cover"}
              referrerPolicy="no-referrer"
              onError={() => setCoverImgErrorSrc(coverSrc)}
              className={`w-full h-full object-cover transition-all duration-150 ${
                status === "done" ? "opacity-60 grayscale-[60%]" : ""
              }`}
            />
            {ytCourseInfo && (
              <button
                type="button"
                onClick={() => setVideoActive(true)}
                className="absolute bottom-2.5 left-2.5 h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg cursor-pointer transition-opacity hover:opacity-95"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play</span>
              </button>
            )}
          </div>
        ) : ytCourseInfo ? (
          <div
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-medium min-w-0 truncate">
              <Play className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
              <span className="truncate">YouTube Video</span>
            </span>
            <button
              type="button"
              onClick={() => setVideoActive(true)}
              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Play
            </button>
          </div>
        ) : null}

        {/* Title */}
        <textarea
          ref={titleRef}
          rows={1}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              editorInstance?.commands.focus("start");
            }
          }}
          placeholder="Untitled Item"
          className="w-full bg-transparent font-display text-lg font-bold tracking-tight leading-snug resize-none outline-none overflow-hidden placeholder:opacity-40"
          style={{ color: "var(--text-primary)" }}
        />

        {/* Properties */}
        <div
          className="border-y py-2.5 space-y-1"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <InspectorRow
            icon={<UserRound className="w-3.5 h-3.5" />}
            label={itemMeta.subtitleLabel}
          >
            <ListProviderInput
              value={provider}
              onChange={setProvider}
              suggestions={providerSuggestions}
              placeholder={itemMeta.subtitlePlaceholder}
              className="w-full max-w-[220px]"
            />
          </InspectorRow>

          <InspectorRow
            icon={<Monitor className="w-3.5 h-3.5" />}
            label="Platform"
          >
            <ListProviderInput
              value={platform}
              onChange={setPlatform}
              suggestions={platformSuggestions}
              placeholder="e.g. YouTube, Udemy, Kindle..."
              ariaLabel="Clear platform"
              icon={Monitor}
              className="w-full max-w-[190px]"
            />
          </InspectorRow>

          {isResourcesList && (
            <InspectorRow
              icon={<Bookmark className="w-3.5 h-3.5" />}
              label="Resource Type"
            >
              <>
                <input
                  type="text"
                  list="kanso-inspector-resource-types"
                  value={resourceType}
                  onChange={(e) => setResourceType(e.target.value)}
                  placeholder="e.g. Article, Docs, Video, Tool"
                  className="w-full max-w-[190px] h-8 px-2.5 rounded-lg border text-xs outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] placeholder:opacity-50"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
                <datalist id="kanso-inspector-resource-types">
                  {RESOURCE_TYPE_SUGGESTIONS.map((rt) => (
                    <option key={rt} value={rt} />
                  ))}
                </datalist>
              </>
            </InspectorRow>
          )}

          {!isResourcesList && (
            <InspectorRow
              icon={<ListChecks className="w-3.5 h-3.5" />}
              label="Status"
            >
              <div className="relative inline-flex items-center max-w-full">
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ListItemStatus)}
                  className="h-8 pl-2.5 pr-7 rounded-lg border text-xs font-medium outline-none cursor-pointer transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] appearance-none"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option
                      key={opt.id}
                      value={opt.id}
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="w-3.5 h-3.5 pointer-events-none absolute right-2 opacity-50"
                />
              </div>
            </InspectorRow>
          )}

          <InspectorRow
            icon={<FolderKanban className="w-3.5 h-3.5" />}
            label="List"
          >
            <div className="relative inline-flex items-center max-w-full">
              <select
                value={listId}
                onChange={(e) => {
                  const nextListId = e.target.value;
                  setListId(nextListId);
                  if (isReferenceList(lists.find((l) => l.id === nextListId))) {
                    setStatus("evergreen");
                  }
                }}
                className="h-8 pl-2.5 pr-7 rounded-lg border text-xs font-medium outline-none cursor-pointer transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] appearance-none max-w-[210px] truncate"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {flattenedLists.map((node) => (
                  <option
                    key={node.list.id}
                    value={node.list.id}
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {formatIndentedListOptionLabel(node)}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="w-3.5 h-3.5 pointer-events-none absolute right-2 opacity-50"
              />
            </div>
          </InspectorRow>

          <InspectorRow
            icon={<Calendar className="w-3.5 h-3.5" />}
            label={itemMeta.dueLabel}
          >
            <KansoDatePopover
              value={dueDate}
              onChange={setDueDate}
              placeholder="Set due date"
              triggerClassName="h-8 px-2.5 rounded-lg border hover:border-[var(--border-strong)]"
              triggerStyle={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </InspectorRow>

          <InspectorRow
            icon={<Link2 className="w-3.5 h-3.5" />}
            label={isResourcesList ? "URL / Link" : "URL"}
          >
            <div
              className="flex items-center h-8 pl-2.5 pr-1 rounded-lg border hover:border-[var(--border-strong)] focus-within:border-[var(--accent)] transition-colors"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-50"
                style={{ color: "var(--text-primary)" }}
              />
              {ytCourseInfo && (
                <button
                  type="button"
                  disabled={fetchingYt}
                  onClick={() => void handleFetchYouTubeInfo(true)}
                  title="Fetch YouTube title and channel"
                  className="h-6 px-1.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 shrink-0 cursor-pointer ml-1"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {fetchingYt ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  <span>Fetch</span>
                </button>
              )}
              {validOpenUrl && (
                <button
                  type="button"
                  onClick={() => openExternalUrlSafely(url)}
                  title="Open URL in new tab"
                  aria-label="Open URL in new tab"
                  className="h-6 w-6 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </InspectorRow>

          <InspectorRow
            icon={<ImageIcon className="w-3.5 h-3.5" />}
            label="Cover URL"
          >
            <div
              className="flex items-center h-8 pl-2.5 pr-1 rounded-lg border hover:border-[var(--border-strong)] focus-within:border-[var(--accent)] transition-colors"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <input
                type="url"
                value={coverUrl}
                onChange={(e) => {
                  setCoverImgErrorSrc(null);
                  setCoverUrl(e.target.value);
                }}
                placeholder="Image URL or auto from URL..."
                className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-50"
                style={{ color: "var(--text-primary)" }}
              />
              {hasCoverSource && (
                <button
                  type="button"
                  disabled={coverLoading}
                  onClick={() => {
                    setCoverImgErrorSrc(null);
                    void refreshCover();
                  }}
                  title="Refresh local cover cache"
                  aria-label="Refresh cover image"
                  className="h-6 w-6 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 shrink-0 cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <RefreshCw
                    className={`w-3 h-3 ${coverLoading ? "animate-spin" : ""}`}
                  />
                </button>
              )}
              {validCoverUrl && (
                <button
                  type="button"
                  onClick={() => setCoverUrl("")}
                  title="Clear custom cover URL"
                  aria-label="Clear custom cover URL"
                  className="h-6 w-6 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </InspectorRow>

          {(workspace.books.length > 0 || Boolean(bookLink)) && (
            <InspectorRow
              icon={<BookOpen className="w-3.5 h-3.5" />}
              label="Library"
              alignTop
            >
              <div className="space-y-1.5 -mx-1 px-1">
                <BookLinkPicker
                  books={workspace.books}
                  selectedBook={linkedBook}
                  emptyLabel="None (this device only)"
                  onSelectBook={(chosen) => {
                    if (!chosen) {
                      setBookLink(null);
                      setListItemBookLink(item.id, null);
                      return;
                    }
                    const nextLink: BookNoteLink = buildBookNoteLink(chosen);
                    setBookLink(nextLink);
                    setListItemBookLink(item.id, nextLink);
                  }}
                />

                {bookLink && linkedBook && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {onJumpToBookLocation && (
                      <button
                        type="button"
                        onClick={() => {
                          flushSave();
                          onJumpToBookLocation(bookLink);
                        }}
                        className="inline-flex items-center gap-1 font-medium hover:underline cursor-pointer"
                        style={{ color: "var(--accent)" }}
                      >
                        <span>Open in Library</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setBookLink(null);
                        setListItemBookLink(item.id, null);
                      }}
                      className="hover:underline cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Unlink
                    </button>
                  </div>
                )}
              </div>
            </InspectorRow>
          )}

          <InspectorRow
            icon={<Layers className="w-3.5 h-3.5" />}
            label="Topics"
            alignTop
          >
            <ListTaxonomyMultiPicker
              kind="topics"
              values={topics}
              onChange={setTopics}
              suggestions={topicSuggestions}
              placeholder="Add topics..."
              compact
            />
          </InspectorRow>

          <InspectorRow
            icon={<Hash className="w-3.5 h-3.5" />}
            label="Tags"
            alignTop
          >
            <ListTaxonomyMultiPicker
              kind="tags"
              values={tags}
              onChange={setTags}
              suggestions={tagSuggestions}
              placeholder="Add tags..."
              compact
            />
          </InspectorRow>
        </div>

        {/* Borderless Tiptap Rich Notes Editor */}
        <div>
          <TiptapEditor
            docId={item.id}
            content={content}
            onChange={handleBodyChange}
            onBlur={(ed) => {
              const html = ed.getHTML();
              const normalized = html === "<p></p>" ? "" : html;
              if (normalized !== content) setBodyDraft(normalized);
              flushBodySave();
            }}
            variant="borderless"
            placeholder="Write notes, links, or type / for blocks..."
            minHeight={220}
            onEditorReady={setEditorInstance}
          />
        </div>

        {/* Linked Notes Section */}
        <ListItemLinkedNotesSection
          item={item}
          list={currentListCollection}
          onBeforeJump={flushSave}
          onJumpToNote={onJumpToNote}
        />
      </div>

      <DeleteListItemsConfirmModal
        open={deleteConfirmOpen}
        itemCount={1}
        itemTitle={title.trim() || item.title}
        exclusivelyLinkedNotesCount={linkedNotesCounts.exclusivelyLinkedNotes}
        sharedNotesCount={linkedNotesCounts.sharedNotes}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={(behavior) => {
          setDeleteConfirmOpen(false);
          deleteListItem(item.id, behavior);
          removeCoursePlaybackProgress([item.id]);
          pushToast(
            behavior === "delete"
              ? "List item & linked notes deleted"
              : "List item deleted (notes kept)",
          );
          onClose();
        }}
      />
    </div>
  );
};
