import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Editor } from "@tiptap/react";
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  Columns2,
  ExternalLink,
  FolderInput,
  FolderKanban,
  Hash,
  Home,
  Image as ImageIcon,
  Layers,
  Link2,
  ListChecks,
  Loader2,
  Monitor,
  MoreHorizontal,
  PanelRight,
  PanelTop,
  Play,
  RefreshCw,
  Search,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import {
  SplitPanePicker,
  type SplitPickerCandidate,
} from "../workspace/SplitPanePicker";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useBodyDraftSync } from "../../hooks/useBodyDraftSync";
import { useListItemContent } from "../../lib/bodyStore";
import {
  formatShortcutDisplay,
  resolveShortcutBinding,
} from "../../lib/keyboardShortcuts";
import type {
  BookNoteLink,
  ListCollection,
  ListCollectionType,
  ListItem,
  ListItemStatus,
} from "../../types";
import { countWordsFromHtml } from "../../utils/date";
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
  formatMediaTimestamp,
  parseYouTubeCourseUrl,
} from "../../utils/youtube";
import { removeCoursePlaybackProgress } from "../../utils/coursePlaybackProgress";
import { ListIcon as CollectionIcon } from "../IconLibrary";
import { TiptapEditor } from "../TiptapEditor";
import { KansoDatePopover } from "../ui/KansoDatePicker";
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
import { ListProviderInput, ListTaxonomyMultiPicker } from "./ListTaxonomyPicker";
import {
  CourseYouTubePlayer,
  type CourseYouTubePlayerHandle,
} from "./CourseYouTubePlayer";
import { DeleteListItemsConfirmModal } from "./DeleteListItemsConfirmModal";
import { ListItemLinkedNotesSection } from "./ListItemLinkedNotesSection";
import { BookLinkPicker, buildBookNoteLink } from "../library/BookLinkPicker";
import {
  buildListTreeIndex,
  flattenListTree,
  formatIndentedListOptionLabel,
  getListAncestors,
} from "../../lib/listTree";
import { isReferenceList, normalizeListCollectionType } from "../../lib/listSpaceUtils";
import {
  buildReaderTypographyStyle,
  LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT,
  loadListsEditorDisplayPrefs,
  type ReaderDisplayPrefs,
} from "../../utils/readerDisplayPrefs";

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

const PropertyRow: React.FC<{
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
      className={`w-[104px] sm:w-[112px] shrink-0 flex items-center gap-2 select-none ${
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

type StudyLayoutMode = "top" | "split";
const STUDY_LAYOUT_KEY = "kanso_course_study_layout_v1";

function loadStudyLayoutMode(): StudyLayoutMode {
  try {
    const raw = localStorage.getItem(STUDY_LAYOUT_KEY);
    if (raw === "top" || raw === "split") return raw;
  } catch {
    // Ignore storage errors
  }
  return "split";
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

interface ListItemTabEditorProps {
  item: ListItem;
  lists: ListCollection[];
  linkedPaneOpenDesktop: boolean;
  isSplitView?: boolean;
  isSecondaryPane?: boolean;
  isEmbeddedSplit?: boolean;
  splitPickerOpenTabs?: SplitPickerCandidate[];
  splitPickerWorkspaceItems?: SplitPickerCandidate[];
  onSelectSplitTarget?: (targetItemId: string) => void;
  onOpenQuickSwitcher?: () => void;
  onCloseSplitPane?: () => void;
  onOpenItemInTab?: (itemId: string) => void;
  onRequestMoveItem?: (item: ListItem) => void;
  onCloseEditor?: () => void;
  breadcrumbBar?: React.ReactNode;
  onToggleDesktopLinkedPane: () => void;
  onSelectParentListHome: (listId: string) => void;
  playLaunchRequest?: { itemId: string; nonce: number } | null;
  onJumpToBookLocation?: (bookLink: BookNoteLink) => void;
  onJumpToNote?: (noteId: string) => void;
  onItemDeleted: (itemId: string) => void;
}

export const ListItemTabEditor: React.FC<ListItemTabEditorProps> = ({
  item,
  lists,
  linkedPaneOpenDesktop,
  isSplitView = false,
  isSecondaryPane = false,
  isEmbeddedSplit = false,
  splitPickerOpenTabs = [],
  splitPickerWorkspaceItems = [],
  onSelectSplitTarget,
  onOpenQuickSwitcher,
  onCloseSplitPane,
  onOpenItemInTab,
  onRequestMoveItem,
  onCloseEditor,
  breadcrumbBar,
  onToggleDesktopLinkedPane,
  onSelectParentListHome,
  playLaunchRequest,
  onJumpToBookLocation,
  onJumpToNote,
  onItemDeleted,
}) => {
  const { workspace, updateListItem, deleteListItem, pushToast } =
    useWorkspace();
  const { content: resolvedContent, isLoading: isBodyLoading } =
    useListItemContent(item);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setMoreMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreMenuOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreMenuOpen]);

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
  const commitListItemBody = useCallback(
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
    onCommit: commitListItemBody,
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
  const [editorDisplayPrefs, setEditorDisplayPrefs] =
    useState<ReaderDisplayPrefs>(loadListsEditorDisplayPrefs);
  useEffect(() => {
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<ReaderDisplayPrefs>).detail;
      if (detail) setEditorDisplayPrefs(detail);
    };
    window.addEventListener(LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT, onSync);
    return () => {
      window.removeEventListener(LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT, onSync);
    };
  }, []);
  const editorTypoStyle = useMemo(
    () => buildReaderTypographyStyle(editorDisplayPrefs, "notes"),
    [editorDisplayPrefs],
  );
  const [fetchingYt, setFetchingYt] = useState(false);
  const [studyLayout, setStudyLayout] = useState<StudyLayoutMode>(
    loadStudyLayoutMode,
  );
  // Always show cover thumbnail by default; user clicks Play to switch to inline player.
  const [studyPlayerVisible, setStudyPlayerVisible] = useState(false);
  const [studyPlayerAutoplay, setStudyPlayerAutoplay] = useState(false);
  const [mobilePlayerCollapsed, setMobilePlayerCollapsed] = useState(false);
  const [editorInstance, setEditorInstance] = useState<Editor | null>(null);

  const titleRef = useRef<HTMLTextAreaElement | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const playerRef = useRef<CourseYouTubePlayerHandle | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const isComposingRef = useRef(false);
  const lastAutoFetchedUrlRef = useRef<string>(item.url ?? "");
  const prevItemIdRef = useRef<string>(item.id);
  const lastConsumedPlayNonceRef = useRef<number | null>(
    playLaunchRequest && playLaunchRequest.itemId === item.id
      ? playLaunchRequest.nonce
      : null,
  );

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

  // Focus title automatically when opening a newly created untitled item
  useEffect(() => {
    if (
      item.title === "Untitled Item" &&
      !item.content &&
      !item.bodyExternalized
    ) {
      const timer = window.setTimeout(() => {
        if (titleRef.current) {
          titleRef.current.focus();
          titleRef.current.select();
        }
      }, 30);
      return () => window.clearTimeout(timer);
    }
  }, [item.id, item.title, item.content, item.bodyExternalized]);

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

  // Expand & auto-play only when launched via Play; keep collapsed on normal open
  useEffect(() => {
    if (prevItemIdRef.current !== item.id) {
      prevItemIdRef.current = item.id;
      const matchesPlay =
        Boolean(playLaunchRequest && playLaunchRequest.itemId === item.id) &&
        playLaunchRequest?.nonce !== lastConsumedPlayNonceRef.current;
      if (matchesPlay && playLaunchRequest) {
        lastConsumedPlayNonceRef.current = playLaunchRequest.nonce;
        setStudyPlayerVisible(true);
        setStudyPlayerAutoplay(true);
        setMobilePlayerCollapsed(false);
      } else {
        setStudyPlayerVisible(false);
        setStudyPlayerAutoplay(false);
        setMobilePlayerCollapsed(false);
      }
      return;
    }

    if (
      playLaunchRequest &&
      playLaunchRequest.itemId === item.id &&
      playLaunchRequest.nonce !== lastConsumedPlayNonceRef.current
    ) {
      lastConsumedPlayNonceRef.current = playLaunchRequest.nonce;
      setStudyPlayerVisible(true);
      setStudyPlayerAutoplay(true);
      setMobilePlayerCollapsed(false);
      window.setTimeout(() => {
        playerRef.current?.play();
      }, 30);
    }
  }, [item.id, playLaunchRequest]);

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

  const listTreeIndex = useMemo(() => buildListTreeIndex(lists), [lists]);
  const flattenedLists = useMemo(() => flattenListTree(lists), [lists]);

  const currentListCollection = useMemo(
    () => lists.find((l) => l.id === listId) || null,
    [lists, listId],
  );
  const isResourcesList = isReferenceList(currentListCollection);
  const ancestorChain = useMemo(
    () =>
      currentListCollection
        ? getListAncestors(currentListCollection.id, listTreeIndex.byId)
        : [],
    [currentListCollection, listTreeIndex.byId],
  );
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
  const tagSuggestions = useMemo(
    () => buildTagsDirectory(workspace.listItems),
    [workspace.listItems],
  );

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

  const handleSetStudyLayout = useCallback((next: StudyLayoutMode) => {
    setStudyLayout(next);
    try {
      localStorage.setItem(STUDY_LAYOUT_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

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

  // Auto-fill blank title or Provider when pasting/editing a YouTube URL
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

  const handleInsertTimestamp = useCallback(
    (explicitSeconds?: number) => {
      const ed = editorRef.current;
      if (!ed || ed.isDestroyed) return;
      const rawSec =
        typeof explicitSeconds === "number"
          ? explicitSeconds
          : playerRef.current?.getCurrentTime() ?? 0;
      const secs = Math.max(0, Math.floor(rawSec));
      const label = formatMediaTimestamp(secs);
      ed.chain()
        .focus()
        .insertContent([
          {
            type: "text",
            text: label,
            marks: [
              {
                type: "link",
                attrs: {
                  href: `#ts=${secs}`,
                  class: "kanso-web-link font-mono tabular-nums",
                },
              },
            ],
          },
          { type: "text", text: " " },
        ])
        .unsetMark("link")
        .run();
    },
    [],
  );

  const handleSeekFromNotes = useCallback((seconds: number) => {
    setStudyPlayerVisible(true);
    setStudyPlayerAutoplay(true);
    setMobilePlayerCollapsed(false);
    window.setTimeout(() => {
      playerRef.current?.seekTo(seconds, true);
    }, 60);
  }, []);

  const wordCount = useMemo(() => countWordsFromHtml(content), [content]);
  const linkedNotesCounts = useMemo(
    () => countLinkedNotesForListItems(workspace.entries, [item.id]),
    [workspace.entries, item.id],
  );

  return (
    <div
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)" }}
      onCompositionStart={() => {
        isComposingRef.current = true;
      }}
      onCompositionEnd={() => {
        isComposingRef.current = false;
      }}
    >
      {/* Clean Action & Breadcrumb Header */}
      <header
        className={`${
          isEmbeddedSplit ? "h-10 px-3 sm:px-4" : "h-11 px-4 sm:px-6"
        } border-b flex items-center justify-between gap-3 shrink-0`}
        style={{
          backgroundColor: isEmbeddedSplit
            ? "var(--bg-sidebar)"
            : "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {isEmbeddedSplit ? (
          <div className="min-w-0 flex-1 flex items-center overflow-hidden">
            {breadcrumbBar}
          </div>
        ) : (
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {onCloseEditor && (
            <button
              type="button"
              onClick={() => {
                flushSave();
                onCloseEditor();
              }}
              title="Back to list"
              aria-label="Back to list"
              className="h-7 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Back</span>
            </button>
          )}
          <nav
            aria-label="List item breadcrumb"
            className="flex-1 min-w-0 overflow-x-auto no-scrollbar touch-pan-x whitespace-nowrap flex items-center gap-1.5 text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            {ancestorChain.map((anc, idx) => (
              <React.Fragment key={anc.id}>
                <button
                  type="button"
                  onClick={() => {
                    flushSave();
                    onSelectParentListHome(anc.id);
                  }}
                  aria-label={idx === 0 ? anc.title : undefined}
                  className="inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  title={`Go to ${anc.title}`}
                >
                  {idx === 0 ? (
                    <Home className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <>
                      <CollectionIcon
                        name={anc.icon}
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: anc.color || "#4f46e5" }}
                      />
                      <span>{anc.title}</span>
                    </>
                  )}
                </button>
                <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
              </React.Fragment>
            ))}
            <span
              className="font-medium shrink-0 whitespace-nowrap"
              style={{ color: "var(--text-primary)" }}
            >
              {title.trim() || "Untitled Item"}
            </span>
          </nav>
        </div>
        )}

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!isEmbeddedSplit && (
            <span
              className="hidden md:inline text-[11px] font-mono tabular-nums mr-1"
              style={{ color: "var(--text-muted)" }}
            >
              {wordCount}w · {saveState === "saving" ? "Saving..." : "Autosaved"}
            </span>
          )}

          {ytCourseInfo && (
            <div className="flex items-center gap-1 mr-0.5">
              {studyPlayerVisible && (
                <div
                  className="hidden lg:inline-flex items-center p-0.5 rounded-lg border"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => handleSetStudyLayout("top")}
                    title="Video stacked above notes"
                    aria-label="Video stacked above notes"
                    className="h-6 w-6 flex items-center justify-center rounded-md cursor-pointer"
                    style={{
                      backgroundColor:
                        studyLayout === "top"
                          ? "var(--accent-soft)"
                          : "transparent",
                      color:
                        studyLayout === "top"
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    <PanelTop className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetStudyLayout("split")}
                    title="Side-by-side video and notes"
                    aria-label="Side-by-side video and notes"
                    className="h-6 w-6 flex items-center justify-center rounded-md cursor-pointer"
                    style={{
                      backgroundColor:
                        studyLayout === "split"
                          ? "var(--accent-soft)"
                          : "transparent",
                      color:
                        studyLayout === "split"
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setStudyPlayerVisible((prev) => {
                    const next = !prev;
                    setStudyPlayerAutoplay(next);
                    if (next) setMobilePlayerCollapsed(false);
                    return next;
                  });
                }}
                className="h-9 sm:h-7 px-2.5 sm:px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                style={{
                  backgroundColor: studyPlayerVisible
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: studyPlayerVisible
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: studyPlayerVisible
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
                title={studyPlayerVisible ? "Hide video player" : "Play course video"}
              >
                <Play className="w-3 h-3" />
                <span className="hidden sm:inline">
                  {studyPlayerVisible ? "Video" : "Play"}
                </span>
              </button>
            </div>
          )}

          {currentListCollection && !isEmbeddedSplit && (
            <button
              type="button"
              onClick={onToggleDesktopLinkedPane}
              className="hidden lg:inline-flex h-7 px-2.5 rounded-lg border text-xs font-medium items-center gap-1.5 transition-colors cursor-pointer mr-0.5"
              style={{
                backgroundColor: linkedPaneOpenDesktop
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: linkedPaneOpenDesktop
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: linkedPaneOpenDesktop
                  ? "var(--accent)"
                  : "var(--text-secondary)",
              }}
              title={
                linkedPaneOpenDesktop
                  ? "Hide linked notes & events"
                  : "Show linked notes & events"
              }
              aria-pressed={linkedPaneOpenDesktop}
            >
              <PanelRight className="w-3.5 h-3.5" />
              <span>Linked</span>
            </button>
          )}

          {!isSecondaryPane && !isEmbeddedSplit && onOpenQuickSwitcher && (
            <button
              type="button"
              onClick={onOpenQuickSwitcher}
              title={`Quick Switcher (${formatShortcutDisplay(resolveShortcutBinding("viewQuickSwitcher"))})`}
              aria-label="Quick Switcher"
              className="h-7 px-2 rounded-lg border text-[11px] font-medium hidden sm:inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer mr-0.5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Search className="w-3 h-3" />
              <span className="font-mono text-[10px]">
                {formatShortcutDisplay(resolveShortcutBinding("viewQuickSwitcher"))}
              </span>
            </button>
          )}

          {!isSecondaryPane && onSelectSplitTarget && onCloseSplitPane && (
            <SplitPanePicker
              isSplitActive={isSplitView}
              openTabCandidates={splitPickerOpenTabs}
              workspaceCandidates={splitPickerWorkspaceItems}
              workspaceSectionLabel="All List Items"
              onSelectSplitTarget={onSelectSplitTarget}
              onCloseSplitPane={onCloseSplitPane}
              buttonClassName={`h-7 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer mr-0.5 ${
                isSplitView
                  ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]"
                  : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]"
              }`}
            />
          )}

          {isSecondaryPane && onCloseSplitPane && (
            <button
              type="button"
              onClick={onCloseSplitPane}
              title="Close split pane"
              aria-label="Close split pane"
              className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
          )}

          {isEmbeddedSplit ? (
            <div className="flex items-center gap-1 shrink-0">
              {onOpenItemInTab && (
                <button
                  type="button"
                  onClick={() => onOpenItemInTab(item.id)}
                  title="Open item in full tab"
                  aria-label="Open in tab"
                  className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <ExternalLink
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span className="hidden sm:inline">Open Tab</span>
                </button>
              )}
              {onRequestMoveItem && (
                <button
                  type="button"
                  onClick={() => onRequestMoveItem(item)}
                  title="Move item to another list"
                  aria-label="Move item"
                  className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <FolderInput className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Move</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (linkedNotesCounts.totalAffectedNotes > 0) {
                    setDeleteConfirmOpen(true);
                    return;
                  }
                  deleteListItem(item.id);
                  pushToast("List item deleted");
                  onItemDeleted(item.id);
                }}
                title="Delete item"
                aria-label="Delete item"
                className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--danger)",
                }}
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Delete</span>
              </button>
              {onCloseEditor && (
                <button
                  type="button"
                  onClick={onCloseEditor}
                  title="Close editor"
                  aria-label="Close editor"
                  className="h-7 w-7 rounded-md border inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors shrink-0 ml-0.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (linkedNotesCounts.totalAffectedNotes > 0) {
                  setDeleteConfirmOpen(true);
                  return;
                }
                deleteListItem(item.id);
                pushToast("List item deleted");
                onItemDeleted(item.id);
              }}
              title="Delete item"
              aria-label="Delete item"
              className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Study Mode Split/Top Container */}
      <div
        className={`flex-1 min-h-0 flex flex-col ${
          ytCourseInfo && studyPlayerVisible && studyLayout === "split"
            ? "lg:flex-row lg:overflow-hidden overflow-y-auto overscroll-none"
            : "overflow-y-auto overscroll-none"
        }`}
      >
        {/* Embedded Course Video Player (Sticky top on mobile, Top or Left Split on desktop) */}
        {ytCourseInfo && studyPlayerVisible && (
          <div
            className={
              studyLayout === "split"
                ? "sticky top-0 z-20 lg:static lg:w-[46%] xl:w-[48%] shrink-0 px-4 pt-3 pb-2 lg:p-6 lg:border-r lg:overflow-y-auto bg-[var(--bg-canvas)]"
                : "sticky top-0 z-20 lg:static shrink-0 px-4 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-2 bg-[var(--bg-canvas)]"
            }
            style={{ borderColor: "var(--border-subtle)" }}
          >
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
              mode="study"
              autoplay={studyPlayerAutoplay}
              collapsed={mobilePlayerCollapsed}
              onToggleCollapse={() => setMobilePlayerCollapsed((c) => !c)}
              maxHeightClass={
                studyLayout === "split"
                  ? "max-h-[260px] lg:max-h-none"
                  : "max-h-[240px] sm:max-h-[380px]"
              }
              onInsertTimestamp={(secs) => handleInsertTimestamp(secs)}
              onMarkCompleted={() => {
                setStatus("done");
                pushToast("Course marked completed", "success");
              }}
            />
          </div>
        )}

        {/* Properties Header + Rich Editor Canvas */}
        <div
          className={`${
            ytCourseInfo && studyPlayerVisible && studyLayout === "split"
              ? "flex-1 min-w-0 lg:overflow-y-auto lg:overscroll-none px-4 sm:px-6 lg:px-7 py-4 sm:py-6 pb-24 lg:pb-12"
              : "px-4 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 lg:pb-12"
          }`}
        >
          <div className="w-full space-y-5">
          {/* Device-local 16:9 Cover Image Header (always default for YouTube; click Play to switch to inline player) */}
          {coverSrc &&
            coverImgErrorSrc !== coverSrc &&
            !(ytCourseInfo && studyPlayerVisible) && (
              <div
                className="relative aspect-video w-full max-w-2xl rounded-xl overflow-hidden border"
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
                    onClick={() => {
                      setStudyPlayerVisible(true);
                      setStudyPlayerAutoplay(true);
                      setMobilePlayerCollapsed(false);
                    }}
                    className="absolute bottom-3 left-3 h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg cursor-pointer transition-opacity hover:opacity-95"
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
            )}

          {ytCourseInfo &&
            !studyPlayerVisible &&
            !(coverSrc && coverImgErrorSrc !== coverSrc) && (
              <div
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 max-w-2xl rounded-xl border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Play className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
                  <span className="text-xs font-medium truncate">
                    YouTube Video / Course
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStudyPlayerVisible(true);
                    setStudyPlayerAutoplay(true);
                    setMobilePlayerCollapsed(false);
                  }}
                  className="h-7 px-3 rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Play
                </button>
              </div>
            )}

          {/* Full-Width Title & Subtitle */}
          <div className="space-y-1.5">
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
              className="w-full bg-transparent font-display text-2xl sm:text-[26px] font-bold tracking-tight leading-snug resize-none outline-none overflow-hidden placeholder:opacity-40"
              style={{ color: "var(--text-primary)" }}
            />

            <div className="flex items-center gap-2 max-w-md">
              <UserRound
                className="w-3.5 h-3.5 shrink-0 opacity-60"
                style={{ color: "var(--text-muted)" }}
              />
              <div className="flex-1 min-w-0">
                <ListProviderInput
                  value={provider}
                  onChange={setProvider}
                  suggestions={providerSuggestions}
                  placeholder="Provider / Author (e.g. MDN, Martin Kleppmann...)"
                />
              </div>
            </div>
            {isEmbeddedSplit && (
              <div
                className="text-[11px] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums pt-0.5"
                style={{ color: "var(--text-muted)" }}
              >
                <span>{wordCount} words</span>
                <span>·</span>
                <span>
                  {saveState === "saving" ? "Saving…" : "Autosaved"}
                </span>
              </div>
            )}
          </div>

          {/* Full-Width Properties Header Grid */}
          <div
            className="border-y py-3 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {isResourcesList && (
              <PropertyRow
                icon={<Bookmark className="w-3.5 h-3.5" />}
                label="Resource Type"
              >
                <>
                  <input
                    type="text"
                    list="kanso-tab-resource-types"
                    value={resourceType}
                    onChange={(e) => setResourceType(e.target.value)}
                    placeholder="e.g. Article, Docs, Video, Tool"
                    className="w-full max-w-[200px] h-8 px-2.5 rounded-lg border text-xs outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] placeholder:opacity-50"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <datalist id="kanso-tab-resource-types">
                    {RESOURCE_TYPE_SUGGESTIONS.map((rt) => (
                      <option key={rt} value={rt} />
                    ))}
                  </datalist>
                </>
              </PropertyRow>
            )}

            {!isResourcesList && (
              <PropertyRow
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
              </PropertyRow>
            )}

            <PropertyRow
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
                  className="h-8 pl-2.5 pr-7 rounded-lg border text-xs font-medium outline-none cursor-pointer transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] appearance-none max-w-[230px] truncate"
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
            </PropertyRow>

            <PropertyRow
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
            </PropertyRow>

            <PropertyRow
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
                className="w-full max-w-[200px]"
              />
            </PropertyRow>

            <PropertyRow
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
                    className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 shrink-0 cursor-pointer ml-1"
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
            </PropertyRow>

            <PropertyRow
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
            </PropertyRow>

            {(workspace.books.length > 0 || Boolean(bookLink)) && (
              <PropertyRow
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
              </PropertyRow>
            )}

            <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1">
              <PropertyRow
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
              </PropertyRow>

              <PropertyRow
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
              </PropertyRow>
            </div>
          </div>

          {/* Full-Width Borderless Tiptap Rich Notes Editor */}
          <div
            className="pt-1 space-y-2 kanso-ai-reader-surface"
            style={editorTypoStyle}
            data-reader-font={editorDisplayPrefs.fontFamily}
          >
            {ytCourseInfo && (
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Course Notes
                </span>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleInsertTimestamp()}
                  className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--accent)",
                  }}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Insert Timestamp</span>
                </button>
              </div>
            )}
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
              minHeight={320}
              onEditorReady={setEditorInstance}
              onTimestampLinkClick={ytCourseInfo ? handleSeekFromNotes : undefined}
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
          deleteListItem(item.id, behavior);
          removeCoursePlaybackProgress([item.id]);
          pushToast(
            behavior === "delete"
              ? "List item & linked notes deleted"
              : "List item deleted (notes kept)",
          );
          onItemDeleted(item.id);
        }}
      />
    </div>
  );
};
