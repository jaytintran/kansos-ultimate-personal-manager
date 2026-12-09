import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Editor } from "@tiptap/react";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Columns2,
  Copy,
  Eye,
  GitBranch,
  Hash,
  Link2,
  ListChecks,
  ListTree,
  MoveHorizontal,
  PanelLeftOpen,
  PanelRight,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useBodyDraftSync } from "../../hooks/useBodyDraftSync";
import { useEntryContent } from "../../lib/bodyStore";
import {
  getNoteAncestorChain,
  getNoteDescendantIds,
  getNotebookAncestorChain,
} from "../../lib/noteGraphUtils";
import {
  computeCrossViewBacklinks,
  type CrossViewBacklink,
} from "../../lib/crossViewBacklinks";
import { computeNoteBacklinks } from "../../utils/noteMarkdown";
import type {
  BookNoteLink,
  ContactBodyRecord,
  Entry,
  ListItemBodyRecord,
  ListItemNoteLink,
  NoteBodyRecord,
  NoteNotebook,
} from "../../types";
import {
  countWordsFromHtml,
  formatCompactDayHeading,
  formatTime,
  getEntryDayKey,
} from "../../utils/date";
import { normalizeListItemNoteLinks } from "../../utils/listItemLinks";
import { ListItemLinksPicker } from "../lists/ListItemLinksPicker";
import { BookLinkPicker, buildBookNoteLink } from "../library/BookLinkPicker";
import type { TimestampFieldFocus } from "../TimestampsModal";
import { TiptapEditor, TiptapThumbToolbar } from "../TiptapEditor";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import type { NotesScope } from "./NotesLeftSidebar";
import { TruncatedNoteTitle } from "./TruncatedNoteTitle";
import {
  applyEditorSearchHighlight,
  clearEditorSearchHighlight,
  type NoteSearchHighlightRequest,
} from "./searchHighlightExtension";
import {
  DesktopFloatingToc,
  MobileStickyTocBar,
  MobileTocBottomSheet,
  type DesktopTocMode,
  type TocHeadingItem,
} from "./NoteFloatingToc";
import type { ConnectionMapMode } from "./NotesConnectionMap";
import {
  NotesReaderInspector,
  type NotesInspectorTab,
} from "./NotesReaderInspector";
import type { AiChatRecord } from "../../types/aiVault";
import { ReaderDisplayPopover } from "../ReaderDisplayPopover";
import {
  buildReaderTypographyStyle,
  DEFAULT_NOTES_DISPLAY_PREFS,
  loadNotesDisplayPrefs,
  loadNotesPageDisplayPrefs,
  NOTES_DISPLAY_PREFS_SYNC_EVENT,
  NOTES_PAGE_DISPLAY_PREFS_SYNC_EVENT,
  resolveReaderFontFamilyCss,
  saveNotesDisplayPrefs,
  saveNotesPageDisplayPrefs,
  type NotesPageDisplayPrefs,
  type ReaderDisplayPrefs,
} from "../../utils/readerDisplayPrefs";
import {
  ListsPropertyPicker,
  NotebookPropertyPicker,
  ParentPagePropertyPicker,
} from "./NoteLocationPickers";

const PROPS_OPEN_STORAGE_KEY = "kanso_note_tab_props_open_v1";
const FULL_WIDTH_MAP_STORAGE_KEY = "kanso_note_tab_full_width_map_v1";

const LEGACY_EMOJI_ICON_MAP: Record<string, string> = {
  "📚": "BookOpen",
  "🌿": "Leaf",
  "✍️": "PenLine",
  "📓": "NotebookPen",
  "📝": "FileText",
};

function resolveNotebookIconName(rawIcon?: string): string {
  if (!rawIcon) return "BookOpen";
  return LEGACY_EMOJI_ICON_MAP[rawIcon] || rawIcon;
}

function loadPropsOpenPref(): boolean {
  try {
    return localStorage.getItem(PROPS_OPEN_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function loadNoteFullWidthPref(noteId: string): boolean {
  try {
    const raw = localStorage.getItem(FULL_WIDTH_MAP_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed && typeof parsed === "object" && parsed[noteId]);
  } catch {
    return false;
  }
}

const PropertyRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  alignTop?: boolean;
}> = ({ icon, label, children, alignTop = false }) => (
  <div
    className={`flex ${
      alignTop ? "items-start" : "items-center"
    } gap-2 py-1 min-h-[32px] text-xs`}
  >
    <div
      className={`w-[126px] shrink-0 flex items-center gap-2 select-none ${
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

interface NoteTabEditorProps {
  note: Entry;
  allActiveNotes: Entry[];
  entryBodyMap?: Map<string, NoteBodyRecord>;
  listItemBodyMap?: Map<string, ListItemBodyRecord>;
  contactBodyMap?: Map<string, ContactBodyRecord>;
  sidebarCollapsedDesktop: boolean;
  connOpenDesktop: boolean;
  connOpenMobile?: boolean;
  connMode?: ConnectionMapMode;
  onConnModeChange?: (mode: ConnectionMapMode) => void;
  inspectorTab?: NotesInspectorTab;
  onInspectorTabChange?: (tab: NotesInspectorTab) => void;
  focusedNoteId?: string | null;
  onFocusNote?: (noteId: string) => void;
  onUpdateNoteContentById?: (
    noteId: string,
    nextHtml: string,
    targetTitle: string,
  ) => void;
  aiChats?: AiChatRecord[];
  onToggleAiChatLink?: (chatId: string, noteId: string) => void;
  onJumpToAiChat?: (chatId: string) => void;
  onRequestMoveNote?: (note: Entry) => void;
  isSplitView?: boolean;
  isSecondaryPane?: boolean;
  canSplit?: boolean;
  canGoBack?: boolean;
  canGoForward?: boolean;
  onGoBack?: () => void;
  onGoForward?: () => void;
  onOpenQuickSwitcher?: () => void;
  onToggleSplit?: () => void;
  onCloseSplitPane?: () => void;
  onExpandDesktopSidebar: () => void;
  onToggleDesktopConnections: () => void;
  onOpenMobileConnections: () => void;
  onCloseDesktopConnections?: () => void;
  onCloseMobileConnections?: () => void;
  onOpenNoteTab: (
    noteId: string,
    options?: { newTab?: boolean; preview?: boolean },
  ) => void;
  onJumpToBrowserScope: (
    scope: NotesScope,
    options?: { newTab?: boolean; preview?: boolean },
  ) => void;
  onCanvasInteract?: () => void;
  onCreateNoteTab: (options?: {
    notebookId?: string | null;
    parentId?: string | null;
    title?: string;
  }) => Entry;
  onOpenTimestamps?: (entryId: string, focus?: TimestampFieldFocus) => void;
  onJumpToBookLocation?: (bookLink: BookNoteLink) => void;
  onJumpToListItem?: (listItemId: string) => void;
  onJumpToCrossViewBacklink?: (backlink: CrossViewBacklink) => void;
  onRequestArchive: (note: Entry) => void;
  onRequestDelete: (note: Entry) => void;
  onDuplicateNote?: (note: Entry) => void;
  onRestoreNote: (noteId: string) => void;
  onOpenGlobalDisplay?: () => void;
  searchHighlightRequest?: NoteSearchHighlightRequest | null;
  onClearSearchHighlight?: (nonce: number) => void;
}

function buildNoteMetaSnapshot(src: {
  title: string;
  icon: string;
  tags: string[];
  pinned: boolean;
  listIds: string[];
  syncToTimeline: boolean;
  notebookId: string | null;
  parentId: string | null;
  bookLink: BookNoteLink | null;
  listItemLinks: ListItemNoteLink[];
}): string {
  return JSON.stringify(src);
}

export const NoteTabEditor: React.FC<NoteTabEditorProps> = ({
  note,
  allActiveNotes,
  entryBodyMap,
  listItemBodyMap,
  contactBodyMap,
  sidebarCollapsedDesktop,
  connOpenDesktop,
  connOpenMobile = false,
  connMode = "tree",
  onConnModeChange,
  inspectorTab = "outline",
  onInspectorTabChange,
  focusedNoteId,
  onFocusNote,
  onUpdateNoteContentById,
  aiChats = [],
  onToggleAiChatLink,
  onJumpToAiChat,
  onRequestMoveNote,
  isSplitView = false,
  isSecondaryPane = false,
  canSplit = false,
  canGoBack = false,
  canGoForward = false,
  onGoBack,
  onGoForward,
  onOpenQuickSwitcher,
  onToggleSplit,
  onCloseSplitPane,
  onExpandDesktopSidebar,
  onToggleDesktopConnections,
  onOpenMobileConnections,
  onCloseDesktopConnections,
  onCloseMobileConnections,
  onOpenNoteTab,
  onJumpToBrowserScope,
  onCanvasInteract,
  onCreateNoteTab,
  onOpenTimestamps,
  onJumpToBookLocation,
  onJumpToListItem,
  onJumpToCrossViewBacklink,
  onRequestArchive,
  onRequestDelete,
  onDuplicateNote,
  onRestoreNote,
  onOpenGlobalDisplay,
  searchHighlightRequest = null,
  onClearSearchHighlight,
}) => {
  const { workspace, updateEntry, addNotePage, pushToast } = useWorkspace();
  const { content: resolvedContent, isLoading: isBodyLoading } =
    useEntryContent(note);
  const onCanvasInteractRef = useRef(onCanvasInteract);
  onCanvasInteractRef.current = onCanvasInteract;

  const [title, setTitle] = useState(() => note.title ?? "");
  const [icon, setIcon] = useState<string>(() => note.icon ?? "");
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [subPageIconPickerId, setSubPageIconPickerId] = useState<string | null>(
    null,
  );
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle",
  );
  const savedBadgeTimerRef = useRef<number | null>(null);

  const clearSavedBadgeTimer = useCallback(() => {
    if (savedBadgeTimerRef.current !== null) {
      window.clearTimeout(savedBadgeTimerRef.current);
      savedBadgeTimerRef.current = null;
    }
  }, []);

  const markSavedTransient = useCallback(() => {
    clearSavedBadgeTimer();
    setSaveState("saved");
    savedBadgeTimerRef.current = window.setTimeout(() => {
      savedBadgeTimerRef.current = null;
      setSaveState((prev) => (prev === "saved" ? "idle" : prev));
    }, 1800);
  }, [clearSavedBadgeTimer]);

  const markSaving = useCallback(() => {
    clearSavedBadgeTimer();
    setSaveState("saving");
  }, [clearSavedBadgeTimer]);

  useEffect(() => {
    return () => clearSavedBadgeTimer();
  }, [clearSavedBadgeTimer]);

  const commitNoteBody = useCallback(
    (id: string, nextContent: string) => {
      updateEntry(id, { content: nextContent });
      markSavedTransient();
    },
    [updateEntry, markSavedTransient],
  );

  const {
    draft: content,
    setDraft: setBodyDraft,
    flushNow: flushBodySave,
  } = useBodyDraftSync({
    entityId: note.id,
    persistedContent: resolvedContent,
    isLoading: isBodyLoading,
    debounceMs: 1500,
    onCommit: commitNoteBody,
  });

  const bodyDraftRef = useRef(content);
  bodyDraftRef.current = content;

  const handleBodyChange = useCallback(
    (nextHtml: string) => {
      if (nextHtml === bodyDraftRef.current) return;
      onCanvasInteractRef.current?.();
      markSaving();
      setBodyDraft(nextHtml);
    },
    [markSaving, setBodyDraft],
  );

  const [tags, setTags] = useState<string[]>(() => note.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [pinned, setPinned] = useState(() => Boolean(note.pinned));
  const [listIds, setListIds] = useState<string[]>(() => note.listIds ?? []);
  const [syncToTimeline, setSyncToTimeline] = useState(() =>
    Boolean(note.syncToTimeline),
  );
  const [notebookId, setNotebookId] = useState<string | null>(
    () => note.notebookId ?? null,
  );
  const [parentId, setParentId] = useState<string | null>(
    () => note.parentId ?? null,
  );
  const [bookLink, setBookLink] = useState<BookNoteLink | null>(
    () => note.bookLink ?? null,
  );
  const [listItemLinks, setListItemLinks] = useState<ListItemNoteLink[]>(() =>
    normalizeListItemNoteLinks(note.listItemLinks),
  );

  const [pageDisplayPrefs, setPageDisplayPrefs] =
    useState<NotesPageDisplayPrefs>(loadNotesPageDisplayPrefs);
  const [propsExpanded, setPropsExpanded] = useState<boolean>(() => {
    const initialMode = loadNotesPageDisplayPrefs().propertiesMode;
    if (initialMode === "collapsed") return false;
    if (initialMode === "expanded") return true;
    return loadPropsOpenPref();
  });
  const tocVisibleDesktop = pageDisplayPrefs.desktopTocVisible;
  const tocModeDesktop = pageDisplayPrefs.desktopTocMode;
  const [fullWidth, setFullWidth] = useState<boolean>(() =>
    loadNoteFullWidthPref(note.id),
  );
  const [displayPrefs, setDisplayPrefs] = useState<ReaderDisplayPrefs>(
    loadNotesDisplayPrefs,
  );
  const effectiveFullWidth = pageDisplayPrefs.unifyWidthGlobally
    ? pageDisplayPrefs.widthMode === "full"
    : fullWidth;
  const [tableBreakoutPx, setTableBreakoutPx] = useState<number>(0);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);
  const [isScrolledDown, setIsScrolledDown] = useState(false);
  const [subPagesCollapsed, setSubPagesCollapsed] = useState(false);
  const [backlinksCollapsed, setBacklinksCollapsed] = useState(false);
  const [editorInstance, setEditorInstance] = useState<Editor | null>(null);
  const [editorDocTick, setEditorDocTick] = useState(0);
  const [breadcrumbMenu, setBreadcrumbMenu] = useState<{
    key: string;
    title: string;
    items: Entry[];
    activeBranchId: string | null;
    x: number;
    y: number;
  } | null>(null);

  const breadcrumbNavRef = useRef<HTMLElement | null>(null);
  const breadcrumbMenuRef = useRef<HTMLDivElement | null>(null);
  const canvasScrollRef = useRef<HTMLDivElement | null>(null);
  const subPagesSectionRef = useRef<HTMLElement | null>(null);
  const titleRef = useRef<HTMLTextAreaElement | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const programmaticTargetLockRef = useRef<{ id: string; until: number } | null>(
    null,
  );
  const isComposingRef = useRef(false);

  const lastSavedSnapRef = useRef<string>(
    buildNoteMetaSnapshot({
      title: note.title ?? "",
      icon: note.icon ?? "",
      tags: note.tags ?? [],
      pinned: Boolean(note.pinned),
      listIds: note.listIds ?? [],
      syncToTimeline: Boolean(note.syncToTimeline),
      notebookId: note.notebookId ?? null,
      parentId: note.parentId ?? null,
      bookLink: note.bookLink ?? null,
      listItemLinks: normalizeListItemNoteLinks(note.listItemLinks),
    }),
  );

  const latestDraftRef = useRef({
    noteId: note.id,
    title,
    icon,
    tags,
    pinned,
    listIds,
    syncToTimeline,
    notebookId,
    parentId,
    bookLink,
    listItemLinks,
  });

  latestDraftRef.current = {
    noteId: note.id,
    title,
    icon,
    tags,
    pinned,
    listIds,
    syncToTimeline,
    notebookId,
    parentId,
    bookLink,
    listItemLinks,
  };

  useEffect(() => {
    editorRef.current = editorInstance;
    if (!editorInstance || editorInstance.isDestroyed) return;
    const handleTransaction = ({
      transaction,
    }: {
      transaction: { docChanged: boolean };
    }) => {
      if (transaction.docChanged) {
        setEditorDocTick((tick) => (tick + 1) % 1000000);
      }
    };
    editorInstance.on("transaction", handleTransaction);
    editorInstance.on("blur", flushBodySave);
    setEditorDocTick((tick) => (tick + 1) % 1000000);
    return () => {
      editorInstance.off("transaction", handleTransaction);
      editorInstance.off("blur", flushBodySave);
    };
  }, [editorInstance, flushBodySave]);

  const appliedSearchNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!editorInstance || editorInstance.isDestroyed) return;
    if (!searchHighlightRequest || searchHighlightRequest.noteId !== note.id) {
      appliedSearchNonceRef.current = null;
      clearEditorSearchHighlight(editorInstance);
      return;
    }
    if (isBodyLoading) return;
    if (!content && Boolean(resolvedContent)) return;
    if (appliedSearchNonceRef.current === searchHighlightRequest.nonce) return;

    appliedSearchNonceRef.current = searchHighlightRequest.nonce;
    const reqNonce = searchHighlightRequest.nonce;
    applyEditorSearchHighlight(editorInstance, searchHighlightRequest, () => {
      onClearSearchHighlight?.(reqNonce);
    });
  }, [
    editorInstance,
    searchHighlightRequest,
    note.id,
    isBodyLoading,
    content,
    resolvedContent,
    onClearSearchHighlight,
  ]);

  // Persist properties open/collapsed preference locally when in auto/remember mode
  useEffect(() => {
    if (pageDisplayPrefs.propertiesMode !== "remember") return;
    try {
      localStorage.setItem(PROPS_OPEN_STORAGE_KEY, String(propsExpanded));
    } catch {
      // Ignore
    }
  }, [propsExpanded, pageDisplayPrefs.propertiesMode]);

  useEffect(() => {
    if (pageDisplayPrefs.propertiesMode === "collapsed") {
      setPropsExpanded(false);
    } else if (pageDisplayPrefs.propertiesMode === "expanded") {
      setPropsExpanded(true);
    }
  }, [pageDisplayPrefs.propertiesMode]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(FULL_WIDTH_MAP_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const next =
        parsed && typeof parsed === "object" ? { ...parsed } : {};
      if (fullWidth) next[note.id] = true;
      else delete next[note.id];
      localStorage.setItem(FULL_WIDTH_MAP_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }, [fullWidth, note.id]);

  // Auto-resize display title textarea
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [title, note.id]);

  // Sync external metadata mutations
  useEffect(() => {
    const incomingListItemLinks = normalizeListItemNoteLinks(note.listItemLinks);
    const incomingSnap = buildNoteMetaSnapshot({
      title: note.title ?? "",
      icon: note.icon ?? "",
      tags: note.tags ?? [],
      pinned: Boolean(note.pinned),
      listIds: note.listIds ?? [],
      syncToTimeline: Boolean(note.syncToTimeline),
      notebookId: note.notebookId ?? null,
      parentId: note.parentId ?? null,
      bookLink: note.bookLink ?? null,
      listItemLinks: incomingListItemLinks,
    });

    if (incomingSnap === lastSavedSnapRef.current) return;

    const currentLocalSnap = buildNoteMetaSnapshot({
      title: latestDraftRef.current.title,
      icon: latestDraftRef.current.icon,
      tags: latestDraftRef.current.tags,
      pinned: latestDraftRef.current.pinned,
      listIds: latestDraftRef.current.listIds,
      syncToTimeline: latestDraftRef.current.syncToTimeline,
      notebookId: latestDraftRef.current.notebookId,
      parentId: latestDraftRef.current.parentId,
      bookLink: latestDraftRef.current.bookLink,
      listItemLinks: latestDraftRef.current.listItemLinks,
    });

    if (currentLocalSnap === lastSavedSnapRef.current) {
      const isTitleFocused =
        typeof document !== "undefined" &&
        titleRef.current !== null &&
        document.activeElement === titleRef.current;
      if (!isTitleFocused) {
        setTitle(note.title ?? "");
      }
      setIcon(note.icon ?? "");
      setTags(note.tags ?? []);
      setPinned(Boolean(note.pinned));
      setListIds(note.listIds ?? []);
      setSyncToTimeline(Boolean(note.syncToTimeline));
      setNotebookId(note.notebookId ?? null);
      setParentId(note.parentId ?? null);
      setBookLink(note.bookLink ?? null);
      setListItemLinks(incomingListItemLinks);
      lastSavedSnapRef.current = incomingSnap;
    }
  }, [
    note.id,
    note.title,
    note.icon,
    note.tags,
    note.pinned,
    note.listIds,
    note.syncToTimeline,
    note.notebookId,
    note.parentId,
    note.bookLink,
    note.listItemLinks,
  ]);

  const flushSave = useCallback(() => {
    const ed = editorRef.current;
    if (ed && !ed.isDestroyed) {
      const liveHtml = ed.getHTML();
      const normalized = liveHtml === "<p></p>" ? "" : liveHtml;
      if (normalized !== bodyDraftRef.current) {
        setBodyDraft(normalized);
      }
    }
    flushBodySave();

    const draft = latestDraftRef.current;
    const snap = buildNoteMetaSnapshot({
      title: draft.title,
      icon: draft.icon,
      tags: draft.tags,
      pinned: draft.pinned,
      listIds: draft.listIds,
      syncToTimeline: draft.syncToTimeline,
      notebookId: draft.notebookId,
      parentId: draft.parentId,
      bookLink: draft.bookLink,
      listItemLinks: draft.listItemLinks,
    });
    if (snap === lastSavedSnapRef.current) {
      return;
    }

    updateEntry(draft.noteId, {
      title: draft.title.trim() || "Untitled Note",
      icon: draft.icon || "",
      tags: draft.tags,
      pinned: draft.pinned,
      listIds: draft.listIds,
      syncToTimeline: draft.syncToTimeline,
      notebookId: draft.notebookId,
      parentId: draft.parentId,
      bookLink: draft.bookLink,
      listItemLinks:
        draft.listItemLinks.length > 0 ? draft.listItemLinks : undefined,
    });
    lastSavedSnapRef.current = snap;
    markSavedTransient();
  }, [updateEntry, setBodyDraft, flushBodySave, markSavedTransient]);

  // Debounced metadata autosave (body autosave handled by useBodyDraftSync)
  useEffect(() => {
    const currentSnap = buildNoteMetaSnapshot({
      title,
      icon,
      tags,
      pinned,
      listIds,
      syncToTimeline,
      notebookId,
      parentId,
      bookLink,
      listItemLinks,
    });
    if (currentSnap === lastSavedSnapRef.current) {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      return;
    }

    onCanvasInteractRef.current?.();
    markSaving();
    if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = window.setTimeout(() => {
      if (!isComposingRef.current) flushSave();
    }, 1500);

    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [
    title,
    icon,
    tags,
    pinned,
    listIds,
    syncToTimeline,
    notebookId,
    parentId,
    bookLink,
    listItemLinks,
    flushSave,
    markSaving,
  ]);

  // Flush unsaved edits cleanly on unmount, tab switch, or page hide/unload
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") flushSave();
    };
    window.addEventListener("pagehide", flushSave);
    window.addEventListener("beforeunload", flushSave);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pagehide", flushSave);
      window.removeEventListener("beforeunload", flushSave);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
      flushSave();
    };
  }, [flushSave]);

  const noteMap = useMemo(
    () => new Map(allActiveNotes.map((n) => [n.id, n])),
    [allActiveNotes],
  );
  const descendantIds = useMemo(
    () => getNoteDescendantIds(note.id, allActiveNotes),
    [note.id, allActiveNotes],
  );
  const ancestorChain = useMemo(() => {
    if (parentId) {
      const p = noteMap.get(parentId);
      if (p) {
        const chain = getNoteAncestorChain(p.id, noteMap);
        return [...chain, p].filter((anc) => anc.id !== note.id);
      }
    }
    return getNoteAncestorChain(note.id, noteMap);
  }, [note.id, parentId, noteMap]);

  const childSubPages = useMemo(
    () =>
      allActiveNotes
        .filter((n) => n.parentId === note.id)
        .sort((a, b) => {
          const ao =
            typeof a.sortOrder === "number"
              ? a.sortOrder
              : Number.MAX_SAFE_INTEGER;
          const bo =
            typeof b.sortOrder === "number"
              ? b.sortOrder
              : Number.MAX_SAFE_INTEGER;
          if (ao !== bo) return ao - bo;
          return (
            new Date(b.updatedAt || b.createdAt).getTime() -
            new Date(a.updatedAt || a.createdAt).getTime()
          );
        }),
    [note.id, allActiveNotes],
  );

  const availableParentNotes = useMemo(
    () =>
      allActiveNotes.filter(
        (n) => n.id !== note.id && !descendantIds.has(n.id),
      ),
    [allActiveNotes, note.id, descendantIds],
  );

  const notebookMap = useMemo(() => {
    const map = new Map<string, NoteNotebook>();
    (workspace.noteNotebooks || []).forEach((nb) => map.set(nb.id, nb));
    return map;
  }, [workspace.noteNotebooks]);

  const activeNotebookObj = useMemo(
    () => (notebookId ? notebookMap.get(notebookId) ?? null : null),
    [notebookId, notebookMap],
  );

  const notebookAncestorChain = useMemo(
    () =>
      activeNotebookObj
        ? getNotebookAncestorChain(activeNotebookObj.id, notebookMap)
        : [],
    [activeNotebookObj, notebookMap],
  );

  const sortBreadcrumbNotes = useCallback((items: Entry[]) => {
    return [...items].sort((a, b) => {
      const ao =
        typeof a.sortOrder === "number" ? a.sortOrder : Number.MAX_SAFE_INTEGER;
      const bo =
        typeof b.sortOrder === "number" ? b.sortOrder : Number.MAX_SAFE_INTEGER;
      if (ao !== bo) return ao - bo;
      return (
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
      );
    });
  }, []);

  const childrenByParentId = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const n of allActiveNotes) {
      if (!n.parentId || n.parentId === n.id) continue;
      const list = map.get(n.parentId) ?? [];
      list.push(n);
      map.set(n.parentId, list);
    }
    for (const [k, list] of map.entries()) {
      map.set(k, sortBreadcrumbNotes(list));
    }
    return map;
  }, [allActiveNotes, sortBreadcrumbNotes]);

  const rootBreadcrumbSiblings = useMemo(() => {
    if (activeNotebookObj) {
      return sortBreadcrumbNotes(
        allActiveNotes.filter((n) => {
          if (n.notebookId !== activeNotebookObj.id) return false;
          const p = n.parentId ? noteMap.get(n.parentId) : undefined;
          return !p || p.notebookId !== activeNotebookObj.id || p.id === n.id;
        }),
      );
    }
    return sortBreadcrumbNotes(
      allActiveNotes.filter(
        (n) => !n.parentId || !noteMap.has(n.parentId) || n.parentId === n.id,
      ),
    );
  }, [activeNotebookObj, allActiveNotes, noteMap, sortBreadcrumbNotes]);

  // Keep mobile horizontal breadcrumb scrolled to reveal the active note at the trail end
  useEffect(() => {
    const navEl = breadcrumbNavRef.current;
    if (!navEl) return;
    navEl.scrollLeft = navEl.scrollWidth;
  }, [note.id, ancestorChain.length]);

  // Dismiss breadcrumb sibling popover on outside click, Escape, or window blur
  useEffect(() => {
    if (!breadcrumbMenu) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        breadcrumbMenuRef.current &&
        breadcrumbMenuRef.current.contains(e.target as Node)
      ) {
        return;
      }
      setBreadcrumbMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBreadcrumbMenu(null);
    };
    const handleBlur = () => setBreadcrumbMenu(null);

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("blur", handleBlur);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("blur", handleBlur);
    };
  }, [breadcrumbMenu]);

  const linkedBook = useMemo(
    () =>
      bookLink?.bookId
        ? workspace.books.find((b) => b.id === bookLink.bookId) || null
        : null,
    [bookLink?.bookId, workspace.books],
  );
  const isRemovedSnapshot = Boolean(bookLink && !linkedBook);

  const activeLists = workspace.lists || [];
  const timeFormat = workspace.settings.timeFormat;
  const wordCount = useMemo(
    () =>
      isBodyLoading && typeof note.wordCount === "number"
        ? note.wordCount
        : countWordsFromHtml(content),
    [content, isBodyLoading, note.wordCount],
  );

  const noteHtmlBodyMap = useMemo(() => {
    if (!entryBodyMap || entryBodyMap.size === 0) return undefined;
    const map = new Map<string, string>();
    entryBodyMap.forEach((rec, id) => {
      map.set(id, rec.content);
    });
    return map;
  }, [entryBodyMap]);

  const incomingNoteBacklinks = useMemo(
    () => computeNoteBacklinks(note, allActiveNotes, noteHtmlBodyMap),
    [note, allActiveNotes, noteHtmlBodyMap],
  );

  const crossViewBacklinks = useMemo(
    () =>
      computeCrossViewBacklinks({
        targetNote: note,
        workspace,
        entryBodyMap,
        listItemBodyMap,
        contactBodyMap,
      }),
    [note, workspace, entryBodyMap, listItemBodyMap, contactBodyMap],
  );

  const totalBacklinkCount =
    incomingNoteBacklinks.length + crossViewBacklinks.length;

  const tocHeadings = useMemo<TocHeadingItem[]>(() => {
    const raw: Array<{
      index: number;
      level: number;
      text: string;
      pos: number | null;
    }> = [];
    let domIndex = 0;

    const useLiveEditorDoc =
      Boolean(editorInstance && !editorInstance.isDestroyed) &&
      (editorInstance!.state.doc.textContent.length > 0 || !content);

    if (useLiveEditorDoc && editorInstance) {
      editorInstance.state.doc.descendants((node, pos) => {
        if (node.type.name === "heading") {
          const level =
            typeof node.attrs?.level === "number" ? node.attrs.level : 1;
          if (level >= 1 && level <= 3) {
            const idx = domIndex++;
            const text = node.textContent.trim();
            if (text) {
              raw.push({ index: idx, level, text, pos });
            }
          }
          return false;
        }
        return true;
      });
    } else if (content && typeof DOMParser !== "undefined") {
      try {
        const doc = new DOMParser().parseFromString(content, "text/html");
        doc.querySelectorAll("h1, h2, h3").forEach((el) => {
          const idx = domIndex++;
          const text = (el.textContent || "").trim();
          const level = Number(el.tagName.slice(1)) || 1;
          if (text) {
            raw.push({ index: idx, level, text, pos: null });
          }
        });
      } catch {
        // Ignore DOMParser errors
      }
    }

    const levelStack: number[] = [];
    return raw.map((item, i) => {
      while (
        levelStack.length > 0 &&
        levelStack[levelStack.length - 1] >= item.level
      ) {
        levelStack.pop();
      }
      const depth = levelStack.length;
      levelStack.push(item.level);
      return {
        id: `${item.index}-${item.level}-${i}`,
        index: item.index,
        level: item.level,
        depth,
        text: item.text,
        pos: item.pos,
      };
    });
  }, [content, editorInstance, editorDocTick]);

  const resolveHeadingElement = useCallback(
    (item: TocHeadingItem): HTMLElement | null => {
      const container = canvasScrollRef.current;
      if (!container) return null;

      if (editorInstance && !editorInstance.isDestroyed) {
        try {
          const view = editorInstance.view;
          if (item.pos !== null) {
            const dom = view.nodeDOM(item.pos);
            if (dom instanceof HTMLElement) {
              return dom;
            }
          }
          const headings =
            view.dom.querySelectorAll<HTMLElement>("h1, h2, h3");
          return headings[item.index] ?? null;
        } catch {
          // Editor view may not be mounted yet; fall back to container DOM query
        }
      }

      const headings = container.querySelectorAll<HTMLElement>(
        ".ProseMirror h1, .ProseMirror h2, .ProseMirror h3",
      );
      return headings[item.index] ?? null;
    },
    [editorInstance],
  );

  // Scroll spy: highlight active H1-H3 section as user scrolls down the note
  const syncScrollSpy = useCallback(() => {
    const container = canvasScrollRef.current;
    if (!container) return;

    setIsScrolledDown(container.scrollTop > 140);

    if (tocHeadings.length < 3) {
      setActiveHeadingId(null);
      return;
    }

    const lock = programmaticTargetLockRef.current;
    if (lock && Date.now() < lock.until) {
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const thresholdTop = containerRect.top + 92;
    let nextActiveId = tocHeadings[0].id;

    for (const h of tocHeadings) {
      const el = resolveHeadingElement(h);
      if (!el) continue;
      if (el.getBoundingClientRect().top <= thresholdTop) {
        nextActiveId = h.id;
      } else {
        break;
      }
    }

    setActiveHeadingId((prev) => (prev === nextActiveId ? prev : nextActiveId));
  }, [tocHeadings, resolveHeadingElement]);

  useEffect(() => {
    const container = canvasScrollRef.current;
    if (!container) return;

    let rafId = 0;
    const handleScrollOrResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        syncScrollSpy();
      });
    };

    syncScrollSpy();
    container.addEventListener("scroll", handleScrollOrResize, { passive: true });
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      container.removeEventListener("scroll", handleScrollOrResize);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [syncScrollSpy]);

  const hasDesktopTocRail =
    tocHeadings.length >= 3 && tocVisibleDesktop && !connOpenDesktop;

  // Keep centered reading prose at max-w-3xl while wide (5+ col) tables smoothly break out into free side gutters
  useEffect(() => {
    const container = canvasScrollRef.current;
    if (
      !container ||
      effectiveFullWidth ||
      hasDesktopTocRail ||
      pageDisplayPrefs.pageStyle === "paper"
    ) {
      setTableBreakoutPx(0);
      return;
    }

    const computeBreakout = () => {
      const w = container.clientWidth;
      if (w < 1024) {
        setTableBreakoutPx(0);
        return;
      }
      const horizontalPad = 80; // lg:px-10
      const rightReserve = pageDisplayPrefs.centerNoteInViewport ? 0 : 44;
      const available = Math.max(0, w - horizontalPad - rightReserve);
      const extraPerSide = Math.max(
        0,
        Math.floor((available - displayPrefs.pageWidth) / 2),
      );
      setTableBreakoutPx(Math.min(180, extraPerSide));
    };

    computeBreakout();
    let rafId = 0;
    const scheduleBreakout = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        computeBreakout();
      });
    };
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(scheduleBreakout);
      ro.observe(container);
    }
    window.addEventListener("resize", scheduleBreakout);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      window.removeEventListener("resize", scheduleBreakout);
    };
  }, [
    effectiveFullWidth,
    hasDesktopTocRail,
    displayPrefs.pageWidth,
    pageDisplayPrefs.pageStyle,
    pageDisplayPrefs.centerNoteInViewport,
  ]);

  useEffect(() => {
    const handleSync = (e: Event) => {
      const next = (e as CustomEvent<ReaderDisplayPrefs>).detail;
      if (next) setDisplayPrefs(next);
    };
    const handlePageSync = (e: Event) => {
      const next = (e as CustomEvent<NotesPageDisplayPrefs>).detail;
      if (next) setPageDisplayPrefs(next);
    };
    window.addEventListener(NOTES_DISPLAY_PREFS_SYNC_EVENT, handleSync);
    window.addEventListener(
      NOTES_PAGE_DISPLAY_PREFS_SYNC_EVENT,
      handlePageSync,
    );
    return () => {
      window.removeEventListener(NOTES_DISPLAY_PREFS_SYNC_EVENT, handleSync);
      window.removeEventListener(
        NOTES_PAGE_DISPLAY_PREFS_SYNC_EVENT,
        handlePageSync,
      );
    };
  }, []);

  const handleDisplayPrefsChange = useCallback((next: ReaderDisplayPrefs) => {
    const saved = saveNotesDisplayPrefs(next);
    setDisplayPrefs(saved);
  }, []);

  const handlePageDisplayPrefsChange = useCallback(
    (partial: Partial<NotesPageDisplayPrefs>) => {
      setPageDisplayPrefs((prev) => saveNotesPageDisplayPrefs({ ...prev, ...partial }));
    },
    [],
  );

  const noteTypographyStyle = useMemo(
    () => buildReaderTypographyStyle(displayPrefs, "notes"),
    [displayPrefs],
  );

  const handleJumpToHeading = useCallback(
    (item: TocHeadingItem) => {
      const container = canvasScrollRef.current;
      if (!container) return;

      const targetEl = resolveHeadingElement(item);
      if (!targetEl) return;

      programmaticTargetLockRef.current = {
        id: item.id,
        until: Date.now() + 550,
      };
      setActiveHeadingId(item.id);

      const containerRect = container.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const nextTop =
        container.scrollTop + (targetRect.top - containerRect.top) - 16;

      container.scrollTo({
        top: Math.max(0, nextTop),
        behavior: "smooth",
      });

      targetEl.classList.remove("folio-anchor-flash");
      void targetEl.offsetWidth;
      targetEl.classList.add("folio-anchor-flash");
      window.setTimeout(() => {
        targetEl?.classList.remove("folio-anchor-flash");
      }, 1650);
    },
    [resolveHeadingElement],
  );

  const handleJumpToTop = useCallback(() => {
    const container = canvasScrollRef.current;
    if (!container) return;
    if (tocHeadings.length > 0) {
      programmaticTargetLockRef.current = {
        id: tocHeadings[0].id,
        until: Date.now() + 550,
      };
      setActiveHeadingId(tocHeadings[0].id);
    }
    container.scrollTo({ top: 0, behavior: "smooth" });
  }, [tocHeadings]);

  const handleJumpToSubPages = useCallback(() => {
    const container = canvasScrollRef.current;
    const section = subPagesSectionRef.current;
    if (!container || !section) return;
    const containerRect = container.getBoundingClientRect();
    const sectionRect = section.getBoundingClientRect();
    const nextTop =
      container.scrollTop + (sectionRect.top - containerRect.top) - 16;
    container.scrollTo({
      top: Math.max(0, nextTop),
      behavior: "smooth",
    });
  }, []);

  const handleAddTag = (raw: string) => {
    const clean = raw.trim().replace(/^#/, "").toLowerCase();
    if (!clean || tags.includes(clean)) {
      setTagInput("");
      return;
    }
    setTags((prev) => [...prev, clean]);
    setTagInput("");
  };

  const handleNavigateToNote = (
    targetId: string,
    linkTitle?: string,
    options?: { newTab?: boolean; preview?: boolean },
  ) => {
    const found =
      noteMap.get(targetId) ??
      (linkTitle
        ? allActiveNotes.find(
            (n) =>
              (n.title || "").trim().toLowerCase() ===
              linkTitle.trim().toLowerCase(),
          )
        : undefined);
    if (!found) {
      pushToast("Linked note not found", "neutral");
      return;
    }
    if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    flushSave();
    onOpenNoteTab(found.id, options);
  };

  const openBreadcrumbChevronMenu = (
    e: React.MouseEvent<HTMLButtonElement>,
    key: string,
    menuTitle: string,
    items: Entry[],
    activeBranchId: string | null,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (breadcrumbMenu?.key === key) {
      setBreadcrumbMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 236;
    const estimatedHeight = Math.min(280, Math.max(88, items.length * 32 + 40));
    const x =
      typeof window !== "undefined"
        ? Math.min(Math.max(8, rect.left), window.innerWidth - menuWidth - 8)
        : rect.left;
    const y =
      typeof window !== "undefined"
        ? Math.min(rect.bottom + 6, window.innerHeight - estimatedHeight - 8)
        : rect.bottom + 6;
    setBreadcrumbMenu({
      key,
      title: menuTitle,
      items,
      activeBranchId,
      x,
      y: Math.max(8, y),
    });
  };

  const handleCreateSubPage = () => {
    if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    flushSave();
    onCreateNoteTab({
      notebookId,
      parentId: note.id,
    });
  };

  return (
    <div
      className="flex-1 min-h-0 flex overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
    <div
      className="flex-1 min-w-0 flex flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)" }}
      onCompositionStart={() => {
        isComposingRef.current = true;
      }}
      onCompositionEnd={() => {
        isComposingRef.current = false;
      }}
    >
      {/* Clean Note Action & Breadcrumb Header */}
      <header
        className="h-11 px-4 sm:px-6 border-b flex items-center justify-between gap-3 shrink-0"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {sidebarCollapsedDesktop && !isSecondaryPane && (
            <button
              type="button"
              onClick={onExpandDesktopSidebar}
              title="Show notes sidebar"
              aria-label="Show notes sidebar"
              className="hidden lg:flex h-7 w-7 items-center justify-center rounded-lg border transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <PanelLeftOpen className="w-3.5 h-3.5" />
            </button>
          )}

          {!isSecondaryPane && (onGoBack || onGoForward) && (
            <div className="hidden sm:inline-flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                disabled={!canGoBack}
                onClick={onGoBack}
                title="Back"
                aria-label="Go back"
                className="h-7 w-7 rounded-md inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canGoForward}
                onClick={onGoForward}
                title="Forward"
                aria-label="Go forward"
                className="h-7 w-7 rounded-md inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Navigable Ancestor Breadcrumb Trail (interactive chevrons + horizontal scroll on mobile) */}
          <nav
            ref={breadcrumbNavRef}
            aria-label="Page breadcrumb"
            onScroll={() => {
              if (breadcrumbMenu) setBreadcrumbMenu(null);
            }}
            className="flex items-center gap-0.5 text-xs min-w-0 flex-1 overflow-x-auto no-scrollbar whitespace-nowrap"
            style={{ color: "var(--text-muted)" }}
          >
            {notebookAncestorChain.map((ancNb) => (
              <React.Fragment key={ancNb.id}>
                <button
                  type="button"
                  onClick={(e) => {
                    setBreadcrumbMenu(null);
                    if (debounceTimerRef.current) {
                      window.clearTimeout(debounceTimerRef.current);
                    }
                    flushSave();
                    onJumpToBrowserScope(
                      { kind: "notebook", notebookId: ancNb.id },
                      { newTab: e.ctrlKey || e.metaKey },
                    );
                  }}
                  title={`Jump to ${ancNb.name} · Ctrl+Click to pin tab`}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 max-w-[130px]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <DynamicIcon
                    name={resolveNotebookIconName(ancNb.icon)}
                    className="w-3 h-3 shrink-0 opacity-80"
                  />
                  <span className="truncate">{ancNb.name}</span>
                </button>
                <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
              </React.Fragment>
            ))}

            <button
              type="button"
              onClick={(e) => {
                setBreadcrumbMenu(null);
                if (debounceTimerRef.current) {
                  window.clearTimeout(debounceTimerRef.current);
                }
                flushSave();
                onJumpToBrowserScope(
                  activeNotebookObj
                    ? { kind: "notebook", notebookId: activeNotebookObj.id }
                    : { kind: "all" },
                  { newTab: e.ctrlKey || e.metaKey },
                );
              }}
              title={
                activeNotebookObj
                  ? `Jump to ${activeNotebookObj.name} in Notes Browser · Ctrl+Click to pin tab`
                  : "Jump to All Notes in Notes Browser"
              }
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 max-w-[150px]"
              style={{ color: "var(--text-secondary)" }}
            >
              <DynamicIcon
                name={
                  activeNotebookObj
                    ? resolveNotebookIconName(activeNotebookObj.icon)
                    : "BookOpen"
                }
                className="w-3 h-3 shrink-0 opacity-80"
              />
              <span className="truncate font-medium">
                {activeNotebookObj ? activeNotebookObj.name : "All Notes"}
              </span>
            </button>

            <button
              type="button"
              onClick={(e) =>
                openBreadcrumbChevronMenu(
                  e,
                  "root",
                  activeNotebookObj
                    ? `Pages in ${activeNotebookObj.name}`
                    : "Top-level Notes",
                  rootBreadcrumbSiblings,
                  ancestorChain[0]?.id ?? note.id,
                )
              }
              aria-haspopup="menu"
              aria-expanded={breadcrumbMenu?.key === "root"}
              aria-label={`Jump to page in ${activeNotebookObj ? activeNotebookObj.name : "All Notes"}`}
              title="Jump to sibling or top-level note"
              className={`h-6 w-5 sm:h-5 sm:w-4 inline-flex items-center justify-center rounded transition-colors shrink-0 cursor-pointer ${
                breadcrumbMenu?.key === "root"
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] opacity-70 hover:opacity-100"
              }`}
            >
              <ChevronRight className="w-3 h-3" />
            </button>

            {ancestorChain.map((anc, idx) => {
              const childrenOfAnc = childrenByParentId.get(anc.id) || [];
              const nextBranchId = ancestorChain[idx + 1]?.id ?? note.id;
              const menuKey = `anc:${anc.id}`;
              const isMenuOpen = breadcrumbMenu?.key === menuKey;

              return (
                <React.Fragment key={anc.id}>
                  <button
                    type="button"
                    onClick={(e) =>
                      handleNavigateToNote(anc.id, undefined, {
                        newTab: e.ctrlKey || e.metaKey,
                      })
                    }
                    title={`${anc.title || "Untitled Note"} · Ctrl+Click for new tab`}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md max-w-[140px] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {anc.icon && (
                      <NotePageIcon
                        icon={anc.icon}
                        className="w-3 h-3 shrink-0 opacity-85"
                      />
                    )}
                    <span className="truncate">{anc.title || "Untitled Note"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) =>
                      openBreadcrumbChevronMenu(
                        e,
                        menuKey,
                        `Pages in ${anc.title || "Untitled Note"}`,
                        childrenOfAnc,
                        nextBranchId,
                      )
                    }
                    aria-haspopup="menu"
                    aria-expanded={isMenuOpen}
                    aria-label={`Jump to sibling note under ${anc.title || "Untitled Note"}`}
                    title="Jump to sibling note"
                    className={`h-6 w-5 sm:h-5 sm:w-4 inline-flex items-center justify-center rounded transition-colors shrink-0 cursor-pointer ${
                      isMenuOpen
                        ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] opacity-70 hover:opacity-100"
                    }`}
                  >
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </React.Fragment>
              );
            })}

            <span
              className="inline-flex items-center gap-1.5 px-1.5 py-0.5 font-medium shrink-0 max-w-[200px]"
              style={{ color: "var(--text-primary)" }}
            >
              {icon && (
                <NotePageIcon
                  icon={icon}
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
              )}
              <span className="truncate">{title.trim() || "Untitled Note"}</span>
            </span>

            {childSubPages.length > 0 && (
              <button
                type="button"
                onClick={(e) =>
                  openBreadcrumbChevronMenu(
                    e,
                    `sub:${note.id}`,
                    `Sub-pages of ${title.trim() || "Untitled Note"}`,
                    childSubPages,
                    null,
                  )
                }
                aria-haspopup="menu"
                aria-expanded={breadcrumbMenu?.key === `sub:${note.id}`}
                aria-label="Jump to sub-page"
                title={`Jump to sub-page (${childSubPages.length})`}
                className={`h-6 w-5 sm:h-5 sm:w-4 inline-flex items-center justify-center rounded transition-colors shrink-0 cursor-pointer ${
                  breadcrumbMenu?.key === `sub:${note.id}`
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] opacity-70 hover:opacity-100"
                }`}
              >
                <ChevronRight className="w-3 h-3" />
              </button>
            )}
          </nav>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <span
            className="hidden md:inline text-[11px] font-mono tabular-nums mr-1.5"
            style={{ color: "var(--text-muted)" }}
          >
            {wordCount}w
            {saveState === "saving"
              ? " · Saving…"
              : saveState === "saved"
                ? " · Saved"
                : ""}
          </span>

          {!note.archived && (
            <button
              type="button"
              onClick={() => setPinned((p) => !p)}
              className="h-7 w-7 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: pinned ? "var(--accent-soft)" : "transparent",
                color: pinned ? "var(--accent)" : "var(--text-muted)",
              }}
              title={pinned ? "Unpin note" : "Pin note"}
              aria-label="Toggle pin"
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Table of Contents Toggle (when note has at least 3 H1-H3 headings) */}
          {tocHeadings.length >= 3 && (
            <>
              <button
                type="button"
                onClick={() =>
                  handlePageDisplayPrefsChange({
                    desktopTocVisible: !tocVisibleDesktop,
                  })
                }
                aria-pressed={tocVisibleDesktop}
                title={
                  tocVisibleDesktop
                    ? "Hide Table of Contents"
                    : "Show Table of Contents"
                }
                className="hidden lg:inline-flex h-7 px-2 rounded-lg border text-xs font-medium items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{
                  backgroundColor: tocVisibleDesktop
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: tocVisibleDesktop
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: tocVisibleDesktop
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <ListTree className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">TOC</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileTocOpen(true)}
                aria-label="Open Table of Contents"
                title="Table of Contents"
                className="lg:hidden h-7 w-7 flex items-center justify-center rounded-lg border cursor-pointer"
                style={{
                  backgroundColor: mobileTocOpen
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: mobileTocOpen
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: mobileTocOpen
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <ListTree className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {!isSecondaryPane && onOpenQuickSwitcher && (
            <button
              type="button"
              onClick={onOpenQuickSwitcher}
              title="Master Search (Ctrl+K)"
              aria-label="Master Search"
              className="inline-flex h-7 px-2 rounded-lg border text-xs font-medium items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>Master Search</span>
            </button>
          )}

          {!isSecondaryPane && canSplit && onToggleSplit && (
            <button
              type="button"
              onClick={onToggleSplit}
              aria-pressed={isSplitView}
              title={
                isSplitView
                  ? "Close Split View"
                  : "Compare with another open tab (Split View)"
              }
              className="hidden lg:inline-flex h-7 px-2 rounded-lg border text-xs font-medium items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{
                backgroundColor: isSplitView
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: isSplitView
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: isSplitView ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Split</span>
            </button>
          )}

          {isSecondaryPane && onCloseSplitPane && (
            <button
              type="button"
              onClick={onCloseSplitPane}
              title="Close Split Pane"
              aria-label="Close Split Pane"
              className="h-7 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <X className="w-3.5 h-3.5" />
              <span>Close Split</span>
            </button>
          )}

          {/* Unified Reader Inspector Toggle (Outline & Connections) */}
          {!isSecondaryPane && (
            <>
              <button
                type="button"
                onClick={onToggleDesktopConnections}
                aria-pressed={connOpenDesktop}
                title={
                  connOpenDesktop
                    ? "Hide Reader Inspector"
                    : "Show Reader Inspector (Outline & Connections)"
                }
                className="hidden lg:inline-flex h-7 px-2 rounded-lg border text-xs font-medium items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{
                  backgroundColor: connOpenDesktop
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: connOpenDesktop
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: connOpenDesktop
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <PanelRight className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Inspector</span>
              </button>

              <button
                type="button"
                onClick={onOpenMobileConnections}
                aria-label="Open Reader Inspector"
                title="Reader Inspector"
                className="lg:hidden h-7 w-7 flex items-center justify-center rounded-lg border cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <PanelRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <ReaderDisplayPopover
            prefs={displayPrefs}
            defaults={DEFAULT_NOTES_DISPLAY_PREFS}
            onChange={handleDisplayPrefsChange}
            onReset={() =>
              handleDisplayPrefsChange({ ...DEFAULT_NOTES_DISPLAY_PREFS })
            }
            widthOverriddenLabel={effectiveFullWidth ? "Full width" : undefined}
            buttonHeightClass="h-7"
            extraFooter={
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() =>
                    handlePageDisplayPrefsChange({
                      centerNoteInViewport:
                        !pageDisplayPrefs.centerNoteInViewport,
                    })
                  }
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <span>Center whole note in viewport</span>
                  <span
                    className="font-mono text-[10px] uppercase"
                    style={{
                      color: pageDisplayPrefs.centerNoteInViewport
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                  >
                    {pageDisplayPrefs.centerNoteInViewport ? "On" : "Off"}
                  </span>
                </button>
                {onOpenGlobalDisplay && (
                  <button
                    type="button"
                    onClick={onOpenGlobalDisplay}
                    className="w-full px-2 py-1.5 rounded-lg text-[11px] font-medium text-center border transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent)",
                    }}
                  >
                    All global page settings…
                  </button>
                )}
              </div>
            }
          />

          <button
            type="button"
            onClick={() => {
              if (pageDisplayPrefs.unifyWidthGlobally) {
                handlePageDisplayPrefsChange({
                  widthMode: effectiveFullWidth ? "reading" : "full",
                });
              } else {
                setFullWidth((w) => !w);
              }
            }}
            aria-pressed={effectiveFullWidth}
            title={
              effectiveFullWidth
                ? "Switch to centered reading width"
                : "Full width page (great for wide tables)"
            }
            aria-label={
              effectiveFullWidth ? "Switch to centered width" : "Full width page"
            }
            className="hidden md:inline-flex h-7 px-2 rounded-lg border text-xs font-medium items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{
              backgroundColor: effectiveFullWidth
                ? "var(--accent-soft)"
                : "var(--bg-surface)",
              borderColor: effectiveFullWidth
                ? "var(--accent)"
                : "var(--border-subtle)",
              color: effectiveFullWidth
                ? "var(--accent)"
                : "var(--text-secondary)",
            }}
          >
            <MoveHorizontal className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">
              {effectiveFullWidth ? "Full width" : "Width"}
            </span>
          </button>

          {!note.archived && onDuplicateNote && (
            <button
              type="button"
              onClick={() => {
                flushSave();
                onDuplicateNote(note);
              }}
              title="Duplicate note"
              aria-label="Duplicate note"
              className="h-7 w-7 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          )}

          {!note.archived && (
            <button
              type="button"
              onClick={() => {
                flushSave();
                onRequestArchive(note);
              }}
              title="Archive note"
              aria-label="Archive note"
              className="h-7 w-7 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <Archive className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              flushSave();
              onRequestDelete(note);
            }}
            title="Delete note"
            aria-label="Delete note"
            className="h-7 w-7 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Archived Banner */}
      {note.archived && (
        <div
          className="px-4 sm:px-6 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <span>This note is in the Archive.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onRestoreNote(note.id)}
              className="h-7 px-2.5 rounded-md font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restore</span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile Sticky Active-Section TOC Bar */}
      <MobileStickyTocBar
        headings={tocHeadings}
        activeHeadingId={activeHeadingId}
        onOpen={() => setMobileTocOpen(true)}
      />

      {/* Main Writing Canvas + Sticky Right Floating TOC */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        <div
          ref={canvasScrollRef}
          data-reader-font={displayPrefs.fontFamily}
          data-unify-content={pageDisplayPrefs.unifyPastedStyles ? "true" : "false"}
          data-page-style={pageDisplayPrefs.pageStyle}
          onPointerDownCapture={(e) => {
            const target = e.target as HTMLElement | null;
            if (
              target?.closest(
                '[data-no-preview-promote="true"], span[data-wiki-link]',
              )
            ) {
              return;
            }
            onCanvasInteractRef.current?.();
          }}
          style={
            {
              "--kanso-table-breakout": `${tableBreakoutPx}px`,
              ...noteTypographyStyle,
            } as React.CSSProperties
          }
          className={`kanso-note-canvas kanso-note-editor-surface ${
            effectiveFullWidth ? "kanso-note-full-width" : ""
          } flex-1 min-h-0 overflow-y-auto overscroll-none px-5 sm:px-8 lg:px-10 py-6 lg:py-8 pb-24 lg:pb-12`}
        >
          <div
            style={
              pageDisplayPrefs.centerNoteInViewport
                ? ({
                    "--kanso-note-col-max": effectiveFullWidth
                      ? "72rem"
                      : `${displayPrefs.pageWidth}px`,
                    "--kanso-toc-reserve": !hasDesktopTocRail
                      ? "0px"
                      : connOpenDesktop || tocModeDesktop === "compact"
                        ? "44px"
                        : "224px",
                  } as React.CSSProperties)
                : undefined
            }
            className={
              pageDisplayPrefs.centerNoteInViewport
                ? `kanso-note-center-grid ${hasDesktopTocRail ? "lg:gap-6" : ""}`
                : "flex items-start justify-center gap-6"
            }
          >
            {pageDisplayPrefs.centerNoteInViewport && (
              <div className="hidden lg:block" aria-hidden="true" />
            )}
            <div
              style={
                pageDisplayPrefs.centerNoteInViewport
                  ? pageDisplayPrefs.pageStyle === "paper"
                    ? {
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }
                    : undefined
                  : {
                      ...(effectiveFullWidth
                        ? undefined
                        : { maxWidth: `${displayPrefs.pageWidth}px` }),
                      ...(pageDisplayPrefs.pageStyle === "paper"
                        ? {
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }
                        : undefined),
                    }
              }
              className={`${
                pageDisplayPrefs.centerNoteInViewport
                  ? "w-full min-w-0"
                  : effectiveFullWidth
                    ? "w-full min-w-0 max-w-6xl"
                    : "w-full min-w-0"
              } ${
                pageDisplayPrefs.pageStyle === "paper"
                  ? "rounded-2xl border px-5 sm:px-9 py-6 sm:py-8 shadow-sm"
                  : ""
              } space-y-5 transition-[max-width] duration-150`}
            >
          {/* Stacked Editorial Page Icon + Full-Width Auto-Growing Display Title */}
          <div className="space-y-1.5">
            {pageDisplayPrefs.showPageIcon && (
              <div className="relative inline-block">
                <button
                  type="button"
                  onClick={() => setIconPickerOpen((prev) => !prev)}
                  title={icon ? "Change page icon" : "Add page icon"}
                  aria-label={icon ? "Change page icon" : "Add page icon"}
                  aria-expanded={iconPickerOpen}
                  className={`-ml-1.5 w-10 h-10 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                    iconPickerOpen ? "bg-[var(--bg-surface-hover)]" : ""
                  }`}
                  style={{
                    color: icon ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  <NotePageIcon icon={icon} className="w-7 h-7" />
                </button>

                <IconPickerPopover
                  open={iconPickerOpen}
                  onClose={() => setIconPickerOpen(false)}
                  value={icon}
                  onChange={(nextIcon) => setIcon(nextIcon)}
                  onClear={() => setIcon("")}
                  allowClear
                  clearLabel="Default"
                  title="Page Icon"
                  align="left"
                />
              </div>
            )}

            <textarea
              ref={titleRef}
              rows={1}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => flushSave()}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  flushSave();
                  if (editorInstance) editorInstance.commands.focus("start");
                }
              }}
              placeholder="Untitled Note"
              className={`w-full bg-transparent font-display ${
                pageDisplayPrefs.titleSize === "compact"
                  ? "text-xl sm:text-[1.45rem]"
                  : pageDisplayPrefs.titleSize === "large"
                    ? "text-[1.75rem] sm:text-[2.3rem]"
                    : "text-2xl sm:text-[1.85rem]"
              } font-bold tracking-tight leading-snug resize-none outline-none overflow-hidden placeholder:opacity-35`}
              style={{
                color: "var(--text-primary)",
                fontFamily:
                  displayPrefs.fontFamily === "sans"
                    ? undefined
                    : resolveReaderFontFamilyCss(
                        displayPrefs.fontFamily,
                        "notes",
                      ),
              }}
            />
          </div>

          {/* Collapsible Properties Section */}
          {pageDisplayPrefs.propertiesMode !== "hidden" && (
          <section
            className="kanso-note-props-band border-y py-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={() => setPropsExpanded((v) => !v)}
              aria-expanded={propsExpanded}
              className="w-full flex flex-wrap items-center justify-between gap-2 py-1 text-left cursor-pointer group"
            >
              <span
                className="inline-flex items-center gap-1.5 text-xs font-medium transition-opacity group-hover:opacity-100"
                style={{ color: "var(--text-muted)" }}
              >
                {propsExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                <span>Properties</span>
              </span>

              {!propsExpanded && (
                <span
                  className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums min-w-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span>{activeNotebookObj ? activeNotebookObj.name : "Unfiled"}</span>
                  {parentId && noteMap.get(parentId) && (
                    <span className="truncate max-w-[140px]">
                      · in {noteMap.get(parentId)!.title || "Untitled Note"}
                    </span>
                  )}
                  {syncToTimeline && (
                    <span style={{ color: "var(--accent)" }}>· Spine</span>
                  )}
                  {bookLink && (
                    <span className="truncate max-w-[160px]" style={{ color: "var(--accent)" }}>
                      · {linkedBook ? linkedBook.title : bookLink.bookTitle}
                    </span>
                  )}
                  {listItemLinks.length > 0 && (
                    <span className="truncate max-w-[160px]" style={{ color: "var(--accent)" }}>
                      · {listItemLinks.length} list {listItemLinks.length === 1 ? "item" : "items"}
                    </span>
                  )}
                  {tags.length > 0 && (
                    <span className="truncate max-w-[180px]" style={{ color: "var(--accent)" }}>
                      · {tags.map((t) => `#${t}`).join(" ")}
                    </span>
                  )}
                </span>
              )}
            </button>

            {propsExpanded && (
              <div className="pt-2 space-y-0.5">
                {/* Date */}
                <PropertyRow
                  icon={<Calendar className="w-3.5 h-3.5" />}
                  label="Date"
                >
                  {onOpenTimestamps ? (
                    <button
                      type="button"
                      onClick={() => onOpenTimestamps(note.id, "date")}
                      className="w-full text-left rounded-md px-2 py-1 -mx-1 font-mono tabular-nums transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {formatCompactDayHeading(getEntryDayKey(note))}
                    </button>
                  ) : (
                    <span
                      className="block px-2 py-1 -mx-1 font-mono tabular-nums"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {formatCompactDayHeading(getEntryDayKey(note))}
                    </span>
                  )}
                </PropertyRow>

                {/* Created */}
                <PropertyRow
                  icon={<Clock className="w-3.5 h-3.5" />}
                  label="Created"
                >
                  {onOpenTimestamps ? (
                    <button
                      type="button"
                      onClick={() => onOpenTimestamps(note.id, "created")}
                      className="w-full text-left rounded-md px-2 py-1 -mx-1 font-mono tabular-nums transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {formatTime(note.createdAt, timeFormat)}
                    </button>
                  ) : (
                    <span
                      className="block px-2 py-1 -mx-1 font-mono tabular-nums"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {formatTime(note.createdAt, timeFormat)}
                    </span>
                  )}
                </PropertyRow>

                {/* Notebook */}
                <PropertyRow
                  icon={<BookOpen className="w-3.5 h-3.5" />}
                  label="Notebook"
                  alignTop
                >
                  <div className="-mx-1 px-1">
                    <NotebookPropertyPicker
                      notebooks={workspace.noteNotebooks || []}
                      selectedNotebookId={notebookId}
                      emptyLabel="No notebook"
                      onSelectNotebook={(nextNbId) => {
                        setNotebookId(nextNbId);
                        if (parentId) {
                          const parent = allActiveNotes.find(
                            (n) => n.id === parentId,
                          );
                          if (!parent || (parent.notebookId ?? null) !== nextNbId) {
                            setParentId(null);
                          }
                        }
                      }}
                    />
                  </div>
                </PropertyRow>

                {/* Parent Page */}
                <PropertyRow
                  icon={<GitBranch className="w-3.5 h-3.5" />}
                  label="Parent Page"
                  alignTop
                >
                  <div className="-mx-1 px-1">
                    <ParentPagePropertyPicker
                      candidateNotes={availableParentNotes}
                      notebooks={workspace.noteNotebooks || []}
                      currentNotebookId={notebookId}
                      selectedParentId={parentId}
                      emptyLabel="Top-level page"
                      onSelectParent={(parentNote) => {
                        if (!parentNote) {
                          setParentId(null);
                          return;
                        }
                        setParentId(parentNote.id);
                        setNotebookId(parentNote.notebookId ?? null);
                      }}
                    />
                  </div>
                </PropertyRow>

                {/* Timeline sync */}
                <PropertyRow
                  icon={<Eye className="w-3.5 h-3.5" />}
                  label="Timeline"
                >
                  <button
                    type="button"
                    onClick={() => setSyncToTimeline((v) => !v)}
                    className="inline-flex items-center gap-2 rounded-md px-2 py-1 -mx-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    aria-pressed={syncToTimeline}
                  >
                    <span
                      className="h-4 w-7 rounded-full p-0.5 transition-colors flex items-center"
                      style={{
                        backgroundColor: syncToTimeline
                          ? "var(--accent)"
                          : "var(--border-strong)",
                        justifyContent: syncToTimeline
                          ? "flex-end"
                          : "flex-start",
                      }}
                    >
                      <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
                    </span>
                    <span
                      style={{
                        color: syncToTimeline
                          ? "var(--text-primary)"
                          : "var(--text-muted)",
                      }}
                    >
                      {syncToTimeline ? "Shown on spine" : "Notes only"}
                    </span>
                  </button>
                </PropertyRow>

                {/* Book Link */}
                <PropertyRow
                  icon={<BookOpen className="w-3.5 h-3.5" />}
                  label="Book"
                  alignTop
                >
                  <div className="space-y-2 -mx-1 px-1">
                    <BookLinkPicker
                      books={workspace.books}
                      selectedBook={linkedBook}
                      removedBookTitle={
                        isRemovedSnapshot && bookLink ? bookLink.bookTitle : null
                      }
                      emptyLabel="None (unlinked)"
                      onSelectBook={(chosen) => {
                        if (!chosen) {
                          setBookLink(null);
                          return;
                        }
                        setBookLink(buildBookNoteLink(chosen, bookLink?.quote));
                      }}
                    />

                    {bookLink && linkedBook && (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <label
                            className="text-[11px] shrink-0"
                            style={{ color: "var(--text-muted)" }}
                            htmlFor={`tab-book-unit-${note.id}`}
                          >
                            {linkedBook.format === "pdf" ? "Pg" : "Sec"}
                          </label>
                          <input
                            id={`tab-book-unit-${note.id}`}
                            type="number"
                            min={1}
                            max={linkedBook.totalUnits || undefined}
                            value={
                              linkedBook.format === "pdf"
                                ? Math.max(1, bookLink.unitIndex)
                                : bookLink.unitIndex + 1
                            }
                            onChange={(e) => {
                              const parsed = parseInt(e.target.value, 10);
                              if (Number.isNaN(parsed)) return;
                              const isPdf = linkedBook.format === "pdf";
                              const nextUnit = isPdf
                                ? Math.max(
                                    1,
                                    linkedBook.totalUnits > 0
                                      ? Math.min(linkedBook.totalUnits, parsed)
                                      : parsed,
                                  )
                                : Math.max(
                                    0,
                                    linkedBook.totalUnits > 0
                                      ? Math.min(
                                          linkedBook.totalUnits - 1,
                                          parsed - 1,
                                        )
                                      : parsed - 1,
                                  );
                              const defaultLabel = isPdf
                                ? `Page ${nextUnit}`
                                : `Section ${nextUnit + 1}`;
                              const shouldAutoUpdateLabel =
                                !bookLink.locationLabel ||
                                /^(Page|Section)\s+\d+$/i.test(
                                  bookLink.locationLabel.trim(),
                                );
                              setBookLink({
                                ...bookLink,
                                unitIndex: nextUnit,
                                scrollRatio: 0,
                                locationLabel: shouldAutoUpdateLabel
                                  ? defaultLabel
                                  : bookLink.locationLabel,
                              });
                            }}
                            className="w-14 h-7 px-1.5 rounded-md border bg-transparent text-xs font-mono tabular-nums outline-none focus:border-[var(--accent)]"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          />
                          <input
                            type="text"
                            value={bookLink.locationLabel}
                            onChange={(e) =>
                              setBookLink({
                                ...bookLink,
                                locationLabel: e.target.value,
                              })
                            }
                            placeholder="Location label"
                            className="flex-1 min-w-0 h-7 px-2 rounded-md border bg-transparent text-xs outline-none focus:border-[var(--accent)]"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {onJumpToBookLocation && (
                            <button
                              type="button"
                              onClick={() => {
                                if (debounceTimerRef.current) {
                                  window.clearTimeout(debounceTimerRef.current);
                                }
                                flushSave();
                                onJumpToBookLocation(bookLink);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              <span>Jump to Page</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          )}
                          {linkedBook.currentLocation && (
                            <button
                              type="button"
                              onClick={() => {
                                const loc = linkedBook.currentLocation!;
                                setBookLink({
                                  ...bookLink,
                                  unitIndex: loc.unitIndex,
                                  scrollRatio: loc.scrollRatio ?? 0,
                                  locationLabel:
                                    loc.label ||
                                    (linkedBook.format === "pdf"
                                      ? `Page ${loc.unitIndex}`
                                      : `Section ${loc.unitIndex + 1}`),
                                });
                              }}
                              className="text-[11px] font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Use current
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setBookLink(null)}
                            className="text-[11px] font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Unlink
                          </button>
                        </div>
                      </div>
                    )}

                    {bookLink && !linkedBook && (
                      <div className="space-y-1">
                        <p
                          className="text-[11px] leading-snug"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {bookLink.bookTitle} · {bookLink.locationLabel} —
                          Removed from library
                        </p>
                        <button
                          type="button"
                          onClick={() => setBookLink(null)}
                          className="text-[11px] font-medium hover:underline cursor-pointer"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Unlink
                        </button>
                      </div>
                    )}

                    {bookLink?.quote && (
                      <blockquote
                        className="border-l-2 pl-2 text-[11px] italic line-clamp-3"
                        style={{
                          borderColor: "var(--accent)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        “{bookLink.quote}”
                      </blockquote>
                    )}
                  </div>
                </PropertyRow>

                {/* Tags */}
                <PropertyRow
                  icon={<Hash className="w-3.5 h-3.5" />}
                  label="Tags"
                  alignTop
                >
                  <div className="flex flex-wrap items-center gap-1 -mx-1 px-1 py-0.5">
                    {tags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setTags((prev) => prev.filter((t) => t !== tag))
                        }
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-xs font-mono transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                        title={`Remove #${tag}`}
                      >
                        <span>#{tag}</span>
                        <X className="w-3 h-3 opacity-65" />
                      </button>
                    ))}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleAddTag(tagInput);
                      }}
                      className="inline-flex items-center"
                    >
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onBlur={() => {
                          if (tagInput.trim()) handleAddTag(tagInput);
                        }}
                        placeholder="+ Add tag"
                        className="w-24 bg-transparent rounded-md px-1.5 py-0.5 text-xs font-mono outline-none transition-colors hover:bg-[var(--bg-surface-hover)] focus:bg-[var(--bg-surface-hover)] placeholder:opacity-55"
                        style={{ color: "var(--text-primary)" }}
                      />
                    </form>
                  </div>
                </PropertyRow>

                {/* Linked Lists */}
                {activeLists.length > 0 && (
                  <PropertyRow
                    icon={<Link2 className="w-3.5 h-3.5" />}
                    label="Lists"
                  >
                    <ListsPropertyPicker
                      lists={activeLists}
                      selectedListIds={listIds}
                      onToggleList={(targetId) =>
                        setListIds((prev) =>
                          prev.includes(targetId)
                            ? prev.filter((id) => id !== targetId)
                            : [...prev, targetId],
                        )
                      }
                      onClearAll={() => setListIds([])}
                    />
                  </PropertyRow>
                )}

                {/* Linked List Items */}
                <PropertyRow
                  icon={<ListChecks className="w-3.5 h-3.5" />}
                  label="List Items"
                  alignTop
                >
                  <ListItemLinksPicker
                    links={listItemLinks}
                    onChangeLinks={setListItemLinks}
                    onJumpToListItem={onJumpToListItem}
                    onBeforeJump={() => {
                      if (debounceTimerRef.current) {
                        window.clearTimeout(debounceTimerRef.current);
                      }
                      flushSave();
                    }}
                  />
                </PropertyRow>
              </div>
            )}
          </section>
          )}

          {/* Borderless Tiptap Editor Canvas */}
          <div className="pt-1">
            <TiptapEditor
              docId={note.id}
              content={content}
              onChange={handleBodyChange}
              onBlur={(ed) => {
                const html = ed.getHTML();
                const normalized = html === "<p></p>" ? "" : html;
                if (normalized !== content) setBodyDraft(normalized);
                flushBodySave();
              }}
              variant="borderless"
              placeholder="Write details, type [[ to link notes, or / for blocks..."
              minHeight={360}
              onEditorReady={setEditorInstance}
              allNotes={allActiveNotes}
              onOpenNote={handleNavigateToNote}
              onCreateLinkedNote={(linkTitle) =>
                addNotePage({
                  title: linkTitle,
                  notebookId,
                })
              }
            />
          </div>

          {/* Collapsible Sub-Pages Section */}
          {!note.archived && pageDisplayPrefs.showSubPages && (
            <section
              ref={subPagesSectionRef}
              className="pt-3 border-t space-y-2"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSubPagesCollapsed((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold hover:opacity-85 cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {subPagesCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>Sub-pages</span>
                  <span
                    className="font-mono tabular-nums text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {childSubPages.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleCreateSubPage}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add sub-page</span>
                </button>
              </div>

              {!subPagesCollapsed &&
                (childSubPages.length > 0 ? (
                  <div className="space-y-1">
                    {childSubPages.map((child) => {
                      const grandChildrenCount = allActiveNotes.filter(
                        (n) => n.parentId === child.id,
                      ).length;
                      const isSubIconOpen = subPageIconPickerId === child.id;
                      return (
                        <div
                          key={child.id}
                          role="button"
                          tabIndex={0}
                          data-no-preview-promote="true"
                          onClick={(e) =>
                            handleNavigateToNote(child.id, undefined, {
                              newTab: e.ctrlKey || e.metaKey,
                            })
                          }
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            handleNavigateToNote(child.id, undefined, {
                              preview: false,
                            });
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleNavigateToNote(child.id);
                            }
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <div
                              className="relative shrink-0"
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSubPageIconPickerId((prev) =>
                                    prev === child.id ? null : child.id,
                                  );
                                }}
                                title={
                                  child.icon
                                    ? "Change page icon"
                                    : "Add page icon"
                                }
                                aria-label={
                                  child.icon
                                    ? "Change page icon"
                                    : "Add page icon"
                                }
                                aria-expanded={isSubIconOpen}
                                className={`w-6 h-6 -ml-1 rounded-md flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer ${
                                  isSubIconOpen
                                    ? "bg-[var(--bg-surface-subtle)]"
                                    : ""
                                }`}
                                style={{
                                  color: child.icon
                                    ? "var(--accent)"
                                    : "var(--text-muted)",
                                }}
                              >
                                <NotePageIcon
                                  icon={child.icon}
                                  className="w-3.5 h-3.5"
                                />
                              </button>
                              <IconPickerPopover
                                open={isSubIconOpen}
                                onClose={() => setSubPageIconPickerId(null)}
                                value={child.icon}
                                onChange={(nextIcon) =>
                                  updateEntry(child.id, { icon: nextIcon })
                                }
                                onClear={() =>
                                  updateEntry(child.id, { icon: "" })
                                }
                                allowClear
                                clearLabel="Default"
                                title="Page Icon"
                                align="left"
                              />
                            </div>
                            <TruncatedNoteTitle
                              as="span"
                              title={child.title || "Untitled Note"}
                              className="text-xs font-medium min-w-0"
                              style={{ color: "var(--text-primary)" }}
                            />
                          </div>
                          <span className="flex items-center gap-2 shrink-0">
                            {grandChildrenCount > 0 && (
                              <span
                                className="text-[11px] font-mono tabular-nums"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {grandChildrenCount} sub
                              </span>
                            )}
                            <ChevronRight
                              className="w-3.5 h-3.5"
                              style={{ color: "var(--text-muted)" }}
                            />
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p
                    className="text-xs py-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    No sub-pages yet. Nest related pages directly inside this
                    note.
                  </p>
                ))}
            </section>
          )}

          {/* Collapsible Backlinks & Cross-View References */}
          {totalBacklinkCount > 0 && pageDisplayPrefs.showBacklinks && (
            <section
              className="pt-3 border-t space-y-2"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button
                type="button"
                onClick={() => setBacklinksCollapsed((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold hover:opacity-85 cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                {backlinksCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <Link2 className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                <span>Backlinks &amp; Workspace References</span>
                <span
                  className="font-mono tabular-nums text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {totalBacklinkCount}
                </span>
              </button>

              {!backlinksCollapsed && (
                <div className="space-y-1.5">
                  {incomingNoteBacklinks.map(({ note: srcNote, snippet }) => (
                    <button
                      key={`note:${srcNote.id}`}
                      type="button"
                      data-no-preview-promote="true"
                      onClick={(e) =>
                        handleNavigateToNote(srcNote.id, undefined, {
                          newTab: e.ctrlKey || e.metaKey,
                        })
                      }
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        handleNavigateToNote(srcNote.id, undefined, {
                          preview: false,
                        });
                      }}
                      className="group w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="px-1.5 py-0.5 rounded text-[9.5px] font-mono font-semibold uppercase tracking-wide shrink-0"
                            style={{
                              backgroundColor: "var(--accent-soft)",
                              color: "var(--accent)",
                            }}
                          >
                            Note
                          </span>
                          <NotePageIcon
                            icon={srcNote.icon}
                            className="w-3.5 h-3.5 shrink-0 opacity-80"
                          />
                          <span
                            className="text-xs font-medium truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {srcNote.title || "Untitled Note"}
                          </span>
                        </div>
                        {snippet && (
                          <p
                            className="text-[11px] line-clamp-2"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {snippet}
                          </p>
                        )}
                      </div>
                      <ArrowUpRight
                        className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-70 group-hover:opacity-100"
                        style={{ color: "var(--accent)" }}
                      />
                    </button>
                  ))}

                  {crossViewBacklinks.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      data-no-preview-promote="true"
                      onClick={() => onJumpToCrossViewBacklink?.(item)}
                      className="group w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="px-1.5 py-0.5 rounded text-[9.5px] font-mono font-semibold uppercase tracking-wide shrink-0"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              color: "var(--accent)",
                            }}
                          >
                            {item.sourceKindLabel}
                          </span>
                          <span
                            className="text-xs font-medium truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {item.title}
                          </span>
                          {item.subtitle && (
                            <span
                              className="text-[11px] truncate"
                              style={{ color: "var(--text-muted)" }}
                            >
                              · {item.subtitle}
                            </span>
                          )}
                        </div>
                        {item.snippet && (
                          <p
                            className="text-[11px] line-clamp-2"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {item.snippet}
                          </p>
                        )}
                      </div>
                      <ArrowUpRight
                        className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-70 group-hover:opacity-100"
                        style={{ color: "var(--accent)" }}
                      />
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
          </div>

          {pageDisplayPrefs.centerNoteInViewport ? (
            <div className="hidden lg:flex justify-end items-start">
              {tocVisibleDesktop && !connOpenDesktop && (
                <DesktopFloatingToc
                  headings={tocHeadings}
                  activeHeadingId={activeHeadingId}
                  isScrolledDown={isScrolledDown}
                  hasSubPagesSection={
                    !note.archived && pageDisplayPrefs.showSubPages
                  }
                  subPagesCount={childSubPages.length}
                  connOpenDesktop={connOpenDesktop}
                  preferredMode={tocModeDesktop}
                  disableAutoMargin
                  onTogglePreferredMode={() =>
                    handlePageDisplayPrefsChange({
                      desktopTocMode:
                        tocModeDesktop === "full" ? "compact" : "full",
                    })
                  }
                  onJumpToHeading={handleJumpToHeading}
                  onJumpToTop={handleJumpToTop}
                  onJumpToSubPages={handleJumpToSubPages}
                />
              )}
            </div>
          ) : (
            tocVisibleDesktop &&
            !connOpenDesktop && (
              <DesktopFloatingToc
                headings={tocHeadings}
                activeHeadingId={activeHeadingId}
                isScrolledDown={isScrolledDown}
                hasSubPagesSection={
                  !note.archived && pageDisplayPrefs.showSubPages
                }
                subPagesCount={childSubPages.length}
                connOpenDesktop={connOpenDesktop}
                preferredMode={tocModeDesktop}
                onTogglePreferredMode={() =>
                  handlePageDisplayPrefsChange({
                    desktopTocMode:
                      tocModeDesktop === "full" ? "compact" : "full",
                  })
                }
                onJumpToHeading={handleJumpToHeading}
                onJumpToTop={handleJumpToTop}
                onJumpToSubPages={handleJumpToSubPages}
              />
            )
          )}
          </div>
        </div>
      </div>

      {/* Mobile Table of Contents Bottom Sheet Drawer */}
      <MobileTocBottomSheet
        open={mobileTocOpen}
        headings={tocHeadings}
        activeHeadingId={activeHeadingId}
        isScrolledDown={isScrolledDown}
        hasSubPagesSection={!note.archived}
        subPagesCount={childSubPages.length}
        onClose={() => setMobileTocOpen(false)}
        onJumpToHeading={handleJumpToHeading}
        onJumpToTop={handleJumpToTop}
        onJumpToSubPages={handleJumpToSubPages}
      />

      {/* Mobile Thumb-Zone Bottom Formatting Toolbar */}
      <TiptapThumbToolbar
        editor={editorInstance}
        dismissMode="keyboard"
        showBlockActions
        onDone={() => {
          editorInstance?.commands.blur();
          flushSave();
        }}
      />

      {/* Interactive Breadcrumb Sibling / Sub-page Jump Menu */}
      {breadcrumbMenu && (
        <div
          ref={breadcrumbMenuRef}
          role="menu"
          aria-label={breadcrumbMenu.title}
          style={{
            left: `${breadcrumbMenu.x}px`,
            top: `${breadcrumbMenu.y}px`,
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
          className="fixed z-50 w-[236px] rounded-xl border p-1.5 text-xs"
        >
          <div
            className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider truncate border-b mb-1"
            style={{
              color: "var(--text-muted)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {breadcrumbMenu.title}
          </div>
          <div className="max-h-[240px] overflow-y-auto space-y-0.5">
            {breadcrumbMenu.items.length === 0 ? (
              <p
                className="px-2 py-1.5 text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                No notes at this level
              </p>
            ) : (
              breadcrumbMenu.items.map((item) => {
                const isBranch = item.id === breadcrumbMenu.activeBranchId;
                const isCurrent = item.id === note.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      setBreadcrumbMenu(null);
                      if (isCurrent) return;
                      handleNavigateToNote(item.id, undefined, {
                        newTab: e.ctrlKey || e.metaKey,
                      });
                    }}
                    title={`${item.title || "Untitled Note"} · Ctrl+Click for new tab`}
                    className="w-full px-2 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: isBranch
                        ? "var(--accent-soft)"
                        : "transparent",
                      color: isBranch
                        ? "var(--accent)"
                        : "var(--text-primary)",
                    }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <NotePageIcon
                        icon={item.icon}
                        className="w-3.5 h-3.5 shrink-0 opacity-85"
                        style={{
                          color:
                            isBranch || item.icon
                              ? "var(--accent)"
                              : "var(--text-muted)",
                        }}
                      />
                      <span
                        className={`truncate ${
                          isBranch ? "font-semibold" : "font-medium"
                        }`}
                      >
                        {item.title || "Untitled Note"}
                      </span>
                    </span>
                    {isBranch && <Check className="w-3 h-3 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
    {!isSecondaryPane && (
      <NotesReaderInspector
        isOpenDesktop={connOpenDesktop}
        isOpenMobile={connOpenMobile}
        activeTab={inspectorTab}
        onTabChange={(tab) => onInspectorTabChange?.(tab)}
        onCloseDesktop={() =>
          onCloseDesktopConnections
            ? onCloseDesktopConnections()
            : onToggleDesktopConnections()
        }
        onCloseMobile={() => onCloseMobileConnections?.()}
        headings={tocHeadings}
        activeHeadingId={activeHeadingId}
        isScrolledDown={isScrolledDown}
        hasSubPagesSection={!note.archived && pageDisplayPrefs.showSubPages}
        subPagesCount={childSubPages.length}
        onJumpToHeading={handleJumpToHeading}
        onJumpToTop={handleJumpToTop}
        onJumpToSubPages={handleJumpToSubPages}
        activeNote={note}
        onRequestMoveNote={onRequestMoveNote}
        allNotes={allActiveNotes}
        notebooks={workspace.noteNotebooks || []}
        focusedNoteId={focusedNoteId ?? note.id}
        connMode={connMode}
        onConnModeChange={(m) => onConnModeChange?.(m)}
        onFocusNote={(nid) => onFocusNote?.(nid)}
        onOpenNote={(nid, opts) => onOpenNoteTab(nid, opts)}
        onUpdateNoteContent={(nid, nextHtml, targetTitle) => {
          if (onUpdateNoteContentById) {
            onUpdateNoteContentById(nid, nextHtml, targetTitle);
          } else {
            updateEntry(nid, { content: nextHtml });
            pushToast(`Linked "${targetTitle}"`, "success");
          }
        }}
        aiChats={aiChats}
        onToggleAiChatLink={onToggleAiChatLink}
        onJumpToAiChat={onJumpToAiChat}
        entryBodyMap={entryBodyMap}
        listItemBodyMap={listItemBodyMap}
        contactBodyMap={contactBodyMap}
        onJumpToCrossViewBacklink={onJumpToCrossViewBacklink}
      />
    )}
    </div>
  );
};
