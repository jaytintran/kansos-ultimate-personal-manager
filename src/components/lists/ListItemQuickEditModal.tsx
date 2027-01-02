import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import {
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Flag,
  FolderInput,
  FolderKanban,
  Hash,
  Image as ImageIcon,
  Layers,
  Link2,
  ListChecks,
  Loader2,
  Maximize2,
  Minimize2,
  Monitor,
  MoreHorizontal,
  Play,
  Plus,
  RectangleHorizontal,
  RefreshCw,
  RotateCcw,
  Star,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useBodyDraftSync } from "../../hooks/useBodyDraftSync";
import { useListItemContent } from "../../lib/bodyStore";
import { flattenListTree, formatIndentedListOptionLabel } from "../../lib/listTree";
import { isReferenceList, normalizeListCollectionType } from "../../lib/listSpaceUtils";
import type {
  BookNoteLink,
  Entry,
  ListCollection,
  ListCollectionType,
  ListItem,
  ListItemStatus,
} from "../../types";
import {
  formatCourseResumeLabel,
  removeCoursePlaybackProgress,
  type CoursePlaybackProgress,
} from "../../utils/coursePlaybackProgress";
import { formatCompactDayHeading, getEntryDayKey } from "../../utils/date";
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
  buildPlatformDirectory,
  buildProviderDirectory,
  buildTagsDirectory,
  buildTopicsDirectory,
  getListItemPlatform,
  getListItemProvider,
  getListItemTags,
  getListItemTopics,
} from "../../utils/listTaxonomy";
import {
  fetchYouTubeCourseMetadata,
  parseYouTubeCourseUrl,
} from "../../utils/youtube";
import { BookCover } from "../library/BookCover";
import { BookLinkPicker, buildBookNoteLink } from "../library/BookLinkPicker";
import { ListIcon as CollectionIcon } from "../IconLibrary";
import { TiptapEditor } from "../TiptapEditor";
import { KansoDatePopover } from "../ui/KansoDatePicker";
import {
  buildReaderTypographyStyle,
  DEFAULT_LISTS_EDITOR_DISPLAY_PREFS,
  DEFAULT_LISTS_QUICK_EDIT_LAYOUT_PREFS,
  LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT,
  LISTS_QUICK_EDIT_LAYOUT_PREFS_SYNC_EVENT,
  loadListsEditorDisplayPrefs,
  loadListsQuickEditLayoutPrefs,
  saveListsEditorDisplayPrefs,
  saveListsQuickEditLayoutPrefs,
  type ListsQuickEditLayoutPrefs,
  type ReaderDisplayPrefs,
  type ReaderFontFamily,
} from "../../utils/readerDisplayPrefs";
import { CourseYouTubePlayer, type CourseYouTubePlayerHandle } from "./CourseYouTubePlayer";
import { DeleteListItemsConfirmModal } from "./DeleteListItemsConfirmModal";
import { ListItemLinkedNotesSection } from "./ListItemLinkedNotesSection";
import { ListProviderInput, ListTaxonomyMultiPicker } from "./ListTaxonomyPicker";

type ListItemPriority = "low" | "medium" | "high" | "urgent";

const STATUS_OPTIONS: { id: ListItemStatus; label: string; color: string }[] = [
  { id: "inbox", label: "Inbox", color: "var(--text-secondary)" },
  { id: "processing", label: "In Progress", color: "var(--accent)" },
  { id: "done", label: "Completed", color: "var(--success)" },
  { id: "evergreen", label: "Evergreen", color: "var(--evergreen)" },
  { id: "maybe-later", label: "Maybe Later", color: "#f59e0b" },
  { id: "dropped", label: "Dropped", color: "var(--danger)" },
];

const PRIORITY_OPTIONS: { id: ListItemPriority | "none"; label: string; color: string }[] = [
  { id: "none", label: "None", color: "var(--text-muted)" },
  { id: "low", label: "Low", color: "#64748b" },
  { id: "medium", label: "Medium", color: "#f59e0b" },
  { id: "high", label: "High", color: "#f97316" },
  { id: "urgent", label: "Urgent", color: "#ef4444" },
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

const PaneSectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3
    className="text-[10.5px] font-semibold uppercase tracking-[0.08em] pb-1.5 select-none"
    style={{ color: "var(--text-muted)" }}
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
      alignTop ? "items-start" : "items-center"
    } gap-2.5 py-1 min-h-[32px] text-xs`}
  >
    <div
      className={`w-[88px] shrink-0 flex items-center gap-1.5 select-none ${
        alignTop ? "pt-1.5" : ""
      }`}
      style={{ color: "var(--text-muted)" }}
    >
      <span className="shrink-0 opacity-75">{icon}</span>
      <span className="truncate font-medium">{label}</span>
    </div>
    <div className="flex-1 min-w-0">{children}</div>
  </div>
);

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
  favorite: boolean;
  priority: ListItemPriority | null;
  rating: number | null;
}): string {
  return JSON.stringify(src);
}

export interface ListItemQuickEditModalProps {
  item: ListItem;
  lists: ListCollection[];
  sameListTags: string[];
  courseProgress?: CoursePlaybackProgress;
  autoPlayVideo?: boolean;
  onClose: () => void;
  onOpenAsTab: (itemId: string, options?: { resumeVideo?: boolean }) => void;
  onDuplicateItem?: (item: ListItem) => void;
  onOpenAttachEvents?: (listId: string) => void;
  onJumpToBookLocation?: (bookLink: BookNoteLink) => void;
  onJumpToNote?: (noteId: string) => void;
  onJumpToEvent?: (event: Entry) => void;
  onPlayYouTubeItem?: (itemId: string) => void;
}

export const ListItemQuickEditModal: React.FC<ListItemQuickEditModalProps> = ({
  item,
  lists,
  sameListTags,
  courseProgress,
  autoPlayVideo = false,
  onClose,
  onOpenAsTab,
  onDuplicateItem,
  onOpenAttachEvents,
  onJumpToBookLocation,
  onJumpToNote,
  onJumpToEvent,
  onPlayYouTubeItem,
}) => {
  const { workspace, updateListItem, deleteListItem, pushToast } = useWorkspace();
  const { content: resolvedContent, isLoading: isBodyLoading } =
    useListItemContent(item);

  const [title, setTitle] = useState(() => item.title ?? "");
  const [provider, setProvider] = useState(() => getListItemProvider(item));
  const [platform, setPlatform] = useState(() => getListItemPlatform(item));
  const [resourceType, setResourceType] = useState(() => item.resourceType ?? "");
  const [status, setStatus] = useState<ListItemStatus>(() => item.status ?? "inbox");
  const [listId, setListId] = useState(() => item.listId);
  const [topics, setTopics] = useState<string[]>(() => getListItemTopics(item));
  const [tags, setTags] = useState<string[]>(() => getListItemTags(item));
  const [url, setUrl] = useState(() => item.url ?? "");
  const [coverUrl, setCoverUrl] = useState(() => item.coverUrl ?? "");
  const [dueDate, setDueDate] = useState(() =>
    item.scheduledAt ? item.scheduledAt.slice(0, 10) : "",
  );
  const [favorite, setFavorite] = useState(() => Boolean(item.favorite));
  const [priority, setPriority] = useState<ListItemPriority | null>(
    () => item.priority ?? null,
  );
  const [rating, setRating] = useState<number | null>(() => item.rating ?? null);

  const [showCoverInput, setShowCoverInput] = useState(() => Boolean(item.coverUrl));
  const [coverImgErrorSrc, setCoverImgErrorSrc] = useState<string | null>(null);
  const [bookLink, setBookLink] = useState<BookNoteLink | null>(() =>
    getListItemBookLink(item.id),
  );
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [moveMenuOpen, setMoveMenuOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [inlineDeleteConfirm, setInlineDeleteConfirm] = useState(false);
  const [notesExpanded, setNotesExpanded] = useState(true);
  const [eventsExpanded, setEventsExpanded] = useState(false);
  const [editorInstance, setEditorInstance] = useState<Editor | null>(null);
  const [editorDisplayPrefs, setEditorDisplayPrefs] =
    useState<ReaderDisplayPrefs>(loadListsEditorDisplayPrefs);
  const [layoutPrefs, setLayoutPrefs] = useState<ListsQuickEditLayoutPrefs>(
    loadListsQuickEditLayoutPrefs,
  );
  const [typoOpen, setTypoOpen] = useState(false);
  // Always show cover thumbnail by default; user clicks Play to switch inline player on.
  void autoPlayVideo;
  const [videoActive, setVideoActive] = useState(false);
  const [videoAutoplay, setVideoAutoplay] = useState(false);
  const [cinemaMode, setCinemaMode] = useState(false);

  const titleRef = useRef<HTMLTextAreaElement | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const typoRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<CourseYouTubePlayerHandle | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const isComposingRef = useRef(false);
  const lastAutoFetchedUrlRef = useRef<string>(item.url ?? "");
  const isDeletingRef = useRef(false);

  useEffect(() => {
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<ReaderDisplayPrefs>).detail;
      if (detail) setEditorDisplayPrefs(detail);
    };
    const onLayoutSync = (e: Event) => {
      const detail = (e as CustomEvent<ListsQuickEditLayoutPrefs>).detail;
      if (detail) setLayoutPrefs(detail);
    };
    window.addEventListener(LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT, onSync);
    window.addEventListener(LISTS_QUICK_EDIT_LAYOUT_PREFS_SYNC_EVENT, onLayoutSync);
    return () => {
      window.removeEventListener(LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT, onSync);
      window.removeEventListener(LISTS_QUICK_EDIT_LAYOUT_PREFS_SYNC_EVENT, onLayoutSync);
    };
  }, []);

  const editorTypoStyle = useMemo(
    () => buildReaderTypographyStyle(editorDisplayPrefs, "notes"),
    [editorDisplayPrefs],
  );

  const patchEditorTypo = useCallback(
    (partial: Partial<ReaderDisplayPrefs>) => {
      setEditorDisplayPrefs((prev) =>
        saveListsEditorDisplayPrefs({ ...prev, ...partial }),
      );
    },
    [],
  );

  const patchLayoutPrefs = useCallback(
    (partial: Partial<ListsQuickEditLayoutPrefs>) => {
      setLayoutPrefs((prev) =>
        saveListsQuickEditLayoutPrefs({ ...prev, ...partial }),
      );
    },
    [],
  );

  const commitBody = useCallback(
    (id: string, nextContent: string) => {
      if (isDeletingRef.current) return;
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
    onCommit: commitBody,
  });

  const handleBodyChange = useCallback(
    (nextHtml: string) => {
      setSaveState("saving");
      setBodyDraft(nextHtml);
    },
    [setBodyDraft],
  );

  const initialSnap = buildMetaSnapshot({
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
    favorite: Boolean(item.favorite),
    priority: item.priority ?? null,
    rating: item.rating ?? null,
  });

  const lastSavedSnapRef = useRef<string>(initialSnap);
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
    favorite,
    priority,
    rating,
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
    favorite,
    priority,
    rating,
  };

  useEffect(() => {
    editorRef.current = editorInstance;
  }, [editorInstance]);

  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [title, item.id]);

  // Sync external metadata updates when local draft has no unsaved edits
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
      favorite: Boolean(item.favorite),
      priority: item.priority ?? null,
      rating: item.rating ?? null,
    });
    if (incomingSnap === lastSavedSnapRef.current) return;
    const localSnap = buildMetaSnapshot({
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
      favorite: latestDraftRef.current.favorite,
      priority: latestDraftRef.current.priority,
      rating: latestDraftRef.current.rating,
    });
    if (localSnap === lastSavedSnapRef.current) {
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
      setFavorite(Boolean(item.favorite));
      setPriority(item.priority ?? null);
      setRating(item.rating ?? null);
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
    item.favorite,
    item.priority,
    item.rating,
  ]);

  const flushSave = useCallback(() => {
    if (isDeletingRef.current) return;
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
      favorite: draft.favorite,
      priority: draft.priority,
      rating: draft.rating,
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
      favorite: draft.favorite,
      priority: draft.priority,
      rating: draft.rating,
    });
    lastSavedSnapRef.current = snap;
    setSaveState("saved");
  }, [updateListItem, setBodyDraft, flushBodySave]);

  // Non-blocking 350ms metadata autosave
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
      favorite,
      priority,
      rating,
    });
    if (currentSnap === lastSavedSnapRef.current) return;

    setSaveState("saving");
    if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = window.setTimeout(() => {
      if (!isComposingRef.current) flushSave();
    }, 350);

    return () => {
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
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
    favorite,
    priority,
    rating,
    flushSave,
  ]);

  // Flush unsaved edits cleanly on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      flushSave();
    };
  }, [flushSave]);

  // Outside click for More menu and Typography popover
  useEffect(() => {
    if (!moreOpen && !typoOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (moreOpen && moreRef.current && !moreRef.current.contains(target)) {
        setMoreOpen(false);
        setMoveMenuOpen(false);
      }
      if (typoOpen && typoRef.current && !typoRef.current.contains(target)) {
        setTypoOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [moreOpen, typoOpen]);

  const handleRequestClose = useCallback(() => {
    flushSave();
    onClose();
  }, [flushSave, onClose]);

  const handleExpandToTab = useCallback(() => {
    flushSave();
    const hasYt = Boolean(parseYouTubeCourseUrl(url));
    onOpenAsTab(item.id, { resumeVideo: Boolean(videoActive && hasYt) });
  }, [flushSave, onOpenAsTab, item.id, videoActive, url]);

  // Keyboard shortcuts: Esc closes; Ctrl/Cmd+Enter expands to full tab
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (deleteConfirmOpen) return;
      if (e.key === "Escape") {
        if (typoOpen) {
          e.preventDefault();
          e.stopPropagation();
          setTypoOpen(false);
          return;
        }
        if (moreOpen) {
          e.preventDefault();
          e.stopPropagation();
          setMoreOpen(false);
          setMoveMenuOpen(false);
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        handleRequestClose();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        handleExpandToTab();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [deleteConfirmOpen, typoOpen, moreOpen, handleRequestClose, handleExpandToTab]);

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
  const resumeLabel = useMemo(
    () =>
      ytCourseInfo ? formatCourseResumeLabel(courseProgress, status) : null,
    [ytCourseInfo, courseProgress, status],
  );

  // Reset inline player to thumbnail default when switching items
  useEffect(() => {
    setVideoActive(false);
    setVideoAutoplay(false);
    setCinemaMode(false);
  }, [item.id]);

  // Stop inline video cleanly if the URL is changed away from YouTube
  useEffect(() => {
    if (!ytCourseInfo && videoActive) {
      setVideoActive(false);
      setVideoAutoplay(false);
      setCinemaMode(false);
    }
  }, [ytCourseInfo, videoActive]);

  const handleStartInlineVideo = useCallback(() => {
    setVideoAutoplay(true);
    setVideoActive(true);
  }, []);

  const handleCloseInlineVideo = useCallback(() => {
    setVideoActive(false);
    setVideoAutoplay(false);
    setCinemaMode(false);
  }, []);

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

  const linkedNotesCounts = useMemo(
    () => countLinkedNotesForListItems(workspace.entries, [item.id]),
    [workspace.entries, item.id],
  );

  const linkedEvents = useMemo(() => {
    if (!currentListCollection) return [];
    return workspace.entries.filter(
      (e) =>
        e.type === "event" &&
        (e.listIds || []).includes(currentListCollection.id),
    );
  }, [workspace.entries, currentListCollection]);

  const handleFetchMetadata = useCallback(
    async (forceOverwrite = false) => {
      if (ytCourseInfo) {
        setFetchingMeta(true);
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
            void refreshCover();
            pushToast("Fetched YouTube details", "success");
          }
        } finally {
          setFetchingMeta(false);
        }
        return;
      }

      if (hasCoverSource) {
        setFetchingMeta(true);
        try {
          setCoverImgErrorSrc(null);
          await refreshCover();
          if (forceOverwrite) {
            pushToast("Refreshed link preview", "success");
          }
        } finally {
          setFetchingMeta(false);
        }
      }
    },
    [ytCourseInfo, url, hasCoverSource, refreshCover, pushToast],
  );

  // Auto-fill blank title or provider on pasted YouTube URL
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
      void handleFetchMetadata(false);
    }
  }, [ytCourseInfo?.normalizedUrl, title, provider, url, handleFetchMetadata]);

  const handleCopyUrl = useCallback(() => {
    const text = validOpenUrl || url.trim();
    if (!text) return;
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedUrl(true);
      pushToast("URL copied", "success");
      window.setTimeout(() => setCopiedUrl(false), 1600);
    });
  }, [validOpenUrl, url, pushToast]);

  const handleCopyItemLink = useCallback(() => {
    const text = validOpenUrl || url.trim() || title.trim() || item.title;
    if (!text) return;
    void navigator.clipboard?.writeText(text).then(() => {
      pushToast(validOpenUrl ? "Copied item URL" : "Copied item title", "success");
    });
  }, [validOpenUrl, url, title, item.title, pushToast]);

  const handleTriggerDelete = useCallback(() => {
    setMoreOpen(false);
    setMoveMenuOpen(false);
    if (linkedNotesCounts.totalAffectedNotes > 0) {
      setDeleteConfirmOpen(true);
      return;
    }
    isDeletingRef.current = true;
    deleteListItem(item.id);
    removeCoursePlaybackProgress([item.id]);
    pushToast("List item deleted");
    onClose();
  }, [linkedNotesCounts.totalAffectedNotes, deleteListItem, item.id, pushToast, onClose]);

  const showBanner = Boolean(coverSrc && coverImgErrorSrc !== coverSrc);

  const renderInlineVideoPlayer = (isCinemaSlot: boolean) => {
    if (!ytCourseInfo || !videoActive) return null;
    return (
      <CourseYouTubePlayer
        ref={playerRef}
        item={{
          ...item,
          title: title.trim() || item.title,
          provider: provider.trim(),
          subtitle: undefined,
          status,
          url: validOpenUrl || url,
        }}
        mode="theater"
        autoplay={videoAutoplay}
        maxHeightClass={isCinemaSlot ? "max-h-[52vh]" : "max-h-[380px]"}
        hideHeader
        hideControlsBar
        onClose={handleCloseInlineVideo}
        onOpenStudyTab={handleExpandToTab}
        onMarkCompleted={() => {
          setStatus("done");
          pushToast("Video marked completed", "success");
        }}
      />
    );
  };

  // Silence unused optional prop warning while keeping backward-compatible API
  void onPlayYouTubeItem;

  const modalNode = (
    <div
      className="fixed inset-0 z-[120] flex items-stretch md:items-center justify-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title.trim() || item.title || "Edit list item"}
    >
      {/* Dim-only backdrop (no blur for fast rendering) */}
      <div
        className="fixed inset-0 bg-black/50"
        onClick={handleRequestClose}
        aria-hidden="true"
      />

      {/* Modal Frame: Full-screen on mobile, resizable two-column on desktop */}
      <div
        className="relative z-10 w-full h-[100dvh] md:h-[88vh] md:w-[var(--qe-modal-w)] md:max-w-[calc(100vw-3rem)] rounded-none md:rounded-2xl border-0 md:border shadow-2xl flex flex-col overflow-hidden"
        style={
          {
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
            boxShadow: "var(--shadow-popover)",
            "--qe-modal-w": `${
              cinemaMode && videoActive && ytCourseInfo
                ? Math.max(1280, layoutPrefs.leftPaneWidth + layoutPrefs.rightPaneWidth)
                : layoutPrefs.leftPaneWidth + layoutPrefs.rightPaneWidth
            }px`,
            "--qe-right-w": `${layoutPrefs.rightPaneWidth}px`,
          } as React.CSSProperties
        }
        onClick={(e) => e.stopPropagation()}
        onCompositionStart={() => {
          isComposingRef.current = true;
        }}
        onCompositionEnd={() => {
          isComposingRef.current = false;
        }}
      >
        {/* Sticky Top Header */}
        <header
          className="h-12 px-3 sm:px-4 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          {/* Left: List Breadcrumb + Autosave indicator */}
          <div className="flex items-center gap-2 min-w-0">
            {currentListCollection && (
              <div
                className="flex items-center gap-1.5 min-w-0 text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                <CollectionIcon
                  name={currentListCollection.icon}
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: currentListCollection.color || "var(--text-muted)" }}
                />
                <span className="truncate max-w-[150px] sm:max-w-[240px]">
                  {currentListCollection.title}
                </span>
              </div>
            )}
            <span
              className="hidden sm:inline text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded"
              style={{
                color: "var(--text-muted)",
                backgroundColor: "var(--bg-surface-subtle)",
              }}
            >
              {saveState === "saving" ? "Saving…" : "Saved"}
            </span>
          </div>

          {/* Right: Cinema/Video (when active), Typography (Aa), Favorite, Full Tab, More, Close */}
          <div className="flex items-center gap-1 shrink-0">
            {ytCourseInfo && videoActive && (
              <>
                <button
                  type="button"
                  onClick={() => setCinemaMode((v) => !v)}
                  title={cinemaMode ? "Exit cinema width" : "Expand video to cinema width"}
                  aria-pressed={cinemaMode}
                  className="hidden md:inline-flex h-8 px-2.5 rounded-lg border text-xs font-medium items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: cinemaMode
                      ? "var(--accent-soft)"
                      : "var(--bg-canvas)",
                    borderColor: cinemaMode
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: cinemaMode ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {cinemaMode ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Standard</span>
                    </>
                  ) : (
                    <>
                      <RectangleHorizontal className="w-3.5 h-3.5 shrink-0" />
                      <span>Cinema</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCloseInlineVideo}
                  title="Close video and show thumbnail"
                  aria-label="Close video and show thumbnail"
                  className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            {/* Global Lists Editor Typography Control (Aa) */}
            <div className="relative" ref={typoRef}>
              <button
                type="button"
                onClick={() => {
                  setTypoOpen((v) => !v);
                  setMoreOpen(false);
                }}
                title="Text display settings (saves globally for Lists Editor)"
                aria-label="Text display settings"
                aria-expanded={typoOpen}
                className="h-8 px-2 rounded-lg text-xs font-semibold flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  color: typoOpen ? "var(--text-primary)" : "var(--text-muted)",
                  backgroundColor: typoOpen ? "var(--bg-surface-hover)" : undefined,
                }}
              >
                Aa
              </button>

              {typoOpen && (
                <div
                  className="absolute right-0 top-full mt-1.5 z-50 w-72 max-h-[80vh] overflow-y-auto rounded-xl border p-3 shadow-xl space-y-3"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-xs font-semibold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Display & Layout
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        patchEditorTypo({ ...DEFAULT_LISTS_EDITOR_DISPLAY_PREFS });
                        patchLayoutPrefs({ ...DEFAULT_LISTS_QUICK_EDIT_LAYOUT_PREFS });
                      }}
                      title="Reset typography and pane widths to defaults"
                      className="h-6 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>

                  {/* Font family */}
                  <div className="space-y-1">
                    <div
                      className="text-[11px] font-medium"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Font
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          { id: "auto", label: "Auto" },
                          { id: "sans", label: "Sans" },
                          { id: "serif", label: "Serif" },
                          { id: "mono", label: "Mono" },
                        ] as { id: ReaderFontFamily; label: string }[]
                      ).map((opt) => {
                        const active = editorDisplayPrefs.fontFamily === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => patchEditorTypo({ fontFamily: opt.id })}
                            className="h-7 rounded-md border text-[11px] font-medium cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active
                                ? "var(--accent-soft)"
                                : "var(--bg-surface-subtle)",
                              borderColor: active
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: active
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Font size */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span style={{ color: "var(--text-muted)" }}>Size</span>
                      <span
                        className="font-mono tabular-nums font-medium"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {editorDisplayPrefs.fontSize}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={13}
                      max={22}
                      step={1}
                      value={editorDisplayPrefs.fontSize}
                      onChange={(e) =>
                        patchEditorTypo({ fontSize: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--accent)] cursor-pointer"
                    />
                    <div className="grid grid-cols-3 gap-1">
                      {[14, 16, 18].map((px) => {
                        const active = editorDisplayPrefs.fontSize === px;
                        return (
                          <button
                            key={px}
                            type="button"
                            onClick={() => patchEditorTypo({ fontSize: px })}
                            className="h-6 rounded-md border text-[11px] font-mono tabular-nums cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? "var(--accent-soft)"
                                : "var(--bg-surface-subtle)",
                              borderColor: active
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: active
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          >
                            {px}px
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Line height */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span style={{ color: "var(--text-muted)" }}>Line height</span>
                      <span
                        className="font-mono tabular-nums font-medium"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {editorDisplayPrefs.lineHeight.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1.35}
                      max={2.1}
                      step={0.05}
                      value={editorDisplayPrefs.lineHeight}
                      onChange={(e) =>
                        patchEditorTypo({ lineHeight: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--accent)] cursor-pointer"
                    />
                  </div>

                  {/* Pane Widths (desktop side-by-side layout) */}
                  <div
                    className="hidden md:block pt-2.5 border-t space-y-2.5"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div
                      className="text-[11px] font-semibold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Pane Widths
                    </div>

                    {/* Left pane width */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span style={{ color: "var(--text-muted)" }}>Left pane</span>
                        <span
                          className="font-mono tabular-nums font-medium"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {layoutPrefs.leftPaneWidth}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={520}
                        max={1100}
                        step={20}
                        value={layoutPrefs.leftPaneWidth}
                        onChange={(e) =>
                          patchLayoutPrefs({ leftPaneWidth: Number(e.target.value) })
                        }
                        className="w-full accent-[var(--accent)] cursor-pointer"
                      />
                      <div className="grid grid-cols-3 gap-1">
                        {[640, 760, 920].map((px) => {
                          const active = layoutPrefs.leftPaneWidth === px;
                          return (
                            <button
                              key={px}
                              type="button"
                              onClick={() => patchLayoutPrefs({ leftPaneWidth: px })}
                              className="h-6 rounded-md border text-[11px] font-mono tabular-nums cursor-pointer"
                              style={{
                                backgroundColor: active
                                  ? "var(--accent-soft)"
                                  : "var(--bg-surface-subtle)",
                                borderColor: active
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                              }}
                            >
                              {px}px
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Right pane width */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span style={{ color: "var(--text-muted)" }}>Right pane</span>
                        <span
                          className="font-mono tabular-nums font-medium"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {layoutPrefs.rightPaneWidth}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={280}
                        max={520}
                        step={10}
                        value={layoutPrefs.rightPaneWidth}
                        onChange={(e) =>
                          patchLayoutPrefs({ rightPaneWidth: Number(e.target.value) })
                        }
                        className="w-full accent-[var(--accent)] cursor-pointer"
                      />
                      <div className="grid grid-cols-3 gap-1">
                        {[300, 360, 440].map((px) => {
                          const active = layoutPrefs.rightPaneWidth === px;
                          return (
                            <button
                              key={px}
                              type="button"
                              onClick={() => patchLayoutPrefs({ rightPaneWidth: px })}
                              className="h-6 rounded-md border text-[11px] font-mono tabular-nums cursor-pointer"
                              style={{
                                backgroundColor: active
                                  ? "var(--accent-soft)"
                                  : "var(--bg-surface-subtle)",
                                borderColor: active
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                              }}
                            >
                              {px}px
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <p
                    className="text-[10px] leading-snug pt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Typography saves globally for Lists Editor; pane widths save for this modal.
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setFavorite((f) => !f)}
              title={favorite ? "Unpin / Remove favorite" : "Pin / Favorite"}
              aria-label={favorite ? "Unfavorite item" : "Favorite item"}
              className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: favorite ? "#f59e0b" : "var(--text-muted)" }}
            >
              <Star className={`w-4 h-4 ${favorite ? "fill-current" : ""}`} />
            </button>

            <button
              type="button"
              onClick={handleExpandToTab}
              title="Open full page (Ctrl/Cmd+Enter)"
              aria-label="Open full page"
              className="h-8 px-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Full Page</span>
            </button>

            {/* More (⋯) Menu */}
            <div className="relative" ref={moreRef}>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen((v) => !v);
                  setMoveMenuOpen(false);
                  setInlineDeleteConfirm(false);
                }}
                title="More actions"
                aria-label="More actions"
                aria-expanded={moreOpen}
                className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  color: moreOpen ? "var(--text-primary)" : "var(--text-muted)",
                  backgroundColor: moreOpen ? "var(--bg-surface-hover)" : undefined,
                }}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {moreOpen && (
                <div
                  className="absolute right-0 top-full mt-1.5 z-50 w-56 rounded-xl border p-1.5 shadow-xl space-y-0.5"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setFavorite((f) => !f);
                      setMoreOpen(false);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${favorite ? "fill-current" : ""}`}
                      style={{ color: favorite ? "#f59e0b" : "var(--text-muted)" }}
                    />
                    <span>{favorite ? "Unfavorite" : "Pin / Favorite"}</span>
                  </button>

                  {onDuplicateItem && (
                    <button
                      type="button"
                      onClick={() => {
                        flushSave();
                        setMoreOpen(false);
                        onDuplicateItem({
                          ...item,
                          title: title.trim() || item.title,
                          provider: provider.trim(),
                          platform: platform.trim() || undefined,
                          resourceType: resourceType.trim() || undefined,
                          status,
                          listId,
                          topics,
                          tags,
                          url: validOpenUrl || url.trim() || undefined,
                          coverUrl: validCoverUrl || coverUrl.trim() || undefined,
                          scheduledAt: dueDate
                            ? new Date(`${dueDate}T12:00:00`).toISOString()
                            : null,
                          favorite,
                          priority,
                          rating,
                        });
                      }}
                      className="w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <Copy className="w-3.5 h-3.5 opacity-75" />
                      <span>Duplicate</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setMoveMenuOpen((v) => !v)}
                    className="w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <span className="flex items-center gap-2">
                      <FolderInput className="w-3.5 h-3.5 opacity-75" />
                      <span>Move to List</span>
                    </span>
                    <ChevronRight
                      className={`w-3.5 h-3.5 opacity-60 transition-transform ${
                        moveMenuOpen ? "rotate-90" : ""
                      }`}
                    />
                  </button>

                  {moveMenuOpen && (
                    <div
                      className="max-h-40 overflow-y-auto px-1 py-1 space-y-0.5 rounded-lg border my-1"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {flattenedLists.map((node) => {
                        const active = node.list.id === listId;
                        return (
                          <button
                            key={node.list.id}
                            type="button"
                            onClick={() => {
                              setListId(node.list.id);
                              setMoveMenuOpen(false);
                              setMoreOpen(false);
                              pushToast(`Moved to "${node.list.title}"`, "success");
                            }}
                            className="w-full px-2 py-1.5 rounded-md text-[11px] flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                            style={{
                              color: active ? "var(--accent)" : "var(--text-secondary)",
                              fontWeight: active ? 600 : 400,
                            }}
                          >
                            <span className="truncate">
                              {formatIndentedListOptionLabel(node)}
                            </span>
                            {active && <Check className="w-3 h-3 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      handleExpandToTab();
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Maximize2 className="w-3.5 h-3.5 opacity-75" />
                    <span>Open Full Page</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      handleCopyItemLink();
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Link2 className="w-3.5 h-3.5 opacity-75" />
                    <span>{validOpenUrl ? "Copy Link" : "Copy Title"}</span>
                  </button>

                  <div
                    className="my-1 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />

                  {inlineDeleteConfirm ? (
                    <div className="px-2 py-1.5 flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-medium text-[var(--danger)]">
                        Delete?
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setInlineDeleteConfirm(false)}
                          className="h-6 px-2 rounded text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleTriggerDelete}
                          className="h-6 px-2 rounded text-[11px] font-semibold bg-[var(--danger)] text-white cursor-pointer"
                        >
                          Confirm
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (linkedNotesCounts.totalAffectedNotes > 0) {
                          handleTriggerDelete();
                        } else {
                          setInlineDeleteConfirm(true);
                        }
                      }}
                      className="w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 hover:bg-[var(--danger)]/10 cursor-pointer text-left"
                      style={{ color: "var(--danger)" }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Item</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleRequestClose}
              title="Close (Esc)"
              aria-label="Close modal"
              className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Cinema Wide Video Slot (full modal width above both columns on desktop) */}
        {ytCourseInfo && videoActive && cinemaMode && (
          <div
            className="shrink-0 px-3 sm:px-5 py-3 border-b"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            {renderInlineVideoPlayer(true)}
          </div>
        )}

        {/* Body: Two columns on desktop (md+), single scrollable stack on mobile */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">
          {/* LEFT COLUMN: Cover / Inline Video + Title + Rich Body Editor + Linked Notes/Events */}
          <div className="flex-1 min-w-0 md:overflow-y-auto overscroll-none px-4 sm:px-6 py-5 space-y-5">
            {/* Inline YouTube Player (in cover slot) OR Cover Banner OR YouTube Bar */}
            {ytCourseInfo && videoActive && !cinemaMode ? (
              renderInlineVideoPlayer(false)
            ) : !videoActive && showBanner ? (
              <div
                className="group relative aspect-video w-full max-h-[260px] rounded-xl overflow-hidden border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <img
                  src={coverSrc!}
                  alt={title.trim() || item.title || "Item cover"}
                  referrerPolicy="no-referrer"
                  onError={() => setCoverImgErrorSrc(coverSrc!)}
                  className={`w-full h-full object-cover ${
                    status === "done" ? "opacity-65 grayscale-[40%]" : ""
                  }`}
                />

                {/* YouTube Play / Resume overlay (switches cover to inline player) */}
                {ytCourseInfo && (
                  <button
                    type="button"
                    onClick={handleStartInlineVideo}
                    className="absolute bottom-3 left-3 h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg cursor-pointer transition-opacity hover:opacity-95"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{resumeLabel ? `Play · ${resumeLabel}` : "Play"}</span>
                  </button>
                )}

                {/* Cover controls */}
                <div className="absolute top-2.5 right-2.5 flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => setShowCoverInput(true)}
                    className="h-7 px-2 rounded-md bg-black/80 text-white text-[11px] font-medium border border-white/15 cursor-pointer hover:bg-black"
                  >
                    Change
                  </button>
                  {validCoverUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setCoverUrl("");
                        setCoverImgErrorSrc(null);
                      }}
                      title="Remove custom cover"
                      aria-label="Remove custom cover"
                      className="h-7 w-7 rounded-md bg-black/80 text-white border border-white/15 flex items-center justify-center cursor-pointer hover:bg-black"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ) : !videoActive && ytCourseInfo ? (
              <div
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Play className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
                  <span className="text-xs font-medium truncate">
                    {resumeLabel ? `YouTube Course · ${resumeLabel}` : "YouTube Video / Course"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleStartInlineVideo}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  {resumeLabel ? "Resume" : "Play"}
                </button>
              </div>
            ) : null}

            {/* Directly Editable Title + subtle Add cover action */}
            <div className="space-y-1.5">
              {!showBanner && !videoActive && !showCoverInput && (
                <button
                  type="button"
                  onClick={() => setShowCoverInput(true)}
                  className="text-[11px] font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ImageIcon className="w-3 h-3" />
                  <span>Add cover</span>
                </button>
              )}

              <textarea
                ref={titleRef}
                rows={1}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) {
                    e.preventDefault();
                    editorInstance?.commands.focus("start");
                  }
                }}
                placeholder="Untitled Item"
                className="w-full bg-transparent font-display text-lg font-bold tracking-tight leading-snug resize-none outline-none overflow-hidden placeholder:opacity-40"
                style={{ color: "var(--text-primary)" }}
              />
            </div>

            {/* Full Rich / Markdown Body Editor */}
            <div
              className="border-t pt-4 kanso-ai-reader-surface"
              style={{
                borderColor: "var(--border-subtle)",
                ...editorTypoStyle,
              }}
              data-reader-font={editorDisplayPrefs.fontFamily}
            >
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

          </div>

          {/* RIGHT COLUMN: Cohesive Grouped Metadata & Connections Pane */}
          <aside
            className="w-full md:w-[var(--qe-right-w)] shrink-0 border-t md:border-t-0 md:border-l md:overflow-y-auto overscroll-none flex flex-col divide-y"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            {/* Linked Book Tracking Card (when linked) */}
            {linkedBook && (
              <div className="px-5 py-4" style={{ borderColor: "var(--border-subtle)" }}>
                <div
                  className="rounded-xl p-3 flex gap-3"
                  style={{ backgroundColor: "var(--bg-canvas)" }}
                >
                  <div className="w-11 shrink-0">
                    <BookCover
                      title={linkedBook.title}
                      author={linkedBook.author}
                      format={linkedBook.format}
                      coverDataUrl={linkedBook.coverDataUrl}
                      paletteIndex={linkedBook.coverPaletteIndex}
                      coverStyle={linkedBook.coverStyle}
                      size="sm"
                      className="w-full aspect-[3/4] rounded-[4px]"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-xs font-semibold truncate">{linkedBook.title}</p>
                    <p className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                      {linkedBook.author || "Unknown author"}
                    </p>
                    <div className="flex items-center gap-2 text-[10px] font-mono tabular-nums" style={{ color: "var(--text-secondary)" }}>
                      <span>{Math.round(linkedBook.progress ?? 0)}%</span>
                      {linkedBook.totalUnits > 0 && (
                        <span>{linkedBook.totalUnits} {linkedBook.format === "pdf" ? "p" : "ch"}</span>
                      )}
                      {(linkedBook.rating ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-amber-400">
                          <Star className="w-2.5 h-2.5 fill-current" />
                          {linkedBook.rating}
                        </span>
                      )}
                    </div>
                    <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: "var(--bg-surface-subtle)" }}>
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(0, linkedBook.progress ?? 0))}%`,
                          backgroundColor: "var(--accent)",
                        }}
                      />
                    </div>
                    {bookLink && onJumpToBookLocation && (
                      <button
                        type="button"
                        onClick={() => {
                          flushSave();
                          onJumpToBookLocation(bookLink);
                        }}
                        className="text-[11px] font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer pt-0.5"
                        style={{ color: "var(--accent)" }}
                      >
                        <span>Jump to Book</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* GROUP 1: PROPERTIES */}
            <section className="px-5 py-4 space-y-1" style={{ borderColor: "var(--border-subtle)" }}>
              <PaneSectionLabel>Properties</PaneSectionLabel>

              {/* Status (hidden on Reference/Resource lists) */}
              {!isResourcesList && (
                <RailRow icon={<ListChecks className="w-3.5 h-3.5" />} label="Status">
                  <div className="relative inline-flex items-center max-w-full">
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full pointer-events-none absolute left-2.5 shrink-0"
                      style={{
                        backgroundColor:
                          STATUS_OPTIONS.find((o) => o.id === status)?.color || "var(--text-muted)",
                      }}
                    />
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as ListItemStatus)}
                      className="h-8 pl-6 pr-7 rounded-lg border text-xs font-medium outline-none cursor-pointer transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] appearance-none max-w-full truncate"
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
                </RailRow>
              )}

              {/* List */}
              <RailRow icon={<FolderKanban className="w-3.5 h-3.5" />} label="List">
                <div className="relative inline-flex items-center max-w-full">
                  <select
                    value={listId}
                    onChange={(e) => setListId(e.target.value)}
                    className="h-8 pl-2.5 pr-7 rounded-lg border text-xs font-medium outline-none cursor-pointer transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] appearance-none max-w-[205px] truncate"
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
              </RailRow>

              {/* Due Date */}
              <RailRow icon={<Calendar className="w-3.5 h-3.5" />} label={itemMeta.dueLabel}>
                <KansoDatePopover
                  value={dueDate}
                  onChange={setDueDate}
                  placeholder="No date"
                  triggerClassName="h-8 px-2.5 rounded-lg border hover:border-[var(--border-strong)]"
                  triggerStyle={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </RailRow>

              {/* Priority */}
              <RailRow icon={<Flag className="w-3.5 h-3.5" />} label="Priority">
                <div className="relative inline-flex items-center max-w-full">
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full pointer-events-none absolute left-2.5 shrink-0"
                    style={{
                      backgroundColor:
                        PRIORITY_OPTIONS.find((o) => o.id === (priority ?? "none"))?.color ||
                        "var(--text-muted)",
                    }}
                  />
                  <select
                    value={priority ?? "none"}
                    onChange={(e) =>
                      setPriority(
                        e.target.value === "none" ? null : (e.target.value as ListItemPriority),
                      )
                    }
                    className="h-8 pl-6 pr-7 rounded-lg border text-xs font-medium outline-none cursor-pointer transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] appearance-none"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {PRIORITY_OPTIONS.map((opt) => (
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
              </RailRow>

              {/* Rating (borderless & transparent background) */}
              <RailRow icon={<Star className="w-3.5 h-3.5" />} label="Rating">
                <div className="inline-flex items-center gap-0.5 py-0.5">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const filled = (rating ?? 0) >= star;
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating((prev) => (prev === star ? null : star))}
                        title={rating === star ? "Clear rating" : `Rate ${star} of 5`}
                        aria-label={`Rate ${star} of 5`}
                        className="h-6 w-6 rounded-md flex items-center justify-center hover:opacity-80 cursor-pointer transition-opacity"
                        style={{ color: filled ? "#fbbf24" : "var(--text-muted)" }}
                      >
                        <Star className={`w-3.5 h-3.5 ${filled ? "fill-current" : ""}`} />
                      </button>
                    );
                  })}
                </div>
              </RailRow>
            </section>

            {/* GROUP 2: SOURCE & LINK */}
            <section className="px-5 py-4 space-y-1" style={{ borderColor: "var(--border-subtle)" }}>
              <PaneSectionLabel>Source & Link</PaneSectionLabel>

              {/* URL with compact icon buttons inside the row */}
              <RailRow icon={<Link2 className="w-3.5 h-3.5" />} label="URL">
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
                  <div className="flex items-center gap-0.5 shrink-0 pl-1">
                    {(ytCourseInfo || hasCoverSource) && (
                      <button
                        type="button"
                        disabled={fetchingMeta || coverLoading}
                        onClick={() => void handleFetchMetadata(true)}
                        title="Fetch metadata"
                        aria-label="Fetch metadata"
                        className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] disabled:opacity-45 cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {fetchingMeta || coverLoading ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!url.trim()}
                      onClick={handleCopyUrl}
                      title={copiedUrl ? "Copied!" : "Copy URL"}
                      aria-label="Copy URL"
                      className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 cursor-pointer"
                      style={{ color: copiedUrl ? "var(--success)" : "var(--text-muted)" }}
                    >
                      {copiedUrl ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    </button>
                    <button
                      type="button"
                      disabled={!validOpenUrl}
                      onClick={() => validOpenUrl && openExternalUrlSafely(url)}
                      title="Open link"
                      aria-label="Open link"
                      className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 cursor-pointer"
                      style={{ color: validOpenUrl ? "var(--accent)" : "var(--text-muted)" }}
                    >
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </RailRow>

              {/* Provider */}
              <RailRow
                icon={<UserRound className="w-3.5 h-3.5" />}
                label={itemMeta.subtitleLabel}
              >
                <ListProviderInput
                  value={provider}
                  onChange={setProvider}
                  suggestions={providerSuggestions}
                  placeholder={itemMeta.subtitlePlaceholder}
                  className="w-full max-w-[210px]"
                />
              </RailRow>

              {/* Platform */}
              <RailRow icon={<Monitor className="w-3.5 h-3.5" />} label="Platform">
                <ListProviderInput
                  value={platform}
                  onChange={setPlatform}
                  suggestions={platformSuggestions}
                  placeholder="e.g. YouTube, Udemy, Kindle..."
                  ariaLabel="Clear platform"
                  icon={Monitor}
                  className="w-full max-w-[190px]"
                />
              </RailRow>

              {/* Resource Type */}
              <RailRow icon={<Bookmark className="w-3.5 h-3.5" />} label="Type">
                <input
                  type="text"
                  list="kanso-quick-edit-resource-types"
                  value={resourceType}
                  onChange={(e) => setResourceType(e.target.value)}
                  placeholder="Article, Tool, Video..."
                  className="w-full max-w-[190px] h-8 px-2.5 rounded-lg border text-xs outline-none hover:border-[var(--border-strong)] focus:border-[var(--accent)] transition-colors placeholder:opacity-50"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
                <datalist id="kanso-quick-edit-resource-types">
                  {RESOURCE_TYPE_SUGGESTIONS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </RailRow>

              {/* Cover URL (only when adding/changing or set) */}
              {(showCoverInput || validCoverUrl) && (
                <RailRow icon={<ImageIcon className="w-3.5 h-3.5" />} label="Cover">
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
                      placeholder="https://image-url..."
                      className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-50"
                      style={{ color: "var(--text-primary)" }}
                    />
                    {validCoverUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setCoverUrl("");
                          setCoverImgErrorSrc(null);
                        }}
                        title="Clear cover URL"
                        aria-label="Clear cover URL"
                        className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </RailRow>
              )}
            </section>

            {/* GROUP 3: ORGANIZATION */}
            <section className="px-5 py-4 space-y-1.5" style={{ borderColor: "var(--border-subtle)" }}>
              <PaneSectionLabel>Organization</PaneSectionLabel>

              <RailRow icon={<Layers className="w-3.5 h-3.5" />} label="Topics" alignTop>
                <ListTaxonomyMultiPicker
                  kind="topics"
                  values={topics}
                  onChange={setTopics}
                  suggestions={topicSuggestions}
                  placeholder="Add topics..."
                  compact
                />
              </RailRow>

              <RailRow icon={<Hash className="w-3.5 h-3.5" />} label="Tags" alignTop>
                <ListTaxonomyMultiPicker
                  kind="tags"
                  values={tags}
                  onChange={setTags}
                  suggestions={tagSuggestions}
                  placeholder="Add tags..."
                  compact
                />
              </RailRow>

              {(workspace.books.length > 0 || Boolean(bookLink)) && (
                <RailRow icon={<BookOpen className="w-3.5 h-3.5" />} label="Library" alignTop>
                  <div className="space-y-1">
                    <BookLinkPicker
                      books={workspace.books}
                      selectedBook={linkedBook}
                      emptyLabel="None"
                      onSelectBook={(chosen) => {
                        if (!chosen) {
                          setBookLink(null);
                          setListItemBookLink(item.id, null);
                          return;
                        }
                        const nextLink = buildBookNoteLink(chosen);
                        setBookLink(nextLink);
                        setListItemBookLink(item.id, nextLink);
                      }}
                    />
                    {bookLink && (
                      <button
                        type="button"
                        onClick={() => {
                          setBookLink(null);
                          setListItemBookLink(item.id, null);
                        }}
                        className="text-[10px] hover:underline cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Unlink book
                      </button>
                    )}
                  </div>
                </RailRow>
              )}
            </section>

            {/* GROUP 4: CONNECTIONS (Linked Notes & Events) */}
            <section className="px-5 py-4 space-y-3" style={{ borderColor: "var(--border-subtle)" }}>
              <PaneSectionLabel>Connections</PaneSectionLabel>

              {/* Collapsible Linked Notes */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setNotesExpanded((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-xs font-medium cursor-pointer py-0.5 hover:opacity-90"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        notesExpanded ? "" : "-rotate-90"
                      }`}
                    />
                    <span>Linked Notes</span>
                  </span>
                  {linkedNotesCounts.totalAffectedNotes > 0 && (
                    <span
                      className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {linkedNotesCounts.totalAffectedNotes}
                    </span>
                  )}
                </button>
                {notesExpanded && (
                  <ListItemLinkedNotesSection
                    item={item}
                    list={currentListCollection}
                    onBeforeJump={flushSave}
                    onJumpToNote={onJumpToNote}
                  />
                )}
              </div>

              {/* Collapsible Linked Calendar Events */}
              {currentListCollection && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setEventsExpanded((v) => !v)}
                      className="flex-1 flex items-center justify-between gap-1.5 text-xs font-medium cursor-pointer py-0.5 text-left hover:opacity-90"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            eventsExpanded ? "" : "-rotate-90"
                          }`}
                        />
                        <span>Linked Events</span>
                      </span>
                      {linkedEvents.length > 0 && (
                        <span
                          className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-full"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            color: "var(--text-muted)",
                          }}
                        >
                          {linkedEvents.length}
                        </span>
                      )}
                    </button>
                    {onOpenAttachEvents && (
                      <button
                        type="button"
                        onClick={() => {
                          flushSave();
                          onOpenAttachEvents(currentListCollection.id);
                        }}
                        title="Attach calendar event"
                        aria-label="Attach calendar event"
                        className="h-6 w-6 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {eventsExpanded && (
                    <div className="space-y-1.5">
                      {linkedEvents.length === 0 ? (
                        <p
                          className="text-[11px] italic py-0.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          No events linked to {currentListCollection.title}.
                        </p>
                      ) : (
                        linkedEvents.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => {
                              flushSave();
                              onJumpToEvent?.(ev);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left text-xs hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                            style={{ backgroundColor: "var(--bg-canvas)" }}
                          >
                            <span className="truncate font-medium">
                              {ev.title || "Untitled Event"}
                            </span>
                            <span
                              className="text-[10px] font-mono tabular-nums shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {formatCompactDayHeading(getEntryDayKey(ev))}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          </aside>
        </div>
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
          isDeletingRef.current = true;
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

  return createPortal(modalNode, document.body);
};
